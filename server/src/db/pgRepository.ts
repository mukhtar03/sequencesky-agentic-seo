import crypto from 'node:crypto';
import pg from 'pg';
import { encryptSecret, decryptSecret, redactSecret } from '../security/encryption';
import type {
  DbApproval,
  DbCampaign,
  DbIntegrationMeta,
  DbProject,
  DbUser,
  DbWorkflowEvent,
  IRepository,
} from './repository';

const { Pool } = pg;

/**
 * Production Supabase / PostgreSQL tenant-isolated repository.
 * Every tenant-scoped operation sets `app.workspace_id` inside a transaction
 * so Postgres Row-Level Security (RLS) enforces isolation in addition to WHERE clauses.
 */
export class PgTenantRepository implements IRepository {
  readonly kind = 'postgres' as const;
  private pool: pg.Pool;

  constructor(databaseUrl: string) {
    const useSsl =
      /supabase\.co|pooler\.supabase\.com|sslmode=require/i.test(databaseUrl) ||
      process.env.DATABASE_SSL === 'true';
    this.pool = new Pool({
      connectionString: databaseUrl,
      ssl: useSsl ? { rejectUnauthorized: false } : undefined,
      max: 10,
      idleTimeoutMillis: 30_000,
    });
  }

  private async withTenant<T>(workspaceId: string, fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`select set_config('app.workspace_id', $1, true)`, [workspaceId]);
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async ping(): Promise<boolean> {
    try {
      await this.pool.query('select 1');
      return true;
    } catch {
      return false;
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  async createUser(params: { email: string; passwordHash: string; workspaceName?: string }): Promise<DbUser> {
    const email = params.email.trim().toLowerCase();
    const workspaceId = `ws_${crypto.randomBytes(6).toString('hex')}`;
    const userId = `usr_${crypto.randomBytes(6).toString('hex')}`;
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('insert into workspaces (id, name) values ($1, $2)', [
        workspaceId,
        params.workspaceName || `${email.split('@')[0]}'s Workspace`,
      ]);
      const res = await client.query(
        `insert into users (id, email, password_hash, workspace_id, role)
         values ($1, $2, $3, $4, 'owner')
         returning id, email, password_hash, workspace_id, role, created_at`,
        [userId, email, params.passwordHash, workspaceId],
      );
      await client.query('COMMIT');
      const r = res.rows[0];
      return {
        id: r.id,
        email: r.email,
        passwordHash: r.password_hash,
        workspaceId: r.workspace_id,
        role: r.role,
        createdAt: new Date(r.created_at).toISOString(),
      };
    } catch (err: unknown) {
      await client.query('ROLLBACK');
      if ((err as { code?: string }).code === '23505') {
        throw new Error('Account already exists for this email.');
      }
      throw err;
    } finally {
      client.release();
    }
  }

  async getUserByEmail(email: string): Promise<DbUser | undefined> {
    const res = await this.pool.query(
      `select id, email, password_hash, workspace_id, role, created_at from users where email = $1 limit 1`,
      [email.trim().toLowerCase()],
    );
    const r = res.rows[0];
    if (!r) return undefined;
    return {
      id: r.id,
      email: r.email,
      passwordHash: r.password_hash,
      workspaceId: r.workspace_id,
      role: r.role,
      createdAt: new Date(r.created_at).toISOString(),
    };
  }

  async listProjects(workspaceId: string): Promise<DbProject[]> {
    return this.withTenant(workspaceId, async (client) => {
      const res = await client.query(
        `select id, workspace_id, name, url, niche, created_at
         from projects where workspace_id = $1 order by created_at desc`,
        [workspaceId],
      );
      return res.rows.map((r) => ({
        id: r.id,
        workspaceId: r.workspace_id,
        name: r.name,
        url: r.url,
        niche: r.niche ?? '',
        createdAt: new Date(r.created_at).toISOString(),
      }));
    });
  }

  async createProject(workspaceId: string, input: { name: string; url: string; niche?: string }): Promise<DbProject> {
    const id = `prj_${crypto.randomBytes(6).toString('hex')}`;
    return this.withTenant(workspaceId, async (client) => {
      const res = await client.query(
        `insert into projects (id, workspace_id, name, url, niche)
         values ($1, $2, $3, $4, $5)
         returning id, workspace_id, name, url, niche, created_at`,
        [id, workspaceId, input.name, input.url, input.niche ?? ''],
      );
      const r = res.rows[0];
      return {
        id: r.id,
        workspaceId: r.workspace_id,
        name: r.name,
        url: r.url,
        niche: r.niche ?? '',
        createdAt: new Date(r.created_at).toISOString(),
      };
    });
  }

  async getProject(workspaceId: string, projectId: string): Promise<DbProject | undefined> {
    return this.withTenant(workspaceId, async (client) => {
      const res = await client.query(
        `select id, workspace_id, name, url, niche, created_at
         from projects where workspace_id = $1 and id = $2 limit 1`,
        [workspaceId, projectId],
      );
      const r = res.rows[0];
      if (!r) return undefined;
      return {
        id: r.id,
        workspaceId: r.workspace_id,
        name: r.name,
        url: r.url,
        niche: r.niche ?? '',
        createdAt: new Date(r.created_at).toISOString(),
      };
    });
  }

  async listCampaigns(workspaceId: string): Promise<DbCampaign[]> {
    return this.withTenant(workspaceId, async (client) => {
      const res = await client.query(
        `select id, workspace_id, project_id, goal, stage, created_at
         from campaigns where workspace_id = $1 order by created_at desc`,
        [workspaceId],
      );
      return res.rows.map((r) => ({
        id: r.id,
        workspaceId: r.workspace_id,
        projectId: r.project_id,
        goal: r.goal,
        stage: r.stage,
        createdAt: new Date(r.created_at).toISOString(),
      }));
    });
  }

  async createCampaign(workspaceId: string, input: { projectId: string; goal: string }): Promise<DbCampaign> {
    return this.withTenant(workspaceId, async (client) => {
      const exists = await client.query(
        `select 1 from projects where workspace_id = $1 and id = $2 limit 1`,
        [workspaceId, input.projectId],
      );
      if (exists.rowCount === 0) throw new Error('Project not found in this workspace.');
      const id = `cmp_${crypto.randomBytes(6).toString('hex')}`;
      const res = await client.query(
        `insert into campaigns (id, workspace_id, project_id, goal, stage)
         values ($1, $2, $3, $4, 'Understanding goal')
         returning id, workspace_id, project_id, goal, stage, created_at`,
        [id, workspaceId, input.projectId, input.goal],
      );
      const r = res.rows[0];
      return {
        id: r.id,
        workspaceId: r.workspace_id,
        projectId: r.project_id,
        goal: r.goal,
        stage: r.stage,
        createdAt: new Date(r.created_at).toISOString(),
      };
    });
  }

  async listApprovals(workspaceId: string): Promise<DbApproval[]> {
    return this.withTenant(workspaceId, async (client) => {
      const res = await client.query(
        `select id, workspace_id, project_id, title, action_type, target, status, decision_note, decided_by, updated_at
         from approvals where workspace_id = $1 order by updated_at desc`,
        [workspaceId],
      );
      return res.rows.map((r) => ({
        id: r.id,
        workspaceId: r.workspace_id,
        projectId: r.project_id,
        title: r.title,
        actionType: r.action_type,
        target: r.target,
        status: r.status,
        decisionNote: r.decision_note ?? undefined,
        decidedBy: r.decided_by ?? undefined,
        updatedAt: new Date(r.updated_at).toISOString(),
      }));
    });
  }

  async createApproval(workspaceId: string, input: Omit<DbApproval, 'id' | 'workspaceId' | 'updatedAt' | 'status'>): Promise<DbApproval> {
    const id = `apr_${crypto.randomBytes(6).toString('hex')}`;
    return this.withTenant(workspaceId, async (client) => {
      const res = await client.query(
        `insert into approvals (id, workspace_id, project_id, title, action_type, target, status)
         values ($1, $2, $3, $4, $5, $6, 'awaiting_approval')
         returning id, workspace_id, project_id, title, action_type, target, status, decision_note, decided_by, updated_at`,
        [id, workspaceId, input.projectId, input.title, input.actionType, input.target],
      );
      const r = res.rows[0];
      return {
        id: r.id,
        workspaceId: r.workspace_id,
        projectId: r.project_id,
        title: r.title,
        actionType: r.action_type,
        target: r.target,
        status: r.status,
        decisionNote: r.decision_note ?? undefined,
        decidedBy: r.decided_by ?? undefined,
        updatedAt: new Date(r.updated_at).toISOString(),
      };
    });
  }

  async decideApproval(workspaceId: string, approvalId: string, status: 'approved' | 'rejected', decidedBy: string, note?: string): Promise<DbApproval | undefined> {
    return this.withTenant(workspaceId, async (client) => {
      const res = await client.query(
        `update approvals
         set status = $1, decided_by = $2, decision_note = $3, updated_at = now()
         where workspace_id = $4 and id = $5
         returning id, workspace_id, project_id, title, action_type, target, status, decision_note, decided_by, updated_at`,
        [status, decidedBy, note ?? null, workspaceId, approvalId],
      );
      const r = res.rows[0];
      if (!r) return undefined;
      return {
        id: r.id,
        workspaceId: r.workspace_id,
        projectId: r.project_id,
        title: r.title,
        actionType: r.action_type,
        target: r.target,
        status: r.status,
        decisionNote: r.decision_note ?? undefined,
        decidedBy: r.decided_by ?? undefined,
        updatedAt: new Date(r.updated_at).toISOString(),
      };
    });
  }

  async setEncryptedSecret(workspaceId: string, provider: string, plaintext: string, masterKey: string): Promise<DbIntegrationMeta> {
    const encryptedValue = encryptSecret(plaintext, masterKey);
    const redactedHint = redactSecret(plaintext);
    const id = `sec_${crypto.randomBytes(6).toString('hex')}`;
    return this.withTenant(workspaceId, async (client) => {
      const res = await client.query(
        `insert into integration_secrets (id, workspace_id, provider, encrypted_value, redacted_hint, updated_at)
         values ($1, $2, $3, $4, $5, now())
         on conflict (workspace_id, provider)
         do update set encrypted_value = excluded.encrypted_value, redacted_hint = excluded.redacted_hint, updated_at = now()
         returning provider, redacted_hint, updated_at`,
        [id, workspaceId, provider, encryptedValue, redactedHint],
      );
      const r = res.rows[0];
      return {
        provider: r.provider,
        redactedHint: r.redacted_hint,
        updatedAt: new Date(r.updated_at).toISOString(),
      };
    });
  }

  async getDecryptedSecret(workspaceId: string, provider: string, masterKey: string): Promise<string | null> {
    return this.withTenant(workspaceId, async (client) => {
      const res = await client.query(
        `select encrypted_value from integration_secrets where workspace_id = $1 and provider = $2 limit 1`,
        [workspaceId, provider],
      );
      const r = res.rows[0];
      if (!r) return null;
      return decryptSecret(r.encrypted_value, masterKey);
    });
  }

  async listIntegrations(workspaceId: string): Promise<DbIntegrationMeta[]> {
    return this.withTenant(workspaceId, async (client) => {
      const res = await client.query(
        `select provider, redacted_hint, updated_at
         from integration_secrets where workspace_id = $1 order by provider asc`,
        [workspaceId],
      );
      return res.rows.map((r) => ({
        provider: r.provider,
        redactedHint: r.redacted_hint,
        updatedAt: new Date(r.updated_at).toISOString(),
      }));
    });
  }

  async deleteSecret(workspaceId: string, provider: string): Promise<boolean> {
    return this.withTenant(workspaceId, async (client) => {
      const res = await client.query(
        `delete from integration_secrets where workspace_id = $1 and provider = $2`,
        [workspaceId, provider],
      );
      return (res.rowCount ?? 0) > 0;
    });
  }

  async appendEvent(workspaceId: string, runId: string, type: string, message: string): Promise<DbWorkflowEvent> {
    const id = `wev_${crypto.randomBytes(6).toString('hex')}`;
    return this.withTenant(workspaceId, async (client) => {
      const res = await client.query(
        `insert into workflow_events (id, workspace_id, run_id, type, message, timestamp)
         values ($1, $2, $3, $4, $5, now())
         returning id, workspace_id, run_id, type, message, timestamp`,
        [id, workspaceId, runId, type, message],
      );
      const r = res.rows[0];
      return {
        id: r.id,
        workspaceId: r.workspace_id,
        runId: r.run_id,
        type: r.type,
        message: r.message,
        timestamp: new Date(r.timestamp).toISOString(),
      };
    });
  }

  async listEvents(workspaceId: string): Promise<DbWorkflowEvent[]> {
    return this.withTenant(workspaceId, async (client) => {
      const res = await client.query(
        `select id, workspace_id, run_id, type, message, timestamp
         from workflow_events where workspace_id = $1 order by timestamp desc limit 200`,
        [workspaceId],
      );
      return res.rows.map((r) => ({
        id: r.id,
        workspaceId: r.workspace_id,
        runId: r.run_id,
        type: r.type,
        message: r.message,
        timestamp: new Date(r.timestamp).toISOString(),
      }));
    });
  }
}
