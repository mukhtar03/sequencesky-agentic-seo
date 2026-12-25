import type {
  ActionPlanItem,
  AgentTask,
  AuditEvent,
  AuditRun,
  BuyerBrief,
  DepartmentId,
  GscImport,
  GuestPostOrder,
  OutreachMessage,
  Project,
  PublisherRecord,
  WorkspaceSettings,
  WorkspaceState,
} from '../types/domain';
import { uid } from './utils';

const STORAGE_KEY = 'sequencesky.workspace.v2';
const STATE_VERSION = 2;

export const DEFAULT_SETTINGS: WorkspaceSettings = {
  approvalFirst: true,
  showDemoSample: true,
  reducedMotionOverride: 'auto',
  defaultMaxPages: 10,
  defaultCrawlDelayMs: 600,
  concurrentWorkflows: 3,
  modelCallsPerTask: 30,
  autoRetries: 2,
  taskTimeoutMinutes: 10,
  preferredModels: {},
};

export function createInitialState(): WorkspaceState {
  return {
    version: STATE_VERSION,
    activeProjectId: null,
    projects: [],
    audits: [],
    actions: [],
    events: [
      {
        id: uid('evt'),
        timestamp: new Date().toISOString(),
        actor: 'System',
        department: 'system',
        action: 'Workspace initialized',
        detail:
          'Browser-first workspace ready. No backend connected and no API keys or secrets are stored in this browser.',
        severity: 'info',
      },
    ],
    gscImports: [],
    tasks: [],
    briefs: [],
    publishers: [],
    outreach: [],
    orders: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}

let state: WorkspaceState = loadState();
const listeners = new Set<() => void>();

function loadState(): WorkspaceState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
    if (!parsed || typeof parsed !== 'object') return createInitialState();
    const base = createInitialState();
    return {
      ...base,
      ...parsed,
      version: STATE_VERSION,
      projects: Array.isArray(parsed.projects) ? parsed.projects : [],
      audits: Array.isArray(parsed.audits) ? parsed.audits : [],
      actions: Array.isArray(parsed.actions) ? parsed.actions : [],
      events: Array.isArray(parsed.events) ? parsed.events.slice(0, 200) : base.events,
      gscImports: Array.isArray(parsed.gscImports) ? parsed.gscImports : [],
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      briefs: Array.isArray(parsed.briefs) ? parsed.briefs : [],
      publishers: Array.isArray(parsed.publishers) ? parsed.publishers : [],
      outreach: Array.isArray(parsed.outreach) ? parsed.outreach : [],
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings ?? {}),
      },
    };
  } catch {
    return createInitialState();
  }
}

function saveState(): void {
  try {
    // Only non-secret workspace/project/task metadata is persisted locally.
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / private-browsing denial gracefully.
  }
}

function notify(): void {
  saveState();
  listeners.forEach((fn) => fn());
}

export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getState(): WorkspaceState {
  return state;
}

export function getActiveProject(): Project | null {
  if (!state.activeProjectId) return state.projects[0] ?? null;
  return state.projects.find((p) => p.id === state.activeProjectId) ?? state.projects[0] ?? null;
}

export function logEvent(
  entry: Omit<AuditEvent, 'id' | 'timestamp'>,
  silent = false,
): AuditEvent {
  const evt: AuditEvent = {
    id: uid('evt'),
    timestamp: new Date().toISOString(),
    ...entry,
  };
  state.events = [evt, ...state.events].slice(0, 200);
  if (!silent) notify();
  return evt;
}

export function setActiveProject(projectId: string | null): void {
  state.activeProjectId = projectId;
  notify();
}

export function addProject(project: Project): void {
  state.projects = [project, ...state.projects];
  state.activeProjectId = project.id;
  logEvent(
    {
      projectId: project.id,
      actor: 'Founder / User',
      department: 'site-intelligence',
      action: project.isDemo ? 'Created demo sample project' : 'Created website project',
      detail: `${project.name} (${project.url})${project.isDemo ? ' — clearly labeled DEMO DATA' : ''}`,
      severity: 'info',
    },
    true,
  );
  notify();
}

export function updateProjectScope(projectId: string, scope: Project['scope']): void {
  state.projects = state.projects.map((p) => (p.id === projectId ? { ...p, scope } : p));
  logEvent(
    {
      projectId,
      actor: 'Founder / User',
      department: 'site-intelligence',
      action: scope.scopeConfirmedAt ? 'Confirmed crawl scope' : 'Updated crawl scope',
      detail: `Max ${scope.maxPages} pages, ${scope.delayMs}ms delay, same-origin: ${scope.sameOriginOnly ? 'yes' : 'no'}, robots.txt: ${scope.respectRobots ? 'respect' : 'bypass (user override)'}`,
      severity: scope.scopeConfirmedAt ? 'success' : 'info',
    },
    true,
  );
  notify();
}

