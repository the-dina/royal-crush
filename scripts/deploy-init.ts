import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { join } from 'node:path';
import { buildCreateUserSql } from './create-user';

const DB_NAME = 'royal-crush-db';
const WRANGLER_PATH = join(process.cwd(), 'wrangler.jsonc');
const MIGRATION_FILE = 'migrations/0001_init.sql';
const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/**
 * Replaces `"database_id": "..."` in wrangler.jsonc while preserving comments and formatting.
 */
export const patchWranglerDatabaseId = (content: string, databaseId: string): string => {
  const re = /("database_id"\s*:\s*")([^"]*)(")/;
  if (!re.test(content)) {
    throw new Error('Could not find "database_id" field in wrangler.jsonc.');
  }
  return content.replace(re, `$1${databaseId}$3`);
};

/**
 * Extracts a D1 UUID database_id from `wrangler d1 create` output or JSON.
 */
export const extractDatabaseId = (output: string): string | null => {
  const keyed = output.match(/database_id["']?\s*[:=]\s*["']?([0-9a-f-]{36})/i);
  if (keyed?.[1] && UUID_RE.test(keyed[1])) return keyed[1];
  const anyUuid = output.match(UUID_RE);
  return anyUuid ? anyUuid[0] : null;
};

const runChecked = (cmd: string, args: ReadonlyArray<string>, label: string): void => {
  console.log(`\n→ ${label}`);
  const res = spawnSync(cmd, [...args], { stdio: 'inherit' });
  if (res.status !== 0) {
    throw new Error(`${label} failed (exit ${res.status ?? 1}).`);
  }
};

const generateSecretHex = (): string => {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
};

const findExistingDbId = (): string | null => {
  const res = spawnSync('bunx', ['wrangler', 'd1', 'list', '--json'], { encoding: 'utf8' });
  if (res.status !== 0 || !res.stdout) return null;
  try {
    const list = JSON.parse(res.stdout) as ReadonlyArray<{ name?: string; uuid?: string }>;
    const match = list.find((entry) => entry.name === DB_NAME);
    return match?.uuid && UUID_RE.test(match.uuid) ? match.uuid : null;
  } catch {
    return null;
  }
};

const promptCredentials = async (): Promise<readonly [string, string]> => {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const username = (await rl.question('Personal username (3-24 chars, e.g. dina): ')).trim();
    const passphrase = await rl.question('Personal passphrase (4+ chars): ');
    return [username, passphrase] as const;
  } finally {
    rl.close();
  }
};

const usage = (): void => {
  console.log('Usage: bun run deploy:init [-- <username> <passphrase>]');
  console.log('Runs one-time Cloudflare setup: login, D1 DB creation, schema migration, initial deploy, SESSION_SECRET, and personal user creation.');
};

const main = async (): Promise<void> => {
  const args = process.argv.slice(2);
  if (args.includes('-h') || args.includes('--help')) {
    usage();
    return;
  }

  // 1. Ensure logged in to Cloudflare
  const whoami = spawnSync('bunx', ['wrangler', 'whoami'], { stdio: 'ignore' });
  if (whoami.status !== 0) {
    runChecked('bunx', ['wrangler', 'login'], 'Signing in to Cloudflare');
  } else {
    console.log('✓ Cloudflare login verified.');
  }

  // 2. Find or create D1 database and patch wrangler.jsonc
  let databaseId = findExistingDbId();
  if (databaseId) {
    console.log(`✓ Found existing D1 database "${DB_NAME}" (${databaseId}).`);
  } else {
    console.log(`\n→ Creating D1 database "${DB_NAME}"`);
    const createRes = spawnSync('bunx', ['wrangler', 'd1', 'create', DB_NAME], { encoding: 'utf8' });
    process.stdout.write(createRes.stdout ?? '');
    process.stderr.write(createRes.stderr ?? '');
    if (createRes.status !== 0) {
      throw new Error(`Failed to create D1 database "${DB_NAME}".`);
    }
    databaseId = extractDatabaseId(`${createRes.stdout ?? ''}\n${createRes.stderr ?? ''}`);
    if (!databaseId) {
      throw new Error('D1 database created, but could not parse database_id from output.');
    }
  }

  const wranglerRaw = readFileSync(WRANGLER_PATH, 'utf8');
  const patched = patchWranglerDatabaseId(wranglerRaw, databaseId);
  if (patched !== wranglerRaw) {
    writeFileSync(WRANGLER_PATH, patched, 'utf8');
    console.log(`✓ Updated wrangler.jsonc with database_id ${databaseId}.`);
  }

  // 3. Apply D1 schema migration
  runChecked(
    'bunx',
    ['wrangler', 'd1', 'execute', DB_NAME, '--remote', `--file=${MIGRATION_FILE}`],
    'Applying D1 schema migration'
  );

  // 4. Verify, build, and perform initial Worker deploy (so secrets attach cleanly)
  runChecked('bun', ['run', 'test'], 'Running unit tests');
  runChecked('bunx', ['tsc', '-p', 'tsconfig.worker.json', '--noEmit'], 'Type-checking Worker');
  runChecked('bun', ['run', 'build'], 'Building production PWA');
  runChecked('bunx', ['wrangler', 'deploy'], 'Deploying Royal Crush to Cloudflare Workers');

  // 5. Generate and upload random SESSION_SECRET (never printed)
  console.log('\n→ Uploading generated SESSION_SECRET to Cloudflare');
  const secretRes = spawnSync('bunx', ['wrangler', 'secret', 'put', 'SESSION_SECRET'], {
    input: `${generateSecretHex()}\n`,
    stdio: ['pipe', 'inherit', 'inherit'],
  });
  if (secretRes.status !== 0) {
    throw new Error('Failed to upload SESSION_SECRET.');
  }

  // 6. Provision personal account
  const positional = args.filter((a) => !a.startsWith('-'));
  let username = positional[0];
  let passphrase = positional[1];
  if (!username || !passphrase) {
    [username, passphrase] = await promptCredentials();
  }
  const built = await buildCreateUserSql(username, passphrase);
  runChecked(
    'bunx',
    ['wrangler', 'd1', 'execute', DB_NAME, '--remote', '--command', built.sql],
    `Creating personal account "${built.username}" in remote D1`
  );

  console.log('\n🎉 Init deploy complete! Use `bun run deploy` for future updates.');
};

if (import.meta.main) {
  void main().catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  });
}
