import crypto from 'node:crypto';
import { encryptSecret, decryptSecret, redactSecret } from '../security/encryption';

export interface DbUser {
  id: string;
  email: string;
  passwordHash: string;
  workspaceId: string;
  role: 'owner' | 'admin' | 'editor' | 'viewer';
  createdAt: string;
}

export interface DbProject {
  id: string;
  workspaceId: string;
  name: string;
  url: string;
  niche: string;
  createdAt: string;
}

export interface DbCampaign {
  id: string;
  workspaceId: string;
  projectId: string;
  goal: string;
  stage: string;
  createdAt: string;
}

export interface DbApproval {
  id: string;
  workspaceId: string;
  projectId: string;
  title: string;
  actionType: string;
  target: string;
  status: 'awaiting_approval' | 'approved' | 'rejected' | 'verified';
  decisionNote?: string;
  decidedBy?: string;
  updatedAt: string;
}

export interface DbSecret {
  workspaceId: string;
  provider: string;
  encryptedValue: string;
  redactedHint: string;
  updatedAt: string;
}

export interface DbWorkflowEvent {
  id: string;
  workspaceId: string;
  runId: string;
  type: string;
  message: string;
  timestamp: string;
}

/**
 * Tenant-scoped repository enforcing workspaceId on every read and write.
 * Swap backing arrays for Supabase/Postgres driver when DATABASE_URL is provisioned.
 */
export class TenantRepository {
  private users = new Map<string, DbUser>();
  private projects: DbProject[] = [];
  private campaigns: DbCampaign[] = [];
  private approvals: DbApproval[] = [];
  private secrets: DbSecret[] = [];
  private events: DbWorkflowEvent[] = [];

  createUser(params: { email: string; passwordHash: string; workspaceName?: string }): DbUser {
    const email = params.email.trim().toLowerCase();
    if (this.users.has(email)) throw new Error('Account already exists for this email.');
    const workspaceId = `ws_${crypto.randomBytes(6).toString('hex')}`;
    const user: DbUser = {
      id: `usr_${crypto.randomBytes(6).toString('hex')}`,
      email,
      passwordHash: params.passwordHash,
      workspaceId,
      role: 'owner',
      createdAt: new Date().toISOString(),
    };
    this.users.set(email, user);
    return user;
  }

  getUserByEmail(email: string): DbUser | undefined {
    return this.users.get(email.trim().toLowerCase());
  }

  listProjects(workspaceId: string): DbProject[] {
    return this.projects.filter((p) => p.workspaceId === workspaceId);
  }

  createProject(workspaceId: string, input: { name: string; url: string; niche?: string }): DbProject {
    const project: DbProject = {
      id: `prj_${crypto.randomBytes(6).toString('hex')}`,
      workspaceId,
      name: input.name,
      url: input.url,
      niche: input.niche ?? '',
      createdAt: new Date().toISOString(),
    };
    this.projects.push(project);
    return project;
  }

  getProject(workspaceId: string, projectId: string): DbProject | undefined {
    return this.projects.find((p) => p.workspaceId === workspaceId && p.id === projectId);
  }

  listCampaigns(workspaceId: string): DbCampaign[] {
    return this.campaigns.filter((c) => c.workspaceId === workspaceId);
  }

  createCampaign(workspaceId: string, input: { projectId: string; goal: string }): DbCampaign {
    if (!this.getProject(workspaceId, input.projectId)) {
      throw new Error('Project not found in this workspace.');
    }
    const cmp: DbCampaign = {
      id: `cmp_${crypto.randomBytes(6).toString('hex')}`,
      workspaceId,
      projectId: input.projectId,
      goal: input.goal,
      stage: 'Understanding goal',
      createdAt: new Date().toISOString(),
    };
    this.campaigns.push(cmp);
    return cmp;
  }

  listApprovals(workspaceId: string): DbApproval[] {
    return this.approvals.filter((a) => a.workspaceId === workspaceId);
  }

  createApproval(workspaceId: string, input: Omit<DbApproval, 'id' | 'workspaceId' | 'updatedAt' | 'status'>): DbApproval {
    const row: DbApproval = {
      id: `apr_${crypto.randomBytes(6).toString('hex')}`,
      workspaceId,
      ...input,
      status: 'awaiting_approval',
      updatedAt: new Date().toISOString(),
    };
    this.approvals.push(row);
    return row;
  }

  decideApproval(workspaceId: string, approvalId: string, status: 'approved' | 'rejected', decidedBy: string, note?: string): DbApproval | undefined {
    const row = this.approvals.find((a) => a.workspaceId === workspaceId && a.id === approvalId);
    if (!row) return undefined;
    row.status = status;
    row.decidedBy = decidedBy;
    row.decisionNote = note;
    row.updatedAt = new Date().toISOString();
    return row;
  }

  setEncryptedSecret(workspaceId: string, provider: string, plaintext: string, masterKey: string): { provider: string; redactedHint: string; updatedAt: string } {
    const encryptedValue = encryptSecret(plaintext, masterKey);
    const redactedHint = redactSecret(plaintext);
    const updatedAt = new Date().toISOString();
    const existing = this.secrets.find((s) => s.workspaceId === workspaceId && s.provider === provider);
    if (existing) {
      existing.encryptedValue = encryptedValue;
      existing.redactedHint = redactedHint;
      existing.updatedAt = updatedAt;
    } else {
      this.secrets.push({ workspaceId, provider, encryptedValue, redactedHint, updatedAt });
    }
    return { provider, redactedHint, updatedAt };
  }

  getDecryptedSecret(workspaceId: string, provider: string, masterKey: string): string | null {
    const row = this.secrets.find((s) => s.workspaceId === workspaceId && s.provider === provider);
    if (!row) return null;
    return decryptSecret(row.encryptedValue, masterKey);
  }

  listIntegrations(workspaceId: string): Array<{ provider: string; redactedHint: string; updatedAt: string }> {
    return this.secrets
      .filter((s) => s.workspaceId === workspaceId)
      .map((s) => ({ provider: s.provider, redactedHint: s.redactedHint, updatedAt: s.updatedAt }));
  }

  deleteSecret(workspaceId: string, provider: string): boolean {
    const before = this.secrets.length;
    this.secrets = this.secrets.filter((s) => !(s.workspaceId === workspaceId && s.provider === provider));
    return this.secrets.length < before;
  }

  appendEvent(workspaceId: string, runId: string, type: string, message: string): DbWorkflowEvent {
    const ev: DbWorkflowEvent = {
      id: `wev_${crypto.randomBytes(6).toString('hex')}`,
      workspaceId,
      runId,
      type,
      message,
      timestamp: new Date().toISOString(),
    };
    this.events.unshift(ev);
    if (this.events.length > 500) this.events.length = 500;
    return ev;
  }

  listEvents(workspaceId: string): DbWorkflowEvent[] {
    return this.events.filter((e) => e.workspaceId === workspaceId);
  }
}
