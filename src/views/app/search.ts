import { addGscImport, getActiveProject, getState } from '../../core/store';
import { escapeHtml, formatDate, formatNumber } from '../../core/utils';
import { parseGscCsv } from '../../audit/gscCsv';
import { toast } from '../../core/toast';

export function renderSearch(container: HTMLElement): void {
  const project = getActiveProject();
  const state = getState();
  const latest = project
    ? state.gscImports.find((g) => g.projectId === project.id) ?? null
    : state.gscImports[0] ?? null;

  container.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">Department 02 · Search Intelligence</div>
        <h1>Search performance</h1>
        <p>First-party Google Search Console CSV exports parsed 100% locally in your browser. Zero invented rankings or traffic estimates.</p>
      </div>
      <div class="page-actions">
        <span class="badge">OAuth API Planned</span>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head">
        <div>
          <h2>Import Google Search Console CSV</h2>
          <p>Export Queries.csv or Pages.csv from Google Search Console and upload it here for local analysis.</p>
        </div>
        <span class="badge badge-cyan">Customer-imported file</span>
      </div>
      <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
        <input class="input" type="file" id="gsc-file" accept=".csv,text/csv" style="max-width:340px" ${project ? '' : 'disabled'}>
        ${
          !project
            ? '<span style="font-size:12px;color:var(--amber)">Create or select a project first in Projects.</span>'
            : '<span style="font-size:12px;color:var(--muted)">Parsed in-browser; nothing is uploaded to any server.</span>'
        }
      </div>
    </div>

    ${
      !latest
        ? `
      <div class="empty-state">
        <h3>No Search Console data connected</h3>
        <p>Clicks, impressions, CTR, average position, keyword volume, and competitor rankings remain marked <strong>Unavailable</strong> until you connect Search Console (planned backend) or upload a CSV export above.</p>
      </div>`
        : `
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">Total Clicks</div><div class="kpi-value">${formatNumber(latest.totalClicks)}</div><div class="kpi-sub">Source: ${escapeHtml(latest.filename)}</div></div>
        <div class="kpi-card"><div class="kpi-label">Total Impressions</div><div class="kpi-value">${formatNumber(latest.totalImpressions)}</div><div class="kpi-sub">${latest.rows.length} row(s) parsed</div></div>
        <div class="kpi-card"><div class="kpi-label">Weighted Avg CTR</div><div class="kpi-value">${latest.avgCtr}%</div><div class="kpi-sub">Customer-imported CSV</div></div>
        <div class="kpi-card"><div class="kpi-label">Avg Position</div><div class="kpi-value">${latest.avgPosition || 'Unavailable'}</div><div class="kpi-sub">Imported ${escapeHtml(formatDate(latest.importedAt))}</div></div>
      </div>
      <div class="panel">
        <div class="panel-head">
          <div>
            <h2>Imported Rows (${latest.rows.length})</h2>
            <p>High-impression, low-CTR rows indicate potential title/meta snippet opportunities.</p>
          </div>
          <span class="badge badge-cyan">Imported</span>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>${escapeHtml(latest.dimensionLabel)}</th>
                <th>Clicks</th>
                <th>Impressions</th>
                <th>CTR</th>
                <th>Position</th>
              </tr>
            </thead>
            <tbody>
              ${latest.rows
                .slice(0, 100)
                .map(
                  (r) => `
                <tr>
                  <td>${escapeHtml(r.dimension)}</td>
                  <td>${formatNumber(r.clicks)}</td>
                  <td>${formatNumber(r.impressions)}</td>
                  <td>${r.ctr}%</td>
                  <td>${r.position || '—'}</td>
                </tr>
              `,
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>`
    }
  `;

  container.querySelector('#gsc-file')?.addEventListener('change', async (e) => {
    if (!project) return;
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseGscCsv(text, project.id, file.name);
      addGscImport(parsed);
      toast(`Imported ${parsed.rows.length} Search Console rows from ${file.name}.`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to parse CSV.', 'error');
    }
  });
}
