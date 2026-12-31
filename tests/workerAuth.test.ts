import { describe, expect, it } from 'vitest';
import { buildCreateUserSql } from '../scripts/create-user';
import { extractDatabaseId, patchWranglerDatabaseId } from '../scripts/deploy-init';
import {
  createSessionToken,
  generateSaltHex,
  hashPassword,
  verifyPassword,
  verifySessionToken,
} from '../worker/crypto';

describe('Cloudflare Worker auth crypto', () => {
  it('hashes and verifies passwords with random salt', async () => {
    const salt = generateSaltHex();
    const hash = await hashPassword('royal-secret-123', salt);
    expect(await verifyPassword('royal-secret-123', salt, hash)).toBe(true);
    expect(await verifyPassword('wrong-password', salt, hash)).toBe(false);
  });

  it('signs, verifies, and expires HMAC session tokens', async () => {
    const secret = 'test-session-secret-xyz';
    const token = await createSessionToken('user-1', 'dina', secret, 1_000);
    const ok = await verifySessionToken(token, secret, 1_500);
    expect(ok).toEqual({ sub: 'user-1', username: 'dina', exp: 1_000 + 60 * 60 * 24 * 30 });

    // Tampered token rejected
    expect(await verifySessionToken(`${token}a`, secret, 1_500)).toBeNull();
    // Expired token rejected
    expect(await verifySessionToken(token, secret, 1_000 + 60 * 60 * 24 * 31)).toBeNull();
    // Wrong secret rejected
    expect(await verifySessionToken(token, 'other-secret', 1_500)).toBeNull();
  });

  it('builds verifiable SQL for CLI-only user creation and rejects invalid input', async () => {
    const built = await buildCreateUserSql('Dina_Royal', 'my-trip-pass', 'id-1', 12345);
    expect(built.username).toBe('dina_royal');
    expect(built.sql).toContain("INSERT INTO users (id, username, password_hash, salt, created_at)");
    expect(built.sql).not.toContain('my-trip-pass');
    expect(await verifyPassword('my-trip-pass', built.salt, built.passwordHash)).toBe(true);

    await expect(buildCreateUserSql('a', 'validpass')).rejects.toThrow(/Username/);
    await expect(buildCreateUserSql('dina', '123')).rejects.toThrow(/Passphrase/);
  });

  it('extracts D1 database_id and patches wrangler.jsonc safely', () => {
    const sampleOutput = 'Created database royal-crush-db\n  "database_id": "12345678-1234-1234-1234-123456789abc"\n';
    const id = extractDatabaseId(sampleOutput);
    expect(id).toBe('12345678-1234-1234-1234-123456789abc');
    expect(extractDatabaseId('no uuid here')).toBeNull();

    const raw = '{\n  "database_id": "REPLACE_WITH_YOUR_D1_DATABASE_ID"\n  // keep comment\n}';
    const patched = patchWranglerDatabaseId(raw, id!);
    expect(patched).toContain('"database_id": "12345678-1234-1234-1234-123456789abc"');
    expect(patched).toContain('// keep comment');
  });
});
