import { describe, expect, it } from 'vitest';
import {
  decryptSecret,
  encryptSecret,
  handleWorkerRequest,
  hashApprovalPayload,
  redactSecret,
  validateSafePublicUrl,
  verifyWebhookHmac,
  type WorkerEnv,
} from '../src/index';

interface MockAuthUser {
  id: string;
  email: string;
  email_confirmed_at: string | null;
  user_metadata: { full_name: string };
}

function createMockSupabaseFetch(usersByToken: Record<string, MockAuthUser>) {
  const tables = new Map<string, Array<Record<string, unknown>>>();
  const getTable = (name: string) => {
    if (!tables.has(name)) tables.set(name, []);
    return tables.get(name)!;
  };

  const conflictKeys: Record<string, string[]> = {
    seo_profiles: ['id'],
    seo_usage_counters: ['workspace_id', 'period'],
    seo_workspace_memberships: ['workspace_id', 'user_id'],
    seo_client_assignments: ['workspace_id', 'client_id', 'user_id'],
    seo_team_memberships: ['workspace_id', 'team_id', 'user_id'],
    seo_integration_secrets: ['workspace_id', 'provider'],
  };

  const mockFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const url = new URL(urlStr);
    const method = (init?.method || 'GET').toUpperCase();
    const headers = new Headers(init?.headers || {});

    // Mocked public website crawl target for SSRF-safe crawl test
    if (url.hostname === 'crawl-target.example.com') {
      const html = '<html><head><title>Short</title></head><body><h1>One</h1><h1>Two</h1><p>Hello SEO world</p><img src="/a.png"></body></html>';
      return new Response(html, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    }

    // Supabase Auth endpoint
    if (url.pathname === '/auth/v1/user') {
      const auth = headers.get('Authorization') || '';
      const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
      const user = usersByToken[token];
      if (!user) return new Response(JSON.stringify({ message: 'Invalid JWT' }), { status: 401 });
      return new Response(JSON.stringify(user), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }

    // Supabase PostgREST endpoint (enforce seo_ prefix)
    if (url.pathname.startsWith('/rest/v1/')) {
      const tableName = url.pathname.slice('/rest/v1/'.length);
      if (!tableName.startsWith('seo_')) {
        return new Response(JSON.stringify({ error: `Expected seo_ prefix, got ${tableName}` }), { status: 400 });
      }
      const rows = getTable(tableName);

      const matches = (row: Record<string, unknown>) => {
        for (const [k, rawVal] of url.searchParams.entries()) {
          if (['select', 'order', 'limit', 'on_conflict'].includes(k)) continue;
          if (rawVal.startsWith('eq.')) {
            const expected = decodeURIComponent(rawVal.slice(3));
            if (String(row[k] ?? '') !== expected) return false;
          } else if (rawVal.startsWith('in.(') && rawVal.endsWith(')')) {
            const vals = rawVal
              .slice(4, -1)
              .split(',')
              .map((v) => decodeURIComponent(v));
            if (!vals.includes(String(row[k] ?? ''))) return false;
          }
        }
        return true;
      };

      if (method === 'GET') {
        let out = rows.filter(matches).map((r) => ({ ...r }));
        const limitParam = url.searchParams.get('limit');
        if (limitParam) out = out.slice(0, Number(limitParam));
        return new Response(JSON.stringify(out), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }

      if (method === 'POST') {
        const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
        const prefer = headers.get('Prefer') || '';
        const onConflict = url.searchParams.get('on_conflict')?.split(',') || conflictKeys[tableName];
        if (prefer.includes('merge-duplicates') && onConflict) {
          const idx = rows.findIndex((r) => onConflict.every((ck) => String(r[ck] ?? '') === String(body[ck] ?? '')));
          if (idx >= 0) {
            rows[idx] = { ...rows[idx], ...body };
          } else {
            rows.push({ created_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...body });
          }
        } else {
          rows.push({ created_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...body });
        }
        return new Response(prefer.includes('return=minimal') ? null : JSON.stringify([body]), {
          status: prefer.includes('return=minimal') ? 204 : 201,
        });
      }

      if (method === 'PATCH') {
        const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
        const updated: Array<Record<string, unknown>> = [];
        for (let i = 0; i < rows.length; i++) {
          if (matches(rows[i])) {
            rows[i] = { ...rows[i], ...body };
            updated.push({ ...rows[i] });
          }
        }
        const prefer = headers.get('Prefer') || '';
        return new Response(prefer.includes('return=minimal') ? null : JSON.stringify(updated), {
          status: prefer.includes('return=minimal') ? 204 : 200,
        });
      }

      if (method === 'DELETE') {
        const kept = rows.filter((r) => !matches(r));
        tables.set(tableName, kept);
        return new Response(null, { status: 204 });
      }
    }

    return new Response(JSON.stringify({ error: 'Unhandled mock URL' }), { status: 404 });
  };

  return { mockFetch: mockFetch as typeof fetch, tables };
}

const BASE_ENV: WorkerEnv = {
  SUPABASE_URL: 'https://mock.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'mock-service-role-key-server-only',
  ENCRYPTION_KEY: '0123456789abcdef0123456789abcdef0123456789abcdef',
  WEBHOOK_SECRET: 'whsec_test_secret_123456',
  ALLOWED_ORIGINS: 'https://mukhtar03.github.io',
};

const USERS: Record<string, MockAuthUser> = {
  tok_solo: { id: 'usr_solo', email: 'solo@example.com', email_confirmed_at: '2026-01-01T00:00:00Z', user_metadata: { full_name: 'Solo Owner' } },
  tok_agA: { id: 'usr_agA', email: 'owner@agency-a.com', email_confirmed_at: '2026-01-01T00:00:00Z', user_metadata: { full_name: 'Agency A Owner' } },
  tok_staffA: { id: 'usr_staffA', email: 'staff@agency-a.com', email_confirmed_at: '2026-01-01T00:00:00Z', user_metadata: { full_name: 'Staff A' } },
  tok_clientA: { id: 'usr_clientA', email: 'viewer@client-a.com', email_confirmed_at: '2026-01-01T00:00:00Z', user_metadata: { full_name: 'Client A Viewer' } },
  tok_agB: { id: 'usr_agB', email: 'owner@agency-b.com', email_confirmed_at: '2026-01-01T00:00:00Z', user_metadata: { full_name: 'Agency B Owner' } },
  tok_corp: { id: 'usr_corp', email: 'exec@corp.com', email_confirmed_at: '2026-01-01T00:00:00Z', user_metadata: { full_name: 'Corp Exec' } },
};

function apiReq(path: string, opts: { method?: string; token?: string; wsId?: string; body?: unknown; idemKey?: string } = {}) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.wsId) headers['X-Workspace-Id'] = opts.wsId;
  if (opts.idemKey) headers['Idempotency-Key'] = opts.idemKey;
  return new Request(`https://api.sequencesky.test${path}`, {
    method: opts.method || 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
}

describe('Cloudflare Worker multi-tenant Tasks 1–5 API', () => {
  it('returns proposed pricing plans and honest health statuses', async () => {
    const { mockFetch } = createMockSupabaseFetch(USERS);

    const plansRes = await handleWorkerRequest(apiReq('/api/plans'), BASE_ENV, mockFetch);
    expect(plansRes.status).toBe(200);
    const plansJson = (await plansRes.json()) as { billingConnected: boolean; plans: Array<{ id: string; monthlyPriceUsd: number }> };
    expect(plansJson.billingConnected).toBe(false);
    expect(plansJson.plans.map((p) => `${p.id}:${p.monthlyPriceUsd}`)).toEqual(['starter:0', 'solo:19', 'agency:49', 'agency_pro:99']);

    const uncfgRes = await handleWorkerRequest(apiReq('/api/health'), {}, mockFetch);
    const uncfgJson = (await uncfgRes.json()) as { status: string; persistent: boolean };
    expect(uncfgJson.status).toBe('needs_configuration');
    expect(uncfgJson.persistent).toBe(false);

    const okRes = await handleWorkerRequest(apiReq('/api/health'), BASE_ENV, mockFetch);
    const okJson = (await okRes.json()) as { status: string; auth: string; database: string };
    expect(okJson.status).toBe('ok');
    expect(okJson.auth).toBe('supabase-auth');
    expect(okJson.database).toBe('supabase-postgres');
  });

  it('rejects missing and expired/invalid Supabase Auth tokens with 401', async () => {
    const { mockFetch } = createMockSupabaseFetch(USERS);
    expect((await handleWorkerRequest(apiReq('/api/me'), BASE_ENV, mockFetch)).status).toBe(401);
    expect((await handleWorkerRequest(apiReq('/api/me', { token: 'expired_bad_tok' }), BASE_ENV, mockFetch)).status).toBe(401);
  });

  it('enforces cross-workspace isolation, client assignment isolation, redaction, invitations, and revocation', async () => {
    const { mockFetch } = createMockSupabaseFetch(USERS);

    // Bootstrap Agency A and Agency B owners
    const meA = (await (await handleWorkerRequest(apiReq('/api/me', { token: 'tok_agA' }), BASE_ENV, mockFetch)).json()) as {
      activeWorkspace: { id: string };
    };
    const meB = (await (await handleWorkerRequest(apiReq('/api/me', { token: 'tok_agB' }), BASE_ENV, mockFetch)).json()) as {
      activeWorkspace: { id: string };
    };

    // Create Agency workspace for A
    const wsARes = await handleWorkerRequest(apiReq('/api/workspaces', { method: 'POST', token: 'tok_agA', body: { name: 'Agency A', type: 'agency' } }), BASE_ENV, mockFetch);
    expect(wsARes.status).toBe(201);
    const wsA = ((await wsARes.json()) as { workspace: { id: string } }).workspace.id;

    // Agency B CANNOT forge X-Workspace-Id to enter Agency A
    expect((await handleWorkerRequest(apiReq('/api/clients', { token: 'tok_agB', wsId: wsA }), BASE_ENV, mockFetch)).status).toBe(403);
    expect((await handleWorkerRequest(apiReq('/api/dashboard', { token: 'tok_agA', wsId: meB.activeWorkspace.id }), BASE_ENV, mockFetch)).status).toBe(403);
    expect(meA.activeWorkspace.id).not.toBe(wsA);

    // Agency A creates Client 1 & Client 2
    const c1 = ((await (await handleWorkerRequest(apiReq('/api/clients', { method: 'POST', token: 'tok_agA', wsId: wsA, body: { name: 'Client One', privateNotes: 'Internal margin 40%', portalEnabled: true } }), BASE_ENV, mockFetch)).json()) as { client: { id: string } }).client.id;
    const c2 = ((await (await handleWorkerRequest(apiReq('/api/clients', { method: 'POST', token: 'tok_agA', wsId: wsA, body: { name: 'Client Two', privateNotes: 'Secret NDA client' } }), BASE_ENV, mockFetch)).json()) as { client: { id: string } }).client.id;

    // Create guest post with wholesale price + private notes on Client 1
    await handleWorkerRequest(apiReq('/api/guest-posts', {
      method: 'POST', token: 'tok_agA', wsId: wsA,
      body: { title: 'C1 Placement', publisherDomain: 'pub.example.com', clientId: c1, clientPrice: 300, wholesalePrice: 120, privateAgencyNotes: 'Vendor pays $120' },
    }), BASE_ENV, mockFetch);

    // Invite Staff A -> Client 1 ONLY
    const invStaff = (await (await handleWorkerRequest(apiReq('/api/invitations', {
      method: 'POST', token: 'tok_agA', wsId: wsA,
      body: { email: 'staff@agency-a.com', role: 'member', clientId: c1 },
    }), BASE_ENV, mockFetch)).json()) as { inviteToken: string };

    // Wrong email cannot accept Staff A's invite
    expect((await handleWorkerRequest(apiReq('/api/invitations/accept', { method: 'POST', token: 'tok_agB', body: { token: invStaff.inviteToken } }), BASE_ENV, mockFetch)).status).toBe(403);

    // Staff A accepts and can see Client 1 but NOT Client 2
    expect((await handleWorkerRequest(apiReq('/api/invitations/accept', { method: 'POST', token: 'tok_staffA', body: { token: invStaff.inviteToken } }), BASE_ENV, mockFetch)).status).toBe(200);
    const staffClients = (await (await handleWorkerRequest(apiReq('/api/clients', { token: 'tok_staffA', wsId: wsA }), BASE_ENV, mockFetch)).json()) as { clients: Array<{ id: string }> };
    expect(staffClients.clients.map((c) => c.id)).toEqual([c1]);
    expect((await handleWorkerRequest(apiReq(`/api/clients/${c2}`, { token: 'tok_staffA', wsId: wsA }), BASE_ENV, mockFetch)).status).toBe(403);

    // Invite Client Viewer -> Client 1; verify redaction & blocked internal endpoints
    const invClient = (await (await handleWorkerRequest(apiReq('/api/invitations', {
      method: 'POST', token: 'tok_agA', wsId: wsA,
      body: { email: 'viewer@client-a.com', role: 'client_viewer', clientId: c1 },
    }), BASE_ENV, mockFetch)).json()) as { inviteToken: string };
    await handleWorkerRequest(apiReq('/api/invitations/accept', { method: 'POST', token: 'tok_clientA', body: { token: invClient.inviteToken } }), BASE_ENV, mockFetch);

    const clientGp = (await (await handleWorkerRequest(apiReq('/api/guest-posts', { token: 'tok_clientA', wsId: wsA }), BASE_ENV, mockFetch)).json()) as { records: Array<Record<string, unknown>> };
    expect(clientGp.records[0].client_price).toBe(300);
    expect(clientGp.records[0].wholesale_price).toBeUndefined();
    expect(clientGp.records[0].private_agency_notes).toBeUndefined();
    expect((await handleWorkerRequest(apiReq('/api/integrations', { token: 'tok_clientA', wsId: wsA }), BASE_ENV, mockFetch)).status).toBe(403);
    expect((await handleWorkerRequest(apiReq('/api/audit-logs', { token: 'tok_clientA', wsId: wsA }), BASE_ENV, mockFetch)).status).toBe(403);
    expect((await handleWorkerRequest(apiReq('/api/memberships', { token: 'tok_clientA', wsId: wsA }), BASE_ENV, mockFetch)).status).toBe(403);

    // Revoke Staff A membership -> immediate loss of access
    const memList = (await (await handleWorkerRequest(apiReq('/api/memberships', { token: 'tok_agA', wsId: wsA }), BASE_ENV, mockFetch)).json()) as { memberships: Array<{ id: string; user_id: string }> };
    const staffMem = memList.memberships.find((m) => m.user_id === 'usr_staffA')!;
    expect((await handleWorkerRequest(apiReq(`/api/memberships/${staffMem.id}`, { method: 'DELETE', token: 'tok_agA', wsId: wsA }), BASE_ENV, mockFetch)).status).toBe(200);
    expect((await handleWorkerRequest(apiReq('/api/clients', { token: 'tok_staffA', wsId: wsA }), BASE_ENV, mockFetch)).status).toBe(403);
  });

  it('enforces version-bound approvals, hash mismatch, expiry, budget limit, idempotency, and workflow resume', async () => {
    const { mockFetch, tables } = createMockSupabaseFetch(USERS);
    const me = (await (await handleWorkerRequest(apiReq('/api/me', { token: 'tok_corp' }), BASE_ENV, mockFetch)).json()) as { activeWorkspace: { id: string } };
    const corpWs = me.activeWorkspace.id;

    // Create agent run waiting for approval
    const run = ((await (await handleWorkerRequest(apiReq('/api/agent-runs', {
      method: 'POST', token: 'tok_corp', wsId: corpWs,
      body: { department: 'authority-pr', goal: 'Pitch tech blog', status: 'waiting_approval' },
    }), BASE_ENV, mockFetch)).json()) as { run: { id: string } }).run;

    // Create approval v1
    const apr = ((await (await handleWorkerRequest(apiReq('/api/approvals', {
      method: 'POST', token: 'tok_corp', wsId: corpWs,
      body: { title: 'Guest post outreach', proposedAction: 'Send pitch email', outletName: 'TechBlog', price: 250, agentRunId: run.id },
    }), BASE_ENV, mockFetch)).json()) as { approval: { id: string; payload_hash: string; version: number } }).approval;
    expect(apr.version).toBe(1);

    // Edit price -> bumps to v2 & invalidates old hash!
    const editRes = (await (await handleWorkerRequest(apiReq(`/api/approvals/${apr.id}`, {
      method: 'PATCH', token: 'tok_corp', wsId: corpWs, body: { price: 450 },
    }), BASE_ENV, mockFetch)).json()) as { approval: { version: number; payload_hash: string }; requiresReapproval: boolean };
    expect(editRes.requiresReapproval).toBe(true);
    expect(editRes.approval.version).toBe(2);
    expect(editRes.approval.payload_hash).not.toBe(apr.payload_hash);

    // Stale v1 hash MUST fail with 409 HASH_MISMATCH
    expect((await handleWorkerRequest(apiReq(`/api/approvals/${apr.id}/decide`, {
      method: 'POST', token: 'tok_corp', wsId: corpWs, body: { decision: 'approved', expectedHash: apr.payload_hash },
    }), BASE_ENV, mockFetch)).status).toBe(409);

    // Budget limit check
    const mems = tables.get('seo_workspace_memberships')!;
    const corpMem = mems.find((m) => m.workspace_id === corpWs && m.user_id === 'usr_corp')!;
    corpMem.approval_budget_limit = 300;
    expect((await handleWorkerRequest(apiReq(`/api/approvals/${apr.id}/decide`, {
      method: 'POST', token: 'tok_corp', wsId: corpWs, body: { decision: 'approved', expectedHash: editRes.approval.payload_hash },
    }), BASE_ENV, mockFetch)).status).toBe(403);

    // Raise limit & approve with idempotency key -> resumes run!
    corpMem.approval_budget_limit = 1000;
    const dec1 = (await (await handleWorkerRequest(apiReq(`/api/approvals/${apr.id}/decide`, {
      method: 'POST', token: 'tok_corp', wsId: corpWs, idemKey: 'idem-1',
      body: { decision: 'approved', expectedHash: editRes.approval.payload_hash },
    }), BASE_ENV, mockFetch)).json()) as { ok: boolean; resumedRun: boolean };
    expect(dec1.ok).toBe(true);
    expect(dec1.resumedRun).toBe(true);

    const runs = tables.get('seo_agent_runs')!;
    expect(runs.find((r) => r.id === run.id)?.status).toBe('executing');

    // Duplicate click with same idempotency key replays cleanly
    const dec2 = (await (await handleWorkerRequest(apiReq(`/api/approvals/${apr.id}/decide`, {
      method: 'POST', token: 'tok_corp', wsId: corpWs, idemKey: 'idem-1',
      body: { decision: 'approved', expectedHash: editRes.approval.payload_hash },
    }), BASE_ENV, mockFetch)).json()) as { idempotentReplay: boolean };
    expect(dec2.idempotentReplay).toBe(true);

    // Expired approval rejected with 409
    const expApr = ((await (await handleWorkerRequest(apiReq('/api/approvals', {
      method: 'POST', token: 'tok_corp', wsId: corpWs,
      body: { title: 'Expired item', expiresAt: '2020-01-01T00:00:00Z' },
    }), BASE_ENV, mockFetch)).json()) as { approval: { id: string; payload_hash: string } }).approval;
    expect((await handleWorkerRequest(apiReq(`/api/approvals/${expApr.id}/decide`, {
      method: 'POST', token: 'tok_corp', wsId: corpWs, body: { decision: 'approved', expectedHash: expApr.payload_hash },
    }), BASE_ENV, mockFetch)).status).toBe(409);
  });

  it('enforces Starter plan limits and run-cancellation workspace scoping', async () => {
    const { mockFetch } = createMockSupabaseFetch(USERS);
    const soloMe = (await (await handleWorkerRequest(apiReq('/api/me', { token: 'tok_solo' }), BASE_ENV, mockFetch)).json()) as { activeWorkspace: { id: string } };
    const agBMe = (await (await handleWorkerRequest(apiReq('/api/me', { token: 'tok_agB' }), BASE_ENV, mockFetch)).json()) as { activeWorkspace: { id: string } };

    // Starter allows 1 website, blocks 2nd website + integrations + clients with 402
    expect((await handleWorkerRequest(apiReq('/api/sites', { method: 'POST', token: 'tok_solo', wsId: soloMe.activeWorkspace.id, body: { url: 'https://site1.example.com' } }), BASE_ENV, mockFetch)).status).toBe(201);
    expect((await handleWorkerRequest(apiReq('/api/sites', { method: 'POST', token: 'tok_solo', wsId: soloMe.activeWorkspace.id, body: { url: 'https://site2.example.com' } }), BASE_ENV, mockFetch)).status).toBe(402);
    expect((await handleWorkerRequest(apiReq('/api/integrations', { method: 'POST', token: 'tok_solo', wsId: soloMe.activeWorkspace.id, body: { provider: 'openai', apiKey: 'sk-test-12345678' } }), BASE_ENV, mockFetch)).status).toBe(402);

    // Run in Agency B cannot be cancelled by Solo
    const bRun = ((await (await handleWorkerRequest(apiReq('/api/agent-runs', { method: 'POST', token: 'tok_agB', wsId: agBMe.activeWorkspace.id, body: { goal: 'Audit B' } }), BASE_ENV, mockFetch)).json()) as { run: { id: string } }).run;
    expect((await handleWorkerRequest(apiReq(`/api/agent-runs/${bRun.id}/cancel`, { method: 'POST', token: 'tok_solo', wsId: soloMe.activeWorkspace.id }), BASE_ENV, mockFetch)).status).toBe(404);
  });

  it('verifies SSRF blocking, AES-256-GCM secret vault, payload hashing, and HMAC signatures', async () => {
    expect(validateSafePublicUrl('http://127.0.0.1/admin').ok).toBe(false);
    expect(validateSafePublicUrl('http://169.254.169.254/latest/meta-data/').ok).toBe(false);
    expect(validateSafePublicUrl('https://example.com').ok).toBe(true);

    const enc = await encryptSecret('sk-secret-value-9999', BASE_ENV.ENCRYPTION_KEY!);
    expect(enc).not.toContain('sk-secret');
    expect(await decryptSecret(enc, BASE_ENV.ENCRYPTION_KEY!)).toBe('sk-secret-value-9999');
    expect(redactSecret('sk-secret-value-9999')).toBe('sk-••••99');

    const h1 = await hashApprovalPayload({ price: 100, recipient: 'a@b.com' });
    const h2 = await hashApprovalPayload({ price: 101, recipient: 'a@b.com' });
    expect(h1).not.toBe(h2);

    const payload = '{"event":"ok"}';
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(BASE_ENV.WEBHOOK_SECRET!), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
    const sigHex = Array.from(new Uint8Array(sigBuf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    expect(await verifyWebhookHmac(payload, sigHex, BASE_ENV.WEBHOOK_SECRET!)).toBe(true);
    expect(await verifyWebhookHmac(payload, 'bad_sig', BASE_ENV.WEBHOOK_SECRET!)).toBe(false);
  });

  it('blocks SSRF crawl URLs, executes real HTML crawl, persists findings/evidence, and generates action plan', async () => {
    const { mockFetch } = createMockSupabaseFetch(USERS);
    const me = (await (await handleWorkerRequest(apiReq('/api/me', { token: 'tok_solo' }), BASE_ENV, mockFetch)).json()) as { activeWorkspace: { id: string } };
    const wsId = me.activeWorkspace.id;

    // SSRF target must be rejected
    const ssrfRes = await handleWorkerRequest(apiReq('/api/crawls', {
      method: 'POST', token: 'tok_solo', wsId, body: { url: 'http://169.254.169.254/latest/meta-data/' },
    }), BASE_ENV, mockFetch);
    expect(ssrfRes.status).toBe(400);

    // Public target crawl persists crawl, page, findings, evidence, and action plan
    const crawlRes = await handleWorkerRequest(apiReq('/api/crawls', {
      method: 'POST', token: 'tok_solo', wsId, body: { url: 'https://crawl-target.example.com' },
    }), BASE_ENV, mockFetch);
    expect(crawlRes.status).toBe(201);
    const crawlJson = (await crawlRes.json()) as {
      crawl: { id: string; status: string; findings_count: number };
      findings: Array<{ id: string }>;
      evidence: Array<{ id: string }>;
    };
    expect(crawlJson.crawl.status).toBe('completed');
    expect(crawlJson.findings.length).toBeGreaterThan(0);
    expect(crawlJson.evidence.length).toBe(crawlJson.findings.length);

    const planRes = await handleWorkerRequest(apiReq('/api/action-plans', {
      method: 'POST', token: 'tok_solo', wsId, body: { crawlRunId: crawlJson.crawl.id, title: 'Fix Crawl Issues' },
    }), BASE_ENV, mockFetch);
    expect(planRes.status).toBe(201);
    const planJson = (await planRes.json()) as { plan: { items_json: unknown[] } };
    expect(planJson.plan.items_json.length).toBe(crawlJson.findings.length);
  });
});
