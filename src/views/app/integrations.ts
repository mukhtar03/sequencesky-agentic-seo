import { DEPARTMENTS, INTEGRATIONS_CATALOG } from '../../data/catalog';
import { getState, setPreferredModel } from '../../core/store';
import { escapeHtml } from '../../core/utils';
import { openModal, toast } from '../../core/toast';

let intTab: 'ai' | 'seo' | 'cms' | 'mcp' = 'ai';
let intQuery = '';

export function renderIntegrations(container: HTMLElement): void {
  const settings = getState().settings;
  const aiModels = INTEGRATIONS_CATALOG.filter((i) => i.category === 'ai');
  const filtered = INTEGRATIONS_CATALOG.filter((i) => {
    if (i.category !== intTab) return false;
    if (intQuery.trim()) {
      return `${i.name} ${i.description} ${i.status}`.toLowerCase().includes(intQuery.trim().toLowerCase());
    }
    return true;
  });

  container.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">Extensible Connectors & BYOK</div>
        <h1>Integrations & model settings</h1>
        <p>Honest connector catalog. No API keys are requested, saved in localStorage, or bundled in frontend code.</p>
      </div>
    </div>

    <div class="notice-bar warn">
      <strong>Security notice:</strong> BYOK requires a secure server-side secret store. Do NOT paste real API keys into any frontend-only build. Customer-owned provider subscriptions are billed directly by each provider — SequenceSky never implies they are free.
    </div>

    <div class="toolbar">
      <div class="tabs" style="margin-bottom:0">
        <button type="button" class="tab-btn ${intTab === 'ai' ? 'active' : ''}" data-int-tab="ai">AI providers (15)</button>
        <button type="button" class="tab-btn ${intTab === 'seo' ? 'active' : ''}" data-int-tab="seo">SEO & analytics</button>
        <button type="button" class="tab-btn ${intTab === 'cms' ? 'active' : ''}" data-int-tab="cms">CMS & email</button>
        <button type="button" class="tab-btn ${intTab === 'mcp' ? 'active' : ''}" data-int-tab="mcp">MCP & custom</button>
      </div>
      <input class="input" id="int-search" type="search" placeholder="Search connectors…" value="${escapeHtml(intQuery)}" style="max-width:240px">
    </div>

    <div class="app-grid-3" style="margin-bottom:22px">
      ${filtered
        .map(
          (item) => `
        <div class="panel" style="margin-bottom:0;display:flex;flex-direction:column;justify-content:space-between">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap">
              <strong style="font-size:15px">${escapeHtml(item.name)}</strong>
              <span class="badge ${item.status === 'Local CSV ready' ? 'badge-live' : ''}">${escapeHtml(item.status)}</span>
            </div>
            <p style="font-size:12px;color:var(--muted);margin:10px 0">${escapeHtml(item.description)}</p>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding-top:12px;border-top:1px solid var(--line);margin-top:8px">
            <small style="color:var(--text-soft);font-size:11px">${escapeHtml(item.costNote)}</small>
            <button type="button" class="btn btn-secondary btn-sm" data-int-info="${escapeHtml(item.id)}">${item.status === 'Local CSV ready' ? 'Open CSV' : 'Details'}</button>
          </div>
        </div>
      `,
        )
        .join('')}
    </div>

    <div class="panel">
      <div class="panel-head">
        <div>
          <h2>Per-department model preference (local label only)</h2>
          <p>Saves your preferred provider choice per specialist role — no live routing or keys yet.</p>
        </div>
      </div>
      <div class="app-grid-2">
        ${DEPARTMENTS.map(
          (d) => `
          <div class="list-item" style="align-items:center">
            <div class="list-item-main">
              <p class="list-item-title">${escapeHtml(d.num)} · ${escapeHtml(d.shortName)}</p>
              <div class="list-item-meta">Preferred model label</div>
            </div>
            <select class="select" data-model-dept="${d.id}" style="max-width:190px" aria-label="Preferred model for ${escapeHtml(d.name)}">
              <option value="">Not assigned</option>
              ${aiModels
                .map(
                  (m) =>
                    `<option value="${escapeHtml(m.id)}" ${settings.preferredModels[d.id] === m.id ? 'selected' : ''}>${escapeHtml(m.name)}</option>`,
                )
                .join('')}
            </select>
          </div>
        `,
        ).join('')}
      </div>
    </div>
  `;

  container.querySelectorAll<HTMLButtonElement>('[data-int-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      intTab = btn.dataset.intTab as typeof intTab;
      renderIntegrations(container);
    });
  });

  const search = container.querySelector('#int-search') as HTMLInputElement | null;
  search?.addEventListener('input', () => {
    intQuery = search.value;
    renderIntegrations(container);
    const next = container.querySelector('#int-search') as HTMLInputElement | null;
    if (next) {
      next.focus();
      next.setSelectionRange(intQuery.length, intQuery.length);
    }
  });

  container.querySelectorAll<HTMLButtonElement>('[data-int-info]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = INTEGRATIONS_CATALOG.find((i) => i.id === btn.dataset.intInfo);
      if (!item) return;
      if (item.id === 'gsc') {
        window.location.hash = '#/app/search';
        return;
      }
      openModal({
        title: item.name,
        subtitle: `Status: ${item.status} · ${item.costNote}`,
        bodyHtml: `
          <p style="font-size:13px;color:var(--text-soft);line-height:1.65">${escapeHtml(item.description)}</p>
          ${
            item.capabilities
              ? `<p style="font-size:12px;color:var(--muted)"><strong>Planned capabilities:</strong> ${escapeHtml(item.capabilities.join(', '))}</p>`
              : ''
          }
          <div class="notice-bar" style="margin-top:14px">
            No credentials are collected in this browser-first MVP. Secure OAuth / encrypted server-side secret storage will be added in the backend phase.
          </div>
        `,
      });
    });
  });

  container.querySelectorAll<HTMLSelectElement>('[data-model-dept]').forEach((sel) => {
    sel.addEventListener('change', () => {
      const dept = sel.dataset.modelDept as (typeof DEPARTMENTS)[number]['id'];
      setPreferredModel(dept, sel.value);
      toast('Saved local model preference (no credentials stored).', 'info');
    });
  });
}
