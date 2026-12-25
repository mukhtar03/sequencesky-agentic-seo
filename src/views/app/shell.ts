import { getActiveProject, getState, setActiveProject, subscribe } from '../../core/store';
import { escapeHtml } from '../../core/utils';
import { openModal } from '../../core/toast';
import { renderCommandHome } from './commandHome';
import { renderProjects } from './projects';
import { renderAudit } from './audit';
import { renderSearch } from './search';
import { renderContent } from './content';
import { renderTasks } from './tasks';
import { renderMarketplace } from './marketplace';
import { renderCampaigns } from './campaigns';
import { renderWorkforce } from './workforce';
import { renderTools } from './tools';
import { renderAiSearch } from './aiSearch';
import { renderPerformance } from './performance';
import { renderIntegrations } from './integrations';
import { renderUsage } from './usage';
import { renderSettings } from './settings';
import { isBackendConfigured } from '../../api/client';

interface NavItem {
  page: string;
  label: string;
  glyph: string;
  group: 'Command' | 'Growth' | 'System';
}

const APP_NAV: NavItem[] = [
  { page: 'overview', label: 'Overview', glyph: '◈', group: 'Command' },
  { page: 'campaigns', label: 'Campaigns', glyph: '⇄', group: 'Command' },
  { page: 'tasks', label: 'Activity & Approvals', glyph: '✓', group: 'Command' },
  { page: 'audit', label: 'Site & Audits', glyph: '⌘', group: 'Growth' },
  { page: 'search', label: 'Search Growth', glyph: '⌁', group: 'Growth' },
  { page: 'content', label: 'Content Studio', glyph: '✳', group: 'Growth' },
  { page: 'marketplace', label: 'Authority & PR', glyph: '◎', group: 'Growth' },
  { page: 'ai-search', label: 'AI Search', glyph: '◉', group: 'Growth' },
  { page: 'performance', label: 'Performance', glyph: '↗', group: 'Growth' },
  { page: 'tools', label: 'Tools', glyph: '⛭', group: 'System' },
  { page: 'agents', label: 'Workforce', glyph: '◫', group: 'System' },
  { page: 'integrations', label: 'Connections', glyph: '⊕', group: 'System' },
  { page: 'projects', label: 'Projects & Scope', glyph: '⌕', group: 'System' },
  { page: 'usage', label: 'Usage & Limits', glyph: '◐', group: 'System' },
  { page: 'settings', label: 'Settings', glyph: '⛨', group: 'System' },
];

type ViewRenderer = (container: HTMLElement) => void | (() => void);

const VIEW_RENDERERS: Record<string, ViewRenderer> = {
  overview: renderCommandHome,
  campaigns: renderCampaigns,
  projects: renderProjects,
  audit: renderAudit,
  tasks: renderTasks,
  search: renderSearch,
  content: renderContent,
  marketplace: renderMarketplace,
  'ai-search': renderAiSearch,
  performance: renderPerformance,
  tools: renderTools,
  agents: renderWorkforce,
  integrations: renderIntegrations,
  usage: renderUsage,
  settings: renderSettings,
};

