import { getActiveProject, getState, addOrder } from '../../core/store';
import { getUnifiedProjectContext } from '../../core/projectContext';
import { executeGoalWorkflow, getOrchestratorRuns } from '../../agents/orchestrator/workflowEngine';
import { CAMPAIGN_STAGES } from '../../tools/marketplace/campaignTimeline';
import { escapeHtml, statusLabel, uid } from '../../core/utils';
import { toast } from '../../core/toast';
import { renderMarketplace } from './marketplace';

let expertMode = false;

export function renderCampaigns(container: HTMLElement): void {
  const project = getActiveProject();
  const state = getState();
  const pctx = getUnifiedProjectContext();
  const briefs = project ? state.briefs.filter((b) => b.projectId === project.id) : state.briefs;
  const outreach = project ? state.outreach.filter((o) => o.projectId === project.id) : state.outreach;
  const orders = project ? state.orders.filter((o) => o.projectId === project.id) : state.orders;
  const latestCampRun = (project ? getOrchestratorRuns(project.id) : getOrchestratorRuns())
    .find((r) => r.plan.intent === 'guest-post-campaign');

  // Derive real stage from persisted data — never fake progressed stages!
  const currentStage = orders.some((o) => o.deliveryState === 'verified')
    ? 'Link verified'
    : orders.some((o) => o.liveArticleUrl)
      ? 'Published'
      : orders.length > 0
        ? 'Order created'
        : outreach.some((o) => o.status === 'approved')
          ? 'Approval needed'
          : outreach.length > 0
            ? 'Shortlist ready'
            : briefs.length > 0
              ? 'Discovering prospects'
              : 'Understanding goal';
  const stageIdx = Math.max(0, CAMPAIGN_STAGES.findIndex((s) => s === currentStage));

  container.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">One-Prompt Campaigns · Guest Posting & Digital PR</div>
        <h1>Campaigns</h1>
        <p>Describe your editorial placement goal once. SequenceSky automatically builds the brief from project context, deduplicates & qualifies prospects, drafts outreach, and creates orders from accepted terms — zero duplicate forms.</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn ${!expertMode ? 'btn-primary' : 'btn-secondary'} btn-sm" id="cmp-mode-auto">Autopilot</button>
        <button type="button" class="btn ${expertMode ? 'btn-primary' : 'btn-secondary'} btn-sm" id="cmp-mode-expert">Expert Control</button>
      </div>
    </div>

    ${
      expertMode
        ? `<div id="cmp-expert-mount"></div>`
        : `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h2>Launch a campaign from one sentence</h2>
            <p>${pctx ? `Automatically using site context: <strong>${escapeHtml(pctx.project.name)}</strong> · ${escapeHtml(pctx.inferredNiche)}` : 'Create a project in Overview or Projects first.'}</p>
          </div>
          <span class="badge badge-accent">No duplicate forms</span>
        </div>
        <form id="cmp-launch-form">
          <div class="field">
            <label for="cmp-goal">Campaign goal</label>
            <textarea class="textarea" id="cmp-goal" required placeholder="Find relevant publications for my website, prepare outreach and help secure editorial placements with a $300 budget."></textarea>
          </div>
          <div class="form-row">
            <div class="field">
              <label for="cmp-csv">Optional publisher CSV (domain,niche,email,price)</label>
              <input class="input" id="cmp-csv" type="file" accept=".csv,text/csv">
              <small>Supply real candidates — SequenceSky never invents fake publishers.</small>
            </div>
            <div class="field">
              <label for="cmp-budget">Budget ceiling (USD, optional override)</label>
              <input class="input" id="cmp-budget" type="number" min="0" placeholder="e.g. 300">
            </div>
          </div>
          <button type="submit" class="btn btn-primary" ${project ? '' : 'disabled'}>Create & run campaign ↗</button>
        </form>
      </div>

      <div class="panel">
        <div class="panel-head">
          <div>
            <h2>Campaign Progress Timeline</h2>
            <p>Strictly derived from persisted records (current stage: <strong>${escapeHtml(currentStage)}</strong>).</p>
          </div>
          ${latestCampRun ? `<span class="badge badge-cyan">${escapeHtml(statusLabel(latestCampRun.status))}</span>` : ''}
        </div>
        <div class="cmp-timeline">
          ${CAMPAIGN_STAGES.map(
            (st, i) => `
            <span class="cmp-stage ${i < stageIdx ? 'done' : i === stageIdx ? 'active' : ''}">${i < stageIdx ? '✓ ' : ''}${escapeHtml(st)}</span>
          `,
          ).join('')}
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">Auto-Compiled Briefs</div><div class="kpi-value">${briefs.length}</div><div class="kpi-sub">Linked to project context</div></div>
        <div class="kpi-card"><div class="kpi-label">Drafts Awaiting Approval</div><div class="kpi-value">${outreach.length}</div><div class="kpi-sub">Zero emails auto-sent</div></div>
        <div class="kpi-card"><div class="kpi-label">Orders Created</div><div class="kpi-value">${orders.length}</div><div class="kpi-sub">Created from accepted terms</div></div>
        <div class="kpi-card"><div class="kpi-label">Verified Live Links</div><div class="kpi-value">${orders.filter((o) => o.deliveryState === 'verified').length}</div><div class="kpi-sub">Checked via live HTML</div></div>
      </div>

      ${
        briefs.length > 0
          ? `
        <div class="panel">
          <div class="panel-head"><div><h2>Linked Campaign Briefs & One-Click Order Promotion</h2><p>Promote accepted terms directly into an order without re-typing brief fields.</p></div></div>
          <div class="list-stack">
            ${briefs.map((b) => `
              <div class="list-item">
                <div class="list-item-main">
                  <p class="list-item-title">${escapeHtml(b.clientName)} — ${escapeHtml(b.niche)}</p>
                  <div class="cell-url">${escapeHtml(b.targetUrl)} · Anchor: "${escapeHtml(b.anchorText)}" · Max: ${b.budgetMax ? `$${b.budgetMax}` : 'Unset'}</div>
                </div>
                <button type="button" class="btn btn-secondary btn-sm" data-promote-brief="${escapeHtml(b.id)}">Accept terms → Create order</button>
              </div>
            `).join('')}
          </div>
        </div>`
          : ''
      }`
    }
  `;

  container.querySelector('#cmp-mode-auto')?.addEventListener('click', () => { expertMode = false; renderCampaigns(container); });
  container.querySelector('#cmp-mode-expert')?.addEventListener('click', () => { expertMode = true; renderCampaigns(container); });

  if (expertMode) {
    const mount = container.querySelector('#cmp-expert-mount') as HTMLElement;
    renderMarketplace(mount);
    return;
  }

  container.querySelector('#cmp-launch-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!project) return;
    const goal = (container.querySelector('#cmp-goal') as HTMLTextAreaElement).value.trim();
    const csvInput = container.querySelector('#cmp-csv') as HTMLInputElement;
    const budgetRaw = (container.querySelector('#cmp-budget') as HTMLInputElement).value.trim();
    const publisherCsv = csvInput.files?.[0] ? await csvInput.files[0].text() : undefined;

    toast('Compiling campaign brief & running authority agents…', 'info');
    await executeGoalWorkflow({
      projectId: project.id,
      goal: goal || 'Launch guest-post outreach campaign',
      extra: {
        publisherCsv,
        budgetMax: budgetRaw ? Number(budgetRaw) : null,
      },
    });
    renderCampaigns(container);
    toast('Campaign workflow completed. Review drafts & blockers below.', 'success');
  });

  container.querySelectorAll<HTMLButtonElement>('[data-promote-brief]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const brief = briefs.find((b) => b.id === btn.dataset.promoteBrief);
      if (!brief) return;
      const pub = outreach[0]?.publisherDomain || state.publishers[0]?.domain || 'approved-publisher.pending';
      addOrder({
        id: uid('ord'),
        projectId: brief.projectId,
        briefId: brief.id,
        publisherDomain: pub,
        agreedPrice: brief.budgetMax || null,
        currency: brief.currency,
        targetUrl: brief.targetUrl,
        anchorText: brief.anchorText,
        deadline: brief.deadline,
        paymentState: 'pending-approval',
        deliveryState: 'drafting',
        liveArticleUrl: '',
        createdAt: new Date().toISOString(),
      });
      toast(`Order auto-created from brief for ${pub} (no duplicate form).`, 'success');
      renderCampaigns(container);
    });
  });
}
