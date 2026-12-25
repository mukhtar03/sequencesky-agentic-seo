import { apiRequest } from '../../api/client';
import { getSessionState, isAuthenticated } from '../../auth/session';
import { escapeHtml } from '../../core/utils';
import { toast } from '../../core/toast';
import { renderMarketplace } from './marketplace';

interface TimelineEvent {
  event: string;
  by?: string;
  at?: string;
}

interface GuestPostRow {
  id: string;
  record_type: string;
  title: string;
  publisher_domain: string;
  contact_email: string | null;
  contact_status: string;
  target_url: string;
  anchor_text: string;
  pitch_summary: string;
  client_price: number | null;
  wholesale_price?: number | null;
  private_agency_notes?: string;
  link_attribute: string;
  status: string;
  timeline_json?: TimelineEvent[];
  updated_at?: string;
}

interface PrRow {
  id: string;
  record_type: string;
  title: string;
  outlet_name: string;
  contact_email: string | null;
  contact_status: string;
  coverage_kind: string;
  summary: string;
  draft_body: string;
  coverage_url?: string;
  status: string;
  timeline_json?: TimelineEvent[];
  updated_at?: string;
}

export function renderGuestPosts(container: HTMLElement): () => void {
  if (!isAuthenticated()) { renderMarketplace(container); return () => {}; }
  let disposed = false;
  let records: GuestPostRow[] = [];
  let selected: GuestPostRow | null = null;
  let filterType = 'all';
  const session = getSessionState();
  const canCreate = Boolean(session.me?.permissions.createRecords);
  const canSeePrivate = Boolean(session.me?.permissions.viewPrivateAgencyData);

  const load = async () => {
    container.innerHTML = `<div class="page-head"><h1>Guest Posts</h1><p>Loading publisher opportunities, orders, outreach, and verifications…</p></div>`;
    try {
      const res = await apiRequest<{ records: GuestPostRow[] }>('/api/guest-posts');
      if (disposed) return;
      records = res.records || [];
      draw();
    } catch (err) {
      if (!disposed) container.innerHTML = `<div class="card"><h3>Failed to load guest-post records</h3><p>${escapeHtml(err instanceof Error ? err.message : 'Error')}</p></div>`;
    }
  };

  const draw = () => {
    if (selected) {
      const contact = selected.contact_email ? `${selected.contact_email} (${selected.contact_status})` : 'Contact Unavailable';
      const timeline = Array.isArray(selected.timeline_json) ? selected.timeline_json : [];
      container.innerHTML = `
        <div class="page-head">
          <button type="button" class="btn btn-ghost btn-sm" id="gp-back">← Back to Guest Posts</button>
          <div style="display:flex;gap:8px;margin-top:8px"><span class="badge badge-accent">${escapeHtml(selected.record_type)}</span><span class="badge">${escapeHtml(selected.status)}</span><span class="badge">${escapeHtml(selected.link_attribute)}</span></div>
          <h1 style="margin-top:8px">${escapeHtml(selected.title)}</h1>
          <p>${escapeHtml(selected.publisher_domain || 'Publisher not yet set')}</p>
        </div>
        <div class="dash-two-col">
          <section class="card">
            <h3>Placement & Outreach Details</h3>
            <div class="approval-grid" style="margin-top:10px">
              <div><small>Verified contact</small><div><strong>${escapeHtml(contact)}</strong></div></div>
              <div><small>Target URL</small><div>${escapeHtml(selected.target_url || '—')}</div></div>
              <div><small>Anchor text</small><div>${escapeHtml(selected.anchor_text || '—')}</div></div>
              <div><small>Client price</small><div>${selected.client_price != null ? `$${Number(selected.client_price).toFixed(2)}` : '—'}</div></div>
              ${canSeePrivate ? `<div><small>Internal wholesale (agency only)</small><div>${selected.wholesale_price != null ? `$${Number(selected.wholesale_price).toFixed(2)}` : '—'}</div></div>` : ''}
            </div>
            ${selected.pitch_summary ? `<div class="approval-pitch"><small>Pitch summary</small><p>${escapeHtml(selected.pitch_summary)}</p></div>` : ''}
            ${canSeePrivate && selected.private_agency_notes ? `<div class="auth-alert auth-alert-warn" style="margin-top:12px"><strong>Private agency note:</strong> ${escapeHtml(selected.private_agency_notes)}</div>` : ''}
            <div style="margin-top:14px"><a class="btn btn-secondary btn-sm" href="#/app/approvals">Open linked approvals →</a></div>
          </section>
          <section class="card">
            <h3>Activity Timeline</h3>
            ${timeline.length === 0 ? '<p class="empty-muted">No timeline events yet.</p>' : `<ul class="clean-list">${timeline.map((t) => `<li><strong>${escapeHtml(t.event)}</strong><div style="font-size:12px;color:var(--muted)">${escapeHtml(t.by || '')} ${t.at ? `· ${new Date(t.at).toLocaleString()}` : ''}</div></li>`).join('')}</ul>`}
          </section>
        </div>`;
      container.querySelector('#gp-back')?.addEventListener('click', () => { selected = null; draw(); });
      return;
    }

    const filtered = filterType === 'all' ? records : records.filter((r) => r.record_type === filterType);
    container.innerHTML = `
      <div class="page-head" style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">
        <div>
          <h1>Guest Posts & Authority</h1>
          <p>Publisher opportunities, orders, outreach, negotiations, and placement verification. Missing contacts are explicitly marked <strong>Contact Unavailable</strong>.</p>
        </div>
        <select id="gp-filter" aria-label="Filter guest post records">
          <option value="all" ${filterType === 'all' ? 'selected' : ''}>All (${records.length})</option>
          <option value="opportunity" ${filterType === 'opportunity' ? 'selected' : ''}>Opportunities</option>
          <option value="outreach" ${filterType === 'outreach' ? 'selected' : ''}>Outreach</option>
          <option value="negotiation" ${filterType === 'negotiation' ? 'selected' : ''}>Negotiations</option>
          <option value="order" ${filterType === 'order' ? 'selected' : ''}>Orders</option>
          <option value="verification" ${filterType === 'verification' ? 'selected' : ''}>Verification</option>
        </select>
      </div>
      ${
        canCreate
          ? `<form id="gp-create-form" class="card" style="margin-bottom:16px">
               <h3 style="margin-top:0">Add guest-post opportunity / order</h3>
               <div class="dash-filter-bar" style="padding:0;border:none;background:none">
                 <input name="title" placeholder="Title (e.g. SaaS Blog Editorial Pitch)" required style="flex:1;min-width:180px" />
                 <input name="publisherDomain" placeholder="publisher.example.com" required />
                 <input name="contactEmail" placeholder="Email (leave blank if unavailable)" />
                 <input name="targetUrl" placeholder="https://yoursite.com/page" />
                 <input name="clientPrice" type="number" step="0.01" placeholder="Price USD" style="width:120px" />
                 <button type="submit" class="btn btn-primary btn-sm">Save record</button>
               </div>
             </form>`
          : ''
      }
      <div class="list-stack">
        ${
          filtered.length === 0
            ? '<div class="card"><p class="empty-muted">No guest-post records yet. Submit a natural-language campaign in Command / New Task or add a record above.</p></div>'
            : filtered
                .map(
                  (r) => `<button type="button" class="card list-item-btn" data-gp-open="${escapeHtml(r.id)}">
                    <div>
                      <div style="display:flex;gap:8px;margin-bottom:4px"><span class="badge badge-accent">${escapeHtml(r.record_type)}</span><span class="badge">${escapeHtml(r.status)}</span></div>
                      <strong>${escapeHtml(r.title)}</strong>
                      <div style="font-size:12px;color:var(--muted)">${escapeHtml(r.publisher_domain || '—')} · ${escapeHtml(r.contact_email ? r.contact_email : 'Contact Unavailable')}</div>
                    </div>
                    <div style="text-align:right;font-size:13px">${r.client_price != null ? `$${Number(r.client_price).toFixed(2)}` : '—'}<div style="font-size:12px;color:var(--cyan)">Details →</div></div>
                  </button>`,
                )
                .join('')
        }
      </div>`;

    container.querySelector('#gp-filter')?.addEventListener('change', (e) => {
      filterType = (e.target as HTMLSelectElement).value;
      draw();
    });
    container.querySelector<HTMLFormElement>('#gp-create-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget as HTMLFormElement);
      try {
        await apiRequest('/api/guest-posts', {
          method: 'POST',
          body: {
            title: String(fd.get('title') || ''),
            publisherDomain: String(fd.get('publisherDomain') || ''),
            contactEmail: String(fd.get('contactEmail') || '') || null,
            targetUrl: String(fd.get('targetUrl') || ''),
            clientPrice: fd.get('clientPrice') ? Number(fd.get('clientPrice')) : null,
            clientId: session.activeClientId || null,
          },
        });
        toast('Guest-post record saved.', 'success');
        await load();
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Failed to save.', 'error');
      }
    });
    container.querySelectorAll<HTMLButtonElement>('[data-gp-open]').forEach((b) =>
      b.addEventListener('click', () => {
        selected = records.find((x) => x.id === b.dataset.gpOpen) || null;
        draw();
      }),
    );
  };

  void load();
  return () => { disposed = true; };
}