function openGlobalCommandPalette(): void {
  openModal({
    title: 'Quick command (⌘K / /)',
    subtitle: 'Jump anywhere or start a workflow directly.',
    bodyHtml: `
      <div class="list-stack">
        ${APP_NAV.map((n) => `<a class="list-item" href="#/app/${n.page}" data-cmd-jump style="padding:10px 12px"><span style="display:flex;gap:10px;align-items:center"><span>${n.glyph}</span><strong>${escapeHtml(n.label)}</strong></span><span style="color:var(--muted);font-size:11px">#/app/${n.page}</span></a>`).join('')}
      </div>
    `,
    onMount: (body, close) => {
      body.querySelectorAll('[data-cmd-jump]').forEach((a) => a.addEventListener('click', close));
    },
  });
}

export function renderAppShell(root: HTMLElement, page: string): () => void {
  const safePage = page in VIEW_RENDERERS ? page : 'overview';
  let viewCleanup: (() => void) | null = null;

  const draw = () => {
    if (viewCleanup) { viewCleanup(); viewCleanup = null; }
    const state = getState();
    const active = getActiveProject();
    const pendingCount = active
      ? state.actions.filter((a) => a.projectId === active.id && (a.status === 'awaiting_approval' || a.status === 'draft')).length
      : state.actions.filter((a) => a.status === 'awaiting_approval' || a.status === 'draft').length;
    const groups: Array<NavItem['group']> = ['Command', 'Growth', 'System'];
    const backendLive = isBackendConfigured();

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
            <span class="badge badge-accent">OS</span>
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
            <span>${backendLive ? 'API configured' : 'Local browser-first mode'}</span>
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
                    : state.projects.map((p) => `<option value="${escapeHtml(p.id)}" ${active?.id === p.id ? 'selected' : ''}>${escapeHtml(p.name)}</option>`).join('')
                }
              </select>
              ${active?.isDemo ? '<span class="badge badge-demo">DEMO</span>' : ''}
            </div>
            <div class="app-topbar-right">
              <button type="button" class="btn btn-ghost btn-sm" id="global-cmd-btn" title="Open command palette (⌘K or /)">⌘K Command</button>
              <a class="btn btn-secondary btn-sm" href="#/app/tasks">Approvals${pendingCount ? ` (${pendingCount})` : ''}</a>
              <a class="btn btn-primary btn-sm" href="#/app/overview">Run goal</a>
            </div>
          </header>

          ${
            active?.isDemo
              ? `<div class="demo-banner">
                  <span><strong>DEMO / SAMPLE MODE:</strong> Viewing embedded fictional bakery fixture (not real customer data).</span>
                  <a href="#/app/projects" style="text-decoration:underline;font-weight:600">Add your real website →</a>
                </div>`
              : ''
          }

          <main class="app-content" id="app-main"></main>

          <footer class="app-footer">
            <span>© 2026 SequenceSky · Autonomous SEO Operating System</span>
            <span>${backendLive ? 'Connected API mode' : 'Local browser-first · Zero secrets stored in browser'}</span>
          </footer>
        </div>
      </div>
    `;

    const mainEl = root.querySelector('#app-main') as HTMLElement;
    const maybeCleanup = VIEW_RENDERERS[safePage](mainEl);
    if (typeof maybeCleanup === 'function') viewCleanup = maybeCleanup;

    const sidebar = root.querySelector('#app-sidebar');
    const scrim = root.querySelector('#sidebar-scrim');
    root.querySelector('#sidebar-toggle')?.addEventListener('click', () => {
      sidebar?.classList.toggle('open');
      scrim?.classList.toggle('open');
    });
    scrim?.addEventListener('click', () => {
      sidebar?.classList.remove('open');
      scrim?.classList.remove('open');
    });
    root.querySelector('#global-cmd-btn')?.addEventListener('click', openGlobalCommandPalette);
    root.querySelector('#top-project-switcher')?.addEventListener('change', (e) => {
      const val = (e.target as HTMLSelectElement).value;
      if (val) setActiveProject(val);
    });
  };

  const onGlobalKey = (e: KeyboardEvent) => {
    const tag = (document.activeElement?.tagName || '').toLowerCase();
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openGlobalCommandPalette();
    } else if (e.key === '/' && tag !== 'input' && tag !== 'textarea' && tag !== 'select') {
      e.preventDefault();
      openGlobalCommandPalette();
    }
  };
  document.addEventListener('keydown', onGlobalKey);

  draw();
  const unsub = subscribe(() => draw());
  window.scrollTo({ top: 0, behavior: 'auto' });

  return () => {
    document.removeEventListener('keydown', onGlobalKey);
    viewCleanup?.();
    unsub();
  };
}
