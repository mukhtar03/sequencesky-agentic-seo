import { apiRequest } from '../../api/client';
import { isAuthenticated } from '../../auth/session';
import { getActiveProject, getState } from '../../core/store';
import { escapeHtml } from '../../core/utils';

const REPORT_CATEGORIES = [
  { id: 'all', label: 'All reports' },
  { id: 'site_audit', label: 'Site audits' },
  { id: 'technical_seo', label: 'Technical SEO' },
  { id: 'search_intelligence', label: 'Search intelligence' },
  { id: 'content_analysis', label: 'Content analysis' },
  { id: 'ai_search_visibility', label: 'AI search visibility' },
  { id: 'guest_post', label: 'Guest-post reports' },
  { id: 'digital_pr', label: 'Digital PR reports' },
  { id: 'campaign', label: 'Campaign reports' },
  { id: 'executive', label: 'Executive reports' },
];

interface ReportRow {
  id: string;
  report_type: string;
  title: string;
  summary: string;
  department: string;
  site_id: string | null;
  client_id: string | null;
  agent_run_id: string | null;
  source_status: string;
  findings_json: Array<Record<string, unknown> | string>;
  evidence_json: Array<Record<string, unknown> | string>;
  recommendations_json: Array<Record<string, unknown> | string>;
  created_at: string;
}

