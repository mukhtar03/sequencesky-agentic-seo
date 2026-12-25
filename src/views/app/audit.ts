import {
  addActionItem,
  addAuditRun,
  getActiveProject,
  getLatestAuditForProject,
  getState,
} from '../../core/store';
import {
  downloadTextFile,
  escapeHtml,
  formatDate,
  statusLabel,
  uid,
} from '../../core/utils';
import { EVIDENCE_LABELS, type AuditFinding, type AuditRun, type Project } from '../../types/domain';
import {
  runDemoFixtureAudit,
  runImportedHtmlAudit,
  runLiveBrowserAudit,
  type ProgressUpdate,
} from '../../audit/crawler';
import { exportAuditCsv, exportAuditHtml, exportAuditJson } from '../../audit/exporter';
import { openModal, toast } from '../../core/toast';
import { createDemoProject } from './projects';

let activeTab: 'findings' | 'pages' | 'notes' = 'findings';
let sevFilter = 'all';
let deptFilter = 'all';
let searchFilter = '';
let activeController: AbortController | null = null;
let liveProgress: ProgressUpdate | null = null;

function openFindingModal(project: Project, finding: AuditFinding): void {
  const existingAction = getState().actions.find(
    (a) => a.projectId === project.id && a.findingId === finding.id,
  );
  openModal({
    title: finding.title,
    subtitle: `${finding.pageUrl} · Rule: ${finding.ruleId}`,
    wide: true,
    bodyHtml: `
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px">
        <span class="badge badge-${escapeHtml(finding.severity)}">${escapeHtml(finding.severity)}</span>
        <span class="badge badge-cyan">${escapeHtml(EVIDENCE_LABELS[finding.source])}</span>
        <span class="badge">${escapeHtml(statusLabel(finding.actionStatus))}</span>
      </div>
      <dl class="evidence-kv">
        <dt>Observed</dt>
        <dd>${escapeHtml(finding.observed)}</dd>
        <dt>Evidence</dt>
        <dd><div class="code-snippet">${escapeHtml(finding.evidence)}</div></dd>
        <dt>Why it matters</dt>
        <dd>${escapeHtml(finding.whyItMatters)}</dd>
        <dt>Proposed action</dt>
        <dd>${escapeHtml(finding.proposedAction)}</dd>
        <dt>Risk & impact</dt>
        <dd>${escapeHtml(finding.riskAndImpact)}</dd>
        <dt>Uncertainty</dt>
        <dd>${escapeHtml(finding.uncertainty)}</dd>
      </dl>
      <div class="page-actions" style="justify-content:flex-end;margin-top:20px;padding-top:14px;border-top:1px solid var(--line)">
        ${
          existingAction
            ? `<a class="btn btn-secondary btn-sm" href="#/app/tasks" id="modal-go-tasks">View in Action Plan (${escapeHtml(statusLabel(existingAction.status))}) →</a>`
            : `<button type="button" class="btn btn-primary btn-sm" id="modal-add-action">＋ Add to Action Plan (Awaiting Approval)</button>`
        }
      </div>
    `,
    onMount: (body, close) => {
      body.querySelector('#modal-go-tasks')?.addEventListener('click', close);
      body.querySelector('#modal-add-action')?.addEventListener('click', () => {
        const now = new Date().toISOString();
        addActionItem({
          id: uid('act'),
          projectId: project.id,
          findingId: finding.id,
          title: finding.title,
          pageUrl: finding.pageUrl,
          department: finding.department,
          severity: finding.severity,
          proposedAction: finding.proposedAction,
          evidence: finding.evidence,
          source: finding.source,
          riskAndImpact: finding.riskAndImpact,
          status: 'awaiting_approval',
          createdAt: now,
          updatedAt: now,
        });
        toast('Added to Action Plan (awaiting human approval).', 'success');
        close();
      });
    },
  });
}

