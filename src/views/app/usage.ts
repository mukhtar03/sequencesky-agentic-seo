import { getState, updateSettings } from '../../core/store';
import { toast } from '../../core/toast';

export function renderUsage(container: HTMLElement): void {
  const s = getState().settings;
  container.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">Customer Controls & Guardrails</div>
        <h1>Usage & limits</h1>
        <p>Configure local browser audit safeguards. External AI and SEO provider limits are controlled by your own provider accounts.</p>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Browser Audit Compute</div><div class="kpi-value">Local</div><div class="kpi-sub">Runs in your device Web Worker</div></div>
      <div class="kpi-card"><div class="kpi-label">AI Provider Billing</div><div class="kpi-value">BYOK</div><div class="kpi-sub">Not connected yet</div></div>
      <div class="kpi-card"><div class="kpi-label">Default Max Pages</div><div class="kpi-value">${s.defaultMaxPages}</div><div class="kpi-sub">Hard browser safety cap: 50</div></div>
      <div class="kpi-card"><div class="kpi-label">Autopilot Writes</div><div class="kpi-value">OFF</div><div class="kpi-sub">Human approval mandatory</div></div>
    </div>

    <div class="panel">
      <div class="panel-head">
        <div>
          <h2>Default execution safeguards</h2>
          <p>Applied when creating new projects and planning future backend jobs.</p>
        </div>
      </div>
      <form id="usage-form">
        <div class="form-row">
          <div class="field"><label for="u-max">Default max pages per browser crawl</label><input class="input" id="u-max" type="number" min="1" max="50" value="${s.defaultMaxPages}"></div>
          <div class="field"><label for="u-delay">Default request delay (ms)</label><input class="input" id="u-delay" type="number" min="100" max="5000" step="100" value="${s.defaultCrawlDelayMs}"></div>
        </div>
        <div class="form-row">
          <div class="field"><label for="u-conc">Proposed concurrent workflows</label><input class="input" id="u-conc" type="number" min="1" max="10" value="${s.concurrentWorkflows}"></div>
          <div class="field"><label for="u-calls">Proposed model calls per task</label><input class="input" id="u-calls" type="number" min="1" max="200" value="${s.modelCallsPerTask}"></div>
        </div>
        <div class="form-row">
          <div class="field"><label for="u-ret">Automatic retries (planned)</label><input class="input" id="u-ret" type="number" min="0" max="5" value="${s.autoRetries}"></div>
          <div class="field"><label for="u-time">Task timeout (minutes, planned)</label><input class="input" id="u-time" type="number" min="1" max="60" value="${s.taskTimeoutMinutes}"></div>
        </div>
        <button type="submit" class="btn btn-primary btn-sm">Save guardrails</button>
      </form>
    </div>
  `;

  container.querySelector('#usage-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    updateSettings({
      defaultMaxPages: Math.min(50, Math.max(1, Number((container.querySelector('#u-max') as HTMLInputElement).value) || 10)),
      defaultCrawlDelayMs: Math.min(5000, Math.max(100, Number((container.querySelector('#u-delay') as HTMLInputElement).value) || 600)),
      concurrentWorkflows: Math.min(10, Math.max(1, Number((container.querySelector('#u-conc') as HTMLInputElement).value) || 3)),
      modelCallsPerTask: Math.min(200, Math.max(1, Number((container.querySelector('#u-calls') as HTMLInputElement).value) || 30)),
      autoRetries: Math.min(5, Math.max(0, Number((container.querySelector('#u-ret') as HTMLInputElement).value) || 2)),
      taskTimeoutMinutes: Math.min(60, Math.max(1, Number((container.querySelector('#u-time') as HTMLInputElement).value) || 10)),
    });
    toast('Safeguard defaults saved.', 'success');
  });
}