export function renderDigitalPr(container: HTMLElement): () => void {
  if (!isAuthenticated()) { renderMarketplace(container); return () => {}; }
  let disposed = false;
  let records: PrRow[] = [];
  let selected: PrRow | null = null;
  const session = getSessionState();
  const canCreate = Boolean(session.me?.permissions.createRecords);

  const load = async () => {
    container.innerHTML = `<div class="page-head"><h1>Digital PR</h1><p>Loading campaigns, press releases, media targets, and verified coverage…</p></div>`;
    try {
      const res = await apiRequest<{ records: PrRow[] }>('/api/pr-records');
      if (disposed) return;
      records = res.records || [];
      draw();
    } catch (err) {
      if (!disposed) container.innerHTML = `<div class="card"><h3>Failed to load Digital PR records</h3><p>${escapeHtml(err instanceof Error ? err.message : 'Error')}</p></div>`;
    }
  };

  const draw = () => {
    if (selected) {
      const contact = selected.contact_email ? `${selected.contact_email} (${selected.contact_status})` : 'Contact Unavailable';
      const timeline = Array.isArray(selected.timeline_json) ? selected.timeline_json : [];
      container.innerHTML = `
        <div class="page-head">
          <button type="button" class="btn btn-ghost btn-sm" id="pr-back">← Back to Digital PR</button>
          <div style="display:flex;gap:8px;margin-top:8px">
            <span class="badge badge-accent">${escapeHtml(selected.record_type)}</span>
            <span class="badge">${escapeHtml(selected.status)}</span>
            <span class="badge ${selected.coverage_kind === 'earned' ? 'badge-accent' : 'badge-warn'}">${escapeHtml(selected.coverage_kind === 'earned' ? 'Earned media' : selected.coverage_kind === 'sponsored' ? 'Sponsored / Paid' : 'Coverage type TBD')}</span>
          </div>
          <h1 style="margin-top:8px">${escapeHtml(selected.title)}</h1>
          <p>${escapeHtml(selected.outlet_name || 'Target outlet not yet assigned')}</p>
        </div>
        <div class="dash-two-col">
          <section class="card">
            <h3>Story & Media Details</h3>
            <p>${escapeHtml(selected.summary || 'No summary.')}</p>
            <div style="font-size:13px;margin:10px 0"><strong>Contact:</strong> ${escapeHtml(contact)}</div>
            ${selected.draft_body ? `<div class="approval-pitch"><small>Press release / pitch draft</small><p>${escapeHtml(selected.draft_body)}</p></div>` : ''}
            <div style="margin-top:14px"><a class="btn btn-secondary btn-sm" href="#/app/approvals">Open linked approvals →</a></div>
          </section>
          <section class="card">
            <h3>Activity Timeline</h3>
            ${timeline.length === 0 ? '<p class="empty-muted">No timeline events yet.</p>' : `<ul class="clean-list">${timeline.map((t) => `<li><strong>${escapeHtml(t.event)}</strong><div style="font-size:12px;color:var(--muted)">${escapeHtml(t.by || '')} ${t.at ? `· ${new Date(t.at).toLocaleString()}` : ''}</div></li>`).join('')}</ul>`}
          </section>
        </div>`;
      container.querySelector('#pr-back')?.addEventListener('click', () => { selected = null; draw(); });
      return;
    }

    container.innerHTML = `
      <div class="page-head">
        <h1>Digital PR & Coverage</h1>
        <p>Manage campaigns, press releases, media target lists, and verified placements — clearly separating <strong>Earned</strong> from <strong>Sponsored/Paid</strong> coverage.</p>
      </div>
      ${
        canCreate
          ? `<form id="pr-create-form" class="card" style="margin-bottom:16px">
               <h3 style="margin-top:0">Create PR campaign / press release</h3>
               <div class="dash-filter-bar" style="padding:0;border:none;background:none">
                 <input name="title" placeholder="Story / campaign title" required style="flex:1;min-width:180px" />
                 <input name="outletName" placeholder="Media outlet" />
                 <select name="recordType">
                   <option value="campaign">Campaign</option>
                   <option value="press_release">Press release</option>
                   <option value="media_target">Media target</option>
                   <option value="coverage">Coverage placement</option>
                 </select>
                 <select name="coverageKind">
                   <option value="earned">Earned media</option>
                   <option value="sponsored">Sponsored / Paid</option>
                   <option value="unknown">TBD</option>
                 </select>
                 <button type="submit" class="btn btn-primary btn-sm">Save PR record</button>
               </div>
             </form>`
          : ''
      }
      <div class="list-stack">
        ${
          records.length === 0
            ? '<div class="card"><p class="empty-muted">No Digital PR records yet.</p></div>'
            : records
                .map(
                  (r) => `<button type="button" class="card list-item-btn" data-pr-open="${escapeHtml(r.id)}">
                    <div>
                      <div style="display:flex;gap:8px;margin-bottom:4px">
                        <span class="badge badge-accent">${escapeHtml(r.record_type)}</span>
                        <span class="badge ${r.coverage_kind === 'earned' ? 'badge-accent' : 'badge-warn'}">${escapeHtml(r.coverage_kind)}</span>
                      </div>
                      <strong>${escapeHtml(r.title)}</strong>
                      <div style="font-size:12px;color:var(--muted)">${escapeHtml(r.outlet_name || '—')} · ${escapeHtml(r.contact_email || 'Contact Unavailable')}</div>
                    </div>
                    <span style="font-size:12px;color:var(--cyan)">Details →</span>
                  </button>`,
                )
                .join('')
        }
      </div>`;

    container.querySelector<HTMLFormElement>('#pr-create-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget as HTMLFormElement);
      try {
        await apiRequest('/api/pr-records', {
          method: 'POST',
          body: {
            title: String(fd.get('title') || ''),
            outletName: String(fd.get('outletName') || ''),
            recordType: String(fd.get('recordType') || 'campaign'),
            coverageKind: String(fd.get('coverageKind') || 'earned'),
            clientId: session.activeClientId || null,
          },
        });
        toast('PR record created.', 'success');
        await load();
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Failed to create PR record.', 'error');
      }
    });
    container.querySelectorAll<HTMLButtonElement>('[data-pr-open]').forEach((b) =>
      b.addEventListener('click', () => {
        selected = records.find((x) => x.id === b.dataset.prOpen) || null;
        draw();
      }),
    );
  };

  void load();
  return () => { disposed = true; };
}
