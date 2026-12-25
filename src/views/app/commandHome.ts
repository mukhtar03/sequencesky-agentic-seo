import {
  addProject,
  getActiveProject,
  getLatestAuditForProject,
  getState,
} from '../../core/store';
import { getUnifiedProjectContext } from '../../core/projectContext';
import { getWorkflowEvents, subscribeWorkflowEvents } from '../../core/eventBus';
import {
  cancelActiveWorkflow,
  executeGoalWorkflow,
  getOrchestratorRuns,
  subscribeRuns,
} from '../../agents/orchestrator/workflowEngine';
import { getToolCounts } from '../../tools/registry';
import { STATUS_REGISTRY } from '../../app/statusRegistry';
import {
  mountIntelligenceAvatar,
  renderAvatarFallbackSvg,
  type AvatarController,
  type AvatarState,
} from '../../avatar/IntelligenceAvatar';
import { escapeHtml, formatDate, normalizeUrl, statusLabel, uid } from '../../core/utils';
import { toast } from '../../core/toast';
import { createDemoProject } from './projects';

const GOAL_CHIPS = [
  'Run a full SEO audit and prioritize technical fixes',
  'Find technical SEO issues and prepare approval-gated fixes',
  'Build a content plan with briefs and internal links',
  'Find relevant publications for my website and prepare outreach drafts',
  'Check AI-search crawler access and entity readiness',
  'Review performance digest and snapshot changes',
];

let avatarCtrl: AvatarController | null = null;
let currentAvatarState: AvatarState = 'listening';

