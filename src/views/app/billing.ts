import { apiRequest } from '../../api/client';
import { isAuthenticated } from '../../auth/session';
import { PROPOSED_PLANS, type PublicPlan } from '../../data/plans';
import { escapeHtml } from '../../core/utils';

interface UsageResponse {
  billingConnected: boolean;
  billingNote: string;
  plan: PublicPlan;
  usage: { period: string; agentRunsCount: number; reportsCount: number };
  allPlans: PublicPlan[];
}

export function renderBilling(container: HTMLElement): () => void {
  let disposed = false;

  const draw = (data?: UsageResponse) => {
    const plans = data?.allPlans?.length ? data.allPlans : PROPOSED_PLANS;
    const activeId = data?.plan?.id || 'starter';
    const runsUsed = data?.usage?.agentRunsCount ?? 0;
    const reportsUsed = data?.usage?.reportsCount ?? 0;

    container.innerHTML = `
      <div class="page-head">
        <h1>Billing & Usage</h1>
        <p>Plan entitlements are enforced server-side in the Cloudflare Worker. Payment processing is <strong>not connected yet</strong> — all prices shown below are proposed values.</p>
      </div>

      <div class="auth-alert auth-alert-warn" role="status" style="margin-bottom:16px">
        <strong>Payments coming soon / unavailable:</strong> No credit cards are collected and no fake checkout is shown in this build.
      </div>

      <div class="dash-two-col" style="margin-bottom:16px">
        <section class="card">
          <h3>Current workspace plan</h3>
          <p style="font-size:20px;margin:6px 0"><strong>${escapeHtml(data?.plan?.name || 'Starter (Local Preview)')}</strong></p>
          <p style="color:var(--muted);font-size:13px">${isAuthenticated() ? `Active billing period: ${escapeHtml(data?.usage?.period || '—')}` : 'Sign in with Supabase Auth to view live backend usage counters.'}</p>
        </section>
        <section class="card">
          <h3>Current usage (${escapeHtml(data?.usage?.period || 'local')})</h3>
          <div class="list-stack" style="font-size:13px">
            <div class="list-item" style="display:flex;justify-content:space-between"><span>Agent runs this month</span><strong>${runsUsed}</strong></div>
            <div class="list-item" style="display:flex;justify-content:space-between"><span>Reports generated this month</span><strong>${reportsUsed}</strong></div>
          </div>
        </section>
      </div>

      <div class="pricing-grid">
        ${plans
          .map(
            (p) => `
          <article class="card pricing-card ${p.id === activeId ? 'pricing-card-active' : ''}">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <h3 style="margin:0">${escapeHtml(p.name)}</h3>
              ${p.id === activeId ? '<span class="badge badge-accent">Current</span>' : '<span class="badge">Proposed</span>'}
            </div>
            <div class="price-tag">$${p.monthlyPriceUsd}<span>/mo</span></div>
            <p style="font-size:13px;color:var(--muted);min-height:36px">${escapeHtml(p.tagline)}</p>
            <ul class="clean-list" style="font-size:13px">
              <li>Workspaces: <strong>${p.limits.workspaces}</strong></li>
              <li>Members: <strong>${p.limits.members}</strong></li>
              <li>Clients: <strong>${p.limits.clients}</strong></li>
              <li>Websites: <strong>${p.limits.websites}</strong></li>
              <li>Agent runs/mo: <strong>${p.limits.agentRunsPerMonth}</strong></li>
              <li>Reports/mo: <strong>${p.limits.reportsPerMonth}</strong></li>
              <li>Integrations: <strong>${p.limits.integrations ? 'Included' : 'Upgrade required'}</strong></li>
              <li>Client approvals: <strong>${p.limits.clientPortalApprovals ? 'Included' : '—'}</strong></li>
              <li>White-label: <strong>${p.limits.whiteLabel ? 'Included' : '—'}</strong></li>
            </ul>
            <button type="button" class="btn btn-secondary btn-sm" style="width:100%;margin-top:12px" disabled>Checkout coming soon</button>
          </article>`,
          )
          .join('')}
      </div>
    `;
  };

  if (!isAuthenticated()) {
    draw();
    return () => {};
  }

  container.innerHTML = `<div class="page-head"><h1>Billing & Usage</h1><p>Loading plan entitlements and usage counters…</p></div>`;
  apiRequest<UsageResponse>('/api/usage')
    .then((res) => { if (!disposed) draw(res); })
    .catch(() => { if (!disposed) draw(); });

  return () => { disposed = true; };
}
