import {
  addBuyerBrief,
  addOrder,
  addOutreachDraft,
  addPublisher,
  getActiveProject,
  getState,
  updateOrder,
  updateOutreachStatus,
  updatePublisherStatus,
} from '../../core/store';
import { escapeHtml, formatDate, normalizeUrl, statusLabel, uid } from '../../core/utils';
import { verifyPublishedLink } from '../../audit/crawler';
import { EVIDENCE_LABELS } from '../../types/domain';
import { openModal, toast } from '../../core/toast';

let marketTab: 'briefs' | 'publishers' | 'outreach' | 'orders' = 'briefs';

export function renderMarketplace(container: HTMLElement): void {
  const project = getActiveProject();
  const state = getState();
  const briefs = project ? state.briefs.filter((b) => b.projectId === project.id) : state.briefs;
  const outreach = project ? state.outreach.filter((o) => o.projectId === project.id) : state.outreach;
  const orders = project ? state.orders.filter((o) => o.projectId === project.id) : state.orders;

  container.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">Department 08 · Marketplace & Business Operations</div>
        <h1>Guest-post & Digital PR workflow</h1>
        <p>Shared local workflow for buyer briefs, publisher evaluation, draft-only outreach, orders, and real browser-attemptable link verification.</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-secondary btn-sm" id="mk-add-pub">＋ Publisher</button>
        <button type="button" class="btn btn-secondary btn-sm" id="mk-add-draft">＋ Outreach draft</button>
        <button type="button" class="btn btn-primary btn-sm" id="mk-add-brief">＋ Buyer brief</button>
      </div>
    </div>

    <div class="notice-bar warn">
      <strong>Safety boundary:</strong> Email sending, payments, payment release, and live publishing are disabled until a secure backend connector is deployed. Paid placements are tracked transparently including <code>sponsored</code> / <code>nofollow</code> link attributes. No DR/traffic scores are fabricated.
    </div>

    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Buyer Briefs</div><div class="kpi-value">${briefs.length}</div><div class="kpi-sub">Active workspace records</div></div>
      <div class="kpi-card"><div class="kpi-label">Publisher Candidates</div><div class="kpi-value">${state.publishers.length}</div><div class="kpi-sub">${state.publishers.filter((p) => p.qualificationStatus === 'shortlisted').length} shortlisted</div></div>
      <div class="kpi-card"><div class="kpi-label">Outreach Drafts</div><div class="kpi-value">${outreach.length}</div><div class="kpi-sub">Draft-only (0 auto-sent)</div></div>
      <div class="kpi-card"><div class="kpi-label">Orders</div><div class="kpi-value">${orders.length}</div><div class="kpi-sub">${orders.filter((o) => o.deliveryState === 'verified').length} verified live</div></div>
    </div>

    <div class="tabs" role="tablist">
      <button type="button" class="tab-btn ${marketTab === 'briefs' ? 'active' : ''}" data-mk-tab="briefs">1. Buyer Briefs (${briefs.length})</button>
      <button type="button" class="tab-btn ${marketTab === 'publishers' ? 'active' : ''}" data-mk-tab="publishers">2. Publishers (${state.publishers.length})</button>
      <button type="button" class="tab-btn ${marketTab === 'outreach' ? 'active' : ''}" data-mk-tab="outreach">3. Shared Inbox & Drafts (${outreach.length})</button>
      <button type="button" class="tab-btn ${marketTab === 'orders' ? 'active' : ''}" data-mk-tab="orders">4. Orders & Verification (${orders.length})</button>
    </div>

    <div class="panel" id="mk-panel">
      ${
        marketTab === 'briefs'
          ? briefs.length === 0
            ? `<div class="empty-state"><h3>No buyer briefs yet</h3><p>Capture niche, target URL, anchor text, budget limit, geography, deadline, and exclusions.</p><button type="button" class="btn btn-primary btn-sm" id="mk-empty-brief">＋ Create buyer brief</button></div>`
            : `<div class="list-stack">${briefs
                .map(
                  (b) => `
              <div class="list-item">
                <div class="list-item-main">
                  <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
                    <p class="list-item-title">${escapeHtml(b.clientName)} — ${escapeHtml(b.niche)}</p>
                    <span class="badge badge-accent">${escapeHtml(b.status)}</span>
                    <span class="badge">Max ${escapeHtml(b.currency)} ${b.budgetMax}</span>
                  </div>
                  <div class="cell-url" style="margin-top:4px">${escapeHtml(b.targetUrl)} · Anchor: "${escapeHtml(b.anchorText)}"</div>
                  <div class="list-item-meta">${escapeHtml(b.contentRequirements)} · Geo: ${escapeHtml(b.geography || 'Any')} · Deadline: ${escapeHtml(b.deadline || 'Flexible')}</div>
                </div>
                <button type="button" class="btn btn-secondary btn-sm" data-mk-order-from-brief="${escapeHtml(b.id)}">Create order</button>
              </div>`,
                )
                .join('')}</div>`
          : marketTab === 'publishers'
            ? state.publishers.length === 0
              ? `<div class="empty-state"><h3>No publisher candidates yet</h3><p>Add publisher records honestly with asking price, link rel attributes, and evidence source. Authority/traffic metrics stay marked Unavailable unless supplied.</p></div>`
              : `<div class="table-wrap"><table class="data-table"><thead><tr><th>Domain</th><th>Niche</th><th>Price</th><th>Link Attribute</th><th>Data Source</th><th>Status</th><th>Action</th></tr></thead><tbody>
                ${state.publishers
                  .map(
                    (p) => `
                  <tr>
                    <td><strong>${escapeHtml(p.domain)}</strong><div style="font-size:11px;color:var(--muted)">${escapeHtml(p.contactEmail || 'No email')}</div></td>
                    <td>${escapeHtml(p.niche)}</td>
                    <td>${p.askingPrice !== null ? `${escapeHtml(p.currency)} ${p.askingPrice}` : 'Unavailable'}</td>
                    <td><span class="badge ${p.linkAttribute === 'sponsored' || p.linkAttribute === 'nofollow' ? 'badge-cyan' : ''}">${escapeHtml(p.linkAttribute)}</span></td>
                    <td><span class="badge">${escapeHtml(EVIDENCE_LABELS[p.dataSource])}</span></td>
                    <td><span class="badge badge-${p.qualificationStatus === 'shortlisted' ? 'live' : p.qualificationStatus === 'excluded' ? 'critical' : 'info'}">${escapeHtml(p.qualificationStatus)}</span></td>
                    <td>
                      <button type="button" class="btn btn-secondary btn-sm" data-pub-status="shortlisted" data-pub-id="${escapeHtml(p.id)}">Shortlist</button>
                      <button type="button" class="btn btn-ghost btn-sm" data-pub-status="excluded" data-pub-id="${escapeHtml(p.id)}">Exclude</button>
                    </td>
                  </tr>`,
                  )
                  .join('')}
                </tbody></table></div>`
            : marketTab === 'outreach'
              ? outreach.length === 0
                ? `<div class="empty-state"><h3>No outreach drafts or reply notes</h3><p>Draft messages stay strictly unsent until you approve and connect an authorized email channel.</p></div>`
                : `<div class="list-stack">${outreach
                    .map(
                      (m) => `
                  <div class="list-item">
                    <div class="list-item-main">
                      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
                        <p class="list-item-title">${escapeHtml(m.subject)}</p>
                        <span class="badge badge-${m.status === 'approved' ? 'live' : 'medium'}">${escapeHtml(statusLabel(m.status))}</span>
                        <span class="badge">${escapeHtml(m.direction === 'outbound-draft' ? 'Outbound Draft (Not Sent)' : 'Inbound Note')}</span>
                      </div>
                      <div class="list-item-meta">To: ${escapeHtml(m.recipientEmail)} (${escapeHtml(m.publisherDomain)}) · ${escapeHtml(formatDate(m.createdAt))}</div>
                      <p style="font-size:12px;color:var(--text-soft);margin:8px 0 0;white-space:pre-wrap">${escapeHtml(m.body)}</p>
                    </div>
                    <div class="page-actions">
                      ${m.status !== 'approved' ? `<button type="button" class="btn btn-primary btn-sm" data-out-approve="${escapeHtml(m.id)}">Approve draft</button>` : ''}
                      <span class="badge">Send disabled</span>
                    </div>
                  </div>`,
                    )
                    .join('')}</div>`
              : orders.length === 0
                ? `<div class="empty-state"><h3>No orders tracked yet</h3><p>Create an order directly or from any Buyer Brief, then run the browser-attemptable Publication Verification check.</p><button type="button" class="btn btn-primary btn-sm" id="mk-empty-order">＋ Create order</button></div>`
                : `<div class="list-stack">${orders
                    .map(
                      (o) => `
                  <div class="list-item">
                    <div class="list-item-main">
                      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
                        <p class="list-item-title">${escapeHtml(o.publisherDomain)}</p>
                        <span class="badge badge-${o.deliveryState === 'verified' ? 'live' : 'accent'}">${escapeHtml(statusLabel(o.deliveryState))}</span>
                        <span class="badge">Payment: ${escapeHtml(statusLabel(o.paymentState))}</span>
                      </div>
                      <div class="cell-url" style="margin-top:4px">Target: ${escapeHtml(o.targetUrl)} · Anchor: "${escapeHtml(o.anchorText)}"</div>
                      <div class="list-item-meta">Live URL: ${escapeHtml(o.liveArticleUrl || 'Not published yet')} · Deadline: ${escapeHtml(o.deadline || '—')}</div>
                      ${o.verificationNote ? `<div class="code-snippet" style="margin-top:8px">${escapeHtml(o.verificationNote)}</div>` : ''}
                    </div>
                    <div class="page-actions">
                      <button type="button" class="btn btn-primary btn-sm" data-verify-order="${escapeHtml(o.id)}">Verify live URL</button>
                    </div>
                  </div>`,
                    )
                    .join('')}</div>`
      }
    </div>
  `;

  container.querySelectorAll<HTMLButtonElement>('[data-mk-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      marketTab = btn.dataset.mkTab as typeof marketTab;
      renderMarketplace(container);
    });
  });

  const openBriefModal = () => {
    if (!project) {
      toast('Create a website project first in Projects.', 'warning');
      return;
    }
    openModal({
      title: 'New buyer brief',
      subtitle: 'All fields stay local in your workspace.',
      bodyHtml: `
        <form id="mk-brief-form">
          <div class="form-row">
            <div class="field"><label for="bb-client">Client / buyer name</label><input class="input" id="bb-client" required></div>
            <div class="field"><label for="bb-niche">Niche</label><input class="input" id="bb-niche" required placeholder="B2B SaaS, Fintech…"></div>
          </div>
          <div class="form-row">
            <div class="field"><label for="bb-url">Target URL</label><input class="input" id="bb-url" required value="${escapeHtml(project.url)}"></div>
            <div class="field"><label for="bb-anchor">Desired anchor text</label><input class="input" id="bb-anchor" required></div>
          </div>
          <div class="form-row">
            <div class="field"><label for="bb-budget">Max budget (USD)</label><input class="input" id="bb-budget" type="number" min="0" value="250"></div>
            <div class="field"><label for="bb-deadline">Deadline</label><input class="input" id="bb-deadline" type="date"></div>
          </div>
          <div class="field"><label for="bb-geo">Geography</label><input class="input" id="bb-geo" placeholder="Global / US / UK / India"></div>
          <div class="field"><label for="bb-req">Content requirements & exclusions</label><textarea class="textarea" id="bb-req" placeholder="Word count, editorial tone, excluded niches…"></textarea></div>
          <div class="page-actions" style="justify-content:flex-end"><button type="submit" class="btn btn-primary">Save brief</button></div>
        </form>
      `,
      onMount: (body, close) => {
        body.querySelector('#mk-brief-form')?.addEventListener('submit', (e) => {
          e.preventDefault();
          addBuyerBrief({
            id: uid('brf'),
            projectId: project.id,
            clientName: (body.querySelector('#bb-client') as HTMLInputElement).value.trim(),
            niche: (body.querySelector('#bb-niche') as HTMLInputElement).value.trim(),
            targetUrl: (body.querySelector('#bb-url') as HTMLInputElement).value.trim(),
            anchorText: (body.querySelector('#bb-anchor') as HTMLInputElement).value.trim(),
            budgetMax: Number((body.querySelector('#bb-budget') as HTMLInputElement).value) || 0,
            currency: 'USD',
            geography: (body.querySelector('#bb-geo') as HTMLInputElement).value.trim(),
            deadline: (body.querySelector('#bb-deadline') as HTMLInputElement).value,
            contentRequirements: (body.querySelector('#bb-req') as HTMLTextAreaElement).value.trim(),
            exclusions: '',
            status: 'open',
            createdAt: new Date().toISOString(),
          });
          marketTab = 'briefs';
          close();
          toast('Buyer brief saved.', 'success');
        });
      },
    });
  };

  const openPublisherModal = () => {
    openModal({
      title: 'Add publisher candidate',
      subtitle: 'Record verified details only. Leave unknown pricing blank.',
      bodyHtml: `
        <form id="mk-pub-form">
          <div class="form-row">
            <div class="field"><label for="pub-domain">Domain</label><input class="input" id="pub-domain" required placeholder="publisher.example"></div>
            <div class="field"><label for="pub-niche">Niche</label><input class="input" id="pub-niche" required placeholder="Technology, Marketing…"></div>
          </div>
          <div class="form-row">
            <div class="field"><label for="pub-email">Contact email</label><input class="input" id="pub-email" type="email" placeholder="editor@publisher.example"></div>
            <div class="field"><label for="pub-price">Asking price (USD, optional)</label><input class="input" id="pub-price" type="number" min="0"></div>
          </div>
          <div class="field"><label for="pub-rel">Link attribute disclosure</label>
            <select class="select" id="pub-rel">
              <option value="unknown">Unknown</option>
              <option value="sponsored">rel="sponsored" (paid placement)</option>
              <option value="nofollow">rel="nofollow"</option>
              <option value="ugc">rel="ugc"</option>
              <option value="dofollow">No rel / editorial follow</option>
            </select>
          </div>
          <div class="field"><label for="pub-notes">Evidence notes</label><textarea class="textarea" id="pub-notes" placeholder="Editorial guidelines, turnaround, manual review notes…"></textarea></div>
          <div class="page-actions" style="justify-content:flex-end"><button type="submit" class="btn btn-primary">Add publisher</button></div>
        </form>
      `,
      onMount: (body, close) => {
        body.querySelector('#mk-pub-form')?.addEventListener('submit', (e) => {
          e.preventDefault();
          const priceRaw = (body.querySelector('#pub-price') as HTMLInputElement).value.trim();
          addPublisher({
            id: uid('pub'),
            domain: (body.querySelector('#pub-domain') as HTMLInputElement).value.trim(),
            niche: (body.querySelector('#pub-niche') as HTMLInputElement).value.trim(),
            contactEmail: (body.querySelector('#pub-email') as HTMLInputElement).value.trim(),
            askingPrice: priceRaw ? Number(priceRaw) : null,
            currency: 'USD',
            linkAttribute: (body.querySelector('#pub-rel') as HTMLSelectElement).value as 'unknown',
            dataSource: 'customer-import',
            notes: (body.querySelector('#pub-notes') as HTMLTextAreaElement).value.trim(),
            qualificationStatus: 'candidate',
            addedAt: new Date().toISOString(),
          });
          marketTab = 'publishers';
          close();
          toast('Publisher candidate saved.', 'success');
        });
      },
    });
  };

  const openDraftModal = () => {
    if (!project) {
      toast('Create a website project first.', 'warning');
      return;
    }
    openModal({
      title: 'Compose outreach draft',
      subtitle: 'Draft only — sending is disabled until an authorized channel is connected.',
      bodyHtml: `
        <form id="mk-draft-form">
          <div class="form-row">
            <div class="field"><label for="dr-dom">Publisher domain</label><input class="input" id="dr-dom" required></div>
            <div class="field"><label for="dr-email">Recipient email</label><input class="input" id="dr-email" type="email" required></div>
          </div>
          <div class="field"><label for="dr-sub">Subject</label><input class="input" id="dr-sub" required placeholder="Editorial guest contribution inquiry"></div>
          <div class="field"><label for="dr-body">Message body</label><textarea class="textarea" id="dr-body" required style="min-height:110px"></textarea></div>
          <div class="page-actions" style="justify-content:flex-end"><button type="submit" class="btn btn-primary">Save draft (do not send)</button></div>
        </form>
      `,
      onMount: (body, close) => {
        body.querySelector('#mk-draft-form')?.addEventListener('submit', (e) => {
          e.preventDefault();
          addOutreachDraft({
            id: uid('msg'),
            projectId: project.id,
            publisherDomain: (body.querySelector('#dr-dom') as HTMLInputElement).value.trim(),
            recipientEmail: (body.querySelector('#dr-email') as HTMLInputElement).value.trim(),
            subject: (body.querySelector('#dr-sub') as HTMLInputElement).value.trim(),
            body: (body.querySelector('#dr-body') as HTMLTextAreaElement).value.trim(),
            direction: 'outbound-draft',
            status: 'awaiting_approval',
            createdAt: new Date().toISOString(),
          });
          marketTab = 'outreach';
          close();
          toast('Outreach draft saved (not sent).', 'success');
        });
      },
    });
  };

  const openOrderModal = (briefId?: string) => {
    if (!project) {
      toast('Create a project first.', 'warning');
      return;
    }
    const brief = briefId ? briefs.find((b) => b.id === briefId) : undefined;
    openModal({
      title: 'Create guest-post order record',
      subtitle: 'Tracks deadlines and verification. No live payment processing.',
      bodyHtml: `
        <form id="mk-order-form">
          <div class="form-row">
            <div class="field"><label for="ord-pub">Publisher domain</label><input class="input" id="ord-pub" required placeholder="publisher.example"></div>
            <div class="field"><label for="ord-price">Agreed price (USD)</label><input class="input" id="ord-price" type="number" min="0" value="${brief?.budgetMax ?? ''}"></div>
          </div>
          <div class="form-row">
            <div class="field"><label for="ord-target">Target URL</label><input class="input" id="ord-target" required value="${escapeHtml(brief?.targetUrl ?? project.url)}"></div>
            <div class="field"><label for="ord-anchor">Anchor text</label><input class="input" id="ord-anchor" required value="${escapeHtml(brief?.anchorText ?? '')}"></div>
          </div>
          <div class="field"><label for="ord-live">Live article URL (for verification)</label><input class="input" id="ord-live" placeholder="https://publisher.example/article"></div>
          <div class="field"><label for="ord-dead">Deadline</label><input class="input" id="ord-dead" type="date" value="${escapeHtml(brief?.deadline ?? '')}"></div>
          <div class="page-actions" style="justify-content:flex-end"><button type="submit" class="btn btn-primary">Save order</button></div>
        </form>
      `,
      onMount: (body, close) => {
        body.querySelector('#mk-order-form')?.addEventListener('submit', (e) => {
          e.preventDefault();
          const priceRaw = (body.querySelector('#ord-price') as HTMLInputElement).value.trim();
          addOrder({
            id: uid('ord'),
            projectId: project.id,
            briefId: brief?.id,
            publisherDomain: (body.querySelector('#ord-pub') as HTMLInputElement).value.trim(),
            agreedPrice: priceRaw ? Number(priceRaw) : null,
            currency: 'USD',
            targetUrl: (body.querySelector('#ord-target') as HTMLInputElement).value.trim(),
            anchorText: (body.querySelector('#ord-anchor') as HTMLInputElement).value.trim(),
            deadline: (body.querySelector('#ord-dead') as HTMLInputElement).value,
            paymentState: 'unpaid',
            deliveryState: (body.querySelector('#ord-live') as HTMLInputElement).value.trim() ? 'published-unverified' : 'drafting',
            liveArticleUrl: (body.querySelector('#ord-live') as HTMLInputElement).value.trim(),
            createdAt: new Date().toISOString(),
          });
          marketTab = 'orders';
          close();
          toast('Order record created.', 'success');
        });
      },
    });
  };

  container.querySelector('#mk-add-brief')?.addEventListener('click', openBriefModal);
  container.querySelector('#mk-empty-brief')?.addEventListener('click', openBriefModal);
  container.querySelector('#mk-add-pub')?.addEventListener('click', openPublisherModal);
  container.querySelector('#mk-add-draft')?.addEventListener('click', openDraftModal);
  container.querySelector('#mk-empty-order')?.addEventListener('click', () => openOrderModal());

  container.querySelectorAll<HTMLButtonElement>('[data-mk-order-from-brief]').forEach((btn) => {
    btn.addEventListener('click', () => openOrderModal(btn.dataset.mkOrderFromBrief));
  });

  container.querySelectorAll<HTMLButtonElement>('[data-pub-status]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.pubId;
      const status = btn.dataset.pubStatus as 'shortlisted' | 'excluded';
      if (!id) return;
      updatePublisherStatus(id, status);
      toast(`Publisher marked ${status}.`, 'info');
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-out-approve]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.outApprove;
      if (!id) return;
      updateOutreachStatus(id, 'approved');
      toast('Draft approved (sending remains disabled until mail connector is configured).', 'success');
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-verify-order]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const order = orders.find((o) => o.id === btn.dataset.verifyOrder);
      if (!order) return;
      const liveNorm = normalizeUrl(order.liveArticleUrl);
      if (!liveNorm) {
        toast('Add a valid live article URL to verify first.', 'warning');
        return;
      }
      toast('Checking live article URL from browser…', 'info');
      const res = await verifyPublishedLink(liveNorm.url, order.targetUrl, order.anchorText);
      updateOrder(order.id, {
        deliveryState: res.verified ? 'verified' : res.corsBlocked ? 'published-unverified' : 'issue',
        verificationNote: res.summary,
        verifiedAt: new Date().toISOString(),
      });
      toast(res.verified ? 'Publication verified!' : res.corsBlocked ? 'Blocked by CORS — reported honestly.' : 'Verification issue detected.', res.verified ? 'success' : 'warning');
    });
  });
}