export function deleteProject(projectId: string): void {
  const target = state.projects.find((p) => p.id === projectId);
  state.projects = state.projects.filter((p) => p.id !== projectId);
  state.audits = state.audits.filter((a) => a.projectId !== projectId);
  state.actions = state.actions.filter((a) => a.projectId !== projectId);
  state.gscImports = state.gscImports.filter((g) => g.projectId !== projectId);
  state.tasks = state.tasks.filter((t) => t.projectId !== projectId);
  state.briefs = state.briefs.filter((b) => b.projectId !== projectId);
  state.outreach = state.outreach.filter((o) => o.projectId !== projectId);
  state.orders = state.orders.filter((o) => o.projectId !== projectId);
  if (state.activeProjectId === projectId) {
    state.activeProjectId = state.projects[0]?.id ?? null;
  }
  logEvent(
    {
      actor: 'Founder / User',
      department: 'system',
      action: 'Deleted project',
      detail: target ? `Removed ${target.name} and its local audit records.` : projectId,
      severity: 'warning',
    },
    true,
  );
  notify();
}

export function addAuditRun(run: AuditRun): void {
  state.audits = [run, ...state.audits].slice(0, 20);
  logEvent(
    {
      projectId: run.projectId,
      actor: 'Site Audit Worker',
      department: 'technical-seo',
      action: `Completed ${run.mode.replace('-', ' ')} audit`,
      detail: `${run.pagesSucceeded}/${run.pagesAttempted} pages analyzed (${run.pagesBlocked} blocked/error), ${run.findings.length} evidence-backed findings generated.`,
      severity: run.pagesBlocked > 0 && run.pagesSucceeded === 0 ? 'warning' : 'success',
    },
    true,
  );
  notify();
}

export function getLatestAuditForProject(projectId: string | null): AuditRun | null {
  if (!projectId) return null;
  return state.audits.find((a) => a.projectId === projectId) ?? null;
}

export function addActionItem(item: ActionPlanItem): void {
  const duplicate = item.findingId
    ? state.actions.find((a) => a.projectId === item.projectId && a.findingId === item.findingId)
    : undefined;
  if (duplicate) return;
  state.actions = [item, ...state.actions];
  logEvent(
    {
      projectId: item.projectId,
      actor: 'Technical SEO Agent',
      department: item.department,
      action: 'Added action plan item',
      detail: `${item.title} (${item.status})`,
      severity: 'info',
    },
    true,
  );
  notify();
}

export function updateActionStatus(
  actionId: string,
  status: ActionPlanItem['status'],
  decisionNote?: string,
): void {
  const now = new Date().toISOString();
  let updatedItem: ActionPlanItem | undefined;
  state.actions = state.actions.map((a) => {
    if (a.id !== actionId) return a;
    updatedItem = {
      ...a,
      status,
      updatedAt: now,
      decisionNote: decisionNote ?? a.decisionNote,
      decidedBy: 'Human reviewer',
    };
    return updatedItem;
  });
  if (updatedItem) {
    // Also reflect status inside the source audit finding if linked.
    if (updatedItem.findingId) {
      state.audits = state.audits.map((run) => {
        if (run.projectId !== updatedItem!.projectId) return run;
        return {
          ...run,
          findings: run.findings.map((f) =>
            f.id === updatedItem!.findingId ? { ...f, actionStatus: status } : f,
          ),
        };
      });
    }
    logEvent(
      {
        projectId: updatedItem.projectId,
        actor: 'Human reviewer',
        department: updatedItem.department,
        action: `Action marked ${status.replaceAll('_', ' ')}`,
        detail: `${updatedItem.title}${decisionNote ? ` — "${decisionNote}"` : ''}`,
        severity: status === 'rejected' || status === 'failed' ? 'warning' : 'success',
      },
      true,
    );
  }
  notify();
}

export function addGscImport(imp: GscImport): void {
  state.gscImports = [imp, ...state.gscImports].slice(0, 12);
  logEvent(
    {
      projectId: imp.projectId,
      actor: 'Founder / User',
      department: 'search-intelligence',
      action: 'Imported Search Console CSV',
      detail: `${imp.filename} (${imp.rows.length} rows parsed locally in browser).`,
      severity: 'success',
    },
    true,
  );
  notify();
}

export function addAgentTask(task: AgentTask): void {
  state.tasks = [task, ...state.tasks];
  logEvent(
    {
      projectId: task.projectId,
      actor: 'Orchestrator',
      department: task.department,
      action: 'Created structured agent task',
      detail: `${task.goal} (Level ${task.autonomyLevel}${task.approvalRequired ? ', approval required' : ''})`,
      severity: 'info',
    },
    true,
  );
  notify();
}

