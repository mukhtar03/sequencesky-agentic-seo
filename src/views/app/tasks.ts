import { addActionItem, getActiveProject, getState, updateActionStatus } from '../../core/store';
import { escapeHtml, formatDate, statusLabel, uid } from '../../core/utils';
import { EVIDENCE_LABELS, type ActionStatus, type DepartmentId, type Severity } from '../../types/domain';
import { openModal, toast } from '../../core/toast';

let statusFilter = 'all';

function openNewActionModal(projectId: string): void {
  openModal({
    title: 'Add manual action plan item',
    subtitle: 'Human approval is required before any live execution connector applies changes.',
    bodyHtml: `
      <form id="new-action-form">
        <div class="field"><label for="na-title">Action title</label><input class="input" id="na-title" required placeholder="Update homepage title and meta description"></div>
        <div class="field"><label for="na-url">Target page URL</label><input class="input" id="na-url" required placeholder="https://example.com/"></div>
        <div class="form-row">
          <div class="field"><label for="na-dept">Department</label>
            <select class="select" id="na-dept">
              <option value="technical-seo">Technical SEO</option>
              <option value="content-intelligence">Content Intelligence</option>
              <option value="ai-search">AI Search</option>
              <option value="site-intelligence">Site Intelligence</option>
            </select>
          </div>
          <div class="field"><label for="na-sev">Priority / severity</label>
            <select class="select" id="na-sev">
              <option value="high">High</option>
              <option value="medium" selected>Medium</option>
              <option value="critical">Critical</option>
              <option value="low">Low</option>
            </select>
          </div>
        </div>
        <div class="field"><label for="na-action">Proposed change</label><textarea class="textarea" id="na-action" required placeholder="Describe exact change and verification criteria…"></textarea></div>
        <div class="field"><label for="na-ev">Evidence reference</label><input class="input" id="na-ev" placeholder="Manual review, GSC query, or audit finding"></div>
        <div class="page-actions" style="justify-content:flex-end"><button type="submit" class="btn btn-primary">Add to approval queue</button></div>
      </form>
    `,
    onMount: (body, close) => {
      body.querySelector('#new-action-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const now = new Date().toISOString();
        addActionItem({
          id: uid('act'),
          projectId,
          title: (body.querySelector('#na-title') as HTMLInputElement).value.trim(),
          pageUrl: (body.querySelector('#na-url') as HTMLInputElement).value.trim(),
          department: (body.querySelector('#na-dept') as HTMLSelectElement).value as DepartmentId,
          severity: (body.querySelector('#na-sev') as HTMLSelectElement).value as Severity,
          proposedAction: (body.querySelector('#na-action') as HTMLTextAreaElement).value.trim(),
          evidence: (body.querySelector('#na-ev') as HTMLInputElement).value.trim() || 'Manual entry',
          source: 'heuristic',
          riskAndImpact: 'Manual review item — verify before applying.',
          status: 'awaiting_approval',
          createdAt: now,
          updatedAt: now,
        });
        toast('Action item added to approval queue.', 'success');
        close();
      });
    },
  });
}

