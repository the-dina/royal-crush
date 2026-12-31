const PBKDF2_ITERATIONS = 100_000;
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

const toHex = (bytes: Uint8Array): string =>
  Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

const fromHex = (hex: string): Uint8Array<ArrayBuffer> => {
  const clean = hex.length % 2 === 0 ? hex : `0${hex}`;
  const out = new Uint8Array(new ArrayBuffer(clean.length / 2));
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
};

const toBase64Url = (input: string | Uint8Array): string => {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
};

const fromBase64Url = (input: string): Uint8Array => {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
};

const timingSafeEqual = (a: string, b: string): boolean => {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
};

const getSubtle = (): SubtleCrypto => crypto.subtle;

export const generateSaltHex = (): string => {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  return toHex(salt);
};

export const hashPassword = async (password: string, saltHex: string): Promise<string> => {
  const subtle = getSubtle();
  const baseKey = await subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: fromHex(saltHex),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    256
  );
  return toHex(new Uint8Array(derived));
};

export const verifyPassword = async (
  password: string,
  saltHex: string,
  expectedHashHex: string
): Promise<boolean> => {
  const computed = await hashPassword(password, saltHex);
  return timingSafeEqual(computed, expectedHashHex);
};

export interface SessionPayload {
  readonly sub: string;
  readonly username: string;
  readonly exp: number;
}

const signHmac = async (data: string, secret: string): Promise<string> => {
  const subtle = getSubtle();
  const key = await subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await subtle.sign('HMAC', key, new TextEncoder().encode(data));
  return toBase64Url(new Uint8Array(sig));
};

export const createSessionToken = async (
  userId: string,
  username: string,
  secret: string,
  nowEpochSeconds = Math.floor(Date.now() / 1000)
): Promise<string> => {
  const payload: SessionPayload = {
    sub: userId,
    username,
    exp: nowEpochSeconds + SESSION_TTL_SECONDS,
  };
  const body = toBase64Url(JSON.stringify(payload));
  const sig = await signHmac(body, secret);
  return `${body}.${sig}`;
};

export const verifySessionToken = async (
  token: string,
  secret: string,
  nowEpochSeconds = Math.floor(Date.now() / 1000)
): Promise<SessionPayload | null> => {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  const expected = await signHmac(body, secret);
  if (!timingSafeEqual(sig, expected)) return null;
  try {
    const parsed = JSON.parse(new TextDecoder().decode(fromBase64Url(body))) as SessionPayload;
    if (!parsed.sub || !parsed.username || typeof parsed.exp !== 'number') return null;
    if (parsed.exp <= nowEpochSeconds) return null;
    return parsed;
  } catch {
    return null;
  }
};
