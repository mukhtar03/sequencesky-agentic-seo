import {
  addProject,
  deleteProject,
  getActiveProject,
  getState,
  setActiveProject,
  updateProjectScope,
} from '../../core/store';
import { escapeHtml, formatDate, normalizeUrl, uid } from '../../core/utils';
import { navigate } from '../../core/router';
import { openModal, toast } from '../../core/toast';
import { DEMO_SITE_ORIGIN } from '../../data/catalog';
import type { Project } from '../../types/domain';

export function createDemoProject(): Project {
  const existing = getState().projects.find((p) => p.isDemo);
  if (existing) {
    setActiveProject(existing.id);
    return existing;
  }
  const project: Project = {
    id: uid('prj'),
    name: 'Northside Artisan Bakery (DEMO)',
    url: `${DEMO_SITE_ORIGIN}/`,
    origin: DEMO_SITE_ORIGIN,
    isDemo: true,
    niche: 'Local Bakery / Food',
    notes: 'Embedded sample HTML fixture parsed live by the real audit engine. Not a real customer site.',
    createdAt: new Date().toISOString(),
    scope: {
      sameOriginOnly: true,
      maxPages: 4,
      delayMs: 250,
      respectRobots: true,
      includeSubpaths: '',
      scopeConfirmedAt: new Date().toISOString(),
    },
  };
  addProject(project);
  return project;
}

function openCreateProjectModal(): void {
  const settings = getState().settings;
  openModal({
    title: 'Add a website project',
    subtitle: 'Stored locally in your browser. Zero credentials or API keys requested.',
    bodyHtml: `
      <form id="create-project-form">
        <div class="field">
          <label for="prj-url">Website URL</label>
          <input class="input" id="prj-url" type="text" placeholder="https://example.com" required>
          <small>Only http:// or https:// public URLs are allowed.</small>
        </div>
        <div class="form-row">
          <div class="field">
            <label for="prj-name">Project name</label>
            <input class="input" id="prj-name" type="text" placeholder="Client Website" required>
          </div>
          <div class="field">
            <label for="prj-niche">Industry / niche</label>
            <input class="input" id="prj-niche" type="text" placeholder="SaaS, Ecommerce, Local…">
          </div>
        </div>
        <div class="form-row">
          <div class="field">
            <label for="prj-max">Max pages (bounded)</label>
            <input class="input" id="prj-max" type="number" min="1" max="50" value="${settings.defaultMaxPages}">
          </div>
          <div class="field">
            <label for="prj-delay">Delay between requests (ms)</label>
            <input class="input" id="prj-delay" type="number" min="100" max="5000" step="100" value="${settings.defaultCrawlDelayMs}">
          </div>
        </div>
        <div class="field">
          <label for="prj-notes">Notes (optional)</label>
          <textarea class="textarea" id="prj-notes" placeholder="Goals, priority pages, or constraints…"></textarea>
        </div>
        <div class="page-actions" style="justify-content:flex-end">
          <button type="submit" class="btn btn-primary">Create project</button>
        </div>
      </form>
    `,
    onMount: (body, close) => {
      body.querySelector('#create-project-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const urlInput = (body.querySelector('#prj-url') as HTMLInputElement).value;
        const parsed = normalizeUrl(urlInput);
        if (!parsed) {
          toast('Please enter a valid http:// or https:// website URL.', 'error');
          return;
        }
        const name = (body.querySelector('#prj-name') as HTMLInputElement).value.trim() || parsed.origin;
        const niche = (body.querySelector('#prj-niche') as HTMLInputElement).value.trim();
        const maxPages = Math.min(50, Math.max(1, Number((body.querySelector('#prj-max') as HTMLInputElement).value) || 10));
        const delayMs = Math.min(5000, Math.max(100, Number((body.querySelector('#prj-delay') as HTMLInputElement).value) || 600));
        const notes = (body.querySelector('#prj-notes') as HTMLTextAreaElement).value.trim();

        const project: Project = {
          id: uid('prj'),
          name,
          url: parsed.url,
          origin: parsed.origin,
          isDemo: false,
          niche,
          notes,
          createdAt: new Date().toISOString(),
          scope: {
            sameOriginOnly: true,
            maxPages,
            delayMs,
            respectRobots: true,
            includeSubpaths: '',
            scopeConfirmedAt: null,
          },
        };
        addProject(project);
        close();
        toast(`Created project "${project.name}". Confirm crawl scope before running a live audit.`, 'success');
      });
    },
  });
}

