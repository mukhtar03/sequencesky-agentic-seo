import { buildActionPlanItems, deriveFindingsFromSignals, extractHtmlSignals, safeFetchHtml } from './crawler';
import { PLANS, checkNumericLimit } from './plans';
import {
  decryptSecret,
  encryptSecret,
  getPermissionsForRole,
  hashApprovalPayload,
  isClientPortalRole,
  jsonResp,
  randomId,
  redactClientForRole,
  redactGuestPostForRole,
  redactSecret,
  resolveCors,
  sha256Hex,
  validateSafePublicUrl,
  verifySupabaseAuthToken,
  verifyWebhookHmac,
} from './security';
import { sbFetch } from './supabase';
import type {
  AuthUser,
  MembershipRow,
  WorkerEnv,
  WorkspaceRole,
  WorkspaceRow,
  WorkspaceType,
} from './types';

export {
  decryptSecret,
  encryptSecret,
  getPermissionsForRole,
  hashApprovalPayload,
  redactSecret,
  validateSafePublicUrl,
  verifyWebhookHmac,
};
export type { WorkerEnv, WorkspaceRole, WorkspaceType };

interface ActiveContext {
  user: AuthUser;
  workspace: WorkspaceRow;
  membership: MembershipRow;
  permissions: ReturnType<typeof getPermissionsForRole>;
  assignedClientIds: string[]; // used when staff/client roles are restricted to specific clients
  allMemberships: MembershipRow[];
  allWorkspaces: WorkspaceRow[];
}

function periodKey(): string {
  return new Date().toISOString().slice(0, 7);
}

async function writeAudit(
  env: WorkerEnv,
  workspaceId: string,
  user: AuthUser,
  action: string,
  entityType: string,
  entityId: string,
  detail: string,
  fetchImpl: typeof fetch,
) {
  await sbFetch(
    env,
    'audit_logs',
    {
      method: 'POST',
      body: {
        id: randomId('aud'),
        workspace_id: workspaceId,
        actor_user_id: user.id,
        actor_label: user.email,
        action,
        entity_type: entityType,
        entity_id: entityId,
        detail,
      },
      prefer: 'return=minimal',
    },
    fetchImpl,
  );
}

async function writeNotification(
  env: WorkerEnv,
  workspaceId: string,
  type: string,
  title: string,
  body: string,
  link: string,
  fetchImpl: typeof fetch,
) {
  await sbFetch(
    env,
    'notifications',
    {
      method: 'POST',
      body: {
        id: randomId('ntf'),
        workspace_id: workspaceId,
        type,
        title,
        body,
        link,
      },
      prefer: 'return=minimal',
    },
    fetchImpl,
  );
}

async function getUsage(env: WorkerEnv, workspaceId: string, fetchImpl: typeof fetch) {
  const period = periodKey();
  const r = await sbFetch<Array<{ agent_runs_count: number; reports_count: number }>>(
    env,
    `usage_counters?workspace_id=eq.${encodeURIComponent(workspaceId)}&period=eq.${period}&limit=1`,
    {},
    fetchImpl,
  );
  return {
    period,
    agentRunsCount: r.ok && r.data[0] ? Number(r.data[0].agent_runs_count) : 0,
    reportsCount: r.ok && r.data[0] ? Number(r.data[0].reports_count) : 0,
  };
}

async function bumpUsage(
  env: WorkerEnv,
  workspaceId: string,
  field: 'agent_runs_count' | 'reports_count',
  fetchImpl: typeof fetch,
) {
  const cur = await getUsage(env, workspaceId, fetchImpl);
  const next = {
    id: `use_${workspaceId}_${cur.period}`,
    workspace_id: workspaceId,
    period: cur.period,
    agent_runs_count: cur.agentRunsCount + (field === 'agent_runs_count' ? 1 : 0),
    reports_count: cur.reportsCount + (field === 'reports_count' ? 1 : 0),
    updated_at: new Date().toISOString(),
  };
  await sbFetch(
    env,
    'usage_counters?on_conflict=workspace_id,period',
    { method: 'POST', body: next, prefer: 'resolution=merge-duplicates,return=minimal' },
    fetchImpl,
  );
}

async function resolveAuthContext(
  request: Request,
  env: WorkerEnv,
  user: AuthUser,
  fetchImpl: typeof fetch,
): Promise<{ ctx: ActiveContext | null; error?: string; status?: number }> {
  // Ensure profile row exists
  await sbFetch(
    env,
    'profiles?on_conflict=id',
    {
      method: 'POST',
      body: {
        id: user.id,
        email: user.email,
        full_name: user.fullName,
        email_verified: user.emailVerified,
        updated_at: new Date().toISOString(),
      },
      prefer: 'resolution=merge-duplicates,return=minimal',
    },
    fetchImpl,
  );

  // Load ONLY active memberships for this verified Supabase user
  const memRes = await sbFetch<MembershipRow[]>(
    env,
    `workspace_memberships?user_id=eq.${encodeURIComponent(user.id)}&status=eq.active`,
    {},
    fetchImpl,
  );
  let memberships = memRes.ok && Array.isArray(memRes.data) ? memRes.data : [];

  // Auto-provision a personal Individual workspace on very first login
  if (memberships.length === 0) {
    const wsId = randomId('ws');
    const wsName = `${user.fullName}'s Workspace`;
    await sbFetch(
      env,
      'workspaces',
      {
        method: 'POST',
        body: { id: wsId, name: wsName, type: 'individual', plan_id: 'starter', owner_user_id: user.id },
        prefer: 'return=minimal',
      },
      fetchImpl,
    );
    const mId = randomId('mem');
    const newMem: MembershipRow = {
      id: mId,
      workspace_id: wsId,
      user_id: user.id,
      email: user.email,
      full_name: user.fullName,
      role: 'owner',
      department: 'Executive',
      approval_budget_limit: null,
      status: 'active',
    };
    await sbFetch(env, 'workspace_memberships', { method: 'POST', body: newMem, prefer: 'return=minimal' }, fetchImpl);
    memberships = [newMem];
  }

  const wsIds = memberships.map((m) => m.workspace_id);
  const wsRes = await sbFetch<WorkspaceRow[]>(
    env,
    `workspaces?id=in.(${wsIds.map(encodeURIComponent).join(',')})`,
    {},
    fetchImpl,
  );
  const workspaces = wsRes.ok && Array.isArray(wsRes.data) ? wsRes.data : [];

  // Never trust browser-supplied X-Workspace-Id unless user holds an ACTIVE membership!
  const requestedWsId = request.headers.get('X-Workspace-Id') || new URL(request.url).searchParams.get('workspace_id');
  let activeMem = memberships[0];
  if (requestedWsId) {
    const matched = memberships.find((m) => m.workspace_id === requestedWsId);
    if (!matched) {
      return { ctx: null, status: 403, error: 'Access denied to requested workspace.' };
    }
    activeMem = matched;
  }

  const activeWs = workspaces.find((w) => w.id === activeMem.workspace_id);
  if (!activeWs) return { ctx: null, status: 404, error: 'Active workspace not found.' };

  // Load client assignments (restricts member/client_viewer/client_approver to assigned clients)
  const assignRes = await sbFetch<Array<{ client_id: string }>>(
    env,
    `client_assignments?workspace_id=eq.${encodeURIComponent(activeWs.id)}&user_id=eq.${encodeURIComponent(user.id)}&select=client_id`,
    {},
    fetchImpl,
  );
  const assignedClientIds = assignRes.ok && Array.isArray(assignRes.data)
    ? assignRes.data.map((a) => a.client_id)
    : [];

  return {
    ctx: {
      user,
      workspace: activeWs,
      membership: activeMem,
      permissions: getPermissionsForRole(activeMem.role),
      assignedClientIds,
      allMemberships: memberships,
      allWorkspaces: workspaces,
    },
  };
}

function isRestrictedToAssignedClients(ctx: ActiveContext): boolean {
  return (
    ctx.workspace.type === 'agency' &&
    (ctx.membership.role === 'member' || isClientPortalRole(ctx.membership.role))
  );
}

function canAccessClient(ctx: ActiveContext, clientId: string | null | undefined): boolean {
  if (!isRestrictedToAssignedClients(ctx)) return true;
  if (!clientId) return false;
  return ctx.assignedClientIds.includes(clientId);
}

function approvalHashInput(row: Record<string, unknown>): Record<string, unknown> {
  return {
    proposed_action: row.proposed_action ?? '',
    recipient: row.recipient ?? '',
    outlet_name: row.outlet_name ?? '',
    target_url: row.target_url ?? '',
    anchor_text: row.anchor_text ?? '',
    pitch_summary: row.pitch_summary ?? '',
    price: row.price ?? null,
    terms: row.terms ?? '',
    action_scope: row.action_scope ?? '',
  };
}

