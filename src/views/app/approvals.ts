import { apiRequest } from '../../api/client';
import { getSessionState, isAuthenticated, loadMe } from '../../auth/session';
import { escapeHtml } from '../../core/utils';
import { openModal, toast } from '../../core/toast';
import { renderTasks } from './tasks';

interface ApprovalRow {
  id: string;
  title: string;
  proposed_action: string;
  reason: string;
  outlet_name: string;
  recipient: string;
  contact_status: string;
  target_website: string;
  target_url: string;
  anchor_text: string;
  pitch_summary: string;
  price: number | null;
  terms: string;
  action_scope: string;
  risks_json: string[];
  evidence_json: Array<{ label?: string; url?: string } | string>;
  approval_tier: string;
  version: number;
  payload_hash: string;
  status: string;
  expires_at: string;
  decided_at: string | null;
  decision_note: string | null;
  agent_run_id: string | null;
  requested_by_agent: string;
}

export function renderApprovalCardHtml(a: ApprovalRow, canEdit: boolean): string {
  const expired = new Date(a.expires_at).getTime() < Date.now();
  const statusLabel = expired && a.status === 'awaiting_approval' ? 'expired' : a.status;
  const contactDisplay = a.recipient
    ? `${escapeHtml(a.recipient)} (${escapeHtml(a.contact_status)})`
    : 'Contact Unavailable';
  const evidenceItems = Array.isArray(a.evidence_json) ? a.evidence_json : [];
  const risks = Array.isArray(a.risks_json) ? a.risks_json : [];

  return `
    <article class="card approval-card" data-apr-id="${escapeHtml(a.id)}">
      <div class="approval-head">
        <div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:4px">
            <span class="badge ${statusLabel === 'awaiting_approval' ? 'badge-warn' : statusLabel === 'approved' ? 'badge-accent' : ''}">${escapeHtml(statusLabel.replace('_', ' '))}</span>
            <span class="badge">${escapeHtml(a.approval_tier)}</span>
            <span class="badge">v${a.version}</span>
            <span style="font-size:11px;color:var(--muted)">Hash ${escapeHtml((a.payload_hash || '').slice(0, 10))}…</span>
          </div>
          <h3 style="margin:0">${escapeHtml(a.title)}</h3>
        </div>
        <div style="font-size:12px;color:var(--muted);text-align:right">
          <div>Agent: ${escapeHtml(a.requested_by_agent || 'orchestrator')}</div>
          <div>Expires: ${escapeHtml(new Date(a.expires_at).toLocaleDateString())}</div>
        </div>
      </div>

      <div class="approval-grid">
        <div><small>Proposed action</small><div>${escapeHtml(a.proposed_action || '—')}</div></div>
        <div><small>Why recommended</small><div>${escapeHtml(a.reason || '—')}</div></div>
        <div><small>Publisher / outlet</small><div>${escapeHtml(a.outlet_name || '—')}</div></div>
        <div><small>Verified contact</small><div><strong>${contactDisplay}</strong></div></div>
        <div><small>Target website</small><div>${escapeHtml(a.target_website || '—')}</div></div>
        <div><small>Anchor & target URL</small><div>${escapeHtml(a.anchor_text || '—')} → ${escapeHtml(a.target_url || '—')}</div></div>
        <div><small>Price & terms</small><div>${a.price !== null && a.price !== undefined ? `$${Number(a.price).toFixed(2)}` : 'No spend / Earned'} · ${escapeHtml(a.terms || 'Standard')}</div></div>
        <div><small>Exact action authorized</small><div><code>${escapeHtml(a.action_scope || 'single_action')}</code></div></div>
      </div>

      ${a.pitch_summary ? `<div class="approval-pitch"><small>Proposed content / pitch summary</small><p>${escapeHtml(a.pitch_summary)}</p></div>` : ''}

      ${
        evidenceItems.length > 0
          ? `<div style="margin-top:10px;font-size:13px"><small style="color:var(--muted)">Evidence & sources:</small> ${evidenceItems
              .map((ev) => (typeof ev === 'string' ? escapeHtml(ev) : ev.url ? `<a href="${escapeHtml(ev.url)}" target="_blank" rel="noopener noreferrer" class="auth-link">${escapeHtml(ev.label || ev.url)}</a>` : escapeHtml(ev.label || '')))
              .join(' · ')}</div>`
          : ''
      }
      ${
        risks.length > 0
          ? `<div class="auth-alert auth-alert-warn" style="margin-top:10px;padding:8px 12px"><strong>Risks & warnings:</strong> ${risks.map((r) => escapeHtml(String(r))).join(' · ')}</div>`
          : ''
      }

      ${
        statusLabel === 'awaiting_approval'
          ? `<div class="approval-actions">
               <button type="button" class="btn btn-primary btn-sm" data-apr-approve="${escapeHtml(a.id)}" data-apr-hash="${escapeHtml(a.payload_hash)}">Approve and Continue</button>
               ${canEdit ? `<button type="button" class="btn btn-secondary btn-sm" data-apr-edit="${escapeHtml(a.id)}">Edit</button>` : ''}
               <button type="button" class="btn btn-ghost btn-sm" data-apr-reject="${escapeHtml(a.id)}" data-apr-hash="${escapeHtml(a.payload_hash)}">Reject</button>
             </div>`
          : `<div style="margin-top:12px;display:flex;justify-content:space-between;align-items:center;font-size:12px;color:var(--muted)">
               <span>Decision recorded ${a.decided_at ? new Date(a.decided_at).toLocaleString() : ''}${a.decision_note ? ` · ${escapeHtml(a.decision_note)}` : ''}</span>
               ${a.status === 'approved' && canEdit ? `<button type="button" class="btn btn-ghost btn-sm" data-apr-revoke="${escapeHtml(a.id)}">Revoke</button>` : ''}
             </div>`
      }
    </article>
  `;
}