export function updateAgentTaskStatus(
  taskId: string,
  status: AgentTask['status'],
  outputSummary?: string,
): void {
  const now = new Date().toISOString();
  state.tasks = state.tasks.map((t) =>
    t.id === taskId
      ? { ...t, status, updatedAt: now, outputSummary: outputSummary ?? t.outputSummary }
      : t,
  );
  const found = state.tasks.find((t) => t.id === taskId);
  if (found) {
    logEvent(
      {
        projectId: found.projectId,
        actor: 'Human reviewer',
        department: found.department,
        action: `Task updated to ${status.replaceAll('_', ' ')}`,
        detail: found.goal,
        severity: 'info',
      },
      true,
    );
  }
  notify();
}

export function addBuyerBrief(brief: BuyerBrief): void {
  state.briefs = [brief, ...state.briefs];
  logEvent(
    {
      projectId: brief.projectId,
      actor: 'Buyer Intelligence Agent',
      department: 'marketplace-ops',
      action: 'Saved buyer brief',
      detail: `${brief.clientName} · ${brief.niche} · max ${brief.currency} ${brief.budgetMax}`,
      severity: 'info',
    },
    true,
  );
  notify();
}

export function addPublisher(pub: PublisherRecord): void {
  state.publishers = [pub, ...state.publishers];
  logEvent(
    {
      actor: 'Publisher Discovery Agent',
      department: 'marketplace-ops',
      action: 'Added publisher candidate',
      detail: `${pub.domain} (source: ${pub.dataSource}, link rel: ${pub.linkAttribute})`,
      severity: 'info',
    },
    true,
  );
  notify();
}

export function updatePublisherStatus(
  publisherId: string,
  qualificationStatus: PublisherRecord['qualificationStatus'],
): void {
  state.publishers = state.publishers.map((p) =>
    p.id === publisherId ? { ...p, qualificationStatus } : p,
  );
  notify();
}

export function addOutreachDraft(msg: OutreachMessage): void {
  state.outreach = [msg, ...state.outreach];
  logEvent(
    {
      projectId: msg.projectId,
      actor: 'Outreach Agent',
      department: 'marketplace-ops',
      action: msg.direction === 'outbound-draft' ? 'Saved outreach draft (not sent)' : 'Logged inbound reply note',
      detail: `${msg.publisherDomain} — ${msg.subject}`,
      severity: 'info',
    },
    true,
  );
  notify();
}

export function updateOutreachStatus(id: string, status: OutreachMessage['status']): void {
  state.outreach = state.outreach.map((m) => (m.id === id ? { ...m, status } : m));
  logEvent(
    {
      actor: 'Human reviewer',
      department: 'marketplace-ops',
      action: `Outreach draft ${status.replaceAll('_', ' ')}`,
      detail: `Draft ${id} — sending remains disabled until email connector is configured.`,
      severity: 'info',
    },
    true,
  );
  notify();
}

export function addOrder(order: GuestPostOrder): void {
  state.orders = [order, ...state.orders];
  logEvent(
    {
      projectId: order.projectId,
      actor: 'Order Management Agent',
      department: 'marketplace-ops',
      action: 'Created guest-post order record',
      detail: `${order.publisherDomain} → ${order.targetUrl}`,
      severity: 'info',
    },
    true,
  );
  notify();
}

export function updateOrder(orderId: string, patch: Partial<GuestPostOrder>): void {
  state.orders = state.orders.map((o) => (o.id === orderId ? { ...o, ...patch } : o));
  logEvent(
    {
      actor: 'Publication Verification Agent',
      department: 'marketplace-ops',
      action: 'Updated order record',
      detail: `Order ${orderId}: ${patch.deliveryState ?? patch.paymentState ?? 'updated'}`,
      severity: patch.deliveryState === 'verified' ? 'success' : 'info',
    },
    true,
  );
  notify();
}

export function updateSettings(patch: Partial<WorkspaceSettings>): void {
  state.settings = { ...state.settings, ...patch };
  notify();
}

export function setPreferredModel(dept: DepartmentId, model: string): void {
  state.settings = {
    ...state.settings,
    preferredModels: {
      ...state.settings.preferredModels,
      [dept]: model,
    },
  };
  logEvent(
    {
      actor: 'Founder / User',
      department: dept,
      action: 'Updated preferred model label',
      detail: `${dept} → ${model || 'Not assigned'} (local preference only; no API key stored).`,
      severity: 'info',
    },
    true,
  );
  notify();
}

export function exportAllWorkspaceJson(): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      product: 'SequenceSky Agentic SEO (Browser-first MVP)',
      warning: 'Contains local workspace metadata only. Zero credentials or API keys.',
      data: state,
    },
    null,
    2,
  );
}

export function resetAllLocalData(): void {
  state = createInitialState();
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  notify();
}
