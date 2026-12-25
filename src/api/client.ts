import { ApiError } from './errors';

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || '';

let sessionToken: string | null = null;
let csrfToken: string | null = null;

export function isBackendConfigured(): boolean {
  return Boolean(API_BASE);
}

export function getBackendBaseUrl(): string {
  return API_BASE;
}

export function setAuthTokens(session: string | null, csrf: string | null): void {
  sessionToken = session;
  csrfToken = csrf;
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    idempotencyKey?: string;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  if (!API_BASE) {
    throw new ApiError('Backend API is not configured (VITE_API_BASE_URL empty). Running in local browser-first mode.', 503, 'NO_BACKEND');
  }
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`;
  if (csrfToken) headers['X-CSRF-Token'] = csrfToken;
  if (options.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey;

  const resp = await fetch(`${API_BASE}${path.startsWith('/') ? path : `/${path}`}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    credentials: 'include',
    signal: options.signal,
  });

  if (!resp.ok) {
    let payload: { error?: string; code?: string } = {};
    try {
      payload = (await resp.json()) as { error?: string; code?: string };
    } catch {
      // ignore non-JSON error body
    }
    throw new ApiError(payload.error || `Request failed with HTTP ${resp.status}`, resp.status, payload.code || 'HTTP_ERROR');
  }
  return (await resp.json()) as T;
}

export async function checkBackendHealth(): Promise<{ ok: boolean; status: string; mode: string }> {
  if (!API_BASE) return { ok: false, status: 'NOT_CONFIGURED', mode: 'browser-first' };
  try {
    const data = await apiRequest<{ status: string; service?: string }>('/api/health');
    return { ok: data.status === 'ok', status: data.status, mode: 'connected' };
  } catch (err) {
    return { ok: false, status: err instanceof Error ? err.message : 'UNREACHABLE', mode: 'degraded' };
  }
}
