import { describe, expect, it } from 'vitest';
import {
  decryptSecret,
  encryptSecret,
  handleWorkerRequest,
  hashPassword,
  redactSecret,
  validateSafePublicUrl,
  verifyPassword,
  verifyWebhookHmac,
  type WorkerEnv,
} from '../src/index';

function createMockSupabaseFetch() {
  const tables: Record<string, Array<Record<string, unknown>>> = {
    workspaces: [],
    users: [],
    projects: [],
    campaigns: [],
    approvals: [],
    integration_secrets: [],
    workflow_events: [],
  };

  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const u = new URL(typeof input === 'string' ? input : input.toString());
    const table = u.pathname.replace('/rest/v1/', '');
    const method = (init?.method || 'GET').toUpperCase();
    const rows = tables[table] ?? [];

    const matchFilters = (r: Record<string, unknown>) => {
      for (const [k, v] of u.searchParams.entries()) {
        if (k === 'select' || k === 'order' || k === 'limit' || k === 'on_conflict') continue;
        if (v.startsWith('eq.')) {
          if (String(r[k]) !== v.slice(3)) return false;
        }
      }
      return true;
    };

    if (method === 'GET') {
      const matched = rows.filter(matchFilters);
      return new Response(JSON.stringify(matched), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (method === 'POST') {
      const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
      if (table === 'integration_secrets' && u.searchParams.get('on_conflict')) {
        const idx = rows.findIndex((r) => r.workspace_id === body.workspace_id && r.provider === body.provider);
        if (idx >= 0) rows[idx] = body;
        else rows.push(body);
      } else {
        rows.push(body);
      }
      tables[table] = rows;
      return new Response(JSON.stringify([body]), { status: 201, headers: { 'Content-Type': 'application/json' } });
    }
    if (method === 'PATCH') {
      const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
      const matched = rows.filter(matchFilters);
      matched.forEach((r) => Object.assign(r, body));
      return new Response(JSON.stringify(matched), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (method === 'DELETE') {
      tables[table] = rows.filter((r) => !matchFilters(r));
      return new Response(null, { status: 204 });
    }
    return new Response('[]', { status: 200 });
  }) as typeof fetch;
}

const TEST_ENV: WorkerEnv = {
  SUPABASE_URL: 'https://test-project.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'test-service-role-key-placeholder',
  SESSION_SECRET: 'test-worker-session-secret-0123456789',
  ENCRYPTION_KEY: 'test-worker-encryption-key-0123456789',
  WEBHOOK_SECRET: 'test-worker-webhook-secret-9876543210',
  ALLOWED_ORIGINS: 'https://mukhtar03.github.io,https://sequencesky.com',
};

describe('Cloudflare Worker Web Crypto & SSRF', () => {
  it('hashes and verifies passwords with PBKDF2-SHA256', async () => {
    const h = await hashPassword('StrongPass!23');
    expect(await verifyPassword('StrongPass!23', h)).toBe(true);
    expect(await verifyPassword('WrongPass', h)).toBe(false);
  });

  it('encrypts, decrypts, and redacts secrets with AES-256-GCM', async () => {
    const raw = 'sk-cf-secret-should-never-leak-1234';
    const enc = await encryptSecret(raw, TEST_ENV.ENCRYPTION_KEY!);
    expect(enc).not.toContain(raw);
    expect(await decryptSecret(enc, TEST_ENV.ENCRYPTION_KEY!)).toBe(raw);
    expect(redactSecret(raw)).not.toContain('should-never-leak');
  });

  it('blocks SSRF targets on edge runtime', () => {
    expect(validateSafePublicUrl('http://localhost:8787').ok).toBe(false);
    expect(validateSafePublicUrl('http://169.254.169.254/latest/meta-data/').ok).toBe(false);
    expect(validateSafePublicUrl('http://10.0.0.1').ok).toBe(false);
    expect(validateSafePublicUrl('http://[::1]').ok).toBe(false);
    expect(validateSafePublicUrl('https://sequencesky.com').ok).toBe(true);
  });
});

describe('Cloudflare Worker API routes with mocked Supabase PostgREST', () => {
  it('reports ok + supabase-postgres on /api/health', async () => {
    const mockFetch = createMockSupabaseFetch();
    const res = await handleWorkerRequest(new Request('https://api.test/api/health'), TEST_ENV, mockFetch);
    expect(res.status).toBe(200);
    const json = (await res.json()) as { status: string; database: string; persistent: boolean; runtime: string };
    expect(json.status).toBe('ok');
    expect(json.runtime).toBe('cloudflare-workers');
    expect(json.database).toBe('supabase-postgres');
    expect(json.persistent).toBe(true);
  });

  it('isolates Tenant A and Tenant B, blocks SSRF, encrypts & revokes secrets', async () => {
    const mockFetch = createMockSupabaseFetch();
    const regA = await handleWorkerRequest(
      new Request('https://api.test/api/auth/register', { method: 'POST', body: JSON.stringify({ email: 'a@example.com', password: 'Password123!' }) }),
      TEST_ENV,
      mockFetch,
    );
    expect(regA.status).toBe(201);
    const tokenA = ((await regA.json()) as { token: string }).token;

    const regB = await handleWorkerRequest(
      new Request('https://api.test/api/auth/register', { method: 'POST', body: JSON.stringify({ email: 'b@example.com', password: 'Password123!' }) }),
      TEST_ENV,
      mockFetch,
    );
    const tokenB = ((await regB.json()) as { token: string }).token;

    const ssrf = await handleWorkerRequest(
      new Request('https://api.test/api/projects', { method: 'POST', headers: { Authorization: `Bearer ${tokenA}` }, body: JSON.stringify({ url: 'http://169.254.169.254/', name: 'bad' }) }),
      TEST_ENV,
      mockFetch,
    );
    expect(ssrf.status).toBe(400);

    const created = await handleWorkerRequest(
      new Request('https://api.test/api/projects', { method: 'POST', headers: { Authorization: `Bearer ${tokenA}` }, body: JSON.stringify({ url: 'https://a-site.example/', name: 'A Site' }) }),
      TEST_ENV,
      mockFetch,
    );
    expect(created.status).toBe(201);

    const listB = await handleWorkerRequest(
      new Request('https://api.test/api/projects', { headers: { Authorization: `Bearer ${tokenB}` } }),
      TEST_ENV,
      mockFetch,
    );
    expect(((await listB.json()) as { projects: unknown[] }).projects.length).toBe(0);

    // Encrypted secret never returned in plaintext
    const secretVal = 'sk-cf-live-key-do-not-expose';
    const saveSec = await handleWorkerRequest(
      new Request('https://api.test/api/integrations', { method: 'POST', headers: { Authorization: `Bearer ${tokenA}` }, body: JSON.stringify({ provider: 'gemini', apiKey: secretVal }) }),
      TEST_ENV,
      mockFetch,
    );
    expect(saveSec.status).toBe(201);
    expect(await saveSec.text()).not.toContain(secretVal);

    const delSec = await handleWorkerRequest(
      new Request('https://api.test/api/integrations/gemini', { method: 'DELETE', headers: { Authorization: `Bearer ${tokenA}` } }),
      TEST_ENV,
      mockFetch,
    );
    expect(delSec.status).toBe(200);
  });

  it('rejects bad webhook signatures', async () => {
    const mockFetch = createMockSupabaseFetch();
    const bad = await handleWorkerRequest(
      new Request('https://api.test/api/webhooks/verify', { method: 'POST', headers: { 'X-SequenceSky-Signature': 'sha256=wrong' }, body: '{"ok":true}' }),
      TEST_ENV,
      mockFetch,
    );
    expect(bad.status).toBe(401);
    expect(await verifyWebhookHmac('x', null, 'sec')).toBe(false);
  });
});