export function renderTasks(container: HTMLElement): void {
  const project = getActiveProject();
  const state = getState();
  const items = project ? state.actions.filter((a) => a.projectId === project.id) : state.actions;
  const filtered = statusFilter === 'all' ? items : items.filter((i) => i.status === statusFilter);

  container.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">Department 03 & 07 · Approvals & Action Plan</div>
        <h1>Action plan & approval queue</h1>
        <p>Every proposed SEO change stays auditable. In this browser-first MVP, approving records your decision — no live site is modified automatically.</p>
      </div>
      <div class="page-actions">
        ${project ? `<button type="button" class="btn btn-primary btn-sm" id="tsk-add-btn">＋ Add action item</button>` : ''}
      </div>
    </div>

    <div class="toolbar">
      <div class="filter-group">
        <select class="select" id="tsk-status-filter" style="max-width:210px" aria-label="Filter by status">
          <option value="all" ${statusFilter === 'all' ? 'selected' : ''}>All statuses (${items.length})</option>
          <option value="awaiting_approval" ${statusFilter === 'awaiting_approval' ? 'selected' : ''}>Awaiting Approval</option>
          <option value="approved" ${statusFilter === 'approved' ? 'selected' : ''}>Approved</option>
          <option value="rejected" ${statusFilter === 'rejected' ? 'selected' : ''}>Rejected</option>
          <option value="verified" ${statusFilter === 'verified' ? 'selected' : ''}>Verified</option>
          <option value="draft" ${statusFilter === 'draft' ? 'selected' : ''}>Draft</option>
          <option value="rolled_back" ${statusFilter === 'rolled_back' ? 'selected' : ''}>Rolled Back</option>
        </select>
      </div>
    </div>

    ${
      filtered.length === 0
        ? `<div class="empty-state"><h3>No action items yet</h3><p>Open <a href="#/app/audit" style="color:var(--cyan);text-decoration:underline">Site Audit</a> and click "Inspect" or "Queue critical/high" to build an evidence-backed action plan.</p></div>`
        : `
      <div class="list-stack">
        ${filtered
          .map(
            (item) => `
          <div class="panel" style="margin-bottom:0">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">
              <div style="min-width:0;flex:1">
                <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">
                  <span class="badge badge-${escapeHtml(item.severity)}">${escapeHtml(item.severity)}</span>
                  <span class="badge badge-${item.status === 'approved' || item.status === 'verified' ? 'live' : item.status === 'rejected' ? 'critical' : 'accent'}">${escapeHtml(statusLabel(item.status))}</span>
                  <span class="badge badge-cyan">${escapeHtml(EVIDENCE_LABELS[item.source])}</span>
                </div>
                <h3 style="margin:0;font-size:16px">${escapeHtml(item.title)}</h3>
                <div class="cell-url" style="margin-top:4px">${escapeHtml(item.pageUrl)}</div>
                <p style="font-size:13px;color:var(--text-soft);margin:10px 0 6px"><strong>Proposed:</strong> ${escapeHtml(item.proposedAction)}</p>
                <div class="code-snippet" style="margin-top:6px">Evidence: ${escapeHtml(item.evidence)}</div>
                <div class="list-item-meta" style="margin-top:8px">
                  Updated ${escapeHtml(formatDate(item.updatedAt))}${item.decisionNote ? ` · Note: "${escapeHtml(item.decisionNote)}"` : ''}
                </div>
              </div>
              <div class="page-actions">
                ${
                  item.status !== 'approved'
                    ? `<button type="button" class="btn btn-primary btn-sm" data-act-status="approved" data-act-id="${escapeHtml(item.id)}">Approve</button>`
                    : `<button type="button" class="btn btn-secondary btn-sm" data-act-status="verified" data-act-id="${escapeHtml(item.id)}">Mark verified</button>`
                }
                ${
                  item.status !== 'rejected'
                    ? `<button type="button" class="btn btn-danger btn-sm" data-act-status="rejected" data-act-id="${escapeHtml(item.id)}">Reject</button>`
                    : `<button type="button" class="btn btn-secondary btn-sm" data-act-status="awaiting_approval" data-act-id="${escapeHtml(item.id)}">Reopen</button>`
                }
              </div>
            </div>
          </div>
        `,
          )
          .join('')}
      </div>`
    }
  `;

  container.querySelector('#tsk-add-btn')?.addEventListener('click', () => {
    if (project) openNewActionModal(project.id);
  });
  container.querySelector('#tsk-status-filter')?.addEventListener('change', (e) => {
    statusFilter = (e.target as HTMLSelectElement).value;
    renderTasks(container);
  });
  container.querySelectorAll<HTMLButtonElement>('[data-act-status]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.actId;
      const next = btn.dataset.actStatus as ActionStatus;
      if (!id || !next) return;
      const note =
        next === 'rejected'
          ? 'Rejected during human review'
          : next === 'approved'
            ? 'Approved for future execution (no live site write performed)'
            : next === 'verified'
              ? 'Manually marked verified by reviewer'
              : undefined;
      updateActionStatus(id, next, note);
      toast(`Action marked ${statusLabel(next)}. Logged to audit trail.`, 'success');
    });
  });
}
