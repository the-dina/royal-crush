import { describe, expect, it } from 'vitest';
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
});
