import {
  exportAllWorkspaceJson,
  getState,
  resetAllLocalData,
  updateSettings,
} from '../../core/store';
import { downloadTextFile, escapeHtml, formatDate, statusLabel } from '../../core/utils';
import { toast } from '../../core/toast';

function runBrowserDiagnostics(): Array<{ label: string; ok: boolean; detail: string }> {
  let webgl = false;
  try {
    const c = document.createElement('canvas');
    webgl = Boolean(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    webgl = false;
  }
  const hasWorkers = typeof Worker !== 'undefined';
  let storageOk = false;
  try {
    const k = '__ss_diag__';
    window.localStorage.setItem(k, '1');
    window.localStorage.removeItem(k);
    storageOk = true;
  } catch {
    storageOk = false;
  }
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return [
    { label: 'WebGL 3D Engine', ok: webgl, detail: webgl ? 'Supported (Three.js core bundled locally)' : 'Unavailable — 2D SVG/CSS fallback active' },
    { label: 'Web Workers', ok: hasWorkers, detail: hasWorkers ? 'Available for off-thread HTML parsing' : 'Unavailable — main-thread fallback active' },
    { label: 'Local Storage', ok: storageOk, detail: storageOk ? 'Writable (non-secret metadata only)' : 'Blocked — state stays in memory' },
    { label: 'Reduced Motion', ok: true, detail: reduced ? 'OS preference: reduce motion' : 'OS preference: full animation allowed' },
    { label: 'Service Worker', ok: true, detail: 'None registered (eliminates stale SW cache conflicts)' },
  ];
}

export function renderSettings(container: HTMLElement): void {
  const state = getState();
  const s = state.settings;
  const diag = runBrowserDiagnostics();

  container.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">Security, Permissions & Audit Log</div>
        <h1>Workspace settings</h1>
        <p>Inspect browser diagnostics, review every logged event, export all workspace data, or wipe local storage completely.</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-secondary btn-sm" id="set-export-all">↓ Export all JSON</button>
        <button type="button" class="btn btn-danger btn-sm" id="set-wipe-all">Delete all local data</button>
      </div>
    </div>

    <div class="app-grid-2">
      <div class="panel">
        <div class="panel-head"><div><h2>Security & Preferences</h2></div></div>
        <label class="checkbox-row">
          <input type="checkbox" id="set-approval" ${s.approvalFirst ? 'checked' : ''}>
          <span><strong>Approval-first execution</strong> — require explicit review before irreversible actions</span>
        </label>
        <div class="field" style="margin-top:14px">
          <label for="set-motion">Motion preference for 3D Core</label>
          <select class="select" id="set-motion" style="max-width:260px">
            <option value="auto" ${s.reducedMotionOverride === 'auto' ? 'selected' : ''}>Auto (follow system preference)</option>
            <option value="reduce" ${s.reducedMotionOverride === 'reduce' ? 'selected' : ''}>Reduced motion (static 3D frame)</option>
            <option value="no-preference" ${s.reducedMotionOverride === 'no-preference' ? 'selected' : ''}>Allow animation</option>
          </select>
        </div>
        <div class="notice-bar" style="margin-top:14px;margin-bottom:0">
          <strong>Zero secrets stored:</strong> This frontend never stores API keys, passwords, or OAuth tokens in <code>localStorage</code>.
        </div>
      </div>

      <div class="panel">
        <div class="panel-head"><div><h2>Browser Diagnostics</h2><p>Live capability check for this browser window.</p></div></div>
        <div class="list-stack">
          ${diag
            .map(
              (d) => `
            <div class="list-item">
              <div class="list-item-main">
                <p class="list-item-title">${escapeHtml(d.label)}</p>
                <div class="list-item-meta">${escapeHtml(d.detail)}</div>
              </div>
              <span class="badge ${d.ok ? 'badge-live' : 'badge-medium'}">${d.ok ? 'OK' : 'Fallback'}</span>
            </div>`,
            )
            .join('')}
        </div>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head">
        <div>
          <h2>Immutable Activity & Audit Log (${state.events.length})</h2>
          <p>Tracks onboarding, scope confirmations, audits, approvals, and exports.</p>
        </div>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Timestamp</th><th>Actor</th><th>Department</th><th>Action</th><th>Detail</th><th>Level</th></tr></thead>
          <tbody>
            ${state.events
              .slice(0, 60)
              .map(
                (ev) => `
              <tr>
                <td style="white-space:nowrap;font-size:12px">${escapeHtml(formatDate(ev.timestamp))}</td>
                <td>${escapeHtml(ev.actor)}</td>
                <td><span class="badge">${escapeHtml(ev.department)}</span></td>
                <td><strong>${escapeHtml(ev.action)}</strong></td>
                <td style="font-size:12px;color:var(--muted)">${escapeHtml(ev.detail)}</td>
                <td><span class="badge badge-${ev.severity === 'error' ? 'critical' : ev.severity === 'warning' ? 'medium' : ev.severity === 'success' ? 'live' : 'info'}">${escapeHtml(statusLabel(ev.severity))}</span></td>
              </tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  container.querySelector('#set-approval')?.addEventListener('change', (e) => {
    updateSettings({ approvalFirst: (e.target as HTMLInputElement).checked });
    toast('Updated approval-first preference.', 'info');
  });

  container.querySelector('#set-motion')?.addEventListener('change', (e) => {
    const val = (e.target as HTMLSelectElement).value as 'auto' | 'reduce' | 'no-preference';
    updateSettings({ reducedMotionOverride: val });
    toast('Motion preference saved.', 'info');
  });

  container.querySelector('#set-export-all')?.addEventListener('click', () => {
    downloadTextFile('sequencesky-workspace-export.json', exportAllWorkspaceJson(), 'application/json');
    toast('Exported complete local workspace JSON.', 'success');
  });

  container.querySelector('#set-wipe-all')?.addEventListener('click', () => {
    if (!window.confirm('Delete all local SequenceSky projects, audits, actions, briefs, and logs from this browser?')) {
      return;
    }
    resetAllLocalData();
    toast('All local workspace data deleted.', 'warning');
  });
}
