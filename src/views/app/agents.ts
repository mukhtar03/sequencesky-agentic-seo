import { addAgentTask, getActiveProject, getState, updateAgentTaskStatus } from '../../core/store';
import { DEPARTMENTS } from '../../data/catalog';
import { AUTONOMY_LABELS, type AutonomyLevel, type DepartmentId } from '../../types/domain';
import { escapeHtml, formatDate, statusLabel, uid } from '../../core/utils';
import { toast } from '../../core/toast';

export function renderAgents(container: HTMLElement): void {
  const project = getActiveProject();
  const state = getState();
  const tasks = project ? state.tasks.filter((t) => t.projectId === project.id) : state.tasks;

  container.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">Orchestrator & Specialist Departments</div>
        <h1>Agent command center</h1>
        <p>Coordinate structured tasks across all eight departments with explicit autonomy levels (defaulting to read-only). No autonomous AI calls run without BYOK backend integration.</p>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head">
        <div>
          <h2>Plan a structured agent task</h2>
          <p>Creates a traceable task record tied to the active project, department, and permission level.</p>
        </div>
        <span class="badge">Planner (No live LLM call)</span>
      </div>
      <form id="agent-task-form">
        <div class="field">
          <label for="at-goal">Goal / outcome</label>
          <input class="input" id="at-goal" required placeholder="Audit homepage technical signals and propose safe title/meta updates">
        </div>
        <div class="form-row">
          <div class="field">
            <label for="at-dept">Assigned department</label>
            <select class="select" id="at-dept">
              ${DEPARTMENTS.map((d) => `<option value="${d.id}">${escapeHtml(d.num)} · ${escapeHtml(d.name)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="at-auto">Autonomy level</label>
            <select class="select" id="at-auto">
              ${([1, 2, 3, 4, 5] as AutonomyLevel[])
                .map((lvl) => `<option value="${lvl}" ${lvl === 2 ? 'selected' : ''}>L${lvl} — ${escapeHtml(AUTONOMY_LABELS[lvl].name)}</option>`)
                .join('')}
            </select>
          </div>
        </div>
        <div class="field">
          <label for="at-scope">Inputs / scope reference</label>
          <input class="input" id="at-scope" placeholder="e.g. Latest browser audit, GSC CSV export, /pricing page">
        </div>
        <div class="page-actions">
          <button type="submit" class="btn btn-primary btn-sm" ${project ? '' : 'disabled'}>Create task record</button>
          ${!project ? '<span style="font-size:12px;color:var(--amber)">Create a project first in Projects.</span>' : ''}
        </div>
      </form>
    </div>

    <div class="panel">
      <div class="panel-head">
        <div>
          <h2>Task timeline (${tasks.length})</h2>
          <p>Shared structured task ledger across departments.</p>
        </div>
      </div>
      ${
        tasks.length === 0
          ? `<div class="empty-state"><h3>No tasks planned yet</h3><p>Submit a goal above to log a structured, permission-scoped task.</p></div>`
          : `<div class="list-stack">${tasks
              .map((t) => {
                const dept = DEPARTMENTS.find((d) => d.id === t.department);
                return `
              <div class="list-item">
                <div class="list-item-main">
                  <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px">
                    <span class="badge badge-accent">${escapeHtml(dept?.shortName ?? t.department)}</span>
                    <span class="badge">L${t.autonomyLevel} · ${escapeHtml(AUTONOMY_LABELS[t.autonomyLevel].name)}</span>
                    <span class="badge badge-${t.status === 'approved' || t.status === 'verified' ? 'live' : 'cyan'}">${escapeHtml(statusLabel(t.status))}</span>
                    ${t.approvalRequired ? '<span class="badge badge-medium">Approval required</span>' : ''}
                  </div>
                  <p class="list-item-title">${escapeHtml(t.goal)}</p>
                  <div class="list-item-meta">Scope: ${escapeHtml(t.scope || 'Active project')} · Created ${escapeHtml(formatDate(t.createdAt))} · ID: ${escapeHtml(t.id)}</div>
                </div>
                <div class="page-actions">
                  ${t.status === 'planned' ? `<button type="button" class="btn btn-primary btn-sm" data-tsk-up="approved" data-tsk-id="${escapeHtml(t.id)}">Approve plan</button>` : ''}
                </div>
              </div>`;
              })
              .join('')}</div>`
      }
    </div>
  `;

  container.querySelector('#agent-task-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!project) return;
    const goal = (container.querySelector('#at-goal') as HTMLInputElement).value.trim();
    const department = (container.querySelector('#at-dept') as HTMLSelectElement).value as DepartmentId;
    const autonomyLevel = Number((container.querySelector('#at-auto') as HTMLSelectElement).value) as AutonomyLevel;
    const scope = (container.querySelector('#at-scope') as HTMLInputElement).value.trim();
    const now = new Date().toISOString();

    addAgentTask({
      id: uid('tsk'),
      projectId: project.id,
      goal,
      scope: scope || project.url,
      department,
      autonomyLevel,
      status: 'planned',
      approvalRequired: autonomyLevel >= 3,
      inputsRef: scope || 'active-project',
      outputSummary: 'Task planned locally; live agent execution requires connected backend + BYOK.',
      errorOrRetry: 'None',
      createdAt: now,
      updatedAt: now,
    });
    toast('Structured task record created.', 'success');
  });

  container.querySelectorAll<HTMLButtonElement>('[data-tsk-up]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.tskId;
      if (!id) return;
      updateAgentTaskStatus(id, 'approved', 'Plan approved by human reviewer.');
      toast('Task plan approved.', 'success');
    });
  });
}
