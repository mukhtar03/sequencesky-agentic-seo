export type WorkspaceRole = 'owner' | 'admin' | 'editor' | 'viewer';

export type PermissionAction =
  | 'read:project'
  | 'run:readonly_audit'
  | 'run:draft_generation'
  | 'create:campaign'
  | 'approve:action'
  | 'execute:external_write'
  | 'execute:send_email'
  | 'execute:commit_spend'
  | 'manage:connections'
  | 'manage:workspace'
  | 'delete:data';

const ROLE_MATRIX: Record<WorkspaceRole, Set<PermissionAction>> = {
  owner: new Set([
    'read:project',
    'run:readonly_audit',
    'run:draft_generation',
    'create:campaign',
    'approve:action',
    'execute:external_write',
    'execute:send_email',
    'execute:commit_spend',
    'manage:connections',
    'manage:workspace',
    'delete:data',
  ]),
  admin: new Set([
    'read:project',
    'run:readonly_audit',
    'run:draft_generation',
    'create:campaign',
    'approve:action',
    'execute:external_write',
    'execute:send_email',
    'execute:commit_spend',
    'manage:connections',
    'manage:workspace',
  ]),
  editor: new Set([
    'read:project',
    'run:readonly_audit',
    'run:draft_generation',
    'create:campaign',
  ]),
  viewer: new Set(['read:project']),
};

export function hasPermission(role: WorkspaceRole, action: PermissionAction): boolean {
  return ROLE_MATRIX[role]?.has(action) ?? false;
}

export function requiresHumanApproval(action: PermissionAction): boolean {
  return (
    action === 'execute:external_write' ||
    action === 'execute:send_email' ||
    action === 'execute:commit_spend' ||
    action === 'delete:data'
  );
}