export function renderApprovals(container: HTMLElement): () => void {
  if (!isAuthenticated()) {
    renderTasks(container);
    return () => {};
  }

  let items: ApprovalRow[] = [];
  let statusFilter = 'all';
  let disposed = false;
  const session = getSessionState();
  const canEdit = Boolean(session.me?.permissions.createRecords || session.me?.permissions.approveInternal);

  const load = async () => {
    container.innerHTML = `<div class="page-head"><h1>Approvals</h1><p>Loading pending and historical decisions…</p></div>`;
    try {
      const res = await apiRequest<{ approvals: ApprovalRow[] }>('/api/approvals');
      if (disposed) return;
      items = res.approvals || [];
      draw();
    } catch (err) {
      if (!disposed) {
        container.innerHTML = `<div class="card"><h3>Could not load approvals</h3><p>${escapeHtml(err instanceof Error ? err.message : 'Error')}</p><button class="btn btn-primary btn-sm" id="apr-retry">Retry</button></div>`;
        container.querySelector('#apr-retry')?.addEventListener('click', () => void load());
      }
    }
  };

  const draw = () => {
    const filtered = statusFilter === 'all' ? items : items.filter((a) => a.status === statusFilter);
    const pending = items.filter((a) => a.status === 'awaiting_approval').length;

    container.innerHTML = `
      <div class="page-head" style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">
        <div>
          <h1>One-Click Approvals (${pending} pending)</h1>
          <p>Every send, spend, publish, or high-impact edit requires a version-bound decision. Changing terms automatically invalidates prior approvals.</p>
        </div>
        <select id="apr-status-filter" aria-label="Filter approvals">
          <option value="all" ${statusFilter === 'all' ? 'selected' : ''}>All decisions (${items.length})</option>
          <option value="awaiting_approval" ${statusFilter === 'awaiting_approval' ? 'selected' : ''}>Awaiting approval (${pending})</option>
          <option value="approved" ${statusFilter === 'approved' ? 'selected' : ''}>Approved</option>
          <option value="rejected" ${statusFilter === 'rejected' ? 'selected' : ''}>Rejected</option>
          <option value="revoked" ${statusFilter === 'revoked' ? 'selected' : ''}>Revoked</option>
          <option value="expired" ${statusFilter === 'expired' ? 'selected' : ''}>Expired</option>
        </select>
      </div>
      ${
        filtered.length === 0
          ? `<div class="card"><p class="empty-muted">No approval items match this filter.</p></div>`
          : `<div class="list-stack" style="gap:16px">${filtered.map((a) => renderApprovalCardHtml(a, canEdit)).join('')}</div>`
      }
    `;

    container.querySelector('#apr-status-filter')?.addEventListener('change', (e) => {
      statusFilter = (e.target as HTMLSelectElement).value;
      draw();
    });

    const decide = async (id: string, decision: 'approved' | 'rejected', expectedHash: string) => {
      const idemKey = `${id}:${expectedHash}:${decision}`;
      try {
        await apiRequest(`/api/approvals/${encodeURIComponent(id)}/decide`, {
          method: 'POST',
          idempotencyKey: idemKey,
          body: { decision, expectedHash, note: decision === 'approved' ? 'Approved via One-Click Command Center' : 'Rejected by reviewer' },
        });
        toast(`Approval ${decision}. Linked workflow updated.`, decision === 'approved' ? 'success' : 'info');
        await loadMe();
        await load();
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Decision failed.', 'error');
      }
    };

    container.querySelectorAll<HTMLButtonElement>('[data-apr-approve]').forEach((btn) =>
      btn.addEventListener('click', () => {
        btn.disabled = true;
        void decide(btn.dataset.aprApprove!, 'approved', btn.dataset.aprHash!);
      }),
    );
    container.querySelectorAll<HTMLButtonElement>('[data-apr-reject]').forEach((btn) =>
      btn.addEventListener('click', () => {
        btn.disabled = true;
        void decide(btn.dataset.aprReject!, 'rejected', btn.dataset.aprHash!);
      }),
    );
    container.querySelectorAll<HTMLButtonElement>('[data-apr-revoke]').forEach((btn) =>
      btn.addEventListener('click', async () => {
        try {
          await apiRequest(`/api/approvals/${encodeURIComponent(btn.dataset.aprRevoke!)}/revoke`, { method: 'POST' });
          toast('Approval revoked.', 'info');
          await load();
        } catch (err) {
          toast(err instanceof Error ? err.message : 'Revoke failed.', 'error');
        }
      }),
    );
    container.querySelectorAll<HTMLButtonElement>('[data-apr-edit]').forEach((btn) =>
      btn.addEventListener('click', () => {
        const apr = items.find((x) => x.id === btn.dataset.aprEdit);
        if (!apr) return;
        openModal({
          title: `Edit proposal (currently v${apr.version})`,
          subtitle: 'Any edit to price, recipient, outlet, or pitch bumps the version and requires fresh approval.',
          bodyHtml: `
            <form id="edit-apr-form" class="auth-form">
              <label class="field"><span>Recipient email</span><input name="recipient" value="${escapeHtml(apr.recipient || '')}" placeholder="Leave empty if unavailable" /></label>
              <label class="field"><span>Price (USD)</span><input name="price" type="number" step="0.01" value="${apr.price ?? ''}" /></label>
              <label class="field"><span>Terms</span><input name="terms" value="${escapeHtml(apr.terms || '')}" /></label>
              <label class="field"><span>Pitch summary</span><textarea name="pitchSummary" rows="3">${escapeHtml(apr.pitch_summary || '')}</textarea></label>
              <button type="submit" class="btn btn-primary">Save & require re-approval</button>
            </form>`,
          onMount: (body, close) => {
            body.querySelector<HTMLFormElement>('#edit-apr-form')?.addEventListener('submit', async (e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget as HTMLFormElement);
              try {
                await apiRequest(`/api/approvals/${encodeURIComponent(apr.id)}`, {
                  method: 'PATCH',
                  body: {
                    recipient: String(fd.get('recipient') || ''),
                    price: fd.get('price') === '' ? null : Number(fd.get('price')),
                    terms: String(fd.get('terms') || ''),
                    pitchSummary: String(fd.get('pitchSummary') || ''),
                  },
                });
                toast('Proposal updated — fresh approval required.', 'info');
                close();
                await load();
              } catch (err) {
                toast(err instanceof Error ? err.message : 'Edit failed.', 'error');
              }
            });
          },
        });
      }),
    );
  };

  void load();
  return () => { disposed = true; };
}
