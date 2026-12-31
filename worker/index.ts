import { mergeSaves } from '../src/engine/sync';
import type { SaveData } from '../src/engine/types';
import {
  createSessionToken,
  generateSaltHex,
  hashPassword,
  verifyPassword,
  verifySessionToken,
} from './crypto';

export interface Env {
  readonly DB: D1Database;
  readonly ASSETS: Fetcher;
  readonly SESSION_SECRET: string;
  readonly INVITE_CODE?: string;
}

const SESSION_COOKIE = 'rc_session';

const json = (data: unknown, status = 200, extraHeaders?: HeadersInit): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      ...(extraHeaders ?? {}),
    },
  });

const readCookie = (request: Request, name: string): string | null => {
  const raw = request.headers.get('Cookie');
  if (!raw) return null;
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) return decodeURIComponent(part.slice(idx + 1).trim());
  }
  return null;
};

const sessionCookieHeader = (token: string, maxAge = 60 * 60 * 24 * 30): string =>
  `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=${maxAge}`;

const isValidSave = (raw: unknown): raw is SaveData => {
  if (typeof raw !== 'object' || raw === null) return false;
  const s = raw as Partial<SaveData>;
  return (
    s.schemaVersion === 1 &&
    typeof s.unlockedLevel === 'number' &&
    typeof s.stars === 'number' &&
    typeof s.coins === 'number' &&
    typeof s.levelBest === 'object' &&
    s.levelBest !== null &&
    typeof s.failStreaks === 'object' &&
    s.failStreaks !== null &&
    Array.isArray(s.castleRestored) &&
    typeof s.endlessLevel === 'number' &&
    typeof s.settings === 'object' &&
    s.settings !== null &&
    typeof s.updatedAt === 'number'
  );
};

const requireSession = async (request: Request, env: Env) => {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token || !env.SESSION_SECRET) return null;
  return verifySessionToken(token, env.SESSION_SECRET);
};

const handleApi = async (request: Request, env: Env, url: URL): Promise<Response> => {
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (path === '/api/auth/me' && method === 'GET') {
    const session = await requireSession(request, env);
    if (!session) return json({ user: null });
    return json({ user: { id: session.sub, username: session.username } });
  }

  if (path === '/api/auth/register' && method === 'POST') {
    const body = (await request.json().catch(() => null)) as {
      username?: string;
      password?: string;
      inviteCode?: string;
    } | null;
    const username = body?.username?.trim().toLowerCase() ?? '';
    const password = body?.password ?? '';

    if (env.INVITE_CODE && body?.inviteCode !== env.INVITE_CODE) {
      return json({ error: 'Invalid invite code' }, 403);
    }
    if (!/^[a-z0-9_-]{3,24}$/.test(username)) {
      return json({ error: 'Username must be 3-24 letters, numbers, - or _' }, 400);
    }
    if (password.length < 4 || password.length > 128) {
      return json({ error: 'Passphrase must be at least 4 characters' }, 400);
    }

    const existing = await env.DB.prepare('SELECT id FROM users WHERE username = ?')
      .bind(username)
      .first<{ id: string }>();
    if (existing) {
      return json({ error: 'Username already taken' }, 409);
    }

    const id = crypto.randomUUID();
    const salt = generateSaltHex();
    const hash = await hashPassword(password, salt);
    await env.DB.prepare(
      'INSERT INTO users (id, username, password_hash, salt, created_at) VALUES (?, ?, ?, ?, ?)'
    )
      .bind(id, username, hash, salt, Date.now())
      .run();

    const token = await createSessionToken(id, username, env.SESSION_SECRET);
    return json({ user: { id, username } }, 201, { 'Set-Cookie': sessionCookieHeader(token) });
  }

  if (path === '/api/auth/login' && method === 'POST') {
    const body = (await request.json().catch(() => null)) as {
      username?: string;
      password?: string;
    } | null;
    const username = body?.username?.trim().toLowerCase() ?? '';
    const password = body?.password ?? '';
    if (!username || !password) {
      return json({ error: 'Username and passphrase required' }, 400);
    }

    const row = await env.DB.prepare(
      'SELECT id, username, password_hash, salt FROM users WHERE username = ?'
    )
      .bind(username)
      .first<{ id: string; username: string; password_hash: string; salt: string }>();
    if (!row || !(await verifyPassword(password, row.salt, row.password_hash))) {
      return json({ error: 'Invalid credentials' }, 401);
    }

    const token = await createSessionToken(row.id, row.username, env.SESSION_SECRET);
    return json(
      { user: { id: row.id, username: row.username } },
      200,
      { 'Set-Cookie': sessionCookieHeader(token) }
    );
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    return json({ ok: true }, 200, { 'Set-Cookie': sessionCookieHeader('', 0) });
  }

  if (path === '/api/save' && method === 'GET') {
    const session = await requireSession(request, env);
    if (!session) return json({ error: 'Unauthorized' }, 401);

    const row = await env.DB.prepare('SELECT save_json FROM saves WHERE user_id = ?')
      .bind(session.sub)
      .first<{ save_json: string }>();
    if (!row) return json({ save: null });

    try {
      return json({ save: JSON.parse(row.save_json) });
    } catch {
      return json({ save: null });
    }
  }

  if (path === '/api/save' && method === 'PUT') {
    const session = await requireSession(request, env);
    if (!session) return json({ error: 'Unauthorized' }, 401);

    const body = (await request.json().catch(() => null)) as { save?: unknown } | null;
    if (!isValidSave(body?.save)) {
      return json({ error: 'Invalid save payload' }, 400);
    }

    const existing = await env.DB.prepare('SELECT save_json FROM saves WHERE user_id = ?')
      .bind(session.sub)
      .first<{ save_json: string }>();

    let merged: SaveData = body.save;
    if (existing) {
      try {
        const parsed = JSON.parse(existing.save_json) as unknown;
        if (isValidSave(parsed)) {
          merged = mergeSaves(body.save, parsed);
        }
      } catch {
        merged = body.save;
      }
    }

    await env.DB.prepare(
      `INSERT INTO saves (user_id, schema_version, save_json, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         schema_version = excluded.schema_version,
         save_json = excluded.save_json,
         updated_at = excluded.updated_at`
    )
      .bind(session.sub, merged.schemaVersion, JSON.stringify(merged), merged.updatedAt)
      .run();

    return json({ save: merged });
  }

  return json({ error: 'Not found' }, 404);
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      return handleApi(request, env, url);
    }
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
