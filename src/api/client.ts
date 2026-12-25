import { ApiError } from './errors';

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || '';

let sessionToken: string | null = null;
let csrfToken: string | null = null;
let activeWorkspaceId: string | null = null;
let unauthorizedHandler: ((reason?: string) => void) | null = null;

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

export function setActiveWorkspaceId(workspaceId: string | null): void {
  activeWorkspaceId = workspaceId;
}

export function getActiveWorkspaceId(): string | null {
  return activeWorkspaceId;
}

export function setUnauthorizedHandler(fn: ((reason?: string) => void) | null): void {
  unauthorizedHandler = fn;
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    idempotencyKey?: string;
    workspaceId?: string | null;
    signal?: AbortSignal;
    skipAuthRedirect?: boolean;
  } = {},
): Promise<T> {
  if (!API_BASE) {
    throw new ApiError(
      'Backend API is not configured (VITE_API_BASE_URL empty). Running in local browser-first mode.',
      503,
      'NO_BACKEND',
    );
  }
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`;
  if (csrfToken) headers['X-CSRF-Token'] = csrfToken;
  const ws = options.workspaceId !== undefined ? options.workspaceId : activeWorkspaceId;
  if (ws) headers['X-Workspace-Id'] = ws;
  if (options.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey;

  const resp = await fetch(`${API_BASE}${path.startsWith('/') ? path : `/${path}`}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    credentials: 'omit',
    signal: options.signal,
  });

  if (resp.status === 204) return undefined as T;

  if (!resp.ok) {
    let payload: { error?: string; code?: string } = {};
    try {
      payload = (await resp.json()) as { error?: string; code?: string };
    } catch {
      // ignore non-JSON error body
    }
    if (resp.status === 401 && !options.skipAuthRedirect && unauthorizedHandler) {
      unauthorizedHandler(payload.error || 'Your session has expired. Please sign in again.');
    }
    throw new ApiError(
      payload.error || `Request failed with HTTP ${resp.status}`,
      resp.status,
      payload.code || 'HTTP_ERROR',
    );
  }
  return (await resp.json()) as T;
}

export async function checkBackendHealth(): Promise<{ ok: boolean; status: string; mode: string; database?: string; auth?: string }> {
  if (!API_BASE) return { ok: false, status: 'NOT_CONFIGURED', mode: 'browser-first' };
  try {
    const data = await apiRequest<{ status: string; database?: string; auth?: string }>('/api/health', {
      skipAuthRedirect: true,
    });
    return { ok: data.status === 'ok', status: data.status, mode: 'connected', database: data.database, auth: data.auth };
  } catch (err) {
    return { ok: false, status: err instanceof Error ? err.message : 'UNREACHABLE', mode: 'degraded' };
  }
}
