import { getActiveProject, getState } from '../../core/store';
import { invokeTool } from '../../tools/registry';
import { escapeHtml } from '../../core/utils';
import { toast } from '../../core/toast';

export function renderPerformance(container: HTMLElement): void {
  const project = getActiveProject();
  const audits = project ? getState().audits.filter((a) => a.projectId === project.id) : [];

  container.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">Department 07 · Performance & Learning</div>
        <h1>Performance & snapshots</h1>
        <p>Import Chrome DevTools Lighthouse JSON reports locally and compare audit snapshots over time (clearly labeled correlation, not causation).</p>
      </div>
    </div>

    <div class="app-grid-2">
      <div class="panel">
        <div class="panel-head">
          <div>
            <h2>Import Lighthouse JSON</h2>
            <p>Export JSON from Chrome DevTools Lighthouse — parsed offline with zero API key.</p>
          </div>
          <span class="badge badge-cyan">Customer-imported</span>
        </div>
        <input class="input" type="file" id="lh-file" accept=".json,application/json" ${project ? '' : 'disabled'}>
        <div id="lh-out" style="margin-top:14px"></div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <div>
            <h2>Audit Snapshot History (${audits.length})</h2>
            <p>Before/after finding count comparison across runs.</p>
          </div>
        </div>
        ${
          audits.length === 0
            ? `<p style="margin:0;color:var(--muted);font-size:13px">No audit snapshots recorded yet.</p>`
            : `<div class="list-stack">${audits.slice(0, 6).map((a) => `<div class="list-item"><div class="list-item-main"><p class="list-item-title">${escapeHtml(a.mode)} — ${a.findings.length} findings</p><div class="list-item-meta">${a.pagesSucceeded}/${a.pagesAttempted} pages · ${a.isDemo ? 'DEMO' : 'Observed'}</div></div></div>`).join('')}</div>`
        }
      </div>
    </div>
  `;

  container.querySelector('#lh-file')?.addEventListener('change', async (ev) => {
    if (!project) return;
    const file = (ev.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const jsonText = await file.text();
      const res = await invokeTool<unknown, { performance: number | null; seo: number | null; accessibility: number | null; bestPractices: number | null }>('lighthouseImport', { jsonText }, {
        projectId: project.id, projectUrl: project.url, projectOrigin: project.origin, traceId: 'ui', workspaceRole: 'owner',
      });
      const out = container.querySelector('#lh-out')!;
      out.innerHTML = `<div class="kpi-grid" style="grid-template-columns:repeat(2,1fr);margin-bottom:0">
        <div class="kpi-card"><div class="kpi-label">Performance</div><div class="kpi-value">${res.data?.performance ?? 'N/A'}</div></div>
        <div class="kpi-card"><div class="kpi-label">SEO</div><div class="kpi-value">${res.data?.seo ?? 'N/A'}</div></div>
        <div class="kpi-card"><div class="kpi-label">Accessibility</div><div class="kpi-value">${res.data?.accessibility ?? 'N/A'}</div></div>
        <div class="kpi-card"><div class="kpi-label">Best Practices</div><div class="kpi-value">${res.data?.bestPractices ?? 'N/A'}</div></div>
      </div>`;
      toast('Parsed Lighthouse JSON locally.', 'success');
    } catch {
      toast('Invalid Lighthouse JSON file.', 'error');
    }
  });
}
