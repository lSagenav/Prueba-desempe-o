import type { ApiErrorBody, AuthResponse } from '../types/api';

export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export class ApiError extends Error {
  constructor(public readonly status: number, public readonly body: ApiErrorBody) {
    const message = Array.isArray(body.message) ? body.message.join(', ') : body.message;
    super(message || `HTTP ${status}`);
  }
}

let accessToken: string | null = null;
let refreshPromise: Promise<AuthResponse> | null = null;
let sessionLostHandler: (() => void) | null = null;
let tokenChangedHandler: ((token: string) => void) | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function onSessionLost(handler: () => void): () => void {
  sessionLostHandler = handler;
  return () => {
    if (sessionLostHandler === handler) sessionLostHandler = null;
  };
}

export function onAccessTokenChanged(handler: (token: string) => void): () => void {
  tokenChangedHandler = handler;
  return () => { if (tokenChangedHandler === handler) tokenChangedHandler = null; };
}

async function parseError(response: Response): Promise<ApiError> {
  const body = await response.json().catch(() => ({})) as ApiErrorBody;
  return new ApiError(response.status, body);
}

export async function refreshSession(): Promise<AuthResponse> {
  if (!refreshPromise) {
    refreshPromise = fetch(`${API_URL}/api/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    }).then(async (response) => {
      if (!response.ok) throw await parseError(response);
      const auth = await response.json() as AuthResponse;
      setAccessToken(auth.accessToken);
      tokenChangedHandler?.(auth.accessToken);
      return auth;
    }).finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

export async function apiFetch<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const headers = new Headers(init.headers);
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');

  const response = await fetch(`${API_URL}/api${path}`, {
    ...init,
    headers,
    credentials: 'include',
  });

  if (response.status === 401 && retry && !path.startsWith('/auth/')) {
    try {
      await refreshSession();
      return apiFetch<T>(path, init, false);
    } catch (error) {
      setAccessToken(null);
      sessionLostHandler?.();
      throw error;
    }
  }
  if (!response.ok) throw await parseError(response);
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