export function renderReports(container: HTMLElement): () => void {
  if (!isAuthenticated()) {
    const active = getActiveProject();
    const state = getState();
    const audits = active ? state.audits.filter((a) => a.projectId === active.id) : state.audits;
    container.innerHTML = `
      <div class="page-head">
        <h1>Reports Library (Local Browser Mode)</h1>
        <p>Sign in with Supabase Auth + Cloudflare Worker to persist searchable team reports across devices.</p>
      </div>
      <div class="card">
        <h3>Local saved audits (${audits.length})</h3>
        ${audits.length === 0 ? '<p class="empty-muted">No local audits yet. Run one in Site & Audits.</p>' : audits.map((a) => `<div class="list-item"><strong>${escapeHtml(a.mode)}</strong> (${a.pagesSucceeded} pages) — ${a.findings.length} findings · ${new Date(a.completedAt).toLocaleString()}</div>`).join('')}
      </div>`;
    return () => {};
  }

  let disposed = false;
  let reports: ReportRow[] = [];
  let selected: ReportRow | null = null;
  let query = '';
  let category = 'all';

  const loadList = async () => {
    container.innerHTML = `<div class="page-head"><h1>Reports Library</h1><p>Loading reports…</p></div>`;
    try {
      const qs = new URLSearchParams();
      if (query) qs.set('q', query);
      if (category !== 'all') qs.set('type', category);
      const res = await apiRequest<{ reports: ReportRow[] }>(`/api/reports${qs.toString() ? `?${qs.toString()}` : ''}`);
      if (disposed) return;
      reports = res.reports || [];
      draw();
    } catch (err) {
      if (!disposed) {
        container.innerHTML = `<div class="card"><h3>Failed to load reports</h3><p>${escapeHtml(err instanceof Error ? err.message : 'Error')}</p><button class="btn btn-primary btn-sm" id="rep-retry">Retry</button></div>`;
        container.querySelector('#rep-retry')?.addEventListener('click', () => void loadList());
      }
    }
  };

  const loadDetail = async (id: string) => {
    try {
      const res = await apiRequest<{ report: ReportRow }>(`/api/reports/${encodeURIComponent(id)}`);
      if (disposed) return;
      selected = res.report;
      draw();
    } catch {
      selected = null;
      draw();
    }
  };

  const draw = () => {
    if (selected) {
      const findings = Array.isArray(selected.findings_json) ? selected.findings_json : [];
      const evidence = Array.isArray(selected.evidence_json) ? selected.evidence_json : [];
      const recs = Array.isArray(selected.recommendations_json) ? selected.recommendations_json : [];
      container.innerHTML = `
        <div class="page-head">
          <button type="button" class="btn btn-ghost btn-sm" id="rep-back">← Back to Reports library</button>
          <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">
            <span class="badge badge-accent">${escapeHtml(selected.report_type)}</span>
            <span class="badge">${escapeHtml(selected.source_status)}</span>
            <span class="badge">${escapeHtml(selected.department)}</span>
          </div>
          <h1 style="margin-top:8px">${escapeHtml(selected.title)}</h1>
          <p>${escapeHtml(selected.summary || 'No summary provided.')}</p>
          <div style="font-size:12px;color:var(--muted)">Created ${escapeHtml(new Date(selected.created_at).toLocaleString())} · Website ID: ${escapeHtml(selected.site_id || '—')} · Client ID: ${escapeHtml(selected.client_id || '—')} · Agent run: ${escapeHtml(selected.agent_run_id || '—')}</div>
        </div>
        <div class="dash-two-col">
          <section class="card"><h3>Findings (${findings.length})</h3>${findings.length === 0 ? '<p class="empty-muted">No findings recorded.</p>' : `<ul class="clean-list">${findings.map((f) => `<li>${escapeHtml(typeof f === 'string' ? f : JSON.stringify(f))}</li>`).join('')}</ul>`}</section>
          <section class="card"><h3>Recommendations (${recs.length})</h3>${recs.length === 0 ? '<p class="empty-muted">No recommendations recorded.</p>' : `<ul class="clean-list">${recs.map((r) => `<li>${escapeHtml(typeof r === 'string' ? r : JSON.stringify(r))}</li>`).join('')}</ul>`}</section>
        </div>
        <section class="card" style="margin-top:16px"><h3>Evidence & Verification (${evidence.length})</h3>${evidence.length === 0 ? '<p class="empty-muted">No external evidence links attached.</p>' : `<ul class="clean-list">${evidence.map((ev) => `<li>${escapeHtml(typeof ev === 'string' ? ev : JSON.stringify(ev))}</li>`).join('')}</ul>`}</section>
      `;
      container.querySelector('#rep-back')?.addEventListener('click', () => { selected = null; draw(); });
      return;
    }

    container.innerHTML = `
      <div class="page-head">
        <h1>Reports Library</h1>
        <p>Searchable archive of audits, SEO intelligence, guest-post, Digital PR, campaign, and executive reports.</p>
      </div>
      <div class="card dash-filter-bar">
        <input id="rep-search" type="search" value="${escapeHtml(query)}" placeholder="Search reports…" style="flex:1;min-width:200px" />
        <select id="rep-category" aria-label="Report category">
          ${REPORT_CATEGORIES.map((c) => `<option value="${c.id}" ${category === c.id ? 'selected' : ''}>${escapeHtml(c.label)}</option>`).join('')}
        </select>
        <button type="button" class="btn btn-primary btn-sm" id="rep-apply">Search</button>
      </div>
      <div class="list-stack" style="margin-top:16px">
        ${
          reports.length === 0
            ? '<div class="card"><p class="empty-muted">No reports found in this workspace yet.</p></div>'
            : reports
                .map(
                  (r) => `<button type="button" class="card list-item-btn" data-rep-open="${escapeHtml(r.id)}">
                    <div>
                      <div style="display:flex;gap:8px;margin-bottom:4px">
                        <span class="badge badge-accent">${escapeHtml(r.report_type)}</span>
                        <span class="badge">${escapeHtml(r.source_status)}</span>
                      </div>
                      <strong>${escapeHtml(r.title)}</strong>
                      <div style="font-size:13px;color:var(--muted)">${escapeHtml(r.summary || '')}</div>
                    </div>
                    <div style="font-size:12px;color:var(--muted);text-align:right">
                      <div>${escapeHtml(new Date(r.created_at).toLocaleDateString())}</div>
                      <span>View evidence →</span>
                    </div>
                  </button>`,
                )
                .join('')
        }
      </div>
    `;

    container.querySelector('#rep-apply')?.addEventListener('click', () => {
      query = (container.querySelector('#rep-search') as HTMLInputElement).value.trim();
      category = (container.querySelector('#rep-category') as HTMLSelectElement).value;
      void loadList();
    });
    container.querySelector('#rep-category')?.addEventListener('change', (e) => {
      category = (e.target as HTMLSelectElement).value;
      void loadList();
    });
    container.querySelectorAll<HTMLButtonElement>('[data-rep-open]').forEach((b) =>
      b.addEventListener('click', () => void loadDetail(b.dataset.repOpen!)),
    );
  };

  const hashIdMatch = window.location.hash.match(/[?&]id=([^&]+)/);
  if (hashIdMatch) void loadDetail(decodeURIComponent(hashIdMatch[1]));
  else void loadList();

  return () => { disposed = true; };
}
