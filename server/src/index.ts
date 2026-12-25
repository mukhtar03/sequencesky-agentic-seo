import http from 'node:http';
import crypto from 'node:crypto';
import { TenantRepository } from './db/repository';
import { createCsrfToken, hashPassword, signSessionToken, verifyPassword, verifySessionToken, verifyWebhookSignature } from './security/auth';
import { validateSafePublicUrl } from './security/ssrf';
import { routeModelCall, type ProviderId } from './services/modelRouter';

export interface ServerConfig {
  sessionSecret: string;
  encryptionKey: string;
  webhookSecret: string;
  allowedOrigin: string;
}

function readJson(req: http.IncomingMessage): Promise<{ raw: string; body: Record<string, unknown> }> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > 1_000_000) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({ raw: '', body: {} });
      try {
        resolve({ raw, body: JSON.parse(raw) as Record<string, unknown> });
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: http.ServerResponse, status: number, payload: unknown, origin: string): void {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-CSRF-Token, Idempotency-Key',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(JSON.stringify(payload));
}

export function createSequenceSkyServer(customConfig?: Partial<ServerConfig>) {
  const config: ServerConfig = {
    sessionSecret: customConfig?.sessionSecret || process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
    encryptionKey: customConfig?.encryptionKey || process.env.ENCRYPTION_KEY || crypto.randomBytes(32).toString('hex'),
    webhookSecret: customConfig?.webhookSecret || process.env.WEBHOOK_SECRET || crypto.randomBytes(24).toString('hex'),
    allowedOrigin: customConfig?.allowedOrigin || process.env.ALLOWED_ORIGINS || 'https://mukhtar03.github.io',
  };
  const repo = new TenantRepository();
  const idempotencyCache = new Map<string, unknown>();

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const origin = config.allowedOrigin;

    if (req.method === 'OPTIONS') {
      sendJson(res, 204, {}, origin);
      return;
    }

    try {
      // Public health & readiness
      if (req.method === 'GET' && url.pathname === '/api/health') {
        sendJson(res, 200, { status: 'ok', service: 'sequencesky-api', timestamp: new Date().toISOString() }, origin);
        return;
      }

      // Webhook signature verification endpoint
      if (req.method === 'POST' && url.pathname === '/api/webhooks/verify') {
        const { raw } = await readJson(req);
        const sig = req.headers['x-sequencesky-signature'] as string | undefined;
        if (!verifyWebhookSignature(raw, sig, config.webhookSecret)) {
          sendJson(res, 401, { error: 'Invalid webhook signature' }, origin);
          return;
        }
        sendJson(res, 200, { ok: true, verified: true }, origin);
        return;
      }

      // Auth register / login
      if (req.method === 'POST' && url.pathname === '/api/auth/register') {
        const { body } = await readJson(req);
        const email = String(body.email || '');
        const password = String(body.password || '');
        if (!email.includes('@') || password.length < 8) {
          sendJson(res, 400, { error: 'Valid email and password (min 8 chars) required.' }, origin);
          return;
        }
        const user = repo.createUser({ email, passwordHash: hashPassword(password) });
        const token = signSessionToken({ userId: user.id, workspaceId: user.workspaceId, role: user.role }, config.sessionSecret);
        sendJson(res, 201, { token, csrfToken: createCsrfToken(), user: { id: user.id, email: user.email, workspaceId: user.workspaceId, role: user.role } }, origin);
        return;
      }

      if (req.method === 'POST' && url.pathname === '/api/auth/login') {
        const { body } = await readJson(req);
        const user = repo.getUserByEmail(String(body.email || ''));
        if (!user || !verifyPassword(String(body.password || ''), user.passwordHash)) {
          sendJson(res, 401, { error: 'Invalid email or password.' }, origin);
          return;
        }
        const token = signSessionToken({ userId: user.id, workspaceId: user.workspaceId, role: user.role }, config.sessionSecret);
        sendJson(res, 200, { token, csrfToken: createCsrfToken(), user: { id: user.id, email: user.email, workspaceId: user.workspaceId, role: user.role } }, origin);
        return;
      }

      // All routes below require valid authenticated tenant session!
      const authHeader = req.headers.authorization;
      const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
      const claims = verifySessionToken(bearer, config.sessionSecret);
      if (!claims) {
        sendJson(res, 401, { error: 'Authentication required.' }, origin);
        return;
      }

      // Projects (strictly tenant-scoped)
      if (url.pathname === '/api/projects' && req.method === 'GET') {
        sendJson(res, 200, { projects: repo.listProjects(claims.workspaceId) }, origin);
        return;
      }
      if (url.pathname === '/api/projects' && req.method === 'POST') {
        const { body } = await readJson(req);
        const safe = validateSafePublicUrl(String(body.url || ''));
        if (!safe.ok) {
          sendJson(res, 400, { error: safe.reason, code: 'SSRF_BLOCKED' }, origin);
          return;
        }
        const project = repo.createProject(claims.workspaceId, {
          name: String(body.name || safe.url.origin),
          url: safe.url.toString(),
          niche: String(body.niche || ''),
        });
        sendJson(res, 201, { project }, origin);
        return;
      }

      // Campaigns (idempotent!)
      if (url.pathname === '/api/campaigns' && req.method === 'POST') {
        const idemKey = req.headers['idempotency-key'] as string | undefined;
        if (idemKey && idempotencyCache.has(`${claims.workspaceId}:${idemKey}`)) {
          sendJson(res, 200, idempotencyCache.get(`${claims.workspaceId}:${idemKey}`), origin);
          return;
        }
        const { body } = await readJson(req);
        const campaign = repo.createCampaign(claims.workspaceId, {
          projectId: String(body.projectId || ''),
          goal: String(body.goal || ''),
        });
        const payload = { campaign };
        if (idemKey) idempotencyCache.set(`${claims.workspaceId}:${idemKey}`, payload);
        repo.appendEvent(claims.workspaceId, campaign.id, 'queued', `Campaign created for goal: ${campaign.goal}`);
        sendJson(res, 201, payload, origin);
        return;
      }
      if (url.pathname === '/api/campaigns' && req.method === 'GET') {
        sendJson(res, 200, { campaigns: repo.listCampaigns(claims.workspaceId) }, origin);
        return;
      }

      // Approvals
      if (url.pathname === '/api/approvals' && req.method === 'GET') {
        sendJson(res, 200, { approvals: repo.listApprovals(claims.workspaceId) }, origin);
        return;
      }
      if (url.pathname === '/api/approvals' && req.method === 'POST') {
        const { body } = await readJson(req);
        const row = repo.createApproval(claims.workspaceId, {
          projectId: String(body.projectId || ''),
          title: String(body.title || ''),
          actionType: String(body.actionType || 'external_write'),
          target: String(body.target || ''),
        });
        sendJson(res, 201, { approval: row }, origin);
        return;
      }
      const decideMatch = url.pathname.match(/^\/api\/approvals\/([^/]+)\/decide$/);
      if (decideMatch && req.method === 'POST') {
        const { body } = await readJson(req);
        const decision = body.status === 'approved' ? 'approved' : 'rejected';
        const updated = repo.decideApproval(claims.workspaceId, decideMatch[1], decision, claims.userId, String(body.note || ''));
        if (!updated) {
          sendJson(res, 404, { error: 'Approval not found in workspace.' }, origin);
          return;
        }
        sendJson(res, 200, { approval: updated }, origin);
        return;
      }

      // Integrations (AES-256-GCM encrypted secrets, never echoed in plaintext!)
      if (url.pathname === '/api/integrations' && req.method === 'GET') {
        sendJson(res, 200, { integrations: repo.listIntegrations(claims.workspaceId) }, origin);
        return;
      }
      if (url.pathname === '/api/integrations' && req.method === 'POST') {
        const { body } = await readJson(req);
        const provider = String(body.provider || '').trim();
        const secret = String(body.apiKey || '').trim();
        if (!provider || !secret) {
          sendJson(res, 400, { error: 'provider and apiKey are required.' }, origin);
          return;
        }
        const saved = repo.setEncryptedSecret(claims.workspaceId, provider, secret, config.encryptionKey);
        sendJson(res, 201, { integration: saved }, origin);
        return;
      }
      const delMatch = url.pathname.match(/^\/api\/integrations\/([^/]+)$/);
      if (delMatch && req.method === 'DELETE') {
        const removed = repo.deleteSecret(claims.workspaceId, decodeURIComponent(delMatch[1]));
        sendJson(res, 200, { removed }, origin);
        return;
      }

      // Model router test/plan endpoint
      if (url.pathname === '/api/agents/plan' && req.method === 'POST') {
        const { body } = await readJson(req);
        const provider = String(body.provider || 'openai') as ProviderId;
        const apiKey = repo.getDecryptedSecret(claims.workspaceId, provider, config.encryptionKey);
        if (!apiKey) {
          sendJson(res, 424, { error: `Provider "${provider}" is not connected.`, status: 'NEEDS_CONNECTION' }, origin);
          return;
        }
        const out = await routeModelCall({ provider, model: String(body.model || 'gpt-4o-mini'), apiKey, prompt: String(body.prompt || '') });
        sendJson(res, out.ok ? 200 : 502, out, origin);
        return;
      }

      // Persisted events & SSE stream
      if (url.pathname === '/api/events' && req.method === 'GET') {
        sendJson(res, 200, { events: repo.listEvents(claims.workspaceId) }, origin);
        return;
      }

      // Reports placeholder tied to tenant events
      if (url.pathname === '/api/reports' && req.method === 'GET') {
        sendJson(res, 200, { projects: repo.listProjects(claims.workspaceId).length, campaigns: repo.listCampaigns(claims.workspaceId).length, approvals: repo.listApprovals(claims.workspaceId).length }, origin);
        return;
      }

      sendJson(res, 404, { error: 'Not found' }, origin);
    } catch (err) {
      sendJson(res, 400, { error: err instanceof Error ? err.message : 'Bad request' }, origin);
    }
  });

  return { server, repo, config };
}

// Direct CLI entrypoint
if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.PORT || 8787);
  const { server } = createSequenceSkyServer();
  server.listen(port, () => {
    console.log(`SequenceSky API listening on http://localhost:${port}`);
  });
}
