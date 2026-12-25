import type { AuthUser, PermissionSet, WorkerEnv, WorkspaceRole } from './types';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64u: string): Uint8Array {
  const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 ? '='.repeat(4 - (b64.length % 4)) : '';
  const bin = atob(b64 + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function randomId(prefix: string): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return `${prefix}_${bytesToHex(bytes)}`;
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(input));
  return bytesToHex(new Uint8Array(digest));
}

export async function hashApprovalPayload(payload: Record<string, unknown>): Promise<string> {
  const canonical = JSON.stringify(
    Object.keys(payload)
      .sort()
      .reduce<Record<string, unknown>>((acc, k) => {
        acc[k] = payload[k] ?? '';
        return acc;
      }, {}),
  );
  return sha256Hex(canonical);
}

// --- AES-256-GCM Secret Vault ---
async function deriveAesKey(masterKey: string): Promise<CryptoKey> {
  if (!masterKey || masterKey.length < 16) throw new Error('ENCRYPTION_KEY must be at least 16 characters.');
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(masterKey));
  return crypto.subtle.importKey('raw', digest, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function encryptSecret(plaintext: string, masterKey: string): Promise<string> {
  const key = await deriveAesKey(masterKey);
  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(plaintext));
  return `${bytesToBase64Url(iv)}.${bytesToBase64Url(new Uint8Array(ct))}`;
}

export async function decryptSecret(payload: string, masterKey: string): Promise<string> {
  const [ivB64, ctB64] = payload.split('.');
  if (!ivB64 || !ctB64) throw new Error('Invalid encrypted payload.');
  const key = await deriveAesKey(masterKey);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: base64UrlToBytes(ivB64) }, key, base64UrlToBytes(ctB64));
  return decoder.decode(pt);
}

export function redactSecret(raw: string): string {
  if (!raw || raw.length <= 6) return '******';
  return `${raw.slice(0, 3)}••••${raw.slice(-2)}`;
}

// --- Webhook HMAC ---
export async function verifyWebhookHmac(rawBody: string, header: string | null, secret: string): Promise<boolean> {
  if (!header || !secret) return false;
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(rawBody));
  return timingSafeEqualStr(header.replace(/^sha256=/, '').trim(), bytesToHex(new Uint8Array(sig)));
}

// --- SSRF Protection ---
function isPrivateIpv4(host: string): boolean {
  const m = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a >= 224) return true;
  return false;
}

export function validateSafePublicUrl(rawUrl: string): { ok: true; url: URL } | { ok: false; reason: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, reason: 'Invalid URL format.' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, reason: `Blocked protocol "${parsed.protocol}". Only http/https allowed.` };
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    return { ok: false, reason: `Blocked internal hostname "${host}".` };
  }
  if (host === '::1' || host === '::' || host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80:')) {
    return { ok: false, reason: `Blocked private IPv6 address "${host}".` };
  }
  if (isPrivateIpv4(host)) return { ok: false, reason: `Blocked private IPv4 address "${host}".` };
  return { ok: true, url: parsed };
}

