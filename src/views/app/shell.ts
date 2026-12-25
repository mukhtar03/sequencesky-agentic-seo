import { getActiveProject, getState, setActiveProject, subscribe } from '../../core/store';
import { escapeHtml } from '../../core/utils';
import { openModal } from '../../core/toast';
import { isBackendConfigured } from '../../api/client';
import {
  getSessionState,
  isAuthenticated,
  signOut,
  subscribeSession,
  switchWorkspace,
} from '../../auth/session';
import { renderDashboard } from './dashboard';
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
import { renderApprovals } from './approvals';
import { renderReports } from './reports';
import { renderDigitalPr, renderGuestPosts } from './records';
import { renderTeamWorkspace } from './teamWorkspace';
import { renderBilling } from './billing';

interface NavItem {
  page: string;
  label: string;
  glyph: string;
  group: 'Workspace' | 'Growth & Authority' | 'System';
  hideForClientPortal?: boolean;
}

const APP_NAV: NavItem[] = [
  { page: 'overview', label: 'Overview', glyph: '◈', group: 'Workspace' },
  { page: 'command', label: 'Command / New Task', glyph: '✦', group: 'Workspace' },
  { page: 'websites', label: 'Websites', glyph: '⌘', group: 'Workspace' },
  { page: 'projects', label: 'Projects', glyph: '⌕', group: 'Workspace' },
  { page: 'agents', label: 'Agents / Workforce', glyph: '◫', group: 'Workspace' },
  { page: 'campaigns', label: 'Campaigns', glyph: '⇄', group: 'Growth & Authority' },
  { page: 'guest-posts', label: 'Guest Posts', glyph: '◎', group: 'Growth & Authority' },
  { page: 'digital-pr', label: 'Digital PR', glyph: '◉', group: 'Growth & Authority' },
  { page: 'approvals', label: 'Approvals', glyph: '✓', group: 'Growth & Authority' },
  { page: 'reports', label: 'Reports', glyph: '◧', group: 'Growth & Authority' },
  { page: 'tasks', label: 'Activity / Notifications', glyph: '◷', group: 'System' },
  { page: 'integrations', label: 'Integrations', glyph: '⊕', group: 'System', hideForClientPortal: true },
  { page: 'team', label: 'Team / Workspace', glyph: '◳', group: 'System' },
  { page: 'billing', label: 'Billing / Usage', glyph: '◐', group: 'System', hideForClientPortal: true },
  { page: 'settings', label: 'Settings', glyph: '⛨', group: 'System' },
];

type ViewRenderer = (container: HTMLElement) => void | (() => void);

const VIEW_RENDERERS: Record<string, ViewRenderer> = {
  overview: renderDashboard,
  command: renderCommandHome,
  websites: renderAudit,
  audit: renderAudit,
  projects: renderProjects,
  agents: renderWorkforce,
  campaigns: renderCampaigns,
  'guest-posts': renderGuestPosts,
  'digital-pr': renderDigitalPr,
  approvals: renderApprovals,
  reports: renderReports,
  tasks: renderTasks,
  search: renderSearch,
  content: renderContent,
  marketplace: renderMarketplace,
  'ai-search': renderAiSearch,
  performance: renderPerformance,
  tools: renderTools,
  integrations: renderIntegrations,
  team: renderTeamWorkspace,
  billing: renderBilling,
  usage: renderUsage,
  settings: renderSettings,
};

