import { getActiveProject, getLatestAuditForProject } from '../../core/store';
import { invokeTool } from '../../tools/registry';
import { escapeHtml } from '../../core/utils';
import { toast } from '../../core/toast';

export function renderAiSearch(container: HTMLElement): void {
  const project = getActiveProject();
  const audit = project ? getLatestAuditForProject(project.id) : null;

  container.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">Department 06 · AI Search Intelligence</div>
        <h1>AI search readiness</h1>
        <p>Inspect robots rules for AI crawlers, entity consistency, structured data, and import real answer-visibility observations. Never guesses private LLM rankings.</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-primary btn-sm" id="ai-run-btn" ${project ? '' : 'disabled'}>Run AI readiness check</button>
      </div>
    </div>

    <div id="ai-results" class="panel">
      <p style="margin:0;color:var(--muted);font-size:13px">${audit ? 'Click "Run AI readiness check" to inspect robots.txt crawler rules and entity consistency from your latest audit.' : 'Run a Site Audit first (or paste robots.txt below) to inspect AI crawler access.'}</p>
    </div>

    <div class="panel">
      <div class="panel-head">
        <div>
          <h2>Import AI Answer Observations (CSV)</h2>
          <p>Columns: <code>platform,query,cited,url</code>. Only verified observations are recorded.</p>
        </div>
        <span class="badge badge-cyan">Customer-imported</span>
      </div>
      <input class="input" type="file" id="ai-csv-input" accept=".csv,text/csv" style="max-width:340px" ${project ? '' : 'disabled'}>
      <div id="ai-csv-out" style="margin-top:14px"></div>
    </div>
  `;

  container.querySelector('#ai-run-btn')?.addEventListener('click', async () => {
    if (!project) return;
    const ctx = { projectId: project.id, projectUrl: project.url, projectOrigin: project.origin, traceId: 'ui', workspaceRole: 'owner' as const };
    const r = await invokeTool<unknown, { rules: Array<{ bot: string; blocked: boolean; note: string }>; blockedCount: number }>('llmCrawlerAccess', { robotsTxt: audit?.robots.rawSnippet ?? '' }, ctx);
    const e = await invokeTool<unknown, { schemaTypes: string[]; consistentBrandMentions: number; gaps: string[] }>('entityProfile', { brand: project.name.replace(/\s*\(DEMO\)/i, ''), pages: audit?.pages ?? [] }, ctx);
    const out = container.querySelector('#ai-results')!;
    out.innerHTML = `
      <div class="panel-head"><div><h2>Readiness Observations</h2><p>${escapeHtml(r.summary)} · ${escapeHtml(e.summary)}</p></div><span class="badge badge-live">Executed</span></div>
      <div class="table-wrap"><table class="data-table"><thead><tr><th>AI Crawler</th><th>Status</th><th>Evidence</th></tr></thead><tbody>
        ${(r.data?.rules ?? []).map((row) => `<tr><td><strong>${escapeHtml(row.bot)}</strong></td><td><span class="badge ${row.blocked ? 'badge-high' : 'badge-live'}">${row.blocked ? 'Blocked' : 'Allowed'}</span></td><td>${escapeHtml(row.note)}</td></tr>`).join('')}
      </tbody></table></div>
      <div style="margin-top:14px;font-size:13px"><strong>Entity gaps:</strong> ${(e.data?.gaps ?? []).length ? (e.data?.gaps ?? []).map((g) => `<br>• ${escapeHtml(g)}`).join('') : 'None flagged inside current sample.'}</div>
    `;
    toast('AI search readiness check completed.', 'success');
  });

  container.querySelector('#ai-csv-input')?.addEventListener('change', async (ev) => {
    if (!project) return;
    const file = (ev.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = await invokeTool<unknown, { rows: Array<{ platform: string; query: string; cited: boolean; url: string }>; citationRatePct: number | null }>('answerVisibilityImport', { csvText: text }, {
      projectId: project.id, projectUrl: project.url, projectOrigin: project.origin, traceId: 'ui', workspaceRole: 'owner',
    });
    const out = container.querySelector('#ai-csv-out')!;
    out.innerHTML = `<div class="notice-bar">${escapeHtml(res.summary)}</div>`;
    toast(res.summary, 'success');
  });
}
