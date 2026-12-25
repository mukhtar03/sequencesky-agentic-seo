import type { WorkflowEventType } from '../../core/eventBus';

export type WorkflowStatus =
  | 'queued'
  | 'started'
  | 'progress'
  | 'waiting_approval'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'retrying';

const ALLOWED_TRANSITIONS: Record<WorkflowStatus, WorkflowStatus[]> = {
  queued: ['started', 'cancelled'],
  started: ['progress', 'waiting_approval', 'completed', 'failed', 'cancelled', 'retrying'],
  progress: ['progress', 'waiting_approval', 'completed', 'failed', 'cancelled', 'retrying'],
  waiting_approval: ['started', 'progress', 'completed', 'cancelled', 'failed'],
  retrying: ['started', 'progress', 'failed', 'cancelled'],
  completed: [],
  failed: ['queued', 'retrying'],
  cancelled: ['queued'],
};

export function canTransition(from: WorkflowStatus, to: WorkflowStatus): boolean {
  return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
}

export function transitionStatus(from: WorkflowStatus, to: WorkflowStatus): WorkflowEventType {
  if (!canTransition(from, to)) {
    throw new Error(`Invalid workflow transition: ${from} -> ${to}`);
  }
  return to;
}
