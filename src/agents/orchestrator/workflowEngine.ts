import { emitWorkflowEvent } from '../../core/eventBus';
import { recordAuditEntry } from '../../core/auditLog';
import { uid } from '../../core/utils';
import type { AgentRunOutput } from '../contracts';
import type { WorkflowStatus } from './stateMachine';
import { getAgentById } from './agentRegistry';
import { planFromGoal, type WorkflowPlan } from './planner';
import { withRetry } from './retryPolicy';
import { getState } from '../../core/store';

export interface OrchestratorRunRecord {
  runId: string;
  traceId: string;
  projectId: string;
  goal: string;
  plan: WorkflowPlan;
  status: WorkflowStatus;
  startedAt: string;
  completedAt: string | null;
  results: AgentRunOutput[];
  blockers: string[];
  needsApproval: boolean;
  needsConnection: string[];
}

const RUNS_KEY = 'sequencesky.orchestrator_runs.v1';
let runs: OrchestratorRunRecord[] = loadRuns();
let activeAbort: AbortController | null = null;
const subscribers = new Set<(runs: OrchestratorRunRecord[]) => void>();

function loadRuns(): OrchestratorRunRecord[] {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage.getItem(RUNS_KEY) : null;
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 30) : [];
  } catch {
    return [];
  }
}

function saveRuns(): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(RUNS_KEY, JSON.stringify(runs.slice(0, 30)));
    }
  } catch {
    // ignore storage denial
  }
}

function notifyRuns(): void {
  saveRuns();
  subscribers.forEach((fn) => fn(runs));
}

export function subscribeRuns(fn: (r: OrchestratorRunRecord[]) => void): () => void {
  subscribers.add(fn);
  return () => subscribers.delete(fn);
}

export function getOrchestratorRuns(projectId?: string): OrchestratorRunRecord[] {
  if (!projectId) return runs;
  return runs.filter((r) => r.projectId === projectId);
}

export function cancelActiveWorkflow(): void {
  activeAbort?.abort();
  activeAbort = null;
}

