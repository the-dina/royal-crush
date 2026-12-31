import { mergeSaves } from '../engine/sync';
import type { SaveData } from '../engine/types';
import { isValidSaveData } from './persistence';

export interface CloudUser {
  readonly id: string;
  readonly username: string;
}

export interface ApiResult<T> {
  readonly ok: boolean;
  readonly data?: T;
  readonly error?: string;
}

const requestJson = async <T>(
  url: string,
  init?: RequestInit
): Promise<ApiResult<T>> => {
  try {
    const res = await fetch(url, {
      ...init,
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });
    const body = (await res.json().catch(() => ({}))) as { error?: string } & T;
    if (!res.ok) {
      return { ok: false, error: body.error ?? `Request failed (${res.status})` };
    }
    return { ok: true, data: body };
  } catch {
    return { ok: false, error: 'Offline or server unavailable' };
  }
};

export const fetchSessionUser = (): Promise<ApiResult<{ user: CloudUser | null }>> =>
  requestJson<{ user: CloudUser | null }>('/api/auth/me');

export const registerCloud = (
  username: string,
  password: string,
  inviteCode?: string
): Promise<ApiResult<{ user: CloudUser }>> =>
  requestJson<{ user: CloudUser }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ username, password, inviteCode }),
  });

export const loginCloud = (
  username: string,
  password: string
): Promise<ApiResult<{ user: CloudUser }>> =>
  requestJson<{ user: CloudUser }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });

export const logoutCloud = (): Promise<ApiResult<{ ok: boolean }>> =>
  requestJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });

export const syncWithCloud = async (local: SaveData): Promise<ApiResult<{ save: SaveData }>> => {
  const push = await requestJson<{ save?: unknown }>('/api/save', {
    method: 'PUT',
    body: JSON.stringify({ save: local }),
  });
  if (!push.ok) {
    return { ok: false, error: push.error };
  }
  const remote = push.data?.save;
  if (isValidSaveData(remote)) {
    return { ok: true, data: { save: mergeSaves(local, remote) } };
  }
  return { ok: true, data: { save: local } };
};