function openGlobalCommandPalette(): void {
  openModal({
    title: 'Quick command (⌘K / /)',
    subtitle: 'Jump to any workspace screen or start an autonomous task.',
    bodyHtml: `
      <div class="list-stack">
        ${APP_NAV.map((n) => `<a class="list-item" href="#/app/${n.page}" data-cmd-jump style="padding:10px 12px;display:flex;justify-content:space-between"><span>${n.glyph} <strong>${escapeHtml(n.label)}</strong></span><span style="color:var(--muted);font-size:11px">#/app/${n.page}</span></a>`).join('')}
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
    const sess = getSessionState();
    const signedIn = isAuthenticated();
    const me = sess.me;
    const isClientPortal = me ? ['client_viewer', 'client_approver'].includes(me.role) : false;

    const localPendingCount = active
      ? state.actions.filter((a) => a.projectId === active.id && (a.status === 'awaiting_approval' || a.status === 'draft')).length
      : state.actions.filter((a) => a.status === 'awaiting_approval' || a.status === 'draft').length;
    const unreadNotifs = me?.unreadNotifications ?? 0;

    const visibleNav = APP_NAV.filter((n) => !(isClientPortal && n.hideForClientPortal));
    const groups: Array<NavItem['group']> = ['Workspace', 'Growth & Authority', 'System'];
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
            <span class="badge badge-accent">${signedIn ? escapeHtml(me!.activeWorkspace.type.slice(0, 4).toUpperCase()) : 'OS'}</span>
          </div>

          ${groups
            .map(
              (group) => `
            <div>
              <div class="app-nav-group-label">${group}</div>
              <nav class="app-nav">
                ${visibleNav
                  .filter((n) => n.group === group)
                  .map(
                    (n) => `
                  <a href="#/app/${n.page}" class="${safePage === n.page ? 'active' : ''}">
                    <span class="nav-left"><span class="nav-glyph" aria-hidden="true">${n.glyph}</span><span>${escapeHtml(n.label)}</span></span>
                    ${n.page === 'approvals' && localPendingCount > 0 && !signedIn ? `<span class="app-nav-count">${localPendingCount}</span>` : ''}
                    ${n.page === 'tasks' && unreadNotifs > 0 ? `<span class="app-nav-count">${unreadNotifs}</span>` : ''}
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
            <span>${signedIn ? `Signed in · ${escapeHtml(me!.role)}` : backendLive ? 'API configured' : 'Local browser-first mode'}</span>
            <a href="#/" style="color:var(--cyan)">← Back to public site</a>
          </div>
        </aside>

        <div class="app-main">
          <header class="app-topbar">
            <div class="app-topbar-left">
              <button type="button" class="app-sidebar-toggle" id="sidebar-toggle" aria-label="Open workspace menu">☰</button>
              ${
                signedIn && me
                  ? `<label class="sr-only" for="top-workspace-switcher">Active workspace</label>
                     <select class="project-switcher" id="top-workspace-switcher" title="Switch workspace">
                       ${me.workspaces.map((w) => `<option value="${escapeHtml(w.id)}" ${w.id === me.activeWorkspace.id ? 'selected' : ''}>${escapeHtml(w.name)} (${escapeHtml(w.type)})</option>`).join('')}
                     </select>`
                  : `<label class="sr-only" for="top-project-switcher">Active website project</label>
                     <select class="project-switcher" id="top-project-switcher">
                       ${
                         state.projects.length === 0
                           ? '<option value="">No project selected</option>'
                           : state.projects.map((p) => `<option value="${escapeHtml(p.id)}" ${active?.id === p.id ? 'selected' : ''}>${escapeHtml(p.name)}</option>`).join('')
                       }
                     </select>`
              }
              ${!signedIn && active?.isDemo ? '<span class="badge badge-demo">DEMO</span>' : ''}
            </div>
            <div class="app-topbar-right">
              <button type="button" class="btn btn-ghost btn-sm" id="global-cmd-btn" title="Open command palette (⌘K or /)">⌘K</button>
              <a class="btn btn-ghost btn-sm" href="#/app/tasks" aria-label="Notifications">Alerts${unreadNotifs ? ` (${unreadNotifs})` : ''}</a>
              <a class="btn btn-secondary btn-sm" href="#/app/approvals">Approvals</a>
              ${
                signedIn && me
                  ? `<div class="account-menu">
                       <span class="account-name" title="${escapeHtml(me.user.email)}">${escapeHtml(me.user.fullName || me.user.email)}</span>
                       <a class="btn btn-ghost btn-sm" href="#/app/settings">Settings</a>
                       <button type="button" class="btn btn-ghost btn-sm" id="signout-btn">Sign out</button>
                     </div>`
                  : `<a class="btn btn-primary btn-sm" href="#/signin">Sign in</a>`
              }
            </div>
          </header>

          ${
            !signedIn && active?.isDemo
              ? `<div class="demo-banner">
                  <span><strong>DEMO / SAMPLE MODE:</strong> Viewing embedded fictional bakery fixture (not real customer data).</span>
                  <a href="#/app/projects" style="text-decoration:underline;font-weight:600">Add your real website →</a>
                </div>`
              : ''
          }

          <main class="app-content" id="app-main"></main>

          <footer class="app-footer">
            <span>© 2026 SequenceSky · Autonomous Multi-Tenant SEO OS</span>
            <span>${signedIn ? `${escapeHtml(me!.activeWorkspace.name)} · ${escapeHtml(me!.plan.name)} plan` : backendLive ? 'Connected API mode' : 'Local browser-first · Zero secrets stored in browser'}</span>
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
    root.querySelector('#top-workspace-switcher')?.addEventListener('change', (e) => {
      const val = (e.target as HTMLSelectElement).value;
      if (val) void switchWorkspace(val);
    });
    root.querySelector('#signout-btn')?.addEventListener('click', () => {
      void signOut();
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
  const unsubStore = subscribe(() => { if (!isAuthenticated()) draw(); });
  const unsubSess = subscribeSession(() => draw());
  window.scrollTo({ top: 0, behavior: 'auto' });

  return () => {
    document.removeEventListener('keydown', onGlobalKey);
    viewCleanup?.();
    unsubStore();
    unsubSess();
  };
}
