import { apiRequest } from '../../api/client';
import { getSessionState, isAuthenticated, setActiveClientContext } from '../../auth/session';
import { mountIntelligenceAvatar, renderAvatarFallbackSvg, type AvatarController } from '../../avatar/IntelligenceAvatar';
import type { AvatarState } from '../../avatar/states';
import { escapeHtml } from '../../core/utils';
import { renderCommandHome } from './commandHome';

interface DashboardResponse {
  workspace: { id: string; name: string; type: 'individual' | 'agency' | 'corporation'; plan_id: string };
  role: string;
  plan: { name: string; monthlyPriceUsd: number };
  usage: { period: string; agentRunsCount: number; reportsCount: number };
  metrics: {
    clientsTotal: number;
    clientsActive: number;
    brands: number;
    teams: number;
    websites: number;
    projects: number;
    activeRuns: number;
    completedAudits: number;
    reportsReady: number;
    pendingApprovals: number;
    guestPostOrders: number;
    prCampaigns: number;
    verifiedPlacements: number;
  };
  pendingApprovalItems: Array<Record<string, unknown>>;
  recentRuns: Array<Record<string, unknown>>;
  recentReports: Array<Record<string, unknown>>;
  notifications: Array<Record<string, unknown>>;
}

function mapRunStatusToAvatar(status: string, pendingCount: number): AvatarState {
  if (status === 'error' || status === 'failed') return 'error';
  if (status === 'warning') return 'warning';
  if (status === 'executing') return 'executing';
  if (status === 'verifying') return 'verifying';
  if (status === 'collaborating') return 'collaborating';
  if (status === 'researching') return 'researching';
  if (status === 'planning' || status === 'queued') return 'planning';
  if (pendingCount > 0) return 'waiting_approval';
  if (status === 'completed') return 'completed';
  return 'idle';
}