function openImportHtmlModal(project: Project, rerender: () => void): void {
  openModal({
    title: 'Import or paste page HTML',
    subtitle: 'Runs the exact same Web Worker SEO analyzer locally. Useful for CORS-protected websites.',
    wide: true,
    bodyHtml: `
      <form id="import-html-form">
        <div class="field">
          <label for="imp-files">Upload saved .html / .htm files (optional)</label>
          <input class="input" id="imp-files" type="file" accept=".html,.htm,text/html" multiple>
        </div>
        <div class="field">
          <label for="imp-url">Page URL (for pasted HTML)</label>
          <input class="input" id="imp-url" type="text" value="${escapeHtml(project.url)}">
        </div>
        <div class="field">
          <label for="imp-html">Raw HTML markup (optional if uploading files)</label>
          <textarea class="textarea" id="imp-html" style="min-height:140px;font-family:var(--font-mono);font-size:11px" placeholder="<!doctype html><html><head><title>…</title></head><body>…</body></html>"></textarea>
        </div>
        <div class="page-actions" style="justify-content:flex-end">
          <button type="submit" class="btn btn-primary">Analyze HTML locally</button>
        </div>
      </form>
    `,
    onMount: (body, close) => {
      body.querySelector('#import-html-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fileInput = body.querySelector('#imp-files') as HTMLInputElement;
        const pastedUrl = (body.querySelector('#imp-url') as HTMLInputElement).value.trim() || project.url;
        const pastedHtml = (body.querySelector('#imp-html') as HTMLTextAreaElement).value.trim();

        const inputs: Array<{ url: string; html: string }> = [];
        if (fileInput.files && fileInput.files.length > 0) {
          for (const file of Array.from(fileInput.files)) {
            const text = await file.text();
            inputs.push({ url: `${project.origin}/${encodeURIComponent(file.name)}`, html: text });
          }
        }
        if (pastedHtml) {
          inputs.push({ url: pastedUrl, html: pastedHtml });
        }
        if (inputs.length === 0) {
          toast('Upload an HTML file or paste HTML markup first.', 'warning');
          return;
        }

        close();
        try {
          liveProgress = { stage: 'analyzing', completed: 0, total: inputs.length, message: 'Starting Web Worker HTML parse…' };
          rerender();
          const run = await runImportedHtmlAudit(project, inputs, (u) => {
            liveProgress = u;
            rerender();
          });
          liveProgress = null;
          addAuditRun(run);
          toast(`Analyzed ${run.pagesSucceeded} imported HTML page(s): ${run.findings.length} findings.`, 'success');
        } catch (err) {
          liveProgress = null;
          toast(`Import audit failed: ${err instanceof Error ? err.message : 'unknown error'}`, 'error');
          rerender();
        }
      });
    },
  });
}

