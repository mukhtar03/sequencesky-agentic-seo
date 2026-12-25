// Official Supabase Auth (GoTrue REST) client using ONLY the public anon key.
// NEVER place SUPABASE_SERVICE_ROLE_KEY in frontend code or VITE_* env vars.

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, '') || '';
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || '';
const SESSION_STORAGE_KEY = 'sequencesky.auth.session.v1';

export interface SupabaseUser {
  id: string;
  email: string;
  email_confirmed_at?: string | null;
  confirmed_at?: string | null;
  user_metadata?: {
    full_name?: string;
    workspace_type?: string;
    workspace_name?: string;
    [key: string]: unknown;
  };
}

export interface SupabaseSession {
  access_token: string;
  refresh_token: string;
  expires_at: number; // unix seconds
  token_type: string;
  user: SupabaseUser;
}

export function isSupabaseAuthConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

export function getSupabaseConfigStatus(): { configured: boolean; urlPresent: boolean; anonKeyPresent: boolean } {
  return {
    configured: isSupabaseAuthConfigured(),
    urlPresent: Boolean(SUPABASE_URL),
    anonKeyPresent: Boolean(SUPABASE_ANON_KEY),
  };
}

function authHeaders(accessToken?: string): Record<string, string> {
  const h: Record<string, string> = {
    'Content-Type': 'application/json',
    apikey: SUPABASE_ANON_KEY,
  };
  if (accessToken) h.Authorization = `Bearer ${accessToken}`;
  return h;
}

async function authFetch<T>(path: string, init: RequestInit): Promise<T> {
  if (!isSupabaseAuthConfigured()) {
    throw new Error('Supabase Auth is not configured in this build (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY missing).');
  }
  const resp = await fetch(`${SUPABASE_URL}/auth/v1${path}`, init);
  if (resp.status === 204) return undefined as T;
  const text = await resp.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    json = {};
  }
  if (!resp.ok) {
    const msg =
      String(json.msg || json.error_description || json.message || json.error || `Authentication request failed (HTTP ${resp.status})`);
    throw new Error(msg);
  }
  return json as T;
}

function normalizeSession(raw: {
  access_token: string;
  refresh_token: string;
  expires_in?: number;
  expires_at?: number;
  token_type?: string;
  user: SupabaseUser;
}): SupabaseSession {
  const expiresAt = raw.expires_at ?? Math.floor(Date.now() / 1000) + (raw.expires_in ?? 3600);
  return {
    access_token: raw.access_token,
    refresh_token: raw.refresh_token,
    expires_at: expiresAt,
    token_type: raw.token_type || 'bearer',
    user: raw.user,
  };
}

export function loadStoredSession(): SupabaseSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SupabaseSession;
    if (!parsed?.access_token || !parsed?.user?.id) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveStoredSession(session: SupabaseSession | null): void {
  try {
    if (!session) window.localStorage.removeItem(SESSION_STORAGE_KEY);
    else window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // ignore storage quota errors
  }
}

export async function signUpWithEmail(params: {
  email: string;
  password: string;
  fullName: string;
  workspaceType: 'individual' | 'agency' | 'corporation';
  workspaceName: string;
}): Promise<{ session: SupabaseSession | null; user: SupabaseUser | null; needsVerification: boolean }> {
  const redirectTo = `${window.location.origin}${window.location.pathname}#/signin`;
  const data = await authFetch<Record<string, unknown>>(
    `/signup?redirect_to=${encodeURIComponent(redirectTo)}`,
    {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        email: params.email.trim().toLowerCase(),
        password: params.password,
        data: {
          full_name: params.fullName.trim(),
          workspace_type: params.workspaceType,
          workspace_name: params.workspaceName.trim(),
        },
      }),
    },
  );
  if (typeof data.access_token === 'string' && typeof data.refresh_token === 'string' && data.user) {
    const session = normalizeSession(data as unknown as Parameters<typeof normalizeSession>[0]);
    saveStoredSession(session);
    return { session, user: session.user, needsVerification: false };
  }
  const user = (data.user || data) as SupabaseUser | null;
  return { session: null, user, needsVerification: true };
}

export async function signInWithEmail(email: string, password: string): Promise<SupabaseSession> {
  const data = await authFetch<Parameters<typeof normalizeSession>[0]>(
    '/token?grant_type=password',
    {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
    },
  );
  const session = normalizeSession(data);
  saveStoredSession(session);
  return session;
}

export async function refreshAuthSession(refreshToken: string): Promise<SupabaseSession> {
  const data = await authFetch<Parameters<typeof normalizeSession>[0]>(
    '/token?grant_type=refresh_token',
    {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ refresh_token: refreshToken }),
    },
  );
  const session = normalizeSession(data);
  saveStoredSession(session);
  return session;
}

export async function fetchSupabaseUser(accessToken: string): Promise<SupabaseUser> {
  return authFetch<SupabaseUser>('/user', {
    method: 'GET',
    headers: authHeaders(accessToken),
  });
}

export async function sendPasswordResetEmail(email: string): Promise<void> {
  const redirectTo = `${window.location.origin}${window.location.pathname}#/reset-password`;
  await authFetch('/recover', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ email: email.trim().toLowerCase(), redirect_to: redirectTo }),
  });
}

export async function resendVerificationEmail(email: string): Promise<void> {
  const redirectTo = `${window.location.origin}${window.location.pathname}#/signin`;
  await authFetch('/resend', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ type: 'signup', email: email.trim().toLowerCase(), email_redirect_to: redirectTo }),
  });
}

export async function updatePasswordWithToken(accessToken: string, newPassword: string): Promise<SupabaseUser> {
  return authFetch<SupabaseUser>('/user', {
    method: 'PUT',
    headers: authHeaders(accessToken),
    body: JSON.stringify({ password: newPassword }),
  });
}

export async function signOutFromSupabase(accessToken?: string): Promise<void> {
  try {
    if (accessToken && isSupabaseAuthConfigured()) {
      await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
        method: 'POST',
        headers: authHeaders(accessToken),
      });
    }
  } catch {
    // clear local session regardless of network outcome
  }
  saveStoredSession(null);
}

/**
 * Parse Supabase recovery/magic-link access_token from hash fragments like
 * `#/reset-password#access_token=...&refresh_token=...&type=recovery`
 * or `#access_token=...&type=recovery`
 */
export function extractRecoveryTokenFromUrl(): string | null {
  const raw = window.location.hash || '';
  const match = raw.match(/access_token=([^&]+)/);
  if (match) return decodeURIComponent(match[1]);
  const params = new URLSearchParams(window.location.search);
  return params.get('access_token');
}
