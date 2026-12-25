import {
  apiRequest,
  isBackendConfigured,
  setActiveWorkspaceId,
  setAuthTokens,
  setUnauthorizedHandler,
} from '../api/client';
import {
  fetchSupabaseUser,
  isSupabaseAuthConfigured,
  loadStoredSession,
  refreshAuthSession,
  saveStoredSession,
  signOutFromSupabase,
  type SupabaseSession,
} from './supabaseAuth';

export type WorkspaceType = 'individual' | 'agency' | 'corporation';
export type WorkspaceRole =
  | 'owner'
  | 'admin'
  | 'manager'
  | 'member'
  | 'client_viewer'
  | 'client_approver'
  | 'billing_manager';

export interface WorkspaceSummary {
  id: string;
  name: string;
  type: WorkspaceType;
  plan_id: string;
  owner_user_id: string;
}

export interface MembershipSummary {
  id: string;
  workspace_id: string;
  user_id: string;
  email: string;
  full_name: string;
  role: WorkspaceRole;
  department?: string;
  approval_budget_limit?: number | null;
  status: string;
}

export interface PermissionSet {
  manageWorkspace: boolean;
  manageMembers: boolean;
  manageBilling: boolean;
  manageClients: boolean;
  manageBrandsTeams: boolean;
  manageIntegrations: boolean;
  approveInternal: boolean;
  approveClient: boolean;
  createRecords: boolean;
  runAgents: boolean;
  viewPrivateAgencyData: boolean;
  viewReports: boolean;
}

export interface MePayload {
  user: { id: string; email: string; fullName: string; emailVerified: boolean };
  activeWorkspace: WorkspaceSummary;
  role: WorkspaceRole;
  permissions: PermissionSet;
  assignedClientIds: string[];
  memberships: MembershipSummary[];
  workspaces: WorkspaceSummary[];
  plan: {
    id: string;
    name: string;
    monthlyPriceUsd: number;
    proposed: boolean;
    billingAvailable: boolean;
    limits: Record<string, number | boolean | null>;
  };
  usage: { period: string; agentRunsCount: number; reportsCount: number };
  unreadNotifications: number;
}

export interface SessionState {
  initialized: boolean;
  loading: boolean;
  mode: 'connected' | 'local-unconfigured';
  session: SupabaseSession | null;
  me: MePayload | null;
  activeClientId: string | null;
  activeSiteId: string | null;
  expiredReason: string | null;
  error: string | null;
}

const WS_PREF_KEY = 'sequencesky.activeWorkspaceId.v1';

const state: SessionState = {
  initialized: false,
  loading: false,
  mode: isSupabaseAuthConfigured() && isBackendConfigured() ? 'connected' : 'local-unconfigured',
  session: null,
  me: null,
  activeClientId: null,
  activeSiteId: null,
  expiredReason: null,
  error: null,
};

type Listener = (s: SessionState) => void;
const listeners = new Set<Listener>();

function emit(): void {
  listeners.forEach((fn) => fn(state));
}

