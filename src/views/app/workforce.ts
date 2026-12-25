import { ALL_AGENTS } from '../../agents/orchestrator/agentRegistry';
import { getOrchestratorRuns, executeGoalWorkflow } from '../../agents/orchestrator/workflowEngine';
import { getActiveProject } from '../../core/store';
import { escapeHtml, statusLabel } from '../../core/utils';
import { toast } from '../../core/toast';

export function renderWorkforce(container: HTMLElement): void {
  const project = getActiveProject();
  const runs = project ? getOrchestratorRuns(project.id) : getOrchestratorRuns();

  container.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">System View · Executable Agent Workforce</div>
        <h1>Workforce (8 specialist agents)</h1>
        <p>Every agent executes real registered tools. Status reflects actual persisted workflow runs — zero decorative online dots.</p>
      </div>
    </div>

    <div class="app-grid-2">
      ${ALL_AGENTS.map((agent) => {
        const agentRuns = runs.flatMap((r) => r.results.filter((res) => res.department === agent.id));
        const last = agentRuns[agentRuns.length - 1] ?? null;
        const statusText = !last
          ? 'Ready (no runs yet)'
          : !last.ok
            ? 'Degraded'
            : last.needsApproval
              ? 'Waiting approval'
              : last.blockers.length > 0
                ? 'Needs connection'
                : 'Verified local run';
        const badgeCls = !last ? '' : !last.ok ? 'badge-critical' : last.needsApproval ? 'badge-medium' : last.blockers.length ? 'badge-cyan' : 'badge-live';

        return `
          <div class="panel" style="margin-bottom:0">
            <div class="panel-head">
              <div>
                <h3>${escapeHtml(agent.name)}</h3>
                <p>${escapeHtml(agent.description)}</p>
              </div>
              <span class="badge ${badgeCls}">${escapeHtml(statusText)}</span>
            </div>
            <div style="font-size:12px;color:var(--muted);margin-bottom:10px">
              <strong>Allowed tools (${agent.allowedTools.length}):</strong>
              <div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:6px">
                ${agent.allowedTools.map((t) => `<span class="code-snippet" style="padding:2px 6px;font-size:10px">${escapeHtml(t)}</span>`).join('')}
              </div>
            </div>
            ${
              last
                ? `<div style="border-top:1px solid var(--line);padding-top:10px;margin-top:10px;font-size:12px">
                     <div><strong>Last output:</strong> ${escapeHtml(last.summary)}</div>
                     <div style="color:var(--muted);margin-top:4px">${last.toolCalls.length} tool call(s) · ${last.evidence.length} evidence item(s)${last.blockers.length ? ` · Blocker: ${escapeHtml(last.blockers[0])}` : ''}</div>
                   </div>`
                : `<div style="border-top:1px solid var(--line);padding-top:10px;margin-top:10px;font-size:12px;color:var(--muted)">No workflow execution recorded for this agent yet.</div>`
            }
            <div style="margin-top:12px">
              <button type="button" class="btn btn-secondary btn-sm" data-run-dept="${agent.id}" ${project ? '' : 'disabled'}>Run via orchestrator</button>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;

  const deptGoals: Record<string, string> = {
    'site-intelligence': 'Run a full SEO audit',
    'search-intelligence': 'Analyze Search Console opportunities and CTR gaps',
    'technical-seo': 'Find technical SEO fixes and queue approvals',
    'content-intelligence': 'Build a content plan with briefs and internal links',
    'authority-pr': 'Run guest-post outreach campaign and PR research',
    'ai-search': 'Check AI-search crawler access and entity readiness',
    'performance-learning': 'Review performance digest and snapshot changes',
    'marketplace-ops': 'Create a guest-post campaign brief from project context',
  };

  container.querySelectorAll<HTMLButtonElement>('[data-run-dept]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!project) return;
      const dept = btn.dataset.runDept || 'site-intelligence';
      toast(`Running ${statusLabel(dept)} workflow…`, 'info');
      await executeGoalWorkflow({ projectId: project.id, goal: deptGoals[dept] || 'Run a full SEO audit' });
      renderWorkforce(container);
    });
  });
}