export function renderCommandHome(container: HTMLElement): () => void {
  const unsubs: Array<() => void> = [];

  const draw = () => {
    const state = getState();
    const project = getActiveProject();
    const pctx = getUnifiedProjectContext();
    const latestAudit = project ? getLatestAuditForProject(project.id) : null;
    const projectRuns = project ? getOrchestratorRuns(project.id) : getOrchestratorRuns();
    const activeRun = projectRuns[0] ?? null;
    const isRunning = activeRun?.status === 'started' || activeRun?.status === 'queued';
    const events = project ? getWorkflowEvents(activeRun?.runId, project.id).slice(0, 10) : [];
    const pendingApprovals = project
      ? state.actions.filter((a) => a.projectId === project.id && a.status === 'awaiting_approval')
      : state.actions.filter((a) => a.status === 'awaiting_approval');
    const toolCounts = getToolCounts();
    const needsConnCount = STATUS_REGISTRY.filter((s) => s.category === 'connector' && s.status === 'NEEDS_CONNECTION').length;

    container.innerHTML = `
      <div class="cmd-hero">
        <div class="cmd-composer-card">
          <div class="eyebrow">Autopilot Command Center · Browser-First OS</div>
          <h1 class="cmd-title">What should SequenceSky achieve?</h1>
          <p class="cmd-sub">Give one website and one goal. SequenceSky discovers context, runs real specialist agents and ${toolCounts.local} local tools, persists real workflow events, and asks for approval only before risky actions.</p>

          ${
            !project
              ? `
            <form id="cmd-onboard-form" class="cmd-form">
              <div class="field">
                <label for="cmd-url">Website URL</label>
                <input class="input" id="cmd-url" type="text" required placeholder="https://yourwebsite.com">
              </div>
              <div class="field">
                <label for="cmd-goal">Goal in plain English</label>
                <textarea class="textarea" id="cmd-goal" required placeholder="e.g. Audit my website and prioritize the top fixes, or launch a guest-post outreach campaign with a $300 budget."></textarea>
              </div>
              <div class="cmd-actions">
                <button type="submit" class="btn btn-primary" id="cmd-start-btn">Run workflow ↗</button>
                <button type="button" class="btn btn-secondary" id="cmd-demo-btn">Try DEMO bakery site</button>
              </div>
              <small style="color:var(--muted);font-size:11px;display:block;margin-top:8px">Optional connections (GSC, GA4, WordPress, GitHub, AI BYOK) can be skipped for now. Advanced crawl settings stay hidden unless you switch to Expert Control.</small>
            </form>`
              : `
            <form id="cmd-run-form" class="cmd-form">
              <div class="cmd-context-pill">
                <span>Site: <strong>${escapeHtml(project.name)}</strong></span>
                <span class="badge">${escapeHtml(pctx?.inferredNiche || 'Inferred')}</span>
                ${project.isDemo ? '<span class="badge badge-demo">DEMO</span>' : ''}
              </div>
              <div class="field" style="margin-top:10px">
                <label class="sr-only" for="cmd-goal-active">Describe what SequenceSky should achieve</label>
                <textarea class="textarea" id="cmd-goal-active" required placeholder="Describe an outcome — e.g. Audit my site, build a content plan, or launch a guest-post campaign…"></textarea>
              </div>
              <div class="cmd-chip-row">
                ${GOAL_CHIPS.map((g) => `<button type="button" class="goal-chip" data-goal-chip="${escapeHtml(g)}">${escapeHtml(g)}</button>`).join('')}
              </div>
              <div class="cmd-actions">
                <button type="submit" class="btn btn-primary" id="cmd-run-btn" ${isRunning ? 'disabled' : ''}>${isRunning ? 'Running workflow…' : 'Run workflow ↗'}</button>
                ${isRunning ? `<button type="button" class="btn btn-danger btn-sm" id="cmd-cancel-btn">Cancel</button>` : ''}
                <a class="btn btn-secondary btn-sm" href="#/app/audit">Site & Audits</a>
              </div>
            </form>`
          }
        </div>

        <div class="cmd-avatar-panel" id="cmd-avatar-stage" data-mode="${currentAvatarState}">
          <div class="stage-top-meta">
            <span>Intelligence Avatar</span>
            <span id="cmd-avatar-pill">WebGL</span>
          </div>
          <canvas class="core-canvas" id="cmd-avatar-canvas" aria-label="SequenceSky interactive 3D Intelligence Avatar"></canvas>
          ${renderAvatarFallbackSvg()}
          <div class="stage-status-note" id="cmd-avatar-note">${escapeHtml(currentAvatarState)} · Tap to focus command bar</div>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Evidence Site Health</div>
          <div class="kpi-value ${latestAudit ? '' : 'unavail'}">${
            latestAudit ? `${latestAudit.pagesSucceeded}/${latestAudit.pagesAttempted} pages` : 'Not audited yet'
          }</div>
          <div class="kpi-sub">${latestAudit ? `${latestAudit.findings.length} finding(s) · ${latestAudit.isDemo ? 'DEMO' : 'Observed'}` : 'Run a workflow above'}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Approvals Waiting</div>
          <div class="kpi-value">${pendingApprovals.length}</div>
          <div class="kpi-sub"><a href="#/app/tasks" style="color:var(--cyan)">Review approvals →</a></div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Executable Tools</div>
          <div class="kpi-value">${toolCounts.local} <span style="font-size:14px;color:var(--muted);font-weight:500">/ ${toolCounts.total}</span></div>
          <div class="kpi-sub"><a href="#/app/tools" style="color:var(--cyan)">Inspect registry →</a></div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Connections Needed</div>
          <div class="kpi-value">${needsConnCount}</div>
          <div class="kpi-sub"><a href="#/app/integrations" style="color:var(--cyan)">Optional adapters →</a></div>
        </div>
      </div>

      <div class="app-grid-2">
        <div class="panel">
          <div class="panel-head">
            <div>
              <h2>Live Workflow Timeline</h2>
              <p>Persisted real events from the central orchestrator — zero fake thinking animations.</p>
            </div>
            ${activeRun ? `<span class="badge badge-${activeRun.status === 'completed' ? 'live' : activeRun.status === 'failed' ? 'critical' : activeRun.status === 'waiting_approval' ? 'medium' : 'cyan'}">${escapeHtml(statusLabel(activeRun.status))}</span>` : ''}
          </div>
          ${
            events.length === 0
              ? `<div class="empty-state" style="padding:22px"><p style="margin:0">Submit a goal above to watch real agent and tool events stream here.</p></div>`
              : `<div class="list-stack">${events
                  .map(
                    (ev) => `
                <div class="list-item" style="padding:10px 12px">
                  <div class="list-item-main">
                    <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
                      <span class="badge badge-${ev.type === 'failed' ? 'critical' : ev.type === 'completed' ? 'live' : ev.type === 'waiting_approval' ? 'medium' : 'cyan'}">${escapeHtml(statusLabel(ev.type))}</span>
                      <strong style="font-size:12px">${escapeHtml(ev.agentName)}</strong>
                      ${ev.toolId ? `<span class="code-snippet" style="padding:1px 5px;font-size:10px">${escapeHtml(ev.toolId)}</span>` : ''}
                    </div>
                    <div class="list-item-meta" style="color:var(--text-soft)">${escapeHtml(ev.message)}</div>
                  </div>
                  <small style="font-size:10px;color:var(--muted);white-space:nowrap">${escapeHtml(formatDate(ev.timestamp))}</small>
                </div>`,
                  )
                  .join('')}</div>`
          }
          ${
            activeRun && activeRun.blockers.length > 0
              ? `<div class="notice-bar warn" style="margin-top:12px;margin-bottom:0"><strong>Blockers / next actions:</strong> ${escapeHtml(activeRun.blockers[0])}</div>`
              : ''
          }
        </div>

        <div class="panel">
          <div class="panel-head">
            <div>
              <h2>Pending Decisions (${pendingApprovals.length})</h2>
              <p>Risky changes, sends, and spend stay paused until you approve.</p>
            </div>
            <a class="btn btn-ghost btn-sm" href="#/app/tasks">Open all →</a>
          </div>
          ${
            pendingApprovals.length === 0
              ? `<div class="empty-state" style="padding:22px"><p style="margin:0">No approvals waiting right now. Run a site audit or outreach workflow to queue decisions.</p></div>`
              : `<div class="list-stack">${pendingApprovals
                  .slice(0, 5)
                  .map(
                    (a) => `
                <div class="list-item" style="padding:10px 12px">
                  <div class="list-item-main">
                    <div style="display:flex;gap:6px;flex-wrap:wrap">
                      <span class="badge badge-${escapeHtml(a.severity)}">${escapeHtml(a.severity)}</span>
                      <strong style="font-size:13px">${escapeHtml(a.title)}</strong>
                    </div>
                    <div class="list-item-meta">${escapeHtml(a.pageUrl)}</div>
                  </div>
                  <a class="btn btn-secondary btn-sm" href="#/app/tasks">Review</a>
                </div>`,
                  )
                  .join('')}</div>`
          }
        </div>
      </div>
    `;

    // Mount avatar once per draw cycle (cleanly disposed on unmount)
    avatarCtrl?.dispose();
    avatarCtrl = null;
    const stage = container.querySelector('#cmd-avatar-stage') as HTMLElement | null;
    const canvas = container.querySelector('#cmd-avatar-canvas') as HTMLCanvasElement | null;
    const pill = container.querySelector('#cmd-avatar-pill');
    const note = container.querySelector('#cmd-avatar-note');
    if (stage && canvas) {
      const override = getState().settings.reducedMotionOverride;
      const reducedMotion =
        override === 'reduce' ? true : override === 'no-preference' ? false : window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      avatarCtrl = mountIntelligenceAvatar(stage, canvas, {
        initialState: currentAvatarState,
        reducedMotion,
        onTap: () => {
          const input = (container.querySelector('#cmd-goal-active') || container.querySelector('#cmd-goal')) as HTMLElement | null;
          input?.focus();
        },
        onStatusChange: ({ webgl, message }) => {
          if (pill) pill.textContent = webgl ? 'WebGL 3D' : '2D Fallback';
          if (note) note.textContent = message;
        },
      });
    }

    // Wire goal chips
    container.querySelectorAll<HTMLButtonElement>('[data-goal-chip]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ta = container.querySelector('#cmd-goal-active') as HTMLTextAreaElement | null;
        if (ta) {
          ta.value = btn.dataset.goalChip || '';
          ta.focus();
        }
      });
    });

    // First-run onboarding (one URL + one goal!)
    container.querySelector('#cmd-onboard-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const rawUrl = (container.querySelector('#cmd-url') as HTMLInputElement).value;
      const goal = (container.querySelector('#cmd-goal') as HTMLTextAreaElement).value.trim();
      const parsed = normalizeUrl(rawUrl);
      if (!parsed) {
        toast('Please enter a valid http:// or https:// website URL.', 'error');
        return;
      }
      const prj = {
        id: uid('prj'),
        name: parsed.origin.replace(/^https?:\/\//, ''),
        url: parsed.url,
        origin: parsed.origin,
        isDemo: false,
        niche: '',
        notes: `Onboarded from command goal: ${goal}`,
        createdAt: new Date().toISOString(),
        scope: {
          sameOriginOnly: true,
          maxPages: getState().settings.defaultMaxPages,
          delayMs: getState().settings.defaultCrawlDelayMs,
          respectRobots: true,
          includeSubpaths: '',
          scopeConfirmedAt: new Date().toISOString(),
        },
      };
      addProject(prj);
      toast(`Created project ${prj.name}. Running workflow…`, 'info');
      await runWorkflowForProject(prj.id, goal);
    });

    container.querySelector('#cmd-demo-btn')?.addEventListener('click', async () => {
      const demo = createDemoProject();
      toast('Loaded DEMO sample bakery site. Running full autonomous audit workflow…', 'info');
      await runWorkflowForProject(demo.id, 'Run a full SEO audit and prioritize technical fixes');
    });

    container.querySelector('#cmd-run-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!project) return;
      const goal = (container.querySelector('#cmd-goal-active') as HTMLTextAreaElement).value.trim();
      if (!goal) return;
      await runWorkflowForProject(project.id, goal);
    });

    container.querySelector('#cmd-cancel-btn')?.addEventListener('click', () => {
      cancelActiveWorkflow();
      toast('Cancelling workflow…', 'warning');
    });
  };

  const runWorkflowForProject = async (projectId: string, goal: string) => {
    try {
      const record = await executeGoalWorkflow({
        projectId,
        goal,
        forceFreshAudit: /audit|crawl/i.test(goal),
        onAvatarState: (st) => {
          currentAvatarState = st;
          avatarCtrl?.setState(st);
        },
      });
      toast(
        record.status === 'failed'
          ? 'Workflow completed with errors — inspect timeline.'
          : record.status === 'waiting_approval'
            ? 'Workflow ready — review pending approvals.'
            : 'Workflow completed with persisted evidence.',
        record.status === 'failed' ? 'warning' : 'success',
      );
      if (record.plan.intent === 'guest-post-campaign') {
        window.location.hash = '#/app/campaigns';
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Workflow failed', 'error');
    }
  };

  draw();
  unsubs.push(subscribeRuns(() => draw()));
  unsubs.push(subscribeWorkflowEvents(() => {
    // Lightweight avatar state sync without full tear-down when possible
    const latest = getWorkflowEvents()[0];
    if (latest) {
      const map: Record<string, AvatarState> = {
        queued: 'planning',
        started: 'executing',
        progress: 'researching',
        waiting_approval: 'waiting_approval',
        completed: 'success',
        failed: 'error',
        cancelled: 'warning',
        retrying: 'executing',
      };
      const st = map[latest.type] ?? 'listening';
      currentAvatarState = st;
      avatarCtrl?.setState(st);
    }
  }));

  return () => {
    avatarCtrl?.dispose();
    avatarCtrl = null;
    unsubs.forEach((fn) => fn());
  };
}
