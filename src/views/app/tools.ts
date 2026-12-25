import { ALL_TOOLS, getToolById, getToolCounts, getToolRuntime } from '../../tools/registry';
import { STATUS_DISPLAY } from '../../tools/contracts';
import { DEPARTMENTS } from '../../data/catalog';
import { escapeHtml, formatDate } from '../../core/utils';
import { openModal } from '../../core/toast';

let toolDept = 'all';
let toolStatus = 'all';
let toolSearch = '';

export function renderTools(container: HTMLElement): void {
  const counts = getToolCounts();
  const filtered = ALL_TOOLS.filter((t) => {
    if (toolDept !== 'all' && t.ownerAgent !== toolDept) return false;
    if (toolStatus !== 'all' && t.status !== toolStatus) return false;
    if (toolSearch.trim()) {
      const q = toolSearch.trim().toLowerCase();
      if (!`${t.id} ${t.name} ${t.description} ${t.ownerAgent}`.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  container.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">System Registry · Real Executable Modules</div>
        <h1>Tools registry (${counts.total})</h1>
        <p>Every tool has its own typed module, contract, evidence provenance, test reference, and live runtime metrics. Zero empty stubs.</p>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Registered Modules</div><div class="kpi-value">${counts.total}</div><div class="kpi-sub">1 file per tool under src/tools/</div></div>
      <div class="kpi-card"><div class="kpi-label">Local / No-Key Ready</div><div class="kpi-value">${counts.local}</div><div class="kpi-sub">Run immediately without API keys</div></div>
      <div class="kpi-card"><div class="kpi-label">Needs Connection</div><div class="kpi-value">${counts.needsConnection}</div><div class="kpi-sub">Adapters built; credentials needed</div></div>
      <div class="kpi-card"><div class="kpi-label">Unavailable (Paid API)</div><div class="kpi-value">${counts.unavailable}</div><div class="kpi-sub">No fabricated proprietary datasets</div></div>
    </div>

    <div class="panel">
      <div class="toolbar">
        <div class="filter-group">
          <input class="input" id="tl-search" type="search" placeholder="Search tools…" value="${escapeHtml(toolSearch)}" style="max-width:240px">
          <select class="select" id="tl-dept" style="max-width:190px" aria-label="Filter by department">
            <option value="all" ${toolDept === 'all' ? 'selected' : ''}>All departments</option>
            ${DEPARTMENTS.map((d) => `<option value="${d.id}" ${toolDept === d.id ? 'selected' : ''}>${escapeHtml(d.shortName)}</option>`).join('')}
          </select>
          <select class="select" id="tl-status" style="max-width:180px" aria-label="Filter by status">
            <option value="all" ${toolStatus === 'all' ? 'selected' : ''}>All statuses</option>
            <option value="LOCAL" ${toolStatus === 'LOCAL' ? 'selected' : ''}>LOCAL</option>
            <option value="NEEDS_CONNECTION" ${toolStatus === 'NEEDS_CONNECTION' ? 'selected' : ''}>NEEDS CONNECTION</option>
            <option value="UNAVAILABLE" ${toolStatus === 'UNAVAILABLE' ? 'selected' : ''}>UNAVAILABLE</option>
          </select>
        </div>
        <span style="font-size:12px;color:var(--muted)">Showing ${filtered.length} of ${counts.total}</span>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Tool</th>
              <th>Owner Agent</th>
              <th>Mode</th>
              <th>Status</th>
              <th>Last Run</th>
              <th>Latency</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${filtered
              .map((t) => {
                const rt = getToolRuntime(t.id);
                const badgeCls = t.status === 'LOCAL' || t.status === 'LIVE' ? 'badge-live' : t.status === 'NEEDS_CONNECTION' ? 'badge-medium' : '';
                return `
                <tr>
                  <td>
                    <strong>${escapeHtml(t.name)}</strong>
                    <div class="cell-url" style="font-size:10px">${escapeHtml(t.id)}</div>
                  </td>
                  <td><span class="badge">${escapeHtml(t.ownerAgent)}</span></td>
                  <td>${escapeHtml(t.executionMode)}</td>
                  <td><span class="badge ${badgeCls}">${escapeHtml(STATUS_DISPLAY[t.status])}</span></td>
                  <td style="font-size:12px;color:var(--muted)">${rt.lastRunAt ? escapeHtml(formatDate(rt.lastRunAt)) : 'Never'}</td>
                  <td style="font-size:12px">${rt.lastLatencyMs !== null ? `${rt.lastLatencyMs}ms` : '—'}</td>
                  <td><button type="button" class="btn btn-secondary btn-sm" data-tool-detail="${escapeHtml(t.id)}">Details</button></td>
                </tr>`;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  container.querySelector('#tl-dept')?.addEventListener('change', (e) => {
    toolDept = (e.target as HTMLSelectElement).value;
    renderTools(container);
  });
  container.querySelector('#tl-status')?.addEventListener('change', (e) => {
    toolStatus = (e.target as HTMLSelectElement).value;
    renderTools(container);
  });
  const srch = container.querySelector('#tl-search') as HTMLInputElement | null;
  srch?.addEventListener('input', () => {
    toolSearch = srch.value;
    renderTools(container);
    const next = container.querySelector('#tl-search') as HTMLInputElement | null;
    if (next) { next.focus(); next.setSelectionRange(toolSearch.length, toolSearch.length); }
  });

  container.querySelectorAll<HTMLButtonElement>('[data-tool-detail]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tool = getToolById(btn.dataset.toolDetail || '');
      if (!tool) return;
      const rt = getToolRuntime(tool.id);
      openModal({
        title: tool.name,
        subtitle: `${tool.id} · Owner: ${tool.ownerAgent} · ${STATUS_DISPLAY[tool.status]}`,
        wide: true,
        bodyHtml: `
          <p style="font-size:13px;color:var(--text-soft);margin-top:0">${escapeHtml(tool.description)}</p>
          <dl class="evidence-kv">
            <dt>Source module</dt><dd class="cell-url">${escapeHtml(tool.sourcePath)}</dd>
            <dt>Execution mode</dt><dd>${escapeHtml(tool.executionMode)}</dd>
            <dt>Evidence type</dt><dd>${escapeHtml(tool.evidenceType)}</dd>
            <dt>Status reason</dt><dd>${escapeHtml(tool.statusReason)}</dd>
            <dt>Input schema</dt><dd><div class="code-snippet">${escapeHtml(tool.inputSchemaSummary)}</div></dd>
            <dt>Output schema</dt><dd><div class="code-snippet">${escapeHtml(tool.outputSchemaSummary)}</div></dd>
            <dt>Dependencies</dt><dd>${escapeHtml(tool.requiredIntegration || 'None (runs locally)')}</dd>
            <dt>Test reference</dt><dd class="cell-url">${escapeHtml(tool.testRef)}</dd>
            <dt>Runtime stats</dt><dd>Runs: ${rt.runCount} · Failures: ${rt.failureCount} · Last: ${rt.lastRunAt ? escapeHtml(formatDate(rt.lastRunAt)) : 'Never'}${rt.lastError ? ` · Error: ${escapeHtml(rt.lastError)}` : ''}</dd>
            <dt>Limitations</dt><dd>${tool.limitations.map((l) => `• ${escapeHtml(l)}`).join('<br>') || 'None documented'}</dd>
          </dl>
        `,
      });
    });
  });
}
