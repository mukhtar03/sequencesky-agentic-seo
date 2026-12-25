export type WorkspaceType = 'individual' | 'agency' | 'corporation';

export type WorkspaceRole =
  | 'owner'
  | 'admin'
  | 'manager'
  | 'member'
  | 'client_viewer'
  | 'client_approver'
  | 'billing_manager';

export type PlanId = 'starter' | 'solo' | 'agency' | 'agency_pro';

export interface WorkerEnv {
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  SESSION_SECRET?: string;
  ENCRYPTION_KEY?: string;
  WEBHOOK_SECRET?: string;
  ALLOWED_ORIGINS?: string;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  emailVerified: boolean;
}

export interface MembershipRow {
  id: string;
  workspace_id: string;
  user_id: string;
  email: string;
  full_name: string;
  role: WorkspaceRole;
  department: string;
  approval_budget_limit: number | null;
  status: 'active' | 'revoked';
}

export interface WorkspaceRow {
  id: string;
  name: string;
  type: WorkspaceType;
  plan_id: PlanId;
  owner_user_id: string;
  created_at?: string;
}

export interface PermissionSet {
  manageWorkspace: boolean;
  manageBilling: boolean;
  manageMembers: boolean;
  manageClients: boolean;
  manageBrandsTeams: boolean;
  manageIntegrations: boolean;
  runAgents: boolean;
  createRecords: boolean;
  approveInternal: boolean;
  approveClient: boolean;
  viewPrivateAgencyData: boolean;
  viewReports: boolean;
}