async function callModelProvider(provider: string, model: string, apiKey: string, prompt: string, fetchImpl: typeof fetch) {
  const sys = 'You are a concise, evidence-first SEO planner. Never fabricate metrics or contacts.';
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
  const secretsReady = Boolean(env.ENCRYPTION_KEY);

  // Public plans catalog (proposed prices, payments clearly marked unavailable)
  if (request.method === 'GET' && url.pathname === '/api/plans') {
    return jsonResp(200, { billingConnected: false, plans: Object.values(PLANS) }, origin);
  }

  // Truthful health check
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
      200,
      {
        status: supabaseReady && dbOk && secretsReady ? 'ok' : 'needs_configuration',
        service: 'sequencesky-cloudflare-worker',
        runtime: 'cloudflare-workers',
        database: supabaseReady && dbOk ? 'supabase-postgres' : 'not-connected',
        persistent: supabaseReady && dbOk,
        auth: supabaseReady ? 'supabase-auth' : 'not-configured',
        secretsConfigured: secretsReady,
        timestamp: new Date().toISOString(),
      },
      origin,
    );
  }

  // Webhook HMAC verify
  if (request.method === 'POST' && url.pathname === '/api/webhooks/verify') {
    if (!env.WEBHOOK_SECRET) return jsonResp(503, { error: 'WEBHOOK_SECRET not configured.' }, origin);
    const raw = await request.text();
    const ok = await verifyWebhookHmac(raw, request.headers.get('X-SequenceSky-Signature'), env.WEBHOOK_SECRET);
    return ok ? jsonResp(200, { ok: true, verified: true }, origin) : jsonResp(401, { error: 'Invalid webhook signature' }, origin);
  }

  if (!supabaseReady) {
    return jsonResp(
      503,
      { error: 'Worker missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY configuration.', status: 'NEEDS_CONNECTION' },
      origin,
    );
  }

  // --- Authenticate every protected route via Supabase Auth ---
  const authHeader = request.headers.get('Authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  const authUser = await verifySupabaseAuthToken(token, env, fetchImpl);
  if (!authUser) {
    return jsonResp(401, { error: 'Authentication required or session expired.', code: 'UNAUTHORIZED' }, origin);
  }

  const resolved = await resolveAuthContext(request, env, authUser, fetchImpl);
  if (!resolved.ctx) {
    return jsonResp(resolved.status || 403, { error: resolved.error || 'Forbidden.' }, origin);
  }
  const ctx = resolved.ctx;
  const wsId = ctx.workspace.id;
  const wsEq = `workspace_id=eq.${encodeURIComponent(wsId)}`;
  const readBody = async () => (await request.json()) as Record<string, unknown>;

  try {
    // --- TASK 1: /api/me ---
    if (request.method === 'GET' && url.pathname === '/api/me') {
      const [notifRes, usage] = await Promise.all([
        sbFetch<Array<{ id: string; read_at: string | null }>>(env, `notifications?${wsEq}&select=id,read_at`, {}, fetchImpl),
        getUsage(env, wsId, fetchImpl),
      ]);
      const unreadNotifications = notifRes.ok && Array.isArray(notifRes.data)
        ? notifRes.data.filter((n) => !n.read_at).length
        : 0;

      return jsonResp(
        200,
        {
          user: ctx.user,
          activeWorkspace: ctx.workspace,
          role: ctx.membership.role,
          permissions: ctx.permissions,
          assignedClientIds: ctx.assignedClientIds,
          memberships: ctx.allMemberships,
          workspaces: ctx.allWorkspaces,
          plan: PLANS[ctx.workspace.plan_id] ?? PLANS.starter,
          usage,
          unreadNotifications,
        },
        origin,
      );
    }

    // --- TASK 2: Workspaces ---
    if (url.pathname === '/api/workspaces' && request.method === 'GET') {
      return jsonResp(200, { workspaces: ctx.allWorkspaces, memberships: ctx.allMemberships }, origin);
    }
    if (url.pathname === '/api/workspaces' && request.method === 'POST') {
      const body = await readBody();
      const name = String(body.name || '').trim();
      const type = (['individual', 'agency', 'corporation'].includes(String(body.type))
        ? String(body.type)
        : 'individual') as WorkspaceType;
      if (!name) return jsonResp(400, { error: 'Workspace name is required.' }, origin);

      const ownedCount = ctx.allWorkspaces.filter((w) => w.owner_user_id === ctx.user.id).length;
      const alreadyOwnsType = ctx.allWorkspaces.some((w) => w.owner_user_id === ctx.user.id && w.type === type);
      const limitCheck = checkNumericLimit(ctx.workspace.plan_id, 'workspaces', ownedCount);
      if (!limitCheck.allowed && type !== 'individual' && alreadyOwnsType) {
        return jsonResp(402, { error: limitCheck.message, code: 'PLAN_LIMIT' }, origin);
      }

      const newWsId = randomId('ws');
      const wsRow: WorkspaceRow = {
        id: newWsId,
        name,
        type,
        plan_id: type === 'individual' ? 'starter' : 'agency',
        owner_user_id: ctx.user.id,
      };
      await sbFetch(env, 'workspaces', { method: 'POST', body: wsRow, prefer: 'return=minimal' }, fetchImpl);
      await sbFetch(
        env,
        'workspace_memberships',
        {
          method: 'POST',
          body: {
            id: randomId('mem'),
            workspace_id: newWsId,
            user_id: ctx.user.id,
            email: ctx.user.email,
            full_name: ctx.user.fullName,
            role: 'owner',
            department: 'Executive',
            status: 'active',
          },
          prefer: 'return=minimal',
        },
        fetchImpl,
      );
      await writeAudit(env, newWsId, ctx.user, 'workspace.created', 'workspace', newWsId, `Created ${type} workspace "${name}"`, fetchImpl);
      return jsonResp(201, { workspace: wsRow }, origin);
    }

    // Invitations & Memberships
    if (url.pathname === '/api/invitations' && request.method === 'GET') {
      if (!ctx.permissions.manageMembers) return jsonResp(403, { error: 'Insufficient permission to view invitations.' }, origin);
      const r = await sbFetch<unknown[]>(env, `invitations?${wsEq}&order=created_at.desc`, {}, fetchImpl);
      return jsonResp(200, { invitations: r.ok ? r.data : [] }, origin);
    }
    if (url.pathname === '/api/invitations' && request.method === 'POST') {
      if (!ctx.permissions.manageMembers) return jsonResp(403, { error: 'Only owners/admins can invite members.' }, origin);
      const body = await readBody();
      const email = String(body.email || '').trim().toLowerCase();
      const role = String(body.role || 'member') as WorkspaceRole;
      if (!email.includes('@') || !['admin', 'manager', 'member', 'client_viewer', 'client_approver', 'billing_manager'].includes(role)) {
        return jsonResp(400, { error: 'Valid email and role required.' }, origin);
      }
      const mems = await sbFetch<unknown[]>(env, `workspace_memberships?${wsEq}&status=eq.active&select=id`, {}, fetchImpl);
      const limitCheck = checkNumericLimit(ctx.workspace.plan_id, 'members', Array.isArray(mems.data) ? mems.data.length : 0);
      if (!limitCheck.allowed) return jsonResp(402, { error: limitCheck.message, code: 'PLAN_LIMIT' }, origin);

      const rawToken = randomId('invtok') + randomId('x');
      const tokenHash = await sha256Hex(rawToken);
      const inv = {
        id: randomId('inv'),
        workspace_id: wsId,
        email,
        role,
        client_id: body.clientId ? String(body.clientId) : null,
        team_id: body.teamId ? String(body.teamId) : null,
        token_hash: tokenHash,
        invited_by: ctx.user.id,
        status: 'pending',
        expires_at: new Date(Date.now() + 7 * 86400_000).toISOString(),
      };
      await sbFetch(env, 'invitations', { method: 'POST', body: inv, prefer: 'return=minimal' }, fetchImpl);
      await writeAudit(env, wsId, ctx.user, 'invitation.created', 'invitation', inv.id, `Invited ${email} as ${role}`, fetchImpl);
      return jsonResp(201, { invitation: { ...inv, token_hash: undefined }, inviteToken: rawToken, emailDelivery: 'NEEDS_CONNECTION' }, origin);
    }

    if (url.pathname === '/api/invitations/accept' && request.method === 'POST') {
      const body = await readBody();
      const rawToken = String(body.token || '').trim();
      if (!rawToken) return jsonResp(400, { error: 'Invite token is required.' }, origin);
      const hash = await sha256Hex(rawToken);
      const r = await sbFetch<Array<{ id: string; workspace_id: string; email: string; role: WorkspaceRole; client_id: string | null; status: string; expires_at: string }>>(
        env,
        `invitations?token_hash=eq.${encodeURIComponent(hash)}&limit=1`,
        {},
        fetchImpl,
      );
      const inv = r.ok ? r.data[0] : undefined;
      if (!inv || inv.status !== 'pending' || new Date(inv.expires_at).getTime() < Date.now()) {
        return jsonResp(400, { error: 'Invitation is invalid, revoked, or expired.' }, origin);
      }
      if (inv.email.toLowerCase() !== ctx.user.email.toLowerCase()) {
        return jsonResp(403, { error: 'Invitation email does not match authenticated account.' }, origin);
      }
      await sbFetch(env, 'workspace_memberships?on_conflict=workspace_id,user_id', {
        method: 'POST',
        body: {
          id: randomId('mem'),
          workspace_id: inv.workspace_id,
          user_id: ctx.user.id,
          email: ctx.user.email,
          full_name: ctx.user.fullName,
          role: inv.role,
          status: 'active',
        },
        prefer: 'resolution=merge-duplicates,return=minimal',
      }, fetchImpl);
      if (inv.client_id) {
        await sbFetch(env, 'client_assignments?on_conflict=workspace_id,client_id,user_id', {
          method: 'POST',
          body: {
            id: randomId('cas'),
            workspace_id: inv.workspace_id,
            client_id: inv.client_id,
            user_id: ctx.user.id,
            role: inv.role === 'client_approver' || inv.role === 'client_viewer' ? inv.role : 'member',
          },
          prefer: 'resolution=merge-duplicates,return=minimal',
        }, fetchImpl);
      }
      await sbFetch(env, `invitations?id=eq.${encodeURIComponent(inv.id)}`, { method: 'PATCH', body: { status: 'accepted' }, prefer: 'return=minimal' }, fetchImpl);
      await writeAudit(env, inv.workspace_id, ctx.user, 'invitation.accepted', 'invitation', inv.id, `${ctx.user.email} joined as ${inv.role}`, fetchImpl);
      return jsonResp(200, { ok: true, workspaceId: inv.workspace_id, role: inv.role }, origin);
    }

    const revokeInvMatch = url.pathname.match(/^\/api\/invitations\/([^/]+)\/revoke$/);
    if (revokeInvMatch && request.method === 'POST') {
      if (!ctx.permissions.manageMembers) return jsonResp(403, { error: 'Only owners/admins can revoke invitations.' }, origin);
      const r = await sbFetch<unknown[]>(env, `invitations?${wsEq}&id=eq.${encodeURIComponent(revokeInvMatch[1])}`, {
        method: 'PATCH',
        body: { status: 'revoked' },
        prefer: 'return=representation',
      }, fetchImpl);
      if (!r.ok || !Array.isArray(r.data) || r.data.length === 0) return jsonResp(404, { error: 'Invitation not found.' }, origin);
      await writeAudit(env, wsId, ctx.user, 'invitation.revoked', 'invitation', revokeInvMatch[1], 'Invitation revoked', fetchImpl);
      return jsonResp(200, { ok: true, status: 'revoked' }, origin);
    }

    if (url.pathname === '/api/memberships' && request.method === 'GET') {
      if (isClientPortalRole(ctx.membership.role)) return jsonResp(403, { error: 'Client portal users cannot view team directory.' }, origin);
      const r = await sbFetch<unknown[]>(env, `workspace_memberships?${wsEq}&order=created_at.asc`, {}, fetchImpl);
      return jsonResp(200, { memberships: r.ok ? r.data : [] }, origin);
    }

    const revokeMemMatch = url.pathname.match(/^\/api\/memberships\/([^/]+)$/);
    if (revokeMemMatch && request.method === 'DELETE') {
      if (!ctx.permissions.manageMembers) return jsonResp(403, { error: 'Only owners/admins can revoke access.' }, origin);
      await sbFetch(env, `workspace_memberships?${wsEq}&id=eq.${encodeURIComponent(revokeMemMatch[1])}`, {
        method: 'PATCH',
        body: { status: 'revoked', updated_at: new Date().toISOString() },
        prefer: 'return=minimal',
      }, fetchImpl);
      await writeAudit(env, wsId, ctx.user, 'membership.revoked', 'membership', revokeMemMatch[1], 'Access revoked', fetchImpl);
      return jsonResp(200, { ok: true, revoked: true }, origin);
    }

    // --- Clients (Agency) & Staff Assignments ---
    if (url.pathname === '/api/clients' && request.method === 'GET') {
      const r = await sbFetch<Array<Record<string, unknown>>>(env, `clients?${wsEq}&order=created_at.desc`, {}, fetchImpl);
      const rows = (r.ok && Array.isArray(r.data) ? r.data : [])
        .filter((c) => canAccessClient(ctx, String(c.id)))
        .map((c) => redactClientForRole(c, ctx.membership.role));
      return jsonResp(200, { clients: rows }, origin);
    }
    if (url.pathname === '/api/clients' && request.method === 'POST') {
      if (!ctx.permissions.manageClients) return jsonResp(403, { error: 'Insufficient permission to create clients.' }, origin);
      const existing = await sbFetch<unknown[]>(env, `clients?${wsEq}&select=id`, {}, fetchImpl);
      const limit = checkNumericLimit(ctx.workspace.plan_id, 'clients', Array.isArray(existing.data) ? existing.data.length : 0);
      if (!limit.allowed) return jsonResp(402, { error: limit.message, code: 'PLAN_LIMIT' }, origin);

      const body = await readBody();
      const row = {
        id: randomId('cli'),
        workspace_id: wsId,
        name: String(body.name || '').trim(),
        industry: String(body.industry || ''),
        status: 'active',
        portal_enabled: Boolean(body.portalEnabled),
        private_agency_notes: String(body.privateNotes || ''),
      };
      if (!row.name) return jsonResp(400, { error: 'Client name is required.' }, origin);
      await sbFetch(env, 'clients', { method: 'POST', body: row, prefer: 'return=minimal' }, fetchImpl);
      await writeAudit(env, wsId, ctx.user, 'client.created', 'client', row.id, `Created client "${row.name}"`, fetchImpl);
      return jsonResp(201, { client: row }, origin);
    }

    const clientDetailMatch = url.pathname.match(/^\/api\/clients\/([^/]+)$/);
    if (clientDetailMatch && request.method === 'GET') {
      const clientId = clientDetailMatch[1];
      if (!canAccessClient(ctx, clientId)) return jsonResp(403, { error: 'Access denied to this client.' }, origin);
      const r = await sbFetch<Array<Record<string, unknown>>>(env, `clients?${wsEq}&id=eq.${encodeURIComponent(clientId)}&limit=1`, {}, fetchImpl);
      const client = r.ok ? r.data[0] : undefined;
      if (!client) return jsonResp(404, { error: 'Client not found.' }, origin);
      return jsonResp(200, { client: redactClientForRole(client, ctx.membership.role) }, origin);
    }

    const assignMatch = url.pathname.match(/^\/api\/clients\/([^/]+)\/assignments$/);
    if (assignMatch && request.method === 'GET') {
      if (!canAccessClient(ctx, assignMatch[1])) return jsonResp(403, { error: 'Access denied to this client.' }, origin);
      if (isClientPortalRole(ctx.membership.role)) return jsonResp(403, { error: 'Client portal users cannot view staff assignments.' }, origin);
      const r = await sbFetch<unknown[]>(env, `client_assignments?${wsEq}&client_id=eq.${encodeURIComponent(assignMatch[1])}`, {}, fetchImpl);
      return jsonResp(200, { assignments: r.ok ? r.data : [] }, origin);
    }
    if (assignMatch && request.method === 'POST') {
      if (!ctx.permissions.manageClients) return jsonResp(403, { error: 'Only owners/admins/managers can assign staff to clients.' }, origin);
      const body = await readBody();
      const row = {
        id: randomId('cas'),
        workspace_id: wsId,
        client_id: assignMatch[1],
        user_id: String(body.userId || ''),
        role: String(body.role || 'member'),
      };
      if (!row.user_id) return jsonResp(400, { error: 'userId required.' }, origin);
      await sbFetch(env, 'client_assignments?on_conflict=workspace_id,client_id,user_id', {
        method: 'POST',
        body: row,
        prefer: 'resolution=merge-duplicates,return=minimal',
      }, fetchImpl);
      await writeAudit(env, wsId, ctx.user, 'client.assigned', 'client_assignment', row.id, `Assigned ${row.user_id} to client ${row.client_id}`, fetchImpl);
      return jsonResp(201, { assignment: row }, origin);
    }

    const unassignMatch = url.pathname.match(/^\/api\/clients\/([^/]+)\/assignments\/([^/]+)$/);
    if (unassignMatch && request.method === 'DELETE') {
      if (!ctx.permissions.manageClients) return jsonResp(403, { error: 'Only owners/admins/managers can unassign staff.' }, origin);
      await sbFetch(env, `client_assignments?${wsEq}&client_id=eq.${encodeURIComponent(unassignMatch[1])}&user_id=eq.${encodeURIComponent(unassignMatch[2])}`, {
        method: 'DELETE',
        prefer: 'return=minimal',
      }, fetchImpl);
      await writeAudit(env, wsId, ctx.user, 'client.unassigned', 'client_assignment', unassignMatch[2], `Removed ${unassignMatch[2]} from client ${unassignMatch[1]}`, fetchImpl);
      return jsonResp(200, { ok: true, removed: true }, origin);
    }

    // --- Brands & Teams (Corporation) ---
    if (url.pathname === '/api/brands' && request.method === 'GET') {
      const r = await sbFetch<unknown[]>(env, `brands?${wsEq}&order=created_at.desc`, {}, fetchImpl);
      return jsonResp(200, { brands: r.ok ? r.data : [] }, origin);
    }
    if (url.pathname === '/api/brands' && request.method === 'POST') {
      if (!ctx.permissions.manageBrandsTeams) return jsonResp(403, { error: 'Insufficient permission to create brands.' }, origin);
      const body = await readBody();
      const row = { id: randomId('brd'), workspace_id: wsId, name: String(body.name || '').trim(), description: String(body.description || '') };
      if (!row.name) return jsonResp(400, { error: 'Brand name required.' }, origin);
      await sbFetch(env, 'brands', { method: 'POST', body: row, prefer: 'return=minimal' }, fetchImpl);
      await writeAudit(env, wsId, ctx.user, 'brand.created', 'brand', row.id, `Created brand "${row.name}"`, fetchImpl);
      return jsonResp(201, { brand: row }, origin);
    }

    if (url.pathname === '/api/teams' && request.method === 'GET') {
      const r = await sbFetch<unknown[]>(env, `teams?${wsEq}&order=created_at.desc`, {}, fetchImpl);
      return jsonResp(200, { teams: r.ok ? r.data : [] }, origin);
    }
    if (url.pathname === '/api/teams' && request.method === 'POST') {
      if (!ctx.permissions.manageBrandsTeams) return jsonResp(403, { error: 'Insufficient permission to create teams.' }, origin);
      const body = await readBody();
      const row = {
        id: randomId('tm'),
        workspace_id: wsId,
        name: String(body.name || '').trim(),
        department: String(body.department || 'General'),
        brand_id: body.brandId ? String(body.brandId) : null,
      };
      if (!row.name) return jsonResp(400, { error: 'Team name required.' }, origin);
      await sbFetch(env, 'teams', { method: 'POST', body: row, prefer: 'return=minimal' }, fetchImpl);
      await writeAudit(env, wsId, ctx.user, 'team.created', 'team', row.id, `Created team "${row.name}"`, fetchImpl);
      return jsonResp(201, { team: row }, origin);
    }

    const teamMemberMatch = url.pathname.match(/^\/api\/teams\/([^/]+)\/members$/);
    if (teamMemberMatch && request.method === 'POST') {
      if (!ctx.permissions.manageBrandsTeams) return jsonResp(403, { error: 'Insufficient permission to manage team members.' }, origin);
      const body = await readBody();
      const row = {
        id: randomId('tmm'),
        workspace_id: wsId,
        team_id: teamMemberMatch[1],
        user_id: String(body.userId || ''),
        role: String(body.role || 'member'),
      };
      if (!row.user_id) return jsonResp(400, { error: 'userId required.' }, origin);
      await sbFetch(env, 'team_memberships?on_conflict=workspace_id,team_id,user_id', {
        method: 'POST',
        body: row,
        prefer: 'resolution=merge-duplicates,return=minimal',
      }, fetchImpl);
      await writeAudit(env, wsId, ctx.user, 'team.member_added', 'team_membership', row.id, `Added ${row.user_id} to team ${row.team_id}`, fetchImpl);
      return jsonResp(201, { teamMember: row }, origin);
    }

    // --- Sites & Projects ---
    if (url.pathname === '/api/sites' && request.method === 'GET') {
      const r = await sbFetch<Array<Record<string, unknown>>>(env, `sites?${wsEq}&order=created_at.desc`, {}, fetchImpl);
      const rows = (r.ok && Array.isArray(r.data) ? r.data : []).filter((s) => canAccessClient(ctx, s.client_id as string | null));
      return jsonResp(200, { sites: rows }, origin);
    }
    if (url.pathname === '/api/sites' && request.method === 'POST') {
      if (!ctx.permissions.createRecords) return jsonResp(403, { error: 'Insufficient permission to add websites.' }, origin);
      const existing = await sbFetch<unknown[]>(env, `sites?${wsEq}&select=id`, {}, fetchImpl);
      const limit = checkNumericLimit(ctx.workspace.plan_id, 'websites', Array.isArray(existing.data) ? existing.data.length : 0);
      if (!limit.allowed) return jsonResp(402, { error: limit.message, code: 'PLAN_LIMIT' }, origin);
      const body = await readBody();
      const safe = validateSafePublicUrl(String(body.url || ''));
      if (!safe.ok) return jsonResp(400, { error: safe.reason, code: 'SSRF_BLOCKED' }, origin);
      const row = {
        id: randomId('sit'),
        workspace_id: wsId,
        client_id: body.clientId ? String(body.clientId) : null,
        brand_id: body.brandId ? String(body.brandId) : null,
        team_id: body.teamId ? String(body.teamId) : null,
        name: String(body.name || safe.url.origin),
        url: safe.url.toString(),
        niche: String(body.niche || ''),
        status: 'active',
      };
      if (!canAccessClient(ctx, row.client_id)) return jsonResp(403, { error: 'Not assigned to this client.' }, origin);
      await sbFetch(env, 'sites', { method: 'POST', body: row, prefer: 'return=minimal' }, fetchImpl);
      await writeAudit(env, wsId, ctx.user, 'site.created', 'site', row.id, `Added website ${row.url}`, fetchImpl);
      return jsonResp(201, { site: row }, origin);
    }

    if (url.pathname === '/api/projects' && request.method === 'GET') {
      const r = await sbFetch<Array<Record<string, unknown>>>(env, `projects?${wsEq}&order=created_at.desc`, {}, fetchImpl);
      const rows = (r.ok && Array.isArray(r.data) ? r.data : []).filter((p) => canAccessClient(ctx, p.client_id as string | null));
      return jsonResp(200, { projects: rows }, origin);
    }
    if (url.pathname === '/api/projects' && request.method === 'POST') {
      if (!ctx.permissions.createRecords) return jsonResp(403, { error: 'Insufficient permission to create projects.' }, origin);
      const body = await readBody();
      const safe = validateSafePublicUrl(String(body.url || ''));
      if (!safe.ok) return jsonResp(400, { error: safe.reason, code: 'SSRF_BLOCKED' }, origin);
      const row = {
        id: randomId('prj'),
        workspace_id: wsId,
        client_id: body.clientId ? String(body.clientId) : null,
        brand_id: body.brandId ? String(body.brandId) : null,
        team_id: body.teamId ? String(body.teamId) : null,
        site_id: body.siteId ? String(body.siteId) : null,
        name: String(body.name || safe.url.origin),
        url: safe.url.toString(),
        niche: String(body.niche || ''),
      };
      if (!canAccessClient(ctx, row.client_id)) return jsonResp(403, { error: 'Not assigned to this client.' }, origin);
      await sbFetch(env, 'projects', { method: 'POST', body: row, prefer: 'return=minimal' }, fetchImpl);
      return jsonResp(201, { project: row }, origin);
    }

    // --- TASK 3: Dashboard Aggregator (Individual / Agency / Client / Corporate) ---
    if (url.pathname === '/api/dashboard' && request.method === 'GET') {
      const filterClient = url.searchParams.get('client_id');
      const filterBrand = url.searchParams.get('brand_id');
      const filterSite = url.searchParams.get('site_id');
      const filterTeam = url.searchParams.get('team_id');

      if (filterClient && !canAccessClient(ctx, filterClient)) {
        return jsonResp(403, { error: 'Access denied to requested client.' }, origin);
      }

      const [clients, brands, teams, sites, projects, runs, reports, gp, pr, approvals, notifs, usage] = await Promise.all([
        sbFetch<Array<Record<string, unknown>>>(env, `clients?${wsEq}`, {}, fetchImpl),
        sbFetch<Array<Record<string, unknown>>>(env, `brands?${wsEq}`, {}, fetchImpl),
        sbFetch<Array<Record<string, unknown>>>(env, `teams?${wsEq}`, {}, fetchImpl),
        sbFetch<Array<Record<string, unknown>>>(env, `sites?${wsEq}`, {}, fetchImpl),
        sbFetch<Array<Record<string, unknown>>>(env, `projects?${wsEq}`, {}, fetchImpl),
        sbFetch<Array<Record<string, unknown>>>(env, `agent_runs?${wsEq}&order=started_at.desc`, {}, fetchImpl),
        sbFetch<Array<Record<string, unknown>>>(env, `reports?${wsEq}&order=created_at.desc`, {}, fetchImpl),
        sbFetch<Array<Record<string, unknown>>>(env, `guest_post_records?${wsEq}&order=updated_at.desc`, {}, fetchImpl),
        sbFetch<Array<Record<string, unknown>>>(env, `pr_records?${wsEq}&order=updated_at.desc`, {}, fetchImpl),
        sbFetch<Array<Record<string, unknown>>>(env, `approvals?${wsEq}&order=updated_at.desc`, {}, fetchImpl),
        sbFetch<Array<Record<string, unknown>>>(env, `notifications?${wsEq}&order=created_at.desc&limit=10`, {}, fetchImpl),
        getUsage(env, wsId, fetchImpl),
      ]);

      const scopeFilter = (arr: Array<Record<string, unknown>> | undefined) =>
        (Array.isArray(arr) ? arr : []).filter((r) => {
          if (!canAccessClient(ctx, r.client_id as string | null)) return false;
          if (filterClient && r.client_id !== filterClient) return false;
          if (filterBrand && r.brand_id !== filterBrand) return false;
          if (filterSite && r.site_id !== filterSite) return false;
          if (filterTeam && r.team_id !== filterTeam) return false;
          return true;
        });

      const fClients = (Array.isArray(clients.data) ? clients.data : [])
        .filter((c) => canAccessClient(ctx, String(c.id)))
        .map((c) => redactClientForRole(c, ctx.membership.role));
      const fSites = scopeFilter(sites.data);
      const fProjects = scopeFilter(projects.data);
      const fRuns = scopeFilter(runs.data);
      const fReports = scopeFilter(reports.data);
      const fGp = scopeFilter(gp.data).map((g) => redactGuestPostForRole(g, ctx.membership.role));
      const fPr = scopeFilter(pr.data);
      const fApprovals = scopeFilter(approvals.data);

      return jsonResp(200, {
        workspace: ctx.workspace,
        role: ctx.membership.role,
        plan: PLANS[ctx.workspace.plan_id] ?? PLANS.starter,
        usage,
        metrics: {
          clientsTotal: fClients.length,
          clientsActive: fClients.filter((c) => c.status === 'active').length,
          brands: Array.isArray(brands.data) ? brands.data.length : 0,
          teams: Array.isArray(teams.data) ? teams.data.length : 0,
          websites: fSites.length,
          projects: fProjects.length,
          activeRuns: fRuns.filter((r) => ['queued', 'planning', 'researching', 'collaborating', 'executing', 'verifying'].includes(String(r.status))).length,
          completedAudits: fReports.filter((r) => r.report_type === 'site_audit').length,
          reportsReady: fReports.length,
          pendingApprovals: fApprovals.filter((a) => a.status === 'awaiting_approval').length,
          guestPostOrders: fGp.filter((g) => g.record_type === 'order').length,
          prCampaigns: fPr.filter((p) => p.record_type === 'campaign').length,
          verifiedPlacements:
            fGp.filter((g) => g.status === 'verified').length +
            fPr.filter((p) => p.record_type === 'coverage' && p.status === 'verified').length,
        },
        pendingApprovalItems: fApprovals.filter((a) => a.status === 'awaiting_approval').slice(0, 6),
        recentRuns: fRuns.slice(0, 8),
        recentReports: fReports.slice(0, 6),
        notifications: Array.isArray(notifs.data) ? notifs.data : [],
      }, origin);
    }

    // --- Agent Runs (strict runId+workspaceId scoping for cancel!) ---
    if (url.pathname === '/api/agent-runs' && request.method === 'GET') {
      const r = await sbFetch<Array<Record<string, unknown>>>(env, `agent_runs?${wsEq}&order=started_at.desc`, {}, fetchImpl);
      const rows = (r.ok && Array.isArray(r.data) ? r.data : []).filter((row) => canAccessClient(ctx, row.client_id as string | null));
      return jsonResp(200, { runs: rows }, origin);
    }
    if (url.pathname === '/api/agent-runs' && request.method === 'POST') {
      if (!ctx.permissions.runAgents) return jsonResp(403, { error: 'Role cannot start agent runs.' }, origin);
      const usage = await getUsage(env, wsId, fetchImpl);
      const limit = checkNumericLimit(ctx.workspace.plan_id, 'agentRunsPerMonth', usage.agentRunsCount);
      if (!limit.allowed) return jsonResp(402, { error: limit.message, code: 'PLAN_LIMIT' }, origin);

      const body = await readBody();
      const row = {
        id: randomId('run'),
        workspace_id: wsId,
        user_id: ctx.user.id,
        client_id: body.clientId ? String(body.clientId) : null,
        brand_id: body.brandId ? String(body.brandId) : null,
        site_id: body.siteId ? String(body.siteId) : null,
        project_id: body.projectId ? String(body.projectId) : null,
        department: String(body.department || 'orchestrator'),
        goal: String(body.goal || ''),
        status: String(body.status || 'planning'),
        steps_json: Array.isArray(body.steps) ? body.steps : [],
        tool_calls_json: Array.isArray(body.toolCalls) ? body.toolCalls : [],
        evidence_json: Array.isArray(body.evidence) ? body.evidence : [],
        result_summary: String(body.resultSummary || ''),
      };
      if (!canAccessClient(ctx, row.client_id)) return jsonResp(403, { error: 'Not assigned to this client.' }, origin);
      await sbFetch(env, 'agent_runs', { method: 'POST', body: row, prefer: 'return=minimal' }, fetchImpl);
      await bumpUsage(env, wsId, 'agent_runs_count', fetchImpl);
      await writeAudit(env, wsId, ctx.user, 'agent_run.created', 'agent_run', row.id, `${row.department}: ${row.goal}`, fetchImpl);
      return jsonResp(201, { run: row }, origin);
    }

    const cancelRunMatch = url.pathname.match(/^\/api\/agent-runs\/([^/]+)\/cancel$/);
    if (cancelRunMatch && request.method === 'POST') {
      if (!ctx.permissions.runAgents) return jsonResp(403, { error: 'Insufficient permission to cancel run.' }, origin);
      const r = await sbFetch<unknown[]>(
        env,
        `agent_runs?${wsEq}&id=eq.${encodeURIComponent(cancelRunMatch[1])}`,
        { method: 'PATCH', body: { status: 'cancelled', completed_at: new Date().toISOString() }, prefer: 'return=representation' },
        fetchImpl,
      );
      if (!r.ok || !Array.isArray(r.data) || r.data.length === 0) return jsonResp(404, { error: 'Run not found in workspace.' }, origin);
      return jsonResp(200, { run: r.data[0] }, origin);
    }

    // --- Reports Library & Detail ---
    if (url.pathname === '/api/reports' && request.method === 'GET') {
      const q = (url.searchParams.get('q') || '').toLowerCase();
      const type = url.searchParams.get('type');
      const r = await sbFetch<Array<Record<string, unknown>>>(env, `reports?${wsEq}&order=created_at.desc`, {}, fetchImpl);
      const rows = (r.ok && Array.isArray(r.data) ? r.data : []).filter((rep) => {
        if (!canAccessClient(ctx, rep.client_id as string | null)) return false;
        if (type && type !== 'all' && rep.report_type !== type) return false;
        if (q && !`${rep.title} ${rep.summary} ${rep.report_type}`.toLowerCase().includes(q)) return false;
        return true;
      });
      return jsonResp(200, { reports: rows }, origin);
    }
    if (url.pathname === '/api/reports' && request.method === 'POST') {
      if (!ctx.permissions.createRecords) return jsonResp(403, { error: 'Insufficient permission.' }, origin);
      const usage = await getUsage(env, wsId, fetchImpl);
      const limit = checkNumericLimit(ctx.workspace.plan_id, 'reportsPerMonth', usage.reportsCount);
      if (!limit.allowed) return jsonResp(402, { error: limit.message, code: 'PLAN_LIMIT' }, origin);

      const body = await readBody();
      const row = {
        id: randomId('rep'),
        workspace_id: wsId,
        client_id: body.clientId ? String(body.clientId) : null,
        brand_id: body.brandId ? String(body.brandId) : null,
        site_id: body.siteId ? String(body.siteId) : null,
        department: String(body.department || 'technical-seo'),
        agent_run_id: body.agentRunId ? String(body.agentRunId) : null,
        report_type: String(body.reportType || 'site_audit'),
        title: String(body.title || 'SEO Report'),
        summary: String(body.summary || ''),
        findings_json: Array.isArray(body.findings) ? body.findings : [],
        evidence_json: Array.isArray(body.evidence) ? body.evidence : [],
        recommendations_json: Array.isArray(body.recommendations) ? body.recommendations : [],
        source_status: String(body.sourceStatus || 'LOCAL'),
        created_by: ctx.user.id,
      };
      if (!canAccessClient(ctx, row.client_id)) return jsonResp(403, { error: 'Not assigned to this client.' }, origin);
      await sbFetch(env, 'reports', { method: 'POST', body: row, prefer: 'return=minimal' }, fetchImpl);
      await bumpUsage(env, wsId, 'reports_count', fetchImpl);
      return jsonResp(201, { report: row }, origin);
    }
    const repDetailMatch = url.pathname.match(/^\/api\/reports\/([^/]+)$/);
    if (repDetailMatch && request.method === 'GET') {
      const r = await sbFetch<Array<Record<string, unknown>>>(env, `reports?${wsEq}&id=eq.${encodeURIComponent(repDetailMatch[1])}&limit=1`, {}, fetchImpl);
      const rep = r.ok ? r.data[0] : undefined;
      if (!rep || !canAccessClient(ctx, rep.client_id as string | null)) return jsonResp(404, { error: 'Report not found.' }, origin);
      return jsonResp(200, { report: rep }, origin);
    }

    // --- Guest-Post Records (with private agency redaction!) ---
    if (url.pathname === '/api/guest-posts' && request.method === 'GET') {
      const r = await sbFetch<Array<Record<string, unknown>>>(env, `guest_post_records?${wsEq}&order=updated_at.desc`, {}, fetchImpl);
      const rows = (r.ok && Array.isArray(r.data) ? r.data : [])
        .filter((g) => canAccessClient(ctx, g.client_id as string | null))
        .map((g) => redactGuestPostForRole(g, ctx.membership.role));
      return jsonResp(200, { records: rows }, origin);
    }
    if (url.pathname === '/api/guest-posts' && request.method === 'POST') {
      if (!ctx.permissions.createRecords) return jsonResp(403, { error: 'Insufficient permission.' }, origin);
      const body = await readBody();
      const row = {
        id: randomId('gp'),
        workspace_id: wsId,
        client_id: body.clientId ? String(body.clientId) : null,
        brand_id: body.brandId ? String(body.brandId) : null,
        site_id: body.siteId ? String(body.siteId) : null,
        record_type: String(body.recordType || 'opportunity'),
        title: String(body.title || body.publisherDomain || 'Guest Post Opportunity'),
        publisher_domain: String(body.publisherDomain || ''),
        contact_email: body.contactEmail ? String(body.contactEmail) : null,
        contact_status: body.contactEmail ? String(body.contactStatus || 'unverified') : 'unavailable',
        target_url: String(body.targetUrl || ''),
        anchor_text: String(body.anchorText || ''),
        pitch_summary: String(body.pitchSummary || ''),
        client_price: body.clientPrice !== undefined && body.clientPrice !== '' ? Number(body.clientPrice) : null,
        wholesale_price: body.wholesalePrice !== undefined && body.wholesalePrice !== '' ? Number(body.wholesalePrice) : null,
        private_agency_notes: String(body.privateAgencyNotes || ''),
        link_attribute: String(body.linkAttribute || 'unknown'),
        status: String(body.status || 'discovered'),
        timeline_json: [{ event: 'Record created', by: ctx.user.email, at: new Date().toISOString() }],
        created_by: ctx.user.id,
      };
      if (!canAccessClient(ctx, row.client_id)) return jsonResp(403, { error: 'Not assigned to this client.' }, origin);
      await sbFetch(env, 'guest_post_records', { method: 'POST', body: row, prefer: 'return=minimal' }, fetchImpl);
      return jsonResp(201, { record: redactGuestPostForRole(row, ctx.membership.role) }, origin);
    }

    const gpDetailMatch = url.pathname.match(/^\/api\/guest-posts\/([^/]+)$/);
    if (gpDetailMatch && request.method === 'GET') {
      const r = await sbFetch<Array<Record<string, unknown>>>(env, `guest_post_records?${wsEq}&id=eq.${encodeURIComponent(gpDetailMatch[1])}&limit=1`, {}, fetchImpl);
      const rec = r.ok ? r.data[0] : undefined;
      if (!rec || !canAccessClient(ctx, rec.client_id as string | null)) return jsonResp(404, { error: 'Guest-post record not found.' }, origin);
      return jsonResp(200, { record: redactGuestPostForRole(rec, ctx.membership.role) }, origin);
    }
    if (gpDetailMatch && request.method === 'PATCH') {
      if (!ctx.permissions.createRecords) return jsonResp(403, { error: 'Insufficient permission to update guest-post record.' }, origin);
      const r = await sbFetch<Array<Record<string, unknown>>>(env, `guest_post_records?${wsEq}&id=eq.${encodeURIComponent(gpDetailMatch[1])}&limit=1`, {}, fetchImpl);
      const rec = r.ok ? r.data[0] : undefined;
      if (!rec || !canAccessClient(ctx, rec.client_id as string | null)) return jsonResp(404, { error: 'Guest-post record not found.' }, origin);
      const body = await readBody();
      const timeline = Array.isArray(rec.timeline_json) ? [...rec.timeline_json] : [];
      timeline.push({ event: String(body.timelineEvent || `Updated status to ${body.status ?? rec.status}`), by: ctx.user.email, at: new Date().toISOString() });
      const patch: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
        timeline_json: timeline,
      };
      if (body.status !== undefined) patch.status = String(body.status);
      if (body.recordType !== undefined) patch.record_type = String(body.recordType);
      if (body.contactEmail !== undefined) patch.contact_email = body.contactEmail ? String(body.contactEmail) : null;
      if (body.contactStatus !== undefined) patch.contact_status = String(body.contactStatus);
      if (body.clientPrice !== undefined) patch.client_price = body.clientPrice === '' || body.clientPrice === null ? null : Number(body.clientPrice);
      if (body.wholesalePrice !== undefined && ctx.permissions.viewPrivateAgencyData) {
        patch.wholesale_price = body.wholesalePrice === '' || body.wholesalePrice === null ? null : Number(body.wholesalePrice);
      }
      if (body.privateAgencyNotes !== undefined && ctx.permissions.viewPrivateAgencyData) {
        patch.private_agency_notes = String(body.privateAgencyNotes);
      }
      if (body.publishedUrl !== undefined) patch.published_url = String(body.publishedUrl);
      if (body.verificationStatus !== undefined) patch.verification_status = String(body.verificationStatus);
      await sbFetch(env, `guest_post_records?${wsEq}&id=eq.${encodeURIComponent(gpDetailMatch[1])}`, { method: 'PATCH', body: patch, prefer: 'return=minimal' }, fetchImpl);
      return jsonResp(200, { record: redactGuestPostForRole({ ...rec, ...patch }, ctx.membership.role) }, origin);
    }

    // --- Digital PR Records ---
    if (url.pathname === '/api/pr-records' && request.method === 'GET') {
      const r = await sbFetch<Array<Record<string, unknown>>>(env, `pr_records?${wsEq}&order=updated_at.desc`, {}, fetchImpl);
      const rows = (r.ok && Array.isArray(r.data) ? r.data : []).filter((p) => canAccessClient(ctx, p.client_id as string | null));
      return jsonResp(200, { records: rows }, origin);
    }
    if (url.pathname === '/api/pr-records' && request.method === 'POST') {
      if (!ctx.permissions.createRecords) return jsonResp(403, { error: 'Insufficient permission.' }, origin);
      const body = await readBody();
      const row = {
        id: randomId('pr'),
        workspace_id: wsId,
        client_id: body.clientId ? String(body.clientId) : null,
        brand_id: body.brandId ? String(body.brandId) : null,
        site_id: body.siteId ? String(body.siteId) : null,
        record_type: String(body.recordType || 'campaign'),
        title: String(body.title || 'Digital PR Campaign'),
        outlet_name: String(body.outletName || ''),
        contact_email: body.contactEmail ? String(body.contactEmail) : null,
        contact_status: body.contactEmail ? String(body.contactStatus || 'unverified') : 'unavailable',
        coverage_kind: String(body.coverageKind || 'unknown'),
        summary: String(body.summary || ''),
        draft_body: String(body.draftBody || ''),
        status: String(body.status || 'draft'),
        timeline_json: [{ event: 'PR record created', by: ctx.user.email, at: new Date().toISOString() }],
        created_by: ctx.user.id,
      };
      if (!canAccessClient(ctx, row.client_id)) return jsonResp(403, { error: 'Not assigned to this client.' }, origin);
      await sbFetch(env, 'pr_records', { method: 'POST', body: row, prefer: 'return=minimal' }, fetchImpl);
      return jsonResp(201, { record: row }, origin);
    }

    const prDetailMatch = url.pathname.match(/^\/api\/pr-records\/([^/]+)$/);
    if (prDetailMatch && request.method === 'GET') {
      const r = await sbFetch<Array<Record<string, unknown>>>(env, `pr_records?${wsEq}&id=eq.${encodeURIComponent(prDetailMatch[1])}&limit=1`, {}, fetchImpl);
      const rec = r.ok ? r.data[0] : undefined;
      if (!rec || !canAccessClient(ctx, rec.client_id as string | null)) return jsonResp(404, { error: 'PR record not found.' }, origin);
      return jsonResp(200, { record: rec }, origin);
    }
    if (prDetailMatch && request.method === 'PATCH') {
      if (!ctx.permissions.createRecords) return jsonResp(403, { error: 'Insufficient permission to update PR record.' }, origin);
      const r = await sbFetch<Array<Record<string, unknown>>>(env, `pr_records?${wsEq}&id=eq.${encodeURIComponent(prDetailMatch[1])}&limit=1`, {}, fetchImpl);
      const rec = r.ok ? r.data[0] : undefined;
      if (!rec || !canAccessClient(ctx, rec.client_id as string | null)) return jsonResp(404, { error: 'PR record not found.' }, origin);
      const body = await readBody();
      const timeline = Array.isArray(rec.timeline_json) ? [...rec.timeline_json] : [];
      timeline.push({ event: String(body.timelineEvent || `Updated status to ${body.status ?? rec.status}`), by: ctx.user.email, at: new Date().toISOString() });
      const patch: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
        timeline_json: timeline,
      };
      if (body.status !== undefined) patch.status = String(body.status);
      if (body.coverageKind !== undefined) patch.coverage_kind = String(body.coverageKind);
      if (body.coverageUrl !== undefined) patch.coverage_url = String(body.coverageUrl);
      if (body.draftBody !== undefined) patch.draft_body = String(body.draftBody);
      await sbFetch(env, `pr_records?${wsEq}&id=eq.${encodeURIComponent(prDetailMatch[1])}`, { method: 'PATCH', body: patch, prefer: 'return=minimal' }, fetchImpl);
      return jsonResp(200, { record: { ...rec, ...patch } }, origin);
    }

    // --- TASK 4: Version-Bound One-Click Approval System ---
    if (url.pathname === '/api/approvals' && request.method === 'GET') {
      const r = await sbFetch<Array<Record<string, unknown>>>(env, `approvals?${wsEq}&order=updated_at.desc`, {}, fetchImpl);
      const rows = (r.ok && Array.isArray(r.data) ? r.data : []).filter((a) => canAccessClient(ctx, a.client_id as string | null));
      return jsonResp(200, { approvals: rows }, origin);
    }
    if (url.pathname === '/api/approvals' && request.method === 'POST') {
      if (!ctx.permissions.createRecords) return jsonResp(403, { error: 'Insufficient permission.' }, origin);
      const body = await readBody();
      const coreFields = {
        proposed_action: String(body.proposedAction || body.title || ''),
        recipient: String(body.recipient || ''),
        outlet_name: String(body.outletName || ''),
        target_url: String(body.targetUrl || ''),
        anchor_text: String(body.anchorText || ''),
        pitch_summary: String(body.pitchSummary || ''),
        price: body.price !== undefined && body.price !== '' && body.price !== null ? Number(body.price) : null,
        terms: String(body.terms || ''),
        action_scope: String(body.actionScope || 'single_action'),
      };
      const payload_hash = await hashApprovalPayload(coreFields);
      const row = {
        id: randomId('apr'),
        workspace_id: wsId,
        client_id: body.clientId ? String(body.clientId) : null,
        brand_id: body.brandId ? String(body.brandId) : null,
        site_id: body.siteId ? String(body.siteId) : null,
        agent_run_id: body.agentRunId ? String(body.agentRunId) : null,
        related_record_type: body.relatedRecordType ? String(body.relatedRecordType) : null,
        related_record_id: body.relatedRecordId ? String(body.relatedRecordId) : null,
        title: String(body.title || 'Approval required'),
        reason: String(body.reason || ''),
        contact_status: coreFields.recipient ? String(body.contactStatus || 'unverified') : 'unavailable',
        target_website: String(body.targetWebsite || ''),
        budget_limit: body.budgetLimit !== undefined && body.budgetLimit !== null ? Number(body.budgetLimit) : null,
        risks_json: Array.isArray(body.risks) ? body.risks : [],
        evidence_json: Array.isArray(body.evidence) ? body.evidence : [],
        approval_tier: String(body.approvalTier || (ctx.workspace.type === 'agency' ? 'agency_internal' : ctx.workspace.type === 'corporation' ? 'corporate_manager' : 'owner')),
        requested_by_agent: String(body.requestedByAgent || 'orchestrator'),
        ...coreFields,
        version: 1,
        payload_hash,
        status: 'awaiting_approval',
        expires_at: body.expiresAt ? String(body.expiresAt) : new Date(Date.now() + 72 * 3600_000).toISOString(),
      };
      if (!canAccessClient(ctx, row.client_id)) return jsonResp(403, { error: 'Not assigned to this client.' }, origin);
      await sbFetch(env, 'approvals', { method: 'POST', body: row, prefer: 'return=minimal' }, fetchImpl);
      await writeNotification(env, wsId, 'approval_needed', `Approval needed: ${row.title}`, row.reason || row.proposed_action, '#/app/approvals', fetchImpl);
      await writeAudit(env, wsId, ctx.user, 'approval.created', 'approval', row.id, `${row.title} (v1)`, fetchImpl);
      return jsonResp(201, { approval: row }, origin);
    }

    // Edit approval -> bumps version, recalculates hash, invalidates prior approval!
    const editAprMatch = url.pathname.match(/^\/api\/approvals\/([^/]+)$/);
    if (editAprMatch && request.method === 'PATCH') {
      if (!ctx.permissions.createRecords && !ctx.permissions.approveInternal) {
        return jsonResp(403, { error: 'Insufficient permission to edit approval.' }, origin);
      }
      const existingRes = await sbFetch<Array<Record<string, unknown>>>(env, `approvals?${wsEq}&id=eq.${encodeURIComponent(editAprMatch[1])}&limit=1`, {}, fetchImpl);
      const existing = existingRes.ok ? existingRes.data[0] : undefined;
      if (!existing || !canAccessClient(ctx, existing.client_id as string | null)) return jsonResp(404, { error: 'Approval not found.' }, origin);

      const body = await readBody();
      const updatedCore = {
        proposed_action: body.proposedAction !== undefined ? String(body.proposedAction) : existing.proposed_action,
        recipient: body.recipient !== undefined ? String(body.recipient) : existing.recipient,
        outlet_name: body.outletName !== undefined ? String(body.outletName) : existing.outlet_name,
        target_url: body.targetUrl !== undefined ? String(body.targetUrl) : existing.target_url,
        anchor_text: body.anchorText !== undefined ? String(body.anchorText) : existing.anchor_text,
        pitch_summary: body.pitchSummary !== undefined ? String(body.pitchSummary) : existing.pitch_summary,
        price: body.price !== undefined ? (body.price === null || body.price === '' ? null : Number(body.price)) : existing.price,
        terms: body.terms !== undefined ? String(body.terms) : existing.terms,
        action_scope: body.actionScope !== undefined ? String(body.actionScope) : existing.action_scope,
      };
      const newHash = await hashApprovalPayload(updatedCore);
      const changed = newHash !== String(existing.payload_hash);
      const newVersion = changed ? Number(existing.version || 1) + 1 : Number(existing.version || 1);
      const patch = {
        ...updatedCore,
        version: newVersion,
        payload_hash: newHash,
        status: changed ? 'awaiting_approval' : existing.status,
        decided_by: changed ? null : existing.decided_by,
        decided_at: changed ? null : existing.decided_at,
        updated_at: new Date().toISOString(),
      };
      await sbFetch(env, `approvals?${wsEq}&id=eq.${encodeURIComponent(editAprMatch[1])}`, { method: 'PATCH', body: patch, prefer: 'return=minimal' }, fetchImpl);
      if (changed) {
        await writeAudit(env, wsId, ctx.user, 'approval.edited_reapproval_required', 'approval', editAprMatch[1], `Proposal changed — bumped to v${newVersion}; fresh approval required`, fetchImpl);
      }
      return jsonResp(200, { approval: { ...existing, ...patch }, requiresReapproval: changed }, origin);
    }

    // Decide approval (Approve & Continue / Reject) with idempotency, hash check, expiry, budget & workflow resume!
    const decideAprMatch = url.pathname.match(/^\/api\/approvals\/([^/]+)\/decide$/);
    if (decideAprMatch && request.method === 'POST') {
      const aprId = decideAprMatch[1];
      const idemKey = request.headers.get('Idempotency-Key');
      if (idemKey) {
        const cached = await sbFetch<Array<{ response_json: unknown }>>(
          env,
          `idempotency_keys?${wsEq}&scope=eq.approval_decide&idem_key=eq.${encodeURIComponent(idemKey)}&limit=1`,
          {},
          fetchImpl,
        );
        if (cached.ok && cached.data[0]) {
          return jsonResp(200, { ...(cached.data[0].response_json as Record<string, unknown>), idempotentReplay: true }, origin);
        }
      }

      const res = await sbFetch<Array<Record<string, unknown>>>(env, `approvals?${wsEq}&id=eq.${encodeURIComponent(aprId)}&limit=1`, {}, fetchImpl);
      const apr = res.ok ? res.data[0] : undefined;
      if (!apr || !canAccessClient(ctx, apr.client_id as string | null)) return jsonResp(404, { error: 'Approval not found.' }, origin);

      // Role check by tier
      const tier = String(apr.approval_tier || 'owner');
      const allowedToDecide =
        tier === 'client'
          ? ctx.permissions.approveClient || ctx.permissions.approveInternal
          : ctx.permissions.approveInternal;
      if (!allowedToDecide) return jsonResp(403, { error: `Your role (${ctx.membership.role}) cannot decide a ${tier} approval.` }, origin);

      if (new Date(String(apr.expires_at)).getTime() < Date.now()) {
        await sbFetch(env, `approvals?${wsEq}&id=eq.${encodeURIComponent(aprId)}`, { method: 'PATCH', body: { status: 'expired', updated_at: new Date().toISOString() }, prefer: 'return=minimal' }, fetchImpl);
        return jsonResp(409, { error: 'Approval has expired. Request a new approval.', code: 'APPROVAL_EXPIRED' }, origin);
      }

      const body = await readBody();
      const expectedHash = body.expectedHash ? String(body.expectedHash) : null;
      const computedHash = await hashApprovalPayload(approvalHashInput(apr));
      if ((expectedHash && expectedHash !== String(apr.payload_hash)) || computedHash !== String(apr.payload_hash)) {
        return jsonResp(409, { error: 'Approval payload changed since you viewed it. Please review the updated version.', code: 'HASH_MISMATCH' }, origin);
      }

      const price = apr.price !== null && apr.price !== undefined ? Number(apr.price) : null;
      if (price !== null && ctx.membership.approval_budget_limit !== null && price > Number(ctx.membership.approval_budget_limit)) {
        return jsonResp(403, { error: `Price $${price} exceeds your approval authority ($${ctx.membership.approval_budget_limit}).`, code: 'BUDGET_LIMIT' }, origin);
      }

      const decision = body.decision === 'approved' ? 'approved' : 'rejected';
      const now = new Date().toISOString();
      const patch = {
        status: decision,
        decided_by: ctx.user.id,
        decision_note: String(body.note || ''),
        decided_at: now,
        updated_at: now,
      };
      await sbFetch(env, `approvals?${wsEq}&id=eq.${encodeURIComponent(aprId)}`, { method: 'PATCH', body: patch, prefer: 'return=minimal' }, fetchImpl);

      // Resume or halt linked workflow run!
      let resumedRun = false;
      if (apr.agent_run_id) {
        const nextStatus = decision === 'approved' ? 'executing' : 'warning';
        await sbFetch(env, `agent_runs?${wsEq}&id=eq.${encodeURIComponent(String(apr.agent_run_id))}`, {
          method: 'PATCH',
          body: { status: nextStatus, result_summary: decision === 'approved' ? 'Approval granted — workflow resumed.' : 'Approval rejected — action halted.' },
          prefer: 'return=minimal',
        }, fetchImpl);
        resumedRun = true;
      }

      await writeAudit(env, wsId, ctx.user, `approval.${decision}`, 'approval', aprId, `${String(apr.title)} (v${apr.version})`, fetchImpl);
      const responsePayload = { ok: true, approval: { ...apr, ...patch }, resumedRun };
      if (idemKey) {
        await sbFetch(env, 'idempotency_keys', {
          method: 'POST',
          body: { id: randomId('idm'), workspace_id: wsId, scope: 'approval_decide', idem_key: idemKey, response_json: responsePayload },
          prefer: 'return=minimal',
        }, fetchImpl);
      }
      return jsonResp(200, responsePayload, origin);
    }

    const revokeAprMatch = url.pathname.match(/^\/api\/approvals\/([^/]+)\/revoke$/);
    if (revokeAprMatch && request.method === 'POST') {
      if (!ctx.permissions.approveInternal) return jsonResp(403, { error: 'Insufficient permission to revoke approval.' }, origin);
      await sbFetch(env, `approvals?${wsEq}&id=eq.${encodeURIComponent(revokeAprMatch[1])}`, {
        method: 'PATCH',
        body: { status: 'revoked', updated_at: new Date().toISOString() },
        prefer: 'return=minimal',
      }, fetchImpl);
      await writeAudit(env, wsId, ctx.user, 'approval.revoked', 'approval', revokeAprMatch[1], 'Approval revoked', fetchImpl);
      return jsonResp(200, { ok: true, status: 'revoked' }, origin);
    }

    // --- Integrations Vault (hidden from client portal!) ---
    if (url.pathname === '/api/integrations' && request.method === 'GET') {
      if (!ctx.permissions.viewPrivateAgencyData) return jsonResp(403, { error: 'Client portal cannot view workspace credentials.' }, origin);
      const r = await sbFetch<unknown[]>(env, `integration_secrets?${wsEq}&select=provider,redacted_hint,updated_at`, {}, fetchImpl);
      return jsonResp(200, { integrations: r.ok ? r.data : [] }, origin);
    }
    if (url.pathname === '/api/integrations' && request.method === 'POST') {
      if (!ctx.permissions.manageIntegrations) return jsonResp(403, { error: 'Only owners/admins can manage integrations.' }, origin);
      if (!env.ENCRYPTION_KEY) return jsonResp(503, { error: 'ENCRYPTION_KEY missing on Worker.' }, origin);
      if (!(PLANS[ctx.workspace.plan_id]?.limits.integrations)) {
        return jsonResp(402, { error: 'Integrations require Solo plan or higher (proposed).', code: 'PLAN_LIMIT' }, origin);
      }
      const body = await readBody();
      const provider = String(body.provider || '').trim();
      const apiKey = String(body.apiKey || '').trim();
      if (!provider || !apiKey) return jsonResp(400, { error: 'provider and apiKey required.' }, origin);
      const encrypted_value = await encryptSecret(apiKey, env.ENCRYPTION_KEY);
      const redacted_hint = redactSecret(apiKey);
      const updated_at = new Date().toISOString();
      await sbFetch(env, 'integration_secrets?on_conflict=workspace_id,provider', {
        method: 'POST',
        body: { id: randomId('sec'), workspace_id: wsId, provider, encrypted_value, redacted_hint, updated_at },
        prefer: 'resolution=merge-duplicates,return=minimal',
      }, fetchImpl);
      await writeAudit(env, wsId, ctx.user, 'integration.connected', 'integration', provider, `Stored encrypted secret (${redacted_hint})`, fetchImpl);
      return jsonResp(201, { integration: { provider, redacted_hint, updated_at } }, origin);
    }
    const delIntMatch = url.pathname.match(/^\/api\/integrations\/([^/]+)$/);
    if (delIntMatch && request.method === 'DELETE') {
      if (!ctx.permissions.manageIntegrations) return jsonResp(403, { error: 'Only owners/admins can disconnect integrations.' }, origin);
      await sbFetch(env, `integration_secrets?${wsEq}&provider=eq.${encodeURIComponent(decodeURIComponent(delIntMatch[1]))}`, { method: 'DELETE' }, fetchImpl);
      await writeAudit(env, wsId, ctx.user, 'integration.disconnected', 'integration', delIntMatch[1], 'Secret deleted', fetchImpl);
      return jsonResp(200, { removed: true }, origin);
    }

    // --- BYOK Model Router ---
    if (url.pathname === '/api/agents/plan' && request.method === 'POST') {
      if (!ctx.permissions.runAgents) return jsonResp(403, { error: 'Insufficient permission.' }, origin);
      if (!env.ENCRYPTION_KEY) return jsonResp(503, { error: 'ENCRYPTION_KEY missing on Worker.' }, origin);
      const body = await readBody();
      const provider = String(body.provider || 'openai');
      const r = await sbFetch<Array<{ encrypted_value: string }>>(env, `integration_secrets?${wsEq}&provider=eq.${encodeURIComponent(provider)}&select=encrypted_value&limit=1`, {}, fetchImpl);
      if (!r.ok || !r.data[0]) return jsonResp(424, { error: `Provider "${provider}" is not connected.`, status: 'NEEDS_CONNECTION' }, origin);
      const apiKey = await decryptSecret(r.data[0].encrypted_value, env.ENCRYPTION_KEY);
      const out = await callModelProvider(provider, String(body.model || 'gpt-4o-mini'), apiKey, String(body.prompt || ''), fetchImpl);
      return jsonResp(out.ok ? 200 : 502, out, origin);
    }

    // --- Notifications, Usage & Audit Logs ---
    if (url.pathname === '/api/notifications' && request.method === 'GET') {
      const r = await sbFetch<unknown[]>(env, `notifications?${wsEq}&order=created_at.desc&limit=50`, {}, fetchImpl);
      return jsonResp(200, { notifications: r.ok ? r.data : [] }, origin);
    }
    const readNotifMatch = url.pathname.match(/^\/api\/notifications\/([^/]+)\/read$/);
    if (readNotifMatch && request.method === 'POST') {
      await sbFetch(env, `notifications?${wsEq}&id=eq.${encodeURIComponent(readNotifMatch[1])}`, { method: 'PATCH', body: { read_at: new Date().toISOString() }, prefer: 'return=minimal' }, fetchImpl);
      return jsonResp(200, { ok: true }, origin);
    }

    if (url.pathname === '/api/usage' && request.method === 'GET') {
      const usage = await getUsage(env, wsId, fetchImpl);
      return jsonResp(200, {
        billingConnected: false,
        billingNote: 'Proposed plans only — payments/checkout are coming soon.',
        plan: PLANS[ctx.workspace.plan_id] ?? PLANS.starter,
        usage,
        allPlans: Object.values(PLANS),
      }, origin);
    }

    if (url.pathname === '/api/audit-logs' && request.method === 'GET') {
      if (isClientPortalRole(ctx.membership.role)) return jsonResp(403, { error: 'Client portal cannot access internal audit log.' }, origin);
      const r = await sbFetch<unknown[]>(env, `audit_logs?${wsEq}&order=created_at.desc&limit=100`, {}, fetchImpl);
      return jsonResp(200, { logs: r.ok ? r.data : [] }, origin);
    }

    // --- Real SSRF-Safe Crawls, Findings, Evidence & Action Plans ---
    if (url.pathname === '/api/crawls' && request.method === 'GET') {
      const r = await sbFetch<unknown[]>(env, `crawl_runs?${wsEq}&order=started_at.desc&limit=50`, {}, fetchImpl);
      return jsonResp(200, { crawls: r.ok ? r.data : [] }, origin);
    }
    if (url.pathname === '/api/crawls' && request.method === 'POST') {
      if (!ctx.permissions.runAgents) return jsonResp(403, { error: 'Insufficient permission to run site crawls.' }, origin);
      const body = await readBody();
      const targetUrl = String(body.url || '').trim();
      const projectId = body.projectId ? String(body.projectId) : null;
      const siteId = body.siteId ? String(body.siteId) : null;
      const urlCheck = validateSafePublicUrl(targetUrl);
      if (!urlCheck.ok) {
        return jsonResp(400, { error: `SSRF guard blocked URL: ${urlCheck.reason}`, code: 'SSRF_BLOCKED' }, origin);
      }

      const crawlId = randomId('crw');
      const runId = randomId('run');
      const startedAt = new Date().toISOString();
      await sbFetch(env, 'crawl_runs', {
        method: 'POST',
        body: {
          id: crawlId,
          workspace_id: wsId,
          project_id: projectId,
          site_id: siteId,
          target_url: urlCheck.url.toString(),
          status: 'running',
          pages_crawled: 0,
          findings_count: 0,
          started_by: ctx.user.id,
          started_at: startedAt,
        },
        prefer: 'return=minimal',
      }, fetchImpl);
      await sbFetch(env, 'workflow_events', {
        method: 'POST',
        body: {
          id: randomId('evt'),
          workspace_id: wsId,
          run_id: runId,
          department: 'site-intelligence',
          type: 'crawl.started',
          message: `Started SSRF-safe crawl for ${urlCheck.url.toString()}`,
        },
        prefer: 'return=minimal',
      }, fetchImpl);

      const fetched = await safeFetchHtml(urlCheck.url.toString(), fetchImpl);
      if (!fetched.ok) {
        const failedAt = new Date().toISOString();
        await sbFetch(env, `crawl_runs?${wsEq}&id=eq.${encodeURIComponent(crawlId)}`, {
          method: 'PATCH',
          body: { status: 'failed', error_message: fetched.error, completed_at: failedAt },
          prefer: 'return=minimal',
        }, fetchImpl);
        await sbFetch(env, 'workflow_events', {
          method: 'POST',
          body: {
            id: randomId('evt'),
            workspace_id: wsId,
            run_id: runId,
            department: 'site-intelligence',
            type: 'crawl.failed',
            message: `Crawl failed: ${fetched.error}`,
          },
          prefer: 'return=minimal',
        }, fetchImpl);
        return jsonResp(502, { crawlId, status: 'failed', error: fetched.error }, origin);
      }

      const signals = extractHtmlSignals(fetched.finalUrl, fetched.status, fetched.contentType, fetched.html);
      const pageId = randomId('pg');
      await sbFetch(env, 'crawl_pages', {
        method: 'POST',
        body: { id: pageId, workspace_id: wsId, crawl_run_id: crawlId, ...signals },
        prefer: 'return=minimal',
      }, fetchImpl);

      const derived = deriveFindingsFromSignals(signals);
      const savedFindings: Array<Record<string, unknown>> = [];
      const savedEvidence: Array<Record<string, unknown>> = [];
      for (const f of derived) {
        const findingId = randomId('fnd');
        const findingRow = {
          id: findingId,
          workspace_id: wsId,
          project_id: projectId,
          crawl_run_id: crawlId,
          category: f.category,
          severity: f.severity,
          title: f.title,
          description: f.description,
          recommendation: f.recommendation,
          affected_url: f.affected_url,
          status: 'open',
        };
        await sbFetch(env, 'findings', { method: 'POST', body: findingRow, prefer: 'return=minimal' }, fetchImpl);
        savedFindings.push(findingRow);

        const evRow = {
          id: randomId('evd'),
          workspace_id: wsId,
          project_id: projectId,
          crawl_run_id: crawlId,
          finding_id: findingId,
          source_url: f.affected_url,
          signal_type: f.signal_type,
          snippet: f.evidence_snippet,
          metadata_json: { http_status: signals.http_status },
        };
        await sbFetch(env, 'evidence', { method: 'POST', body: evRow, prefer: 'return=minimal' }, fetchImpl);
        savedEvidence.push(evRow);
      }

      const completedAt = new Date().toISOString();
      const summary = `Crawled ${signals.url} (HTTP ${signals.http_status}): ${savedFindings.length} finding(s), ${signals.word_count} words.`;
      await sbFetch(env, `crawl_runs?${wsEq}&id=eq.${encodeURIComponent(crawlId)}`, {
        method: 'PATCH',
        body: {
          status: 'completed',
          pages_crawled: 1,
          findings_count: savedFindings.length,
          summary,
          completed_at: completedAt,
        },
        prefer: 'return=minimal',
      }, fetchImpl);
      await sbFetch(env, 'workflow_events', {
        method: 'POST',
        body: {
          id: randomId('evt'),
          workspace_id: wsId,
          run_id: runId,
          department: 'technical-seo',
          type: 'crawl.completed',
          message: summary,
        },
        prefer: 'return=minimal',
      }, fetchImpl);
      await bumpUsage(env, wsId, 'agent_runs_count', fetchImpl);
      await writeAudit(env, wsId, ctx.user, 'crawl.completed', 'crawl_run', crawlId, summary, fetchImpl);

      return jsonResp(201, {
        crawl: {
          id: crawlId,
          project_id: projectId,
          site_id: siteId,
          target_url: signals.url,
          status: 'completed',
          pages_crawled: 1,
          findings_count: savedFindings.length,
          summary,
          started_at: startedAt,
          completed_at: completedAt,
        },
        page: { id: pageId, ...signals },
        findings: savedFindings,
        evidence: savedEvidence,
      }, origin);
    }

    if (url.pathname === '/api/findings' && request.method === 'GET') {
      const crawlFilter = url.searchParams.get('crawl_run_id');
      const extra = crawlFilter ? `&crawl_run_id=eq.${encodeURIComponent(crawlFilter)}` : '';
      const r = await sbFetch<unknown[]>(env, `findings?${wsEq}${extra}&order=created_at.desc&limit=100`, {}, fetchImpl);
      return jsonResp(200, { findings: r.ok ? r.data : [] }, origin);
    }

    if (url.pathname === '/api/evidence' && request.method === 'GET') {
      const crawlFilter = url.searchParams.get('crawl_run_id');
      const extra = crawlFilter ? `&crawl_run_id=eq.${encodeURIComponent(crawlFilter)}` : '';
      const r = await sbFetch<unknown[]>(env, `evidence?${wsEq}${extra}&order=verified_at.desc&limit=100`, {}, fetchImpl);
      return jsonResp(200, { evidence: r.ok ? r.data : [] }, origin);
    }

    if (url.pathname === '/api/action-plans' && request.method === 'GET') {
      const r = await sbFetch<unknown[]>(env, `action_plans?${wsEq}&order=created_at.desc&limit=50`, {}, fetchImpl);
      return jsonResp(200, { plans: r.ok ? r.data : [] }, origin);
    }
    if (url.pathname === '/api/action-plans' && request.method === 'POST') {
      if (!ctx.permissions.createRecords) return jsonResp(403, { error: 'Insufficient permission.' }, origin);
      const body = await readBody();
      const crawlRunId = body.crawlRunId ? String(body.crawlRunId) : null;
      const projectId = body.projectId ? String(body.projectId) : null;
      const filter = crawlRunId ? `&crawl_run_id=eq.${encodeURIComponent(crawlRunId)}` : projectId ? `&project_id=eq.${encodeURIComponent(projectId)}` : '';
      const fRes = await sbFetch<Array<{ id: string; title: string; severity: string; category: string; recommendation: string; affected_url: string }>>(
        env,
        `findings?${wsEq}${filter}&order=created_at.desc&limit=50`,
        {},
        fetchImpl,
      );
      const items = buildActionPlanItems(fRes.ok && Array.isArray(fRes.data) ? fRes.data : []);
      const plan = {
        id: randomId('pln'),
        workspace_id: wsId,
        project_id: projectId,
        crawl_run_id: crawlRunId,
        title: String(body.title || 'Technical SEO Action Plan').slice(0, 160),
        summary: items.length
          ? `Prioritized plan generated from ${items.length} verified finding(s).`
          : 'No open findings found yet. Run a site crawl first.',
        items_json: items,
        status: 'active',
        created_by: ctx.user.id,
      };
      await sbFetch(env, 'action_plans', { method: 'POST', body: plan, prefer: 'return=minimal' }, fetchImpl);
      await writeAudit(env, wsId, ctx.user, 'action_plan.created', 'action_plan', plan.id, plan.summary, fetchImpl);
      return jsonResp(201, { plan }, origin);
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