export function renderDashboard(container: HTMLElement): () => void {
  // When not signed into live Supabase + Worker backend, fall back cleanly to the existing local Command Home
  if (!isAuthenticated()) {
    return renderCommandHome(container) || (() => {});
  }

  let avatarCtrl: AvatarController | null = null;
  let disposed = false;

  const session = getSessionState();
  const wsType = session.me!.activeWorkspace.type;

  let filterClient = session.activeClientId || '';
  let filterBrand = '';
  let filterSite = '';
  let filterTeam = '';
  let filterDept = '';
  let filterStatus = '';

  let clients: Array<Record<string, unknown>> = [];
  let brands: Array<Record<string, unknown>> = [];
  let teams: Array<Record<string, unknown>> = [];
  let sites: Array<Record<string, unknown>> = [];

  const drawLoading = () => {
    container.innerHTML = `<div class="page-head"><h1>Loading command center…</h1><p>Fetching live workspace data from Cloudflare Worker & Supabase.</p></div>`;
  };

  const drawError = (msg: string) => {
    container.innerHTML = `
      <div class="card">
        <h3>Unable to load dashboard</h3>
        <p style="color:var(--muted);margin:8px 0">${escapeHtml(msg)}</p>
        <button type="button" class="btn btn-primary btn-sm" id="dash-retry">Retry</button>
      </div>`;
    container.querySelector('#dash-retry')?.addEventListener('click', () => void load());
  };

  const load = async () => {
    drawLoading();
    try {
      const qs = new URLSearchParams();
      if (filterClient) qs.set('client_id', filterClient);
      if (filterBrand) qs.set('brand_id', filterBrand);
      if (filterSite) qs.set('site_id', filterSite);
      if (filterTeam) qs.set('team_id', filterTeam);

      const [dash, clRes, brRes, tmRes, stRes] = await Promise.all([
        apiRequest<DashboardResponse>(`/api/dashboard${qs.toString() ? `?${qs.toString()}` : ''}`),
        wsType === 'agency' ? apiRequest<{ clients: Array<Record<string, unknown>> }>('/api/clients') : Promise.resolve({ clients: [] }),
        wsType === 'corporation' ? apiRequest<{ brands: Array<Record<string, unknown>> }>('/api/brands') : Promise.resolve({ brands: [] }),
        wsType === 'corporation' ? apiRequest<{ teams: Array<Record<string, unknown>> }>('/api/teams') : Promise.resolve({ teams: [] }),
        apiRequest<{ sites: Array<Record<string, unknown>> }>('/api/sites'),
      ]);
      if (disposed) return;

      clients = clRes.clients || [];
      brands = brRes.brands || [];
      teams = tmRes.teams || [];
      sites = stRes.sites || [];
      renderData(dash);
    } catch (err) {
      if (!disposed) drawError(err instanceof Error ? err.message : 'Dashboard request failed.');
    }
  };

  const renderData = (d: DashboardResponse) => {
    if (avatarCtrl) { avatarCtrl.dispose(); avatarCtrl = null; }
    const m = d.metrics;
    const runs = d.recentRuns.filter((r) => {
      if (filterDept && r.department !== filterDept) return false;
      if (filterStatus && r.status !== filterStatus) return false;
      return true;
    });
    const topRunStatus = String(runs[0]?.status || '');
    const avatarState = mapRunStatusToAvatar(topRunStatus, m.pendingApprovals);

    const kpiCards =
      wsType === 'agency'
        ? [
            { label: 'Total clients', val: m.clientsTotal },
            { label: 'Active clients', val: m.clientsActive },
            { label: 'Client websites', val: m.websites },
            { label: 'Active agent runs', val: m.activeRuns },
            { label: 'Pending approvals', val: m.pendingApprovals },
            { label: 'Guest-post orders', val: m.guestPostOrders },
            { label: 'PR campaigns', val: m.prCampaigns },
            { label: 'Reports ready', val: m.reportsReady },
          ]
        : wsType === 'corporation'
          ? [
              { label: 'Brands', val: m.brands },
              { label: 'Websites', val: m.websites },
              { label: 'Teams', val: m.teams },
              { label: 'Active projects', val: m.projects },
              { label: 'Active agent runs', val: m.activeRuns },
              { label: 'Pending approvals', val: m.pendingApprovals },
              { label: 'Reports ready', val: m.reportsReady },
              { label: 'Verified placements', val: m.verifiedPlacements },
            ]
          : [
              { label: 'Websites', val: m.websites },
              { label: 'Projects', val: m.projects },
              { label: 'Active agent runs', val: m.activeRuns },
              { label: 'Completed audits', val: m.completedAudits },
              { label: 'Reports ready', val: m.reportsReady },
              { label: 'Pending approvals', val: m.pendingApprovals },
              { label: 'Guest-post orders', val: m.guestPostOrders },
              { label: 'Verified placements', val: m.verifiedPlacements },
            ];

    container.innerHTML = `
      <div class="page-head" style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap">
        <div>
          <div class="badge badge-accent" style="margin-bottom:8px">${escapeHtml(d.workspace.type.toUpperCase())} WORKSPACE · ${escapeHtml(d.role)}</div>
          <h1>${escapeHtml(d.workspace.name)}</h1>
          <p>${escapeHtml(filterClient ? `Client dashboard view · ${clients.find((c) => c.id === filterClient)?.name ?? filterClient}` : 'Live backend-connected command center across all 8 SEO departments.')}</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <a class="btn btn-secondary btn-sm" href="#/app/approvals">Approvals (${m.pendingApprovals})</a>
          <a class="btn btn-primary btn-sm" href="#/app/command">Command / New Task</a>
        </div>
      </div>

      ${
        wsType === 'agency'
          ? `<div class="card dash-filter-bar">
               <label class="field" style="margin:0;min-width:220px">
                 <span>Client selector</span>
                 <select id="dash-client-filter">
                   <option value="">All assigned clients (Agency overview)</option>
                   ${clients.map((c) => `<option value="${escapeHtml(String(c.id))}" ${filterClient === c.id ? 'selected' : ''}>${escapeHtml(String(c.name))}</option>`).join('')}
                 </select>
               </label>
               ${filterClient ? '<button type="button" class="btn btn-ghost btn-sm" id="clear-client-filter">Back to agency overview</button>' : ''}
             </div>`
          : ''
      }

      ${
        wsType === 'corporation'
          ? `<div class="card dash-filter-bar">
               <select id="dash-brand-filter" aria-label="Filter by brand"><option value="">All brands</option>${brands.map((b) => `<option value="${escapeHtml(String(b.id))}" ${filterBrand === b.id ? 'selected' : ''}>${escapeHtml(String(b.name))}</option>`).join('')}</select>
               <select id="dash-site-filter" aria-label="Filter by website"><option value="">All websites</option>${sites.map((s) => `<option value="${escapeHtml(String(s.id))}" ${filterSite === s.id ? 'selected' : ''}>${escapeHtml(String(s.name))}</option>`).join('')}</select>
               <select id="dash-team-filter" aria-label="Filter by team"><option value="">All teams</option>${teams.map((t) => `<option value="${escapeHtml(String(t.id))}" ${filterTeam === t.id ? 'selected' : ''}>${escapeHtml(String(t.name))}</option>`).join('')}</select>
               <select id="dash-dept-filter" aria-label="Filter by department">
                 <option value="">All departments</option>
                 ${['site-intelligence', 'search-intelligence', 'technical-seo', 'content-intelligence', 'authority-pr', 'ai-search', 'performance', 'marketplace'].map((dep) => `<option value="${dep}" ${filterDept === dep ? 'selected' : ''}>${dep}</option>`).join('')}
               </select>
               <select id="dash-status-filter" aria-label="Filter by status">
                 <option value="">All statuses</option>
                 ${['planning', 'researching', 'collaborating', 'executing', 'verifying', 'completed', 'warning', 'error', 'cancelled'].map((st) => `<option value="${st}" ${filterStatus === st ? 'selected' : ''}>${st}</option>`).join('')}
               </select>
             </div>`
          : ''
      }

      <div class="dash-hero-grid">
        <div class="card dash-avatar-card">
          <div class="cmd-avatar-panel" id="dash-avatar-stage" style="min-height:220px">
            <canvas class="core-canvas" id="dash-avatar-canvas" aria-label="SequenceSky Intelligence Avatar"></canvas>
            ${renderAvatarFallbackSvg()}
          </div>
          <div style="margin-top:8px;display:flex;justify-content:space-between;align-items:center">
            <span class="badge badge-accent">Core state: ${escapeHtml(avatarState.replace('_', ' '))}</span>
            <small style="color:var(--muted)">Driven by live run events</small>
          </div>
        </div>
        <div class="dash-kpi-grid">
          ${kpiCards.map((k) => `<div class="card kpi-card"><small>${escapeHtml(k.label)}</small><strong>${k.val}</strong></div>`).join('')}
        </div>
      </div>

      <div class="dash-two-col">
        <section class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
            <h2 style="margin:0;font-size:17px">Needs Your Approval</h2>
            <a href="#/app/approvals" class="auth-link" style="font-size:13px">View all →</a>
          </div>
          ${
            d.pendingApprovalItems.length === 0
              ? '<p class="empty-muted">No pending approvals right now. Agents will pause here before sending outreach, spending budget, or publishing.</p>'
              : `<div class="list-stack">${d.pendingApprovalItems
                  .map(
                    (a) => `
                  <a class="list-item" href="#/app/approvals" style="display:flex;justify-content:space-between;gap:12px;align-items:center">
                    <div>
                      <strong>${escapeHtml(String(a.title || 'Approval item'))}</strong>
                      <div style="font-size:12px;color:var(--muted)">${escapeHtml(String(a.outlet_name || a.target_website || 'Workspace action'))} · v${escapeHtml(String(a.version || 1))}</div>
                    </div>
                    <span class="badge badge-warn">Review</span>
                  </a>`,
                  )
                  .join('')}</div>`
          }
        </section>

        <section class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
            <h2 style="margin:0;font-size:17px">Plan & Usage</h2>
            <a href="#/app/billing" class="auth-link" style="font-size:13px">Billing & limits →</a>
          </div>
          <p style="margin:0 0 10px">Current plan: <strong>${escapeHtml(d.plan.name)}</strong> ($${d.plan.monthlyPriceUsd}/mo proposed)</p>
          <div class="list-stack" style="font-size:13px">
            <div class="list-item" style="display:flex;justify-content:space-between"><span>Agent runs (${escapeHtml(d.usage.period)})</span><strong>${d.usage.agentRunsCount}</strong></div>
            <div class="list-item" style="display:flex;justify-content:space-between"><span>Reports created (${escapeHtml(d.usage.period)})</span><strong>${d.usage.reportsCount}</strong></div>
          </div>
        </section>
      </div>

      <div class="dash-two-col">
        <section class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
            <h2 style="margin:0;font-size:17px">Recent Agent Runs</h2>
            <a href="#/app/agents" class="auth-link" style="font-size:13px">Workforce →</a>
          </div>
          ${
            runs.length === 0
              ? '<p class="empty-muted">No agent runs recorded yet. Launch your first autonomous workflow from Command / New Task.</p>'
              : `<div class="list-stack">${runs
                  .map(
                    (r) => `<div class="list-item" style="display:flex;justify-content:space-between;gap:12px">
                      <div><strong>${escapeHtml(String(r.goal || r.department))}</strong><div style="font-size:12px;color:var(--muted)">${escapeHtml(String(r.department))} · ${escapeHtml(String(r.id))}</div></div>
                      <span class="badge">${escapeHtml(String(r.status))}</span>
                    </div>`,
                  )
                  .join('')}</div>`
          }
        </section>

        <section class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
            <h2 style="margin:0;font-size:17px">Recent Reports</h2>
            <a href="#/app/reports" class="auth-link" style="font-size:13px">Reports library →</a>
          </div>
          ${
            d.recentReports.length === 0
              ? '<p class="empty-muted">No reports saved yet. Run a site audit or campaign analysis to populate the library.</p>'
              : `<div class="list-stack">${d.recentReports
                  .map(
                    (rep) => `<a class="list-item" href="#/app/reports?id=${encodeURIComponent(String(rep.id))}" style="display:flex;justify-content:space-between;gap:12px">
                      <div><strong>${escapeHtml(String(rep.title))}</strong><div style="font-size:12px;color:var(--muted)">${escapeHtml(String(rep.report_type))} · ${escapeHtml(String(rep.source_status || 'LOCAL'))}</div></div>
                      <span>→</span>
                    </a>`,
                  )
                  .join('')}</div>`
          }
        </section>
      </div>
    `;

    const avatarStage = container.querySelector<HTMLElement>('#dash-avatar-stage');
    const avatarCanvas = container.querySelector<HTMLCanvasElement>('#dash-avatar-canvas');
    if (avatarStage && avatarCanvas) {
      avatarCtrl = mountIntelligenceAvatar(avatarStage, avatarCanvas, {
        initialState: avatarState,
      });
    }

    container.querySelector('#dash-client-filter')?.addEventListener('change', (e) => {
      filterClient = (e.target as HTMLSelectElement).value;
      setActiveClientContext(filterClient || null);
      void load();
    });
    container.querySelector('#clear-client-filter')?.addEventListener('click', () => {
      filterClient = '';
      setActiveClientContext(null);
      void load();
    });
    container.querySelector('#dash-brand-filter')?.addEventListener('change', (e) => { filterBrand = (e.target as HTMLSelectElement).value; void load(); });
    container.querySelector('#dash-site-filter')?.addEventListener('change', (e) => { filterSite = (e.target as HTMLSelectElement).value; void load(); });
    container.querySelector('#dash-team-filter')?.addEventListener('change', (e) => { filterTeam = (e.target as HTMLSelectElement).value; void load(); });
    container.querySelector('#dash-dept-filter')?.addEventListener('change', (e) => { filterDept = (e.target as HTMLSelectElement).value; renderData(d); });
    container.querySelector('#dash-status-filter')?.addEventListener('change', (e) => { filterStatus = (e.target as HTMLSelectElement).value; renderData(d); });
  };

  void load();
  return () => {
    disposed = true;
    avatarCtrl?.dispose();
  };
}