export async function executeGoalWorkflow(params: {
  projectId: string;
  goal: string;
  forceFreshAudit?: boolean;
  extra?: Record<string, unknown>;
  onAvatarState?: (state: 'planning' | 'researching' | 'executing' | 'waiting_approval' | 'success' | 'warning' | 'error' | 'verifying') => void;
}): Promise<OrchestratorRunRecord> {
  const project = getState().projects.find((p) => p.id === params.projectId);
  if (!project) {
    throw new Error('Create or select a website project before running a workflow.');
  }

  activeAbort?.abort();
  const abortController = new AbortController();
  activeAbort = abortController;

  const runId = uid('run');
  const traceId = uid('trc');
  const plan = planFromGoal(params.goal);
  const record: OrchestratorRunRecord = {
    runId,
    traceId,
    projectId: project.id,
    goal: params.goal,
    plan,
    status: 'queued',
    startedAt: new Date().toISOString(),
    completedAt: null,
    results: [],
    blockers: [],
    needsApproval: false,
    needsConnection: [],
  };

  runs = [record, ...runs].slice(0, 30);
  notifyRuns();

  const emit = (
    type: WorkflowStatus,
    department: AgentRunOutput['department'] | 'orchestrator',
    agentName: string,
    message: string,
    progressPct?: number,
    toolId?: string,
  ) => {
    emitWorkflowEvent({
      runId,
      traceId,
      projectId: project.id,
      department,
      agentName,
      toolId,
      type,
      message,
      progressPct,
    });
  };

  params.onAvatarState?.('planning');
  emit('queued', 'orchestrator', 'Central Orchestrator', `Planned ${plan.steps.length} step(s) for intent: ${plan.intent}`, 5);
  record.status = 'started';
  notifyRuns();
  emit('started', 'orchestrator', 'Central Orchestrator', plan.summary, 10);

  const shared: Record<string, unknown> = {
    forceFreshAudit: Boolean(params.forceFreshAudit),
  };

  try {
    // Execute steps grouped by parallelGroup (independent read-only steps run in parallel!)
    const groups = Array.from(new Set(plan.steps.map((s) => s.parallelGroup))).sort((a, b) => a - b);
    let completedSteps = 0;

    for (const grp of groups) {
      if (abortController.signal.aborted) {
        record.status = 'cancelled';
        record.completedAt = new Date().toISOString();
        emit('cancelled', 'orchestrator', 'Central Orchestrator', 'Workflow cancelled by user.');
        params.onAvatarState?.('warning');
        notifyRuns();
        return record;
      }

      const groupSteps = plan.steps.filter((s) => s.parallelGroup === grp);
      params.onAvatarState?.(grp === 0 ? 'researching' : 'executing');

      await Promise.all(
        groupSteps.map(async (step) => {
          const agent = getAgentById(step.department);
          if (!agent) return;

          emit(
            'started',
            step.department,
            agent.name,
            step.label,
            Math.round(((completedSteps + 0.2) / plan.steps.length) * 100),
          );

          const out = await withRetry(
            () =>
              agent.run({
                goal: params.goal,
                shared,
                extra: params.extra,
                ctx: {
                  projectId: project.id,
                  projectUrl: project.url,
                  projectOrigin: project.origin,
                  traceId,
                  workspaceRole: 'owner',
                  signal: abortController.signal,
                  emitProgress: (msg: string, pct?: number) => {
                    emit('progress', step.department, agent.name, msg, pct);
                  },
                },
              }),
            {
              maxAttempts: 2,
              onRetry: (attempt) => {
                emit('retrying', step.department, agent.name, `Retrying step (attempt ${attempt + 1})…`);
              },
            },
          );

          record.results.push(out);
          record.blockers.push(...out.blockers);
          if (out.needsApproval) record.needsApproval = true;
          if (out.needsConnection?.length) {
            record.needsConnection = Array.from(new Set([...record.needsConnection, ...out.needsConnection]));
          }
          completedSteps += 1;
          emit(
            out.ok ? (out.needsApproval ? 'waiting_approval' : 'completed') : 'failed',
            step.department,
            agent.name,
            out.summary,
            Math.round((completedSteps / plan.steps.length) * 100),
            out.toolCalls[0]?.toolId,
          );
          notifyRuns();
        }),
      );
    }

    const anyFailed = record.results.some((r) => !r.ok);
    record.status = anyFailed ? 'failed' : record.needsApproval ? 'waiting_approval' : 'completed';
    record.completedAt = new Date().toISOString();

    recordAuditEntry({
      projectId: project.id,
      actor: 'Central Orchestrator',
      department: 'system',
      action: `Workflow ${record.status.replace('_', ' ')}`,
      detail: `${params.goal} (${record.results.length} agent(s), ${record.results.reduce((s, r) => s + r.toolCalls.length, 0)} tool calls)`,
      severity: anyFailed ? 'warning' : 'success',
    });

    params.onAvatarState?.(anyFailed ? 'error' : record.needsApproval ? 'waiting_approval' : 'success');
    emit(
      record.status,
      'orchestrator',
      'Central Orchestrator',
      anyFailed
        ? 'Completed with blockers — review details above.'
        : record.needsApproval
          ? 'Ready — waiting for your approval on queued actions.'
          : 'All workflow steps completed with persisted evidence.',
      100,
    );
    notifyRuns();
    return record;
  } catch (err) {
    record.status = 'failed';
    record.completedAt = new Date().toISOString();
    record.blockers.push(err instanceof Error ? err.message : String(err));
    emit('failed', 'orchestrator', 'Central Orchestrator', err instanceof Error ? err.message : 'Workflow failed');
    params.onAvatarState?.('error');
    notifyRuns();
    return record;
  } finally {
    if (activeAbort === abortController) activeAbort = null;
  }
}
