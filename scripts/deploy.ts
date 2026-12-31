import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const DB_NAME = 'royal-crush-db';
const WRANGLER_PATH = join(process.cwd(), 'wrangler.jsonc');
const MIGRATION_FILE = 'migrations/0001_init.sql';
const PLACEHOLDER_ID = 'REPLACE_WITH_YOUR_D1_DATABASE_ID';

const runChecked = (cmd: string, args: ReadonlyArray<string>, label: string): void => {
  console.log(`\n→ ${label}`);
  const res = spawnSync(cmd, [...args], { stdio: 'inherit' });
  if (res.status !== 0) {
    throw new Error(`${label} failed (exit ${res.status ?? 1}).`);
  }
};

const usage = (): void => {
  console.log('Usage: bun run deploy [-- --skip-migrations]');
  console.log('Runs tests, worker type-check, production build, safe D1 migration check, and wrangler deploy.');
};

const main = (): void => {
  const args = process.argv.slice(2);
  if (args.includes('-h') || args.includes('--help')) {
    usage();
    return;
  }
  const skipMigrations = args.includes('--skip-migrations');

  const wranglerRaw = readFileSync(WRANGLER_PATH, 'utf8');
  if (wranglerRaw.includes(PLACEHOLDER_ID)) {
    throw new Error('wrangler.jsonc still has placeholder database_id. Run `bun run deploy:init` first.');
  }

  runChecked('bun', ['run', 'test'], 'Running unit tests');
  runChecked('bunx', ['tsc', '-p', 'tsconfig.worker.json', '--noEmit'], 'Type-checking Worker');
  runChecked('bun', ['run', 'build'], 'Building production PWA');

  if (!skipMigrations) {
    runChecked(
      'bunx',
      ['wrangler', 'd1', 'execute', DB_NAME, '--remote', `--file=${MIGRATION_FILE}`],
      'Ensuring D1 schema migrations are applied'
    );
  }

  runChecked('bunx', ['wrangler', 'deploy'], 'Deploying Royal Crush to Cloudflare Workers');
  console.log('\n🎉 Deploy complete!');
};

if (import.meta.main) {
  try {
    main();
  } catch (err: unknown) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  }
}