function findingsTableHtml(run: AuditRun): string {
  const filtered = run.findings.filter((f) => {
    if (sevFilter !== 'all' && f.severity !== sevFilter) return false;
    if (deptFilter !== 'all' && f.department !== deptFilter) return false;
    if (searchFilter.trim()) {
      const q = searchFilter.trim().toLowerCase();
      const hay = `${f.title} ${f.pageUrl} ${f.observed} ${f.evidence} ${f.ruleId}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    return `<div class="empty-state"><h3>No matching findings</h3><p>Adjust your filters or run a fresh audit.</p></div>`;
  }

  return `
    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>Severity</th>
            <th>Finding</th>
            <th>Page</th>
            <th>Evidence Source</th>
            <th>Status</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          ${filtered
            .map(
              (f) => `
            <tr>
              <td><span class="badge badge-${escapeHtml(f.severity)}">${escapeHtml(f.severity)}</span></td>
              <td>
                <strong>${escapeHtml(f.title)}</strong>
                <div style="font-size:12px;color:var(--muted);margin-top:3px">${escapeHtml(f.observed)}</div>
              </td>
              <td class="cell-url" style="max-width:210px">${escapeHtml(f.pageUrl)}</td>
              <td><span class="badge badge-cyan">${escapeHtml(EVIDENCE_LABELS[f.source])}</span></td>
              <td><span class="badge">${escapeHtml(statusLabel(f.actionStatus))}</span></td>
              <td><button type="button" class="btn btn-secondary btn-sm" data-open-finding="${escapeHtml(f.id)}">Inspect</button></td>
            </tr>
          `,
            )
            .join('')}
        </tbody>
      </table>
    </div>
  `;
}

function pagesTableHtml(run: AuditRun): string {
  return `
    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>URL</th>
            <th>Status</th>
            <th>Title</th>
            <th>H1</th>
            <th>Words</th>
            <th>Missing Alt</th>
            <th>Schema</th>
            <th>Indexable</th>
          </tr>
        </thead>
        <tbody>
          ${run.pages
            .map(
              (p) => `
            <tr>
              <td class="cell-url" style="max-width:230px">${escapeHtml(p.url)}</td>
              <td>${
                p.fetchError
                  ? `<span class="badge badge-medium">Blocked</span><div style="font-size:11px;color:var(--muted);margin-top:3px">${escapeHtml(p.fetchError)}</div>`
                  : `<span class="badge badge-live">${p.status ?? 'OK'}</span>`
              }</td>
              <td>${p.fetchError ? '—' : escapeHtml(p.title || '(missing)')}</td>
              <td>${p.fetchError ? '—' : p.h1s.length}</td>
              <td>${p.fetchError ? '—' : p.wordCount}</td>
              <td>${p.fetchError ? '—' : p.imagesMissingAlt}</td>
              <td>${p.fetchError ? '—' : p.jsonLdErrors > 0 ? `<span class="badge badge-high">Invalid (${p.jsonLdErrors})</span>` : escapeHtml(p.jsonLdTypes.join(', ') || 'None')}</td>
              <td>${p.fetchError ? 'Unknown' : p.indexable ? '<span class="badge badge-live">Yes</span>' : `<span class="badge badge-high">No</span>`}</td>
            </tr>
          `,
            )
            .join('')}
        </tbody>
      </table>
    </div>
  `;
}

export function renderAudit(container: HTMLElement): void {
  const project = getActiveProject();
  const run = project ? getLatestAuditForProject(project.id) : null;
  const rerender = () => renderAudit(container);

  if (!project) {
    container.innerHTML = `
      <div class="page-head">
        <div>
          <div class="eyebrow">Department 03 · Site Audit & Evidence</div>
          <h1>Site audit</h1>
          <p>Onboard a website or load the clearly labeled sample bakery fixture to begin auditing.</p>
        </div>
      </div>
      <div class="empty-state">
        <h3>Select or create a project first</h3>
        <p>Every audit requires a website profile and explicit crawl scope confirmation before running.</p>
        <div class="page-actions" style="justify-content:center">
          <a class="btn btn-primary" href="#/app/projects">＋ Add website project</a>
          <button type="button" class="btn btn-secondary" id="aud-quick-demo">Load DEMO sample site</button>
        </div>
      </div>
    `;
    container.querySelector('#aud-quick-demo')?.addEventListener('click', () => {
      createDemoProject();
      toast('DEMO sample project loaded. Click "Run DEMO audit" to inspect live parsing.', 'info');
    });
    return;
  }

  const state = getState();
  const isRunning = activeController !== null || liveProgress !== null;
  const pct = liveProgress ? Math.min(100, Math.round((liveProgress.completed / Math.max(liveProgress.total, 1)) * 100)) : 0;

  container.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">Department 03 · Evidence-Backed Audit</div>
        <h1>Site audit — ${escapeHtml(project.name)}</h1>
        <p>
          Scope: max <strong>${project.scope.maxPages}</strong> pages ·
          ${project.scope.delayMs}ms delay ·
          ${project.scope.sameOriginOnly ? 'same-origin only' : 'cross-origin allowed'} ·
          ${project.scope.respectRobots ? 'respects robots.txt' : 'robots override'}.
        </p>
      </div>
      <div class="page-actions">
        ${
          project.isDemo
            ? `<button type="button" class="btn btn-primary btn-sm" id="aud-run-demo" ${isRunning ? 'disabled' : ''}>▶ Run DEMO audit</button>`
            : `<button type="button" class="btn btn-primary btn-sm" id="aud-run-live" ${isRunning ? 'disabled' : ''}>▶ Run live browser crawl</button>`
        }
        <button type="button" class="btn btn-secondary btn-sm" id="aud-import-html" ${isRunning ? 'disabled' : ''}>⇪ Paste / upload HTML</button>
        ${isRunning ? `<button type="button" class="btn btn-danger btn-sm" id="aud-abort">Stop</button>` : ''}
      </div>
    </div>

    ${
      !project.isDemo && !project.scope.scopeConfirmedAt
        ? `<div class="notice-bar warn">
            <strong>Crawl scope not confirmed yet.</strong> Go to <a href="#/app/projects" style="text-decoration:underline">Projects</a> and confirm you are authorized to inspect <strong>${escapeHtml(project.origin)}</strong> before launching a live browser crawl. (You can still paste/upload HTML immediately.)
          </div>`
        : ''
    }

    ${
      liveProgress
        ? `<div class="audit-progress" role="status" aria-live="polite">
            <div style="display:flex;justify-content:space-between;font-size:12px">
              <strong>${escapeHtml(liveProgress.message)}</strong>
              <span>${pct}%</span>
            </div>
            <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
          </div>`
        : ''
    }

    ${
      !run
        ? `<div class="empty-state">
            <h3>No audit runs recorded for this project yet</h3>
            <p>${
              project.isDemo
                ? 'Click "Run DEMO audit" to parse the embedded 4-page bakery HTML fixture live inside a Web Worker.'
                : 'Launch a bounded live browser crawl (works on CORS-open sites), or use "Paste / upload HTML" to inspect any page immediately.'
            }</p>
          </div>`
        : `
      ${
        run.isDemo
          ? `<div class="notice-bar warn"><strong>DEMO DATA ACTIVE:</strong> These results were parsed LIVE from an embedded fictional sample site (${escapeHtml(project.origin)}), not a real customer domain.</div>`
          : ''
      }
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">Pages Attempted</div><div class="kpi-value">${run.pagesAttempted}</div><div class="kpi-sub">Cap: ${run.maxPages} pages</div></div>
        <div class="kpi-card"><div class="kpi-label">Pages Analyzed</div><div class="kpi-value">${run.pagesSucceeded}</div><div class="kpi-sub">Mode: ${escapeHtml(run.mode)}</div></div>
        <div class="kpi-card"><div class="kpi-label">Blocked / Errors</div><div class="kpi-value">${run.pagesBlocked}</div><div class="kpi-sub">CORS / robots / HTTP errors</div></div>
        <div class="kpi-card"><div class="kpi-label">Evidence Findings</div><div class="kpi-value">${run.findings.length}</div><div class="kpi-sub">${run.findings.filter((f) => f.severity === 'critical' || f.severity === 'high').length} critical or high</div></div>
      </div>

      <div class="panel">
        <div class="toolbar">
          <div class="tabs" style="margin-bottom:0" role="tablist">
            <button type="button" class="tab-btn ${activeTab === 'findings' ? 'active' : ''}" data-aud-tab="findings">Findings (${run.findings.length})</button>
            <button type="button" class="tab-btn ${activeTab === 'pages' ? 'active' : ''}" data-aud-tab="pages">Pages (${run.pages.length})</button>
            <button type="button" class="tab-btn ${activeTab === 'notes' ? 'active' : ''}" data-aud-tab="notes">Scope & Limits</button>
          </div>
          <div class="page-actions">
            <button type="button" class="btn btn-secondary btn-sm" id="exp-json">↓ JSON</button>
            <button type="button" class="btn btn-secondary btn-sm" id="exp-csv">↓ CSV</button>
            <button type="button" class="btn btn-secondary btn-sm" id="exp-html">↓ HTML Report</button>
            <button type="button" class="btn btn-primary btn-sm" id="aud-queue-all">Queue critical/high</button>
          </div>
        </div>

        ${
          activeTab === 'findings'
            ? `
          <div class="filter-group" style="margin-bottom:14px">
            <input class="input" id="fnd-search" type="search" placeholder="Search findings, URLs, evidence…" value="${escapeHtml(searchFilter)}" style="max-width:280px">
            <select class="select" id="fnd-sev" aria-label="Filter by severity" style="max-width:160px">
              <option value="all" ${sevFilter === 'all' ? 'selected' : ''}>All severities</option>
              <option value="critical" ${sevFilter === 'critical' ? 'selected' : ''}>Critical</option>
              <option value="high" ${sevFilter === 'high' ? 'selected' : ''}>High</option>
              <option value="medium" ${sevFilter === 'medium' ? 'selected' : ''}>Medium</option>
              <option value="low" ${sevFilter === 'low' ? 'selected' : ''}>Low</option>
              <option value="info" ${sevFilter === 'info' ? 'selected' : ''}>Info</option>
            </select>
            <select class="select" id="fnd-dept" aria-label="Filter by department" style="max-width:190px">
              <option value="all" ${deptFilter === 'all' ? 'selected' : ''}>All departments</option>
              <option value="site-intelligence" ${deptFilter === 'site-intelligence' ? 'selected' : ''}>Site Intelligence</option>
              <option value="technical-seo" ${deptFilter === 'technical-seo' ? 'selected' : ''}>Technical SEO</option>
              <option value="content-intelligence" ${deptFilter === 'content-intelligence' ? 'selected' : ''}>Content Intelligence</option>
              <option value="ai-search" ${deptFilter === 'ai-search' ? 'selected' : ''}>AI Search</option>
            </select>
          </div>
          ${findingsTableHtml(run)}`
            : activeTab === 'pages'
              ? pagesTableHtml(run)
              : `
          <div class="list-stack">
            <div class="list-item"><div class="list-item-main"><p class="list-item-title">Run timestamp</p><div class="list-item-meta">${escapeHtml(formatDate(run.startedAt))} → ${escapeHtml(formatDate(run.completedAt))}</div></div><span class="badge">${escapeHtml(run.mode)}</span></div>
            <div class="list-item"><div class="list-item-main"><p class="list-item-title">robots.txt status</p><div class="list-item-meta">${run.robots.fetched ? `Fetched (${run.robots.disallowedPaths.length} disallow rule(s), ${run.robots.sitemaps.length} sitemap(s))` : escapeHtml(run.robots.error || 'Not fetched')}</div></div><span class="badge ${run.robots.fetched ? 'badge-live' : ''}">${run.robots.fetched ? 'Read' : 'Unavailable'}</span></div>
            ${run.notes.map((n) => `<div class="list-item"><div class="list-item-main"><div class="list-item-meta" style="margin-top:0;color:var(--text-soft)">${escapeHtml(n)}</div></div></div>`).join('')}
          </div>`
        }
      </div>`
    }
  `;

  container.querySelector('#aud-run-demo')?.addEventListener('click', async () => {
    try {
      liveProgress = { stage: 'analyzing', completed: 0, total: 4, message: 'Preparing Web Worker…' };
      rerender();
      const result = await runDemoFixtureAudit(project, (u) => {
        liveProgress = u;
        rerender();
      });
      liveProgress = null;
      addAuditRun(result);
      toast(`DEMO audit complete: ${result.findings.length} evidence-backed findings.`, 'success');
    } catch (err) {
      liveProgress = null;
      toast(`DEMO audit failed: ${err instanceof Error ? err.message : 'unknown error'}`, 'error');
      rerender();
    }
  });

  container.querySelector('#aud-run-live')?.addEventListener('click', async () => {
    if (!project.scope.scopeConfirmedAt) {
      toast('Confirm crawl scope in Projects first before running a live crawl.', 'warning');
      return;
    }
    activeController = new AbortController();
    liveProgress = { stage: 'starting', completed: 0, total: project.scope.maxPages, message: 'Starting bounded browser crawl…' };
    rerender();
    try {
      const result = await runLiveBrowserAudit(
        project,
        (u) => {
          liveProgress = u;
          rerender();
        },
        activeController.signal,
      );
      activeController = null;
      liveProgress = null;
      addAuditRun(result);
      toast(
        result.pagesSucceeded > 0
          ? `Audit complete: ${result.pagesSucceeded} analyzed, ${result.pagesBlocked} blocked, ${result.findings.length} findings.`
          : `Crawl finished with 0 readable pages (${result.pagesBlocked} blocked by CORS/network). Try Paste/Upload HTML.`,
        result.pagesSucceeded > 0 ? 'success' : 'warning',
      );
    } catch (err) {
      activeController = null;
      liveProgress = null;
      if ((err as Error).name === 'AbortError') {
        toast('Audit cancelled by user.', 'warning');
      } else {
        toast(`Audit error: ${err instanceof Error ? err.message : 'unknown error'}`, 'error');
      }
      rerender();
    }
  });

  container.querySelector('#aud-abort')?.addEventListener('click', () => {
    activeController?.abort();
  });

  container.querySelector('#aud-import-html')?.addEventListener('click', () => {
    openImportHtmlModal(project, rerender);
  });

  container.querySelectorAll<HTMLButtonElement>('[data-aud-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = (btn.dataset.audTab as typeof activeTab) || 'findings';
      rerender();
    });
  });

  container.querySelector('#fnd-sev')?.addEventListener('change', (e) => {
    sevFilter = (e.target as HTMLSelectElement).value;
    rerender();
  });
  container.querySelector('#fnd-dept')?.addEventListener('change', (e) => {
    deptFilter = (e.target as HTMLSelectElement).value;
    rerender();
  });
  const searchEl = container.querySelector('#fnd-search') as HTMLInputElement | null;
  searchEl?.addEventListener('input', () => {
    searchFilter = searchEl.value;
    rerender();
    const next = container.querySelector('#fnd-search') as HTMLInputElement | null;
    if (next) {
      next.focus();
      next.setSelectionRange(searchFilter.length, searchFilter.length);
    }
  });

  if (run) {
    container.querySelectorAll<HTMLButtonElement>('[data-open-finding]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const finding = run.findings.find((f) => f.id === btn.dataset.openFinding);
        if (finding) openFindingModal(project, finding);
      });
    });

    const slug = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'site';
    container.querySelector('#exp-json')?.addEventListener('click', () => {
      downloadTextFile(`sequencesky-audit-${slug}.json`, exportAuditJson(project, run, state.actions), 'application/json');
      toast('Downloaded JSON audit report.', 'success');
    });
    container.querySelector('#exp-csv')?.addEventListener('click', () => {
      downloadTextFile(`sequencesky-audit-${slug}.csv`, exportAuditCsv(run), 'text/csv;charset=utf-8');
      toast('Downloaded CSV findings export.', 'success');
    });
    container.querySelector('#exp-html')?.addEventListener('click', () => {
      downloadTextFile(`sequencesky-audit-${slug}.html`, exportAuditHtml(project, run, state.actions), 'text/html;charset=utf-8');
      toast('Downloaded standalone HTML report.', 'success');
    });

    container.querySelector('#aud-queue-all')?.addEventListener('click', () => {
      const important = run.findings.filter((f) => f.severity === 'critical' || f.severity === 'high');
      if (important.length === 0) {
        toast('No critical or high findings to queue.', 'info');
        return;
      }
      const now = new Date().toISOString();
      important.forEach((f) => {
        addActionItem({
          id: uid('act'),
          projectId: project.id,
          findingId: f.id,
          title: f.title,
          pageUrl: f.pageUrl,
          department: f.department,
          severity: f.severity,
          proposedAction: f.proposedAction,
          evidence: f.evidence,
          source: f.source,
          riskAndImpact: f.riskAndImpact,
          status: 'awaiting_approval',
          createdAt: now,
          updatedAt: now,
        });
      });
      toast(`Queued ${important.length} critical/high finding(s) for approval.`, 'success');
    });
  }
}
