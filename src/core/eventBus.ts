import type { DepartmentId } from '../types/domain';
import { uid } from './utils';

export type WorkflowEventType =
  | 'queued'
  | 'started'
  | 'progress'
  | 'waiting_approval'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'retrying';

export interface PersistedWorkflowEvent {
  id: string;
  runId: string;
  traceId: string;
  projectId: string;
  department: DepartmentId | 'orchestrator';
  agentName: string;
  toolId?: string;
  type: WorkflowEventType;
  message: string;
  progressPct?: number;
  timestamp: string;
  detail?: string;
}

const EVENT_STORAGE_KEY = 'sequencesky.workflow_events.v1';
const MAX_EVENTS = 500;

let events: PersistedWorkflowEvent[] = loadEvents();
const listeners = new Set<(event: PersistedWorkflowEvent, all: PersistedWorkflowEvent[]) => void>();

function loadEvents(): PersistedWorkflowEvent[] {
  try {
    const raw = window.localStorage.getItem(EVENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, MAX_EVENTS) : [];
  } catch {
    return [];
  }
}

function saveEvents(): void {
  try {
    window.localStorage.setItem(EVENT_STORAGE_KEY, JSON.stringify(events.slice(0, MAX_EVENTS)));
  } catch {
    // ignore storage denial
  }
}

export function emitWorkflowEvent(
  input: Omit<PersistedWorkflowEvent, 'id' | 'timestamp'>,
): PersistedWorkflowEvent {
  const evt: PersistedWorkflowEvent = {
    id: uid('wev'),
    timestamp: new Date().toISOString(),
    ...input,
  };
  events = [evt, ...events].slice(0, MAX_EVENTS);
  saveEvents();
  listeners.forEach((fn) => fn(evt, events));
  return evt;
}

export function getWorkflowEvents(runId?: string, projectId?: string): PersistedWorkflowEvent[] {
  return events.filter((e) => {
    if (runId && e.runId !== runId) return false;
    if (projectId && e.projectId !== projectId) return false;
    return true;
  });
}

export function subscribeWorkflowEvents(
  fn: (event: PersistedWorkflowEvent, all: PersistedWorkflowEvent[]) => void,
): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function clearWorkflowEvents(): void {
  events = [];
  saveEvents();
}