export function subscribeSession(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getSessionState(): SessionState {
  return state;
}

export function isAuthEnforced(): boolean {
  return isSupabaseAuthConfigured() && isBackendConfigured();
}

export function isAuthenticated(): boolean {
  return Boolean(state.session && state.me);
}

function savePreferredWorkspace(wsId: string | null): void {
  try {
    if (!wsId) window.localStorage.removeItem(WS_PREF_KEY);
    else window.localStorage.setItem(WS_PREF_KEY, wsId);
  } catch {
    // ignore
  }
}

function loadPreferredWorkspace(): string | null {
  try {
    return window.localStorage.getItem(WS_PREF_KEY);
  } catch {
    return null;
  }
}

setUnauthorizedHandler((reason) => {
  saveStoredSession(null);
  setAuthTokens(null, null);
  setActiveWorkspaceId(null);
  state.session = null;
  state.me = null;
  state.activeClientId = null;
  state.activeSiteId = null;
  state.expiredReason = reason || 'Your session has expired. Please sign in again.';
  emit();
  if (window.location.hash.startsWith('#/app')) {
    window.location.hash = '#/signin';
  }
});

export async function loadMe(workspaceIdOverride?: string | null): Promise<MePayload | null> {
  if (!state.session) return null;
  const preferredWs = workspaceIdOverride !== undefined ? workspaceIdOverride : loadPreferredWorkspace();
  if (preferredWs) setActiveWorkspaceId(preferredWs);
  try {
    const me = await apiRequest<MePayload>('/api/me', {
      workspaceId: preferredWs || null,
      skipAuthRedirect: false,
    });
    state.me = me;
    state.error = null;
    setActiveWorkspaceId(me.activeWorkspace.id);
    savePreferredWorkspace(me.activeWorkspace.id);
    emit();
    return me;
  } catch (err) {
    // If preferred workspace is no longer accessible, fall back to default membership
    if (preferredWs) {
      savePreferredWorkspace(null);
      setActiveWorkspaceId(null);
      try {
        const me = await apiRequest<MePayload>('/api/me', { workspaceId: null });
        state.me = me;
        state.error = null;
        setActiveWorkspaceId(me.activeWorkspace.id);
        savePreferredWorkspace(me.activeWorkspace.id);
        emit();
        return me;
      } catch (err2) {
        state.error = err2 instanceof Error ? err2.message : 'Unable to load workspace profile.';
        emit();
        return null;
      }
    }
    state.error = err instanceof Error ? err.message : 'Unable to load workspace profile.';
    emit();
    return null;
  }
}

export async function restoreSessionOnBoot(): Promise<void> {
  state.mode = isAuthEnforced() ? 'connected' : 'local-unconfigured';
  if (!isAuthEnforced()) {
    state.initialized = true;
    emit();
    return;
  }

  state.loading = true;
  emit();
  try {
    let stored = loadStoredSession();
    if (!stored) {
      state.initialized = true;
      state.loading = false;
      emit();
      return;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (stored.expires_at <= nowSec + 60 && stored.refresh_token) {
      stored = await refreshAuthSession(stored.refresh_token);
    } else {
      const freshUser = await fetchSupabaseUser(stored.access_token);
      stored = { ...stored, user: freshUser };
      saveStoredSession(stored);
    }

    state.session = stored;
    state.expiredReason = null;
    setAuthTokens(stored.access_token, null);
    await loadMe();
  } catch {
    saveStoredSession(null);
    setAuthTokens(null, null);
    state.session = null;
    state.me = null;
    state.expiredReason = 'Your previous session expired. Please sign in again.';
  } finally {
    state.initialized = true;
    state.loading = false;
    emit();
  }
}

export async function establishSession(session: SupabaseSession, desiredWorkspace?: { name: string; type: WorkspaceType }): Promise<MePayload | null> {
  state.session = session;
  state.expiredReason = null;
  state.error = null;
  setAuthTokens(session.access_token, null);
  saveStoredSession(session);

  let me = await loadMe(null);
  if (desiredWorkspace && desiredWorkspace.type !== 'individual' && me) {
    try {
      const created = await apiRequest<{ workspace: WorkspaceSummary }>('/api/workspaces', {
        method: 'POST',
        body: { name: desiredWorkspace.name || `${desiredWorkspace.type} Workspace`, type: desiredWorkspace.type },
      });
      if (created?.workspace?.id) {
        me = await loadMe(created.workspace.id);
      }
    } catch {
      // Keep default personal workspace if plan limit or creation fails
    }
  }
  state.initialized = true;
  emit();
  return me;
}

export async function switchWorkspace(workspaceId: string): Promise<void> {
  // Always clear prior client/site context before loading the new workspace!
  state.activeClientId = null;
  state.activeSiteId = null;
  state.loading = true;
  emit();
  await loadMe(workspaceId);
  state.loading = false;
  emit();
}

export function setActiveClientContext(clientId: string | null): void {
  state.activeClientId = clientId;
  state.activeSiteId = null;
  emit();
}

export function setActiveSiteContext(siteId: string | null): void {
  state.activeSiteId = siteId;
  emit();
}

export async function signOut(): Promise<void> {
  const token = state.session?.access_token;
  await signOutFromSupabase(token);
  setAuthTokens(null, null);
  setActiveWorkspaceId(null);
  savePreferredWorkspace(null);
  state.session = null;
  state.me = null;
  state.activeClientId = null;
  state.activeSiteId = null;
  state.expiredReason = null;
  state.error = null;
  emit();
  window.location.hash = '#/signin';
}
