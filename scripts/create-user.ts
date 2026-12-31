import { spawnSync } from 'node:child_process';
import { generateSaltHex, hashPassword } from '../worker/crypto';

const USERNAME_RE = /^[a-z0-9_-]{3,24}$/;

const escapeSqlString = (value: string): string => value.replace(/'/g, "''");

export interface BuiltUserSql {
  readonly id: string;
  readonly username: string;
  readonly salt: string;
  readonly passwordHash: string;
  readonly sql: string;
}

/**
 * Pure-ish helper (uses Web Crypto randomness if id not supplied) that validates
 * credentials, hashes with PBKDF2-SHA256, and returns a safely escaped SQL INSERT.
 */
export const buildCreateUserSql = async (
  rawUsername: string,
  password: string,
  id: string = crypto.randomUUID(),
  nowTs: number = Date.now()
): Promise<BuiltUserSql> => {
  const username = rawUsername.trim().toLowerCase();
  if (!USERNAME_RE.test(username)) {
    throw new Error('Username must be 3-24 characters (a-z, 0-9, -, _).');
  }
  if (password.length < 4 || password.length > 128) {
    throw new Error('Passphrase must be between 4 and 128 characters.');
  }

  const salt = generateSaltHex();
  const passwordHash = await hashPassword(password, salt);

  const sql = `INSERT INTO users (id, username, password_hash, salt, created_at) VALUES ('${escapeSqlString(id)}', '${escapeSqlString(username)}', '${escapeSqlString(passwordHash)}', '${escapeSqlString(salt)}', ${Math.floor(nowTs)});`;

  return { id, username, salt, passwordHash, sql };
};

const usage = (): void => {
  console.log('Usage: bun run create-user -- <username> <passphrase> [--remote] [--sql-only] [--db <name>]');
};

const runCli = async (): Promise<void> => {
  const args = process.argv.slice(2);
  let remote = false;
  let sqlOnly = false;
  let dbName = 'royal-crush-db';
  const positional: string[] = [];

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i]!;
    if (arg === '--remote') {
      remote = true;
    } else if (arg === '--local') {
      remote = false;
    } else if (arg === '--sql-only') {
      sqlOnly = true;
    } else if (arg === '--db') {
      const next = args[i + 1];
      if (!next) throw new Error('--db requires a database name.');
      dbName = next;
      i += 1;
    } else if (arg === '-h' || arg === '--help') {
      usage();
      return;
    } else {
      positional.push(arg);
    }
  }

  const username = positional[0];
  const password = positional[1];
  if (!username || !password) {
    usage();
    process.exitCode = 1;
    return;
  }

  const built = await buildCreateUserSql(username, password);
  if (sqlOnly) {
    console.log(built.sql);
    return;
  }

  const targetFlag = remote ? '--remote' : '--local';
  const result = spawnSync(
    'bunx',
    ['wrangler', 'd1', 'execute', dbName, targetFlag, '--command', built.sql],
    { stdio: 'inherit' }
  );
  if (result.status !== 0) {
    process.exitCode = result.status ?? 1;
    return;
  }
  console.log(`Created user "${built.username}" in ${dbName} (${remote ? 'remote' : 'local'} D1).`);
};

if (import.meta.main) {
  void runCli().catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  });
}
