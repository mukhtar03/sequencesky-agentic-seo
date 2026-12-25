import { getActiveProject, getState, setActiveProject, subscribe } from '../../core/store';
import { escapeHtml } from '../../core/utils';
import { renderOverview } from './overview';
import { renderProjects } from './projects';
import { renderAudit } from './audit';
import { renderSearch } from './search';
import { renderContent } from './content';
import { renderTasks } from './tasks';
import { renderMarketplace } from './marketplace';
import { renderAgents } from './agents';
import { renderIntegrations } from './integrations';
import { renderUsage } from './usage';
import { renderSettings } from './settings';

interface NavItem {
  page: string;
  label: string;
  glyph: string;
  group: 'Workspace' | 'Departments' | 'System';
}

const APP_NAV: NavItem[] = [
  { page: 'overview', label: 'Overview', glyph: '◈', group: 'Workspace' },
  { page: 'projects', label: 'Projects & Scope', glyph: '⌕', group: 'Workspace' },
  { page: 'audit', label: 'Site Audit', glyph: '⌘', group: 'Workspace' },
  { page: 'tasks', label: 'Action Plan & Approvals', glyph: '✓', group: 'Workspace' },
  { page: 'search', label: 'Search Performance', glyph: '⌁', group: 'Departments' },
  { page: 'content', label: 'Content Intelligence', glyph: '✳', group: 'Departments' },
  { page: 'marketplace', label: 'Guest-post / PR Ops', glyph: '⇄', group: 'Departments' },
  { page: 'agents', label: 'Agent Command Center', glyph: '◉', group: 'Departments' },
  { page: 'integrations', label: 'Integrations & BYOK', glyph: '⊕', group: 'System' },
  { page: 'usage', label: 'Usage & Limits', glyph: '◎', group: 'System' },
  { page: 'settings', label: 'Security & Log', glyph: '⛨', group: 'System' },
];

const VIEW_RENDERERS: Record<string, (container: HTMLElement) => void> = {
  overview: renderOverview,
  projects: renderProjects,
  audit: renderAudit,
  tasks: renderTasks,
  search: renderSearch,
  content: renderContent,
  marketplace: renderMarketplace,
  agents: renderAgents,
  integrations: renderIntegrations,
  usage: renderUsage,
  settings: renderSettings,
};

export function renderAppShell(root: HTMLElement, page: string): () => void {
  const safePage = page in VIEW_RENDERERS ? page : 'overview';

  const draw = () => {
    const state = getState();
    const active = getActiveProject();
    const pendingCount = active
      ? state.actions.filter(
          (a) => a.projectId === active.id && (a.status === 'awaiting_approval' || a.status === 'draft'),
        ).length
      : state.actions.filter((a) => a.status === 'awaiting_approval' || a.status === 'draft').length;

    const groups: Array<NavItem['group']> = ['Workspace', 'Departments', 'System'];

    root.innerHTML = `
      <a class="ss-skip-link" href="#app-main">Skip to workspace content</a>
      <div class="app-shell">
        <div class="sidebar-scrim" id="sidebar-scrim"></div>
        <aside class="app-sidebar" id="app-sidebar" aria-label="Workspace navigation">
          <div class="app-sidebar-head">
            <a class="brand" href="#/" style="font-size:16px">
              <span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i><b></b></span>
              <span>sequence<span class="brand-light">sky</span></span>
            </a>
            <span class="badge badge-accent">Beta</span>
          </div>

          ${groups
            .map(
              (group) => `
            <div>
              <div class="app-nav-group-label">${group}</div>
              <nav class="app-nav">
                ${APP_NAV.filter((n) => n.group === group)
                  .map(
                    (n) => `
                  <a href="#/app/${n.page}" class="${safePage === n.page ? 'active' : ''}">
                    <span class="nav-left"><span class="nav-glyph" aria-hidden="true">${n.glyph}</span><span>${escapeHtml(n.label)}</span></span>
                    ${n.page === 'tasks' && pendingCount > 0 ? `<span class="app-nav-count">${pendingCount}</span>` : ''}
                  </a>
                `,
                  )
                  .join('')}
              </nav>
            </div>
          `,
            )
            .join('')}

          <div class="app-sidebar-foot">
            <span>Browser-first local MVP</span>
            <a href="#/" style="color:var(--cyan)">← Back to public site</a>
          </div>
        </aside>

        <div class="app-main">
          <header class="app-topbar">
            <div class="app-topbar-left">
              <button type="button" class="app-sidebar-toggle" id="sidebar-toggle" aria-label="Open workspace menu">☰</button>
              <label class="sr-only" for="top-project-switcher">Active website project</label>
              <select class="project-switcher" id="top-project-switcher">
                ${
                  state.projects.length === 0
                    ? '<option value="">No project selected</option>'
                    : state.projects
                        .map(
                          (p) =>
                            `<option value="${escapeHtml(p.id)}" ${active?.id === p.id ? 'selected' : ''}>${escapeHtml(p.name)}</option>`,
                        )
                        .join('')
                }
              </select>
              ${active?.isDemo ? '<span class="badge badge-demo">DEMO DATA</span>' : ''}
            </div>
            <div class="app-topbar-right">
              <a class="btn btn-secondary btn-sm" href="#/app/projects">＋ Project</a>
              <a class="btn btn-primary btn-sm" href="#/app/audit">Audit</a>
            </div>
          </header>

          ${
            active?.isDemo
              ? `<div class="demo-banner">
                  <span><strong>DEMO / SAMPLE MODE:</strong> You are viewing the embedded fictional bakery fixture (not real customer data).</span>
                  <a href="#/app/projects" style="text-decoration:underline;font-weight:600">Add your real website →</a>
                </div>`
              : ''
          }

          <main class="app-content" id="app-main"></main>

          <footer class="app-footer">
            <span>© 2026 SequenceSky · Evidence-first, human-approved SEO OS</span>
            <span>No backend connected · No secrets stored in browser</span>
          </footer>
        </div>
      </div>
    `;

    const mainEl = root.querySelector('#app-main') as HTMLElement;
    VIEW_RENDERERS[safePage](mainEl);

    // Wire sidebar toggle
    const sidebar = root.querySelector('#app-sidebar');
    const scrim = root.querySelector('#sidebar-scrim');
    const closeNav = () => {
      sidebar?.classList.remove('open');
      scrim?.classList.remove('open');
    };
    root.querySelector('#sidebar-toggle')?.addEventListener('click', () => {
      sidebar?.classList.toggle('open');
      scrim?.classList.toggle('open');
    });
    scrim?.addEventListener('click', closeNav);

    root.querySelector('#top-project-switcher')?.addEventListener('change', (e) => {
      const val = (e.target as HTMLSelectElement).value;
      if (val) setActiveProject(val);
    });
  };

  draw();
  const unsub = subscribe(() => draw());
  window.scrollTo({ top: 0, behavior: 'auto' });

  return () => {
    unsub();
  };
}
