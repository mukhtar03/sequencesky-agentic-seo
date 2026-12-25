export interface WorkerEnv {
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  SESSION_SECRET?: string;
  ENCRYPTION_KEY?: string;
  WEBHOOK_SECRET?: string;
  ALLOWED_ORIGINS?: string;
}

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

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function randomId(prefix: string): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return `${prefix}_${bytesToHex(bytes)}`;
}

// --- Web Crypto Password Hashing (PBKDF2-SHA256) ---
export async function hashPassword(password: string): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const keyMat = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100_000, hash: 'SHA-256' },
    keyMat,
    256,
  );
  return `${bytesToHex(salt)}:${bytesToHex(new Uint8Array(bits))}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [saltHex, hashHex] = stored.split(':');
  if (!saltHex || !hashHex || saltHex.length % 2 !== 0) return false;
  const salt = new Uint8Array(saltHex.length / 2);
  for (let i = 0; i < salt.length; i++) salt[i] = parseInt(saltHex.slice(i * 2, i * 2 + 2), 16);
  const keyMat = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100_000, hash: 'SHA-256' },
    keyMat,
    256,
  );
  return timingSafeEqualStr(bytesToHex(new Uint8Array(bits)), hashHex);
}

// --- Web Crypto AES-256-GCM Secret Vault ---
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
  const pt = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64UrlToBytes(ivB64) },
    key,
    base64UrlToBytes(ctB64),
  );
  return decoder.decode(pt);
}

export function redactSecret(raw: string): string {
  if (!raw || raw.length <= 6) return '******';
  return `${raw.slice(0, 3)}••••${raw.slice(-2)}`;
}

// --- HMAC-SHA256 Session & Webhook Signatures ---
async function hmacSign(data: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(data));
  return bytesToBase64Url(new Uint8Array(sig));
}

async function hmacHex(data: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(data));
  return bytesToHex(new Uint8Array(sig));
}

export interface SessionClaims {
  userId: string;
  workspaceId: string;
  role: 'owner' | 'admin' | 'editor' | 'viewer';
  exp: number;
}

export async function signSession(claims: Omit<SessionClaims, 'exp'>, secret: string, ttlSec = 86400): Promise<string> {
  const payload: SessionClaims = { ...claims, exp: Math.floor(Date.now() / 1000) + ttlSec };
  const b64 = bytesToBase64Url(encoder.encode(JSON.stringify(payload)));
  const sig = await hmacSign(b64, secret);
  return `${b64}.${sig}`;
}

export async function verifySession(token: string | null, secret: string): Promise<SessionClaims | null> {
  if (!token) return null;
  const [b64, sig] = token.split('.');
  if (!b64 || !sig) return null;
  const expected = await hmacSign(b64, secret);
  if (!timingSafeEqualStr(sig, expected)) return null;
  try {
    const claims = JSON.parse(decoder.decode(base64UrlToBytes(b64))) as SessionClaims;
    if (!claims.exp || claims.exp < Math.floor(Date.now() / 1000)) return null;
    return claims;
  } catch {
    return null;
  }
}

export async function verifyWebhookHmac(rawBody: string, header: string | null, secret: string): Promise<boolean> {
  if (!header || !secret) return false;
  const expected = await hmacHex(rawBody, secret);
  const clean = header.replace(/^sha256=/, '').trim();
  return timingSafeEqualStr(clean, expected);
}

// --- SSRF Protection (Pure JS, Edge-safe) ---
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
  if (isPrivateIpv4(host)) {
    return { ok: false, reason: `Blocked private IPv4 address "${host}".` };
  }
  return { ok: true, url: parsed };
}

// --- Supabase PostgREST Client (zero TCP driver needed!) ---
async function sbFetch<T>(
  env: WorkerEnv,
  path: string,
  options: { method?: string; body?: unknown; prefer?: string } = {},
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: boolean; status: number; data: T }> {
  const base = env.SUPABASE_URL!.replace(/\/$/, '');
  const headers: Record<string, string> = {
    apikey: env.SUPABASE_SERVICE_ROLE_KEY!,
    Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY!}`,
    'Content-Type': 'application/json',
  };
  if (options.prefer) headers.Prefer = options.prefer;
  const resp = await fetchImpl(`${base}/rest/v1/${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await resp.text();
  let data: unknown = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { ok: resp.ok, status: resp.status, data: data as T };
}

function resolveCors(reqOrigin: string | null, allowedRaw?: string): string {
  const list = (allowedRaw || 'https://mukhtar03.github.io,https://sequencesky.com')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (reqOrigin && (list.includes(reqOrigin) || reqOrigin.endsWith('.pages.dev'))) {
    return reqOrigin;
  }
  return list[0] || 'https://mukhtar03.github.io';
}

function jsonResp(status: number, body: unknown, origin: string): Response {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-CSRF-Token, Idempotency-Key',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    Vary: 'Origin',
    'X-Content-Type-Options': 'nosniff',
  };
  if (status === 204) {
    return new Response(null, { status: 204, headers });
  }
  headers['Content-Type'] = 'application/json; charset=utf-8';
  return new Response(JSON.stringify(body), { status, headers });
}

async function callModelProvider(
  provider: string,
  model: string,
  apiKey: string,
  prompt: string,
  fetchImpl: typeof fetch,
) {
  const sys = 'You are a concise, evidence-first SEO planner. Never fabricate metrics.';
  if (provider === 'openai' || provider === 'xai' || provider === 'openrouter') {
    const endpoint =
      provider === 'openai'
        ? 'https://api.openai.com/v1/chat/completions'
        : provider === 'xai'
          ? 'https://api.x.ai/v1/chat/completions'
          : 'https://openrouter.ai/api/v1/chat/completions';
    const resp = await fetchImpl(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages: [{ role: 'system', content: sys }, { role: 'user', content: prompt }] }),
    });
    if (!resp.ok) return { ok: false, provider, model, text: '', error: `HTTP ${resp.status}` };
    const json = (await resp.json()) as { choices?: Array<{ message?: { content?: string } }> };
    return { ok: true, provider, model, text: json.choices?.[0]?.message?.content ?? '' };
  }
  if (provider === 'anthropic') {
    const resp = await fetchImpl('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, max_tokens: 1024, system: sys, messages: [{ role: 'user', content: prompt }] }),
    });
    if (!resp.ok) return { ok: false, provider, model, text: '', error: `HTTP ${resp.status}` };
    const json = (await resp.json()) as { content?: Array<{ text?: string }> };
    return { ok: true, provider, model, text: json.content?.[0]?.text ?? '' };
  }
  if (provider === 'gemini') {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const resp = await fetchImpl(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: `${sys}\n\n${prompt}` }] }] }),
    });
    if (!resp.ok) return { ok: false, provider, model, text: '', error: `HTTP ${resp.status}` };
    const json = (await resp.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    return { ok: true, provider, model, text: json.candidates?.[0]?.content?.parts?.[0]?.text ?? '' };
  }
  return { ok: false, provider, model, text: '', error: 'Unsupported provider' };
}

export async function handleWorkerRequest(
  request: Request,
  env: WorkerEnv,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  const url = new URL(request.url);
  const origin = resolveCors(request.headers.get('Origin'), env.ALLOWED_ORIGINS);

  if (request.method === 'OPTIONS') return jsonResp(204, {}, origin);

  const supabaseReady = Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);
  const secretsReady = Boolean(env.SESSION_SECRET && env.ENCRYPTION_KEY);

  // Truthful public health endpoint
  if (request.method === 'GET' && url.pathname === '/api/health') {
    let dbOk = false;
    if (supabaseReady) {
      try {
        const ping = await sbFetch(env, 'workspaces?select=id&limit=1', {}, fetchImpl);
        dbOk = ping.ok;
      } catch {
        dbOk = false;
      }
    }
    return jsonResp(
      supabaseReady && dbOk ? 200 : 200,
      {
        status: supabaseReady && dbOk && secretsReady ? 'ok' : 'needs_configuration',
        service: 'sequencesky-cloudflare-worker',
        runtime: 'cloudflare-workers',
        database: supabaseReady && dbOk ? 'supabase-postgres' : 'not-connected',
        persistent: supabaseReady && dbOk,
        secretsConfigured: secretsReady,
        timestamp: new Date().toISOString(),
      },
      origin,
    );
  }

  // Webhook HMAC signature verification
  if (request.method === 'POST' && url.pathname === '/api/webhooks/verify') {
    if (!env.WEBHOOK_SECRET) return jsonResp(503, { error: 'WEBHOOK_SECRET not configured.' }, origin);
    const raw = await request.text();
    const ok = await verifyWebhookHmac(raw, request.headers.get('X-SequenceSky-Signature'), env.WEBHOOK_SECRET);
    return ok ? jsonResp(200, { ok: true, verified: true }, origin) : jsonResp(401, { error: 'Invalid webhook signature' }, origin);
  }

  if (!supabaseReady || !secretsReady) {
    return jsonResp(
      503,
      {
        error: 'Worker missing required secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SESSION_SECRET, ENCRYPTION_KEY.',
        status: 'NEEDS_CONNECTION',
      },
      origin,
    );
  }

  const readBody = async () => (await request.json()) as Record<string, unknown>;

  try {
    // Auth: Register
    if (request.method === 'POST' && url.pathname === '/api/auth/register') {
      const body = await readBody();
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      if (!email.includes('@') || password.length < 8) {
        return jsonResp(400, { error: 'Valid email and password (min 8 chars) required.' }, origin);
      }
      const existing = await sbFetch<Array<{ id: string }>>(env, `users?email=eq.${encodeURIComponent(email)}&select=id`, {}, fetchImpl);
      if (existing.ok && existing.data.length > 0) {
        return jsonResp(409, { error: 'Account already exists for this email.' }, origin);
      }
      const workspaceId = randomId('ws');
      const userId = randomId('usr');
      const wsRes = await sbFetch(env, 'workspaces', { method: 'POST', body: { id: workspaceId, name: `${email.split('@')[0]}'s Workspace` }, prefer: 'return=minimal' }, fetchImpl);
      if (!wsRes.ok) return jsonResp(502, { error: 'Failed to create workspace in Supabase.' }, origin);

      const passwordHash = await hashPassword(password);
      const usrRes = await sbFetch(env, 'users', {
        method: 'POST',
        body: { id: userId, email, password_hash: passwordHash, workspace_id: workspaceId, role: 'owner' },
        prefer: 'return=minimal',
      }, fetchImpl);
      if (!usrRes.ok) return jsonResp(502, { error: 'Failed to create user in Supabase.' }, origin);

      const token = await signSession({ userId, workspaceId, role: 'owner' }, env.SESSION_SECRET!);
      return jsonResp(201, { token, user: { id: userId, email, workspaceId, role: 'owner' } }, origin);
    }

    // Auth: Login
    if (request.method === 'POST' && url.pathname === '/api/auth/login') {
      const body = await readBody();
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const res = await sbFetch<Array<{ id: string; email: string; password_hash: string; workspace_id: string; role: 'owner' | 'admin' | 'editor' | 'viewer' }>>(
        env,
        `users?email=eq.${encodeURIComponent(email)}&select=id,email,password_hash,workspace_id,role&limit=1`,
        {},
        fetchImpl,
      );
      const user = res.ok ? res.data[0] : undefined;
      if (!user || !(await verifyPassword(password, user.password_hash))) {
        return jsonResp(401, { error: 'Invalid email or password.' }, origin);
      }
      const token = await signSession({ userId: user.id, workspaceId: user.workspace_id, role: user.role }, env.SESSION_SECRET!);
      return jsonResp(200, { token, user: { id: user.id, email: user.email, workspaceId: user.workspace_id, role: user.role } }, origin);
    }

    // Authenticate all protected routes
    const authHeader = request.headers.get('Authorization') || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
    const claims = await verifySession(bearer, env.SESSION_SECRET!);
    if (!claims) return jsonResp(401, { error: 'Authentication required.' }, origin);

    const wsEq = `workspace_id=eq.${encodeURIComponent(claims.workspaceId)}`;

    // Projects (strictly tenant-filtered)
    if (url.pathname === '/api/projects' && request.method === 'GET') {
      const r = await sbFetch<unknown[]>(env, `projects?${wsEq}&order=created_at.desc`, {}, fetchImpl);
      return jsonResp(r.ok ? 200 : 502, { projects: r.ok ? r.data : [] }, origin);
    }
    if (url.pathname === '/api/projects' && request.method === 'POST') {
      const body = await readBody();
      const safe = validateSafePublicUrl(String(body.url || ''));
      if (!safe.ok) return jsonResp(400, { error: safe.reason, code: 'SSRF_BLOCKED' }, origin);
      const row = {
        id: randomId('prj'),
        workspace_id: claims.workspaceId,
        name: String(body.name || safe.url.origin),
        url: safe.url.toString(),
        niche: String(body.niche || ''),
      };
      const r = await sbFetch<unknown[]>(env, 'projects', { method: 'POST', body: row, prefer: 'return=representation' }, fetchImpl);
      return jsonResp(r.ok ? 201 : 502, { project: Array.isArray(r.data) ? r.data[0] : row }, origin);
    }

    // Campaigns
    if (url.pathname === '/api/campaigns' && request.method === 'GET') {
      const r = await sbFetch<unknown[]>(env, `campaigns?${wsEq}&order=created_at.desc`, {}, fetchImpl);
      return jsonResp(r.ok ? 200 : 502, { campaigns: r.ok ? r.data : [] }, origin);
    }
    if (url.pathname === '/api/campaigns' && request.method === 'POST') {
      const body = await readBody();
      const projectId = String(body.projectId || '');
      const check = await sbFetch<unknown[]>(env, `projects?${wsEq}&id=eq.${encodeURIComponent(projectId)}&select=id`, {}, fetchImpl);
      if (!check.ok || !Array.isArray(check.data) || check.data.length === 0) {
        return jsonResp(404, { error: 'Project not found in this workspace.' }, origin);
      }
      const row = { id: randomId('cmp'), workspace_id: claims.workspaceId, project_id: projectId, goal: String(body.goal || ''), stage: 'Understanding goal' };
      const r = await sbFetch<unknown[]>(env, 'campaigns', { method: 'POST', body: row, prefer: 'return=representation' }, fetchImpl);
      await sbFetch(env, 'workflow_events', { method: 'POST', body: { id: randomId('wev'), workspace_id: claims.workspaceId, run_id: row.id, type: 'queued', message: `Campaign created: ${row.goal}` }, prefer: 'return=minimal' }, fetchImpl);
      return jsonResp(r.ok ? 201 : 502, { campaign: Array.isArray(r.data) ? r.data[0] : row }, origin);
    }

    // Approvals
    if (url.pathname === '/api/approvals' && request.method === 'GET') {
      const r = await sbFetch<unknown[]>(env, `approvals?${wsEq}&order=updated_at.desc`, {}, fetchImpl);
      return jsonResp(r.ok ? 200 : 502, { approvals: r.ok ? r.data : [] }, origin);
    }
    if (url.pathname === '/api/approvals' && request.method === 'POST') {
      const body = await readBody();
      const row = {
        id: randomId('apr'),
        workspace_id: claims.workspaceId,
        project_id: String(body.projectId || ''),
        title: String(body.title || ''),
        action_type: String(body.actionType || 'external_write'),
        target: String(body.target || ''),
        status: 'awaiting_approval',
      };
      const r = await sbFetch<unknown[]>(env, 'approvals', { method: 'POST', body: row, prefer: 'return=representation' }, fetchImpl);
      return jsonResp(r.ok ? 201 : 502, { approval: Array.isArray(r.data) ? r.data[0] : row }, origin);
    }
    const decideMatch = url.pathname.match(/^\/api\/approvals\/([^/]+)\/decide$/);
    if (decideMatch && request.method === 'POST') {
      const body = await readBody();
      const status = body.status === 'approved' ? 'approved' : 'rejected';
      const r = await sbFetch<unknown[]>(
        env,
        `approvals?${wsEq}&id=eq.${encodeURIComponent(decideMatch[1])}`,
        { method: 'PATCH', body: { status, decided_by: claims.userId, decision_note: String(body.note || ''), updated_at: new Date().toISOString() }, prefer: 'return=representation' },
        fetchImpl,
      );
      if (!r.ok || !Array.isArray(r.data) || r.data.length === 0) return jsonResp(404, { error: 'Approval not found in workspace.' }, origin);
      return jsonResp(200, { approval: r.data[0] }, origin);
    }

    // Encrypted Integrations Vault (AES-256-GCM; NEVER returns plaintext!)
    if (url.pathname === '/api/integrations' && request.method === 'GET') {
      const r = await sbFetch<unknown[]>(env, `integration_secrets?${wsEq}&select=provider,redacted_hint,updated_at`, {}, fetchImpl);
      return jsonResp(r.ok ? 200 : 502, { integrations: r.ok ? r.data : [] }, origin);
    }
    if (url.pathname === '/api/integrations' && request.method === 'POST') {
      const body = await readBody();
      const provider = String(body.provider || '').trim();
      const apiKey = String(body.apiKey || '').trim();
      if (!provider || !apiKey) return jsonResp(400, { error: 'provider and apiKey are required.' }, origin);
      const encrypted_value = await encryptSecret(apiKey, env.ENCRYPTION_KEY!);
      const redacted_hint = redactSecret(apiKey);
      const row = { id: randomId('sec'), workspace_id: claims.workspaceId, provider, encrypted_value, redacted_hint, updated_at: new Date().toISOString() };
      const r = await sbFetch(env, 'integration_secrets?on_conflict=workspace_id,provider', {
        method: 'POST',
        body: row,
        prefer: 'resolution=merge-duplicates,return=minimal',
      }, fetchImpl);
      return jsonResp(r.ok ? 201 : 502, { integration: { provider, redacted_hint, updated_at: row.updated_at } }, origin);
    }
    const delMatch = url.pathname.match(/^\/api\/integrations\/([^/]+)$/);
    if (delMatch && request.method === 'DELETE') {
      const r = await sbFetch(env, `integration_secrets?${wsEq}&provider=eq.${encodeURIComponent(decodeURIComponent(delMatch[1]))}`, { method: 'DELETE' }, fetchImpl);
      return jsonResp(r.ok ? 200 : 502, { removed: r.ok }, origin);
    }

    // BYOK Model Router
    if (url.pathname === '/api/agents/plan' && request.method === 'POST') {
      const body = await readBody();
      const provider = String(body.provider || 'openai');
      const r = await sbFetch<Array<{ encrypted_value: string }>>(
        env,
        `integration_secrets?${wsEq}&provider=eq.${encodeURIComponent(provider)}&select=encrypted_value&limit=1`,
        {},
        fetchImpl,
      );
      if (!r.ok || !r.data[0]) return jsonResp(424, { error: `Provider "${provider}" is not connected.`, status: 'NEEDS_CONNECTION' }, origin);
      const apiKey = await decryptSecret(r.data[0].encrypted_value, env.ENCRYPTION_KEY!);
      const out = await callModelProvider(provider, String(body.model || 'gpt-4o-mini'), apiKey, String(body.prompt || ''), fetchImpl);
      return jsonResp(out.ok ? 200 : 502, out, origin);
    }

    // Events & Reports
    if (url.pathname === '/api/events' && request.method === 'GET') {
      const r = await sbFetch<unknown[]>(env, `workflow_events?${wsEq}&order=timestamp.desc&limit=200`, {}, fetchImpl);
      return jsonResp(r.ok ? 200 : 502, { events: r.ok ? r.data : [] }, origin);
    }
    if (url.pathname === '/api/reports' && request.method === 'GET') {
      const [p, c, a] = await Promise.all([
        sbFetch<unknown[]>(env, `projects?${wsEq}&select=id`, {}, fetchImpl),
        sbFetch<unknown[]>(env, `campaigns?${wsEq}&select=id`, {}, fetchImpl),
        sbFetch<unknown[]>(env, `approvals?${wsEq}&select=id`, {}, fetchImpl),
      ]);
      return jsonResp(200, {
        projects: Array.isArray(p.data) ? p.data.length : 0,
        campaigns: Array.isArray(c.data) ? c.data.length : 0,
        approvals: Array.isArray(a.data) ? a.data.length : 0,
      }, origin);
    }

    return jsonResp(404, { error: 'Not found' }, origin);
  } catch (err) {
    return jsonResp(400, { error: err instanceof Error ? err.message : 'Bad request' }, origin);
  }
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    return handleWorkerRequest(request, env);
  },
};