// --- Supabase Auth JWT verification (official GoTrue /auth/v1/user) ---
export async function verifySupabaseAuthToken(
  token: string | null,
  env: WorkerEnv,
  fetchImpl: typeof fetch = fetch,
): Promise<AuthUser | null> {
  if (!token || !env.SUPABASE_URL) return null;
  const apikey = env.SUPABASE_ANON_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
  if (!apikey) return null;
  try {
    const resp = await fetchImpl(`${env.SUPABASE_URL.replace(/\/$/, '')}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey,
        Authorization: `Bearer ${token}`,
      },
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      id?: string;
      email?: string;
      email_confirmed_at?: string | null;
      user_metadata?: { full_name?: string };
    };
    if (!data.id || !data.email) return null;
    return {
      id: data.id,
      email: data.email.toLowerCase(),
      fullName: data.user_metadata?.full_name || data.email.split('@')[0],
      emailVerified: Boolean(data.email_confirmed_at),
    };
  } catch {
    return null;
  }
}

// --- 7-Role RBAC Permissions Matrix ---
export function getPermissionsForRole(role: WorkspaceRole): PermissionSet {
  switch (role) {
    case 'owner':
      return {
        manageWorkspace: true, manageBilling: true, manageMembers: true, manageClients: true,
        manageBrandsTeams: true, manageIntegrations: true, runAgents: true, createRecords: true,
        approveInternal: true, approveClient: true, viewPrivateAgencyData: true, viewReports: true,
      };
    case 'admin':
      return {
        manageWorkspace: true, manageBilling: false, manageMembers: true, manageClients: true,
        manageBrandsTeams: true, manageIntegrations: true, runAgents: true, createRecords: true,
        approveInternal: true, approveClient: true, viewPrivateAgencyData: true, viewReports: true,
      };
    case 'manager':
      return {
        manageWorkspace: false, manageBilling: false, manageMembers: false, manageClients: true,
        manageBrandsTeams: true, manageIntegrations: false, runAgents: true, createRecords: true,
        approveInternal: true, approveClient: false, viewPrivateAgencyData: true, viewReports: true,
      };
    case 'member':
      return {
        manageWorkspace: false, manageBilling: false, manageMembers: false, manageClients: false,
        manageBrandsTeams: false, manageIntegrations: false, runAgents: true, createRecords: true,
        approveInternal: false, approveClient: false, viewPrivateAgencyData: true, viewReports: true,
      };
    case 'billing_manager':
      return {
        manageWorkspace: false, manageBilling: true, manageMembers: false, manageClients: false,
        manageBrandsTeams: false, manageIntegrations: false, runAgents: false, createRecords: false,
        approveInternal: false, approveClient: false, viewPrivateAgencyData: false, viewReports: true,
      };
    case 'client_approver':
      return {
        manageWorkspace: false, manageBilling: false, manageMembers: false, manageClients: false,
        manageBrandsTeams: false, manageIntegrations: false, runAgents: false, createRecords: false,
        approveInternal: false, approveClient: true, viewPrivateAgencyData: false, viewReports: true,
      };
    case 'client_viewer':
    default:
      return {
        manageWorkspace: false, manageBilling: false, manageMembers: false, manageClients: false,
        manageBrandsTeams: false, manageIntegrations: false, runAgents: false, createRecords: false,
        approveInternal: false, approveClient: false, viewPrivateAgencyData: false, viewReports: true,
      };
  }
}

export function isClientPortalRole(role: WorkspaceRole): boolean {
  return role === 'client_viewer' || role === 'client_approver';
}

export function redactGuestPostForRole(row: Record<string, unknown>, role: WorkspaceRole): Record<string, unknown> {
  if (!isClientPortalRole(role)) return row;
  const { wholesale_price: _wp, private_agency_notes: _pn, ...safe } = row;
  return safe;
}

export function redactClientForRole(row: Record<string, unknown>, role: WorkspaceRole): Record<string, unknown> {
  if (!isClientPortalRole(role)) return row;
  const { private_agency_notes: _pn, ...safe } = row;
  return safe;
}

export function resolveCors(reqOrigin: string | null, allowedRaw?: string): string {
  const list = (allowedRaw || 'https://mukhtar03.github.io,https://sequencesky.com')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (reqOrigin && (list.includes(reqOrigin) || reqOrigin.endsWith('.pages.dev') || reqOrigin.startsWith('http://127.0.0.1:') || reqOrigin.startsWith('http://localhost:'))) {
    return reqOrigin;
  }
  return list[0] || 'https://mukhtar03.github.io';
}

export function jsonResp(status: number, body: unknown, origin: string): Response {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Workspace-Id, X-CSRF-Token, Idempotency-Key',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    Vary: 'Origin',
    'X-Content-Type-Options': 'nosniff',
  };
  if (status === 204) return new Response(null, { status: 204, headers });
  headers['Content-Type'] = 'application/json; charset=utf-8';
  return new Response(JSON.stringify(body), { status, headers });
}
