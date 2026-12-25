import { getState, logEvent } from './store';
import type { AuditEvent, DepartmentId } from '../types/domain';

export function recordAuditEntry(params: {
  projectId?: string;
  actor: string;
  department: DepartmentId | 'system';
  action: string;
  detail: string;
  severity?: AuditEvent['severity'];
}): AuditEvent {
  return logEvent({
    projectId: params.projectId,
    actor: params.actor,
    department: params.department,
    action: params.action,
    detail: params.detail,
    severity: params.severity ?? 'info',
  });
}

export function getAuditEntries(projectId?: string): AuditEvent[] {
  const all = getState().events;
  if (!projectId) return all;
  return all.filter((e) => !e.projectId || e.projectId === projectId);
}