export function renderProjects(container: HTMLElement): void {
  const state = getState();
  const active = getActiveProject();

  container.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">Department 01 · Site Intelligence</div>
        <h1>Projects & websites</h1>
        <p>Onboard websites, define explicit crawl scope boundaries, and keep every observation tied to a clear project.</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-secondary btn-sm" id="prj-load-demo">Load DEMO sample site</button>
        <button type="button" class="btn btn-primary btn-sm" id="prj-add-btn">＋ Add website</button>
      </div>
    </div>

    ${
      state.projects.length === 0
        ? `
      <div class="empty-state">
        <h3>No websites added yet</h3>
        <p>Add any public URL to configure a bounded browser audit, or load the embedded bakery demo fixture to test the workflow without CORS restrictions.</p>
        <div class="page-actions" style="justify-content:center">
          <button type="button" class="btn btn-primary" id="prj-empty-add">＋ Add your first website</button>
          <button type="button" class="btn btn-secondary" id="prj-empty-demo">Try DEMO sample site</button>
        </div>
      </div>`
        : `
      <div class="app-grid-2">
        <div class="panel">
          <div class="panel-head">
            <div>
              <h2>Websites (${state.projects.length})</h2>
              <p>Select an active project to inspect or edit its crawl scope.</p>
            </div>
          </div>
          <div class="list-stack">
            ${state.projects
              .map((p) => {
                const isSelected = active?.id === p.id;
                const auditCount = state.audits.filter((a) => a.projectId === p.id).length;
                return `
                <div class="list-item" style="${isSelected ? 'border-color:var(--accent);background:rgba(139,92,246,0.08)' : ''}">
                  <div class="list-item-main">
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                      <p class="list-item-title">${escapeHtml(p.name)}</p>
                      ${p.isDemo ? '<span class="badge badge-demo">DEMO DATA</span>' : ''}
                      ${p.scope.scopeConfirmedAt ? '<span class="badge badge-live">Scope confirmed</span>' : '<span class="badge badge-medium">Scope pending</span>'}
                    </div>
                    <div class="cell-url" style="margin-top:4px">${escapeHtml(p.url)}</div>
                    <div class="list-item-meta">${auditCount} audit run(s) · Max ${p.scope.maxPages} pages · Created ${escapeHtml(formatDate(p.createdAt))}</div>
                  </div>
                  <div class="page-actions">
                    ${isSelected ? '<span class="badge badge-accent">Active</span>' : `<button type="button" class="btn btn-secondary btn-sm" data-select-prj="${escapeHtml(p.id)}">Select</button>`}
                    <button type="button" class="btn btn-danger btn-sm" data-del-prj="${escapeHtml(p.id)}">Delete</button>
                  </div>
                </div>`;
              })
              .join('')}
          </div>
        </div>

        ${
          active
            ? `
          <div class="panel">
            <div class="panel-head">
              <div>
                <h2>Crawl Scope — ${escapeHtml(active.name)}</h2>
                <p>Explicit confirmation is required before running a live browser crawl.</p>
              </div>
              ${active.isDemo ? '<span class="badge badge-demo">DEMO</span>' : ''}
            </div>
            <form id="scope-form">
              <div class="form-row">
                <div class="field">
                  <label for="sc-max">Maximum pages</label>
                  <input class="input" id="sc-max" type="number" min="1" max="50" value="${active.scope.maxPages}">
                  <small>Hard cap keeps browser memory safe.</small>
                </div>
                <div class="field">
                  <label for="sc-delay">Request delay (ms)</label>
                  <input class="input" id="sc-delay" type="number" min="100" max="5000" step="100" value="${active.scope.delayMs}">
                  <small>Polite pacing between fetches.</small>
                </div>
              </div>
              <div class="field">
                <label for="sc-subpath">Restrict to path prefix (optional)</label>
                <input class="input" id="sc-subpath" type="text" value="${escapeHtml(active.scope.includeSubpaths)}" placeholder="/blog/ or leave blank for full origin">
              </div>
              <label class="checkbox-row">
                <input type="checkbox" id="sc-same-origin" ${active.scope.sameOriginOnly ? 'checked' : ''}>
                <span><strong>Same-origin only</strong> (${escapeHtml(active.origin)}) — recommended default</span>
              </label>
              <label class="checkbox-row">
                <input type="checkbox" id="sc-robots" ${active.scope.respectRobots ? 'checked' : ''}>
                <span><strong>Respect robots.txt</strong> directives for User-agent: *</span>
              </label>
              <label class="checkbox-row" style="padding:10px;border:1px solid var(--line-strong);border-radius:var(--radius-sm);background:rgba(255,255,255,0.02)">
                <input type="checkbox" id="sc-confirm" ${active.scope.scopeConfirmedAt ? 'checked' : ''}>
                <span>I confirm I am authorized to inspect <strong>${escapeHtml(active.origin)}</strong> within these exact bounds.</span>
              </label>
              <div class="page-actions" style="margin-top:16px">
                <button type="submit" class="btn btn-primary btn-sm">Save & confirm scope</button>
                <a class="btn btn-secondary btn-sm" href="#/app/audit">Proceed to Site Audit →</a>
              </div>
            </form>
          </div>`
            : ''
        }
      </div>`
    }
  `;

  container.querySelector('#prj-add-btn')?.addEventListener('click', openCreateProjectModal);
  container.querySelector('#prj-empty-add')?.addEventListener('click', openCreateProjectModal);
  const handleDemo = () => {
    createDemoProject();
    toast('Loaded DEMO sample bakery site. Ready to audit!', 'info');
  };
  container.querySelector('#prj-load-demo')?.addEventListener('click', handleDemo);
  container.querySelector('#prj-empty-demo')?.addEventListener('click', handleDemo);

  container.querySelectorAll<HTMLButtonElement>('[data-select-prj]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setActiveProject(btn.dataset.selectPrj || null);
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-del-prj]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.delPrj;
      if (!id) return;
      deleteProject(id);
      toast('Project and its local audit history removed.', 'warning');
    });
  });

  container.querySelector('#scope-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!active) return;
    const confirmed = (container.querySelector('#sc-confirm') as HTMLInputElement).checked;
    const maxPages = Math.min(50, Math.max(1, Number((container.querySelector('#sc-max') as HTMLInputElement).value) || 10));
    const delayMs = Math.min(5000, Math.max(100, Number((container.querySelector('#sc-delay') as HTMLInputElement).value) || 600));
    const includeSubpaths = (container.querySelector('#sc-subpath') as HTMLInputElement).value.trim();
    const sameOriginOnly = (container.querySelector('#sc-same-origin') as HTMLInputElement).checked;
    const respectRobots = (container.querySelector('#sc-robots') as HTMLInputElement).checked;

    updateProjectScope(active.id, {
      sameOriginOnly,
      maxPages,
      delayMs,
      respectRobots,
      includeSubpaths,
      scopeConfirmedAt: confirmed ? new Date().toISOString() : null,
    });
    toast(
      confirmed
        ? 'Crawl scope saved and confirmed. You can now run the audit.'
        : 'Scope saved (confirmation checkbox required before live crawl).',
      confirmed ? 'success' : 'warning',
    );
    if (confirmed) navigate('#/app/audit');
  });
}
