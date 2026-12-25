import { getActiveProject, getLatestAuditForProject, getState } from '../../core/store';
import { escapeHtml, formatDate, statusLabel } from '../../core/utils';
import { navigate } from '../../core/router';
import { createDemoProject } from './projects';
import { toast } from '../../core/toast';

export function renderOverview(container: HTMLElement): void {
  const state = getState();
  const project = getActiveProject();
  const latestAudit = project ? getLatestAuditForProject(project.id) : null;
  const projectActions = project
    ? state.actions.filter((a) => a.projectId === project.id)
    : [];
  const pendingApprovals = projectActions.filter(
    (a) => a.status === 'awaiting_approval' || a.status === 'draft',
  ).length;
  const projectGsc = project
    ? state.gscImports.find((g) => g.projectId === project.id) ?? null
    : null;
  const recentEvents = state.events.slice(0, 6);

  const highCount = latestAudit
    ? latestAudit.findings.filter((f) => f.severity === 'critical' || f.severity === 'high').length
    : null;

  container.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">Workspace Overview</div>
        <h1>${project ? escapeHtml(project.name) : 'Welcome to SequenceSky'}</h1>
        <p>${
          project
            ? `${escapeHtml(project.url)} · Honest real-data states only — missing connectors show "Unavailable".`
            : 'Browser-first, evidence-driven SEO operating system. Start by adding a website or testing the labeled sample site.'
        }</p>
      </div>
      <div class="page-actions">
        <a class="btn btn-secondary btn-sm" href="#/app/projects">Manage projects</a>
        <a class="btn btn-primary btn-sm" href="#/app/audit">${latestAudit ? 'Open audit results' : 'Launch site audit'} ↗</a>
      </div>
    </div>

    ${
      !project
        ? `
      <div class="empty-state" style="margin-bottom:20px">
        <h3>No website project yet</h3>
        <p>Create your first real website project to configure crawl scope and run a browser audit, or load the embedded bakery fixture (visibly tagged DEMO DATA) to inspect the entire workflow immediately.</p>
        <div class="page-actions" style="justify-content:center">
          <a class="btn btn-primary" href="#/app/projects">＋ Add your website</a>
          <button type="button" class="btn btn-secondary" id="ov-load-demo">Try DEMO sample site</button>
        </div>
      </div>`
        : ''
    }

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Audited Pages</div>
        <div class="kpi-value ${latestAudit ? '' : 'unavail'}">${
          latestAudit ? `${latestAudit.pagesSucceeded} / ${latestAudit.pagesAttempted}` : 'Not run yet'
        }</div>
        <div class="kpi-sub">${
          latestAudit
            ? `${latestAudit.isDemo ? 'DEMO DATA · ' : ''}Completed ${escapeHtml(formatDate(latestAudit.completedAt))}`
            : 'Run a bounded audit in Site Audit'
        }</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Critical / High Findings</div>
        <div class="kpi-value ${highCount !== null ? '' : 'unavail'}">${
          highCount !== null ? highCount : 'Unavailable'
        }</div>
        <div class="kpi-sub">${
          latestAudit ? `${latestAudit.findings.length} total findings recorded` : 'No audit observations yet'
        }</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Pending Approvals</div>
        <div class="kpi-value">${pendingApprovals}</div>
        <div class="kpi-sub">${projectActions.length} total action plan item(s)</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Search Clicks (GSC)</div>
        <div class="kpi-value ${projectGsc ? '' : 'unavail'}">${
          projectGsc ? projectGsc.totalClicks.toLocaleString() : 'Connect source'
        }</div>
        <div class="kpi-sub">${
          projectGsc
            ? `Imported CSV · ${escapeHtml(projectGsc.filename)}`
            : 'Import a GSC CSV in Search Performance'
        }</div>
      </div>
    </div>

    <div class="app-grid-2">
      <div class="panel">
        <div class="panel-head">
          <div>
            <h2>External Metrics Status</h2>
            <p>SequenceSky never fabricates authority, traffic, or ranking scores.</p>
          </div>
          <span class="badge">Honest State</span>
        </div>
        <div class="list-stack">
          <div class="list-item"><div class="list-item-main"><p class="list-item-title">Domain Rating / Authority Score</p><div class="list-item-meta">Requires customer-owned Ahrefs, Semrush, or Moz API</div></div><span class="badge">Unavailable</span></div>
          <div class="list-item"><div class="list-item-main"><p class="list-item-title">Organic Search Traffic</p><div class="list-item-meta">${projectGsc ? `CSV imported (${projectGsc.rows.length} rows)` : 'Upload a Google Search Console CSV export'}</div></div><span class="badge ${projectGsc ? 'badge-cyan' : ''}">${projectGsc ? 'Imported' : 'Not connected'}</span></div>
          <div class="list-item"><div class="list-item-main"><p class="list-item-title">Backlink Index</p><div class="list-item-meta">Not recreated locally; connect third-party provider later</div></div><span class="badge">Unavailable</span></div>
          <div class="list-item"><div class="list-item-main"><p class="list-item-title">Live CMS Publishing (WordPress / GitHub)</p><div class="list-item-meta">Requires backend OAuth + server-side approval checks</div></div><span class="badge">Planned</span></div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <div>
            <h2>Recent Audit Trail</h2>
            <p>Latest actions logged in this browser workspace.</p>
          </div>
          <a class="btn btn-ghost btn-sm" href="#/app/settings">Full log →</a>
        </div>
        <div class="list-stack">
          ${recentEvents
            .map(
              (ev) => `
            <div class="list-item">
              <div class="list-item-main">
                <p class="list-item-title">${escapeHtml(ev.action)}</p>
                <div class="list-item-meta">${escapeHtml(ev.detail)}</div>
              </div>
              <span class="badge badge-${ev.severity === 'error' ? 'critical' : ev.severity === 'warning' ? 'medium' : ev.severity === 'success' ? 'live' : 'info'}">${escapeHtml(statusLabel(ev.severity))}</span>
            </div>
          `,
            )
            .join('')}
        </div>
      </div>
    </div>
  `;

  container.querySelector('#ov-load-demo')?.addEventListener('click', () => {
    createDemoProject();
    toast('Created DEMO sample bakery project. Open Site Audit to run the parser.', 'info');
    navigate('#/app/audit');
  });
}
