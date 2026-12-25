import { EVIDENCE_LABELS, type ActionPlanItem, type AuditRun, type Project } from '../types/domain';
import { escapeCsvCell, escapeHtml, formatDate, statusLabel } from '../core/utils';

export function exportAuditJson(project: Project, run: AuditRun, actions: ActionPlanItem[]): string {
  const projectActions = actions.filter((a) => a.projectId === project.id);
  return JSON.stringify(
    {
      generator: 'SequenceSky Agentic SEO MVP',
      generatedAt: new Date().toISOString(),
      isDemoData: run.isDemo,
      project: {
        name: project.name,
        url: project.url,
        scope: project.scope,
      },
      audit: {
        id: run.id,
        mode: run.mode,
        startedAt: run.startedAt,
        completedAt: run.completedAt,
        pagesAttempted: run.pagesAttempted,
        pagesSucceeded: run.pagesSucceeded,
        pagesBlocked: run.pagesBlocked,
        notes: run.notes,
        robots: run.robots,
      },
      pages: run.pages,
      findings: run.findings,
      actionPlan: projectActions,
    },
    null,
    2,
  );
}

export function exportAuditCsv(run: AuditRun): string {
  const headers = [
    'Severity',
    'Rule ID',
    'Department',
    'Page URL',
    'Title',
    'Observed',
    'Evidence',
    'Source',
    'Why It Matters',
    'Proposed Action',
    'Risk & Impact',
    'Uncertainty',
    'Action Status',
    'Is Demo Data',
  ];
  const rows = run.findings.map((f) => [
    f.severity,
    f.ruleId,
    f.department,
    f.pageUrl,
    f.title,
    f.observed,
    f.evidence,
    EVIDENCE_LABELS[f.source],
    f.whyItMatters,
    f.proposedAction,
    f.riskAndImpact,
    f.uncertainty,
    statusLabel(f.actionStatus),
    run.isDemo ? 'YES (DEMO)' : 'NO',
  ]);
  return [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ].join('\n');
}

export function exportAuditHtml(project: Project, run: AuditRun, actions: ActionPlanItem[]): string {
  const projectActions = actions.filter((a) => a.projectId === project.id);
  const findingsHtml = run.findings
    .map(
      (f) => `
      <tr>
        <td><span class="sev sev-${escapeHtml(f.severity)}">${escapeHtml(f.severity.toUpperCase())}</span></td>
        <td>
          <strong>${escapeHtml(f.title)}</strong>
          <div class="muted">${escapeHtml(f.pageUrl)}</div>
          <div class="note"><b>Observed:</b> ${escapeHtml(f.observed)}</div>
          <div class="note"><b>Evidence:</b> <code>${escapeHtml(f.evidence)}</code></div>
          <div class="note"><b>Proposed:</b> ${escapeHtml(f.proposedAction)}</div>
          <div class="note"><b>Uncertainty:</b> ${escapeHtml(f.uncertainty)}</div>
        </td>
        <td>${escapeHtml(EVIDENCE_LABELS[f.source])}</td>
        <td>${escapeHtml(statusLabel(f.actionStatus))}</td>
      </tr>`,
    )
    .join('');

  const actionsHtml =
    projectActions.length === 0
      ? '<p class="muted">No action plan items added yet.</p>'
      : `<table><thead><tr><th>Title</th><th>Page</th><th>Status</th><th>Decision Note</th></tr></thead><tbody>${projectActions
          .map(
            (a) =>
              `<tr><td>${escapeHtml(a.title)}</td><td>${escapeHtml(a.pageUrl)}</td><td>${escapeHtml(
                statusLabel(a.status),
              )}</td><td>${escapeHtml(a.decisionNote || '—')}</td></tr>`,
          )
          .join('')}</tbody></table>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>SequenceSky Audit Report — ${escapeHtml(project.name)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; background: #0a0810; color: #f4f0fa; margin: 0; padding: 40px 24px; line-height: 1.55; }
  .wrap { max-width: 1080px; margin: 0 auto; }
  h1, h2 { margin: 0 0 12px; letter-spacing: -0.02em; }
  .demo { background: #3b2a08; border: 1px solid #d97706; color: #fde68a; padding: 12px 16px; border-radius: 6px; margin-bottom: 24px; font-size: 13px; }
  .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin: 24px 0; }
  .card { background: #14111f; border: 1px solid rgba(255,255,255,0.12); border-radius: 8px; padding: 16px; }
  .card small { color: #a39ab5; display: block; font-size: 12px; }
  .card strong { font-size: 26px; display: block; margin-top: 6px; }
  table { width: 100%; border-collapse: collapse; margin: 16px 0 36px; background: #12101c; border: 1px solid rgba(255,255,255,0.1); }
  th, td { text-align: left; padding: 12px 14px; border-bottom: 1px solid rgba(255,255,255,0.08); vertical-align: top; font-size: 13px; }
  th { color: #b7abcc; font-weight: 600; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; }
  .muted { color: #9c92ae; font-size: 12px; margin-top: 4px; word-break: break-all; }
  .note { margin-top: 6px; font-size: 12px; color: #dad2e8; }
  code { background: rgba(255,255,255,0.08); padding: 1px 5px; border-radius: 4px; font-size: 11px; word-break: break-all; }
  .sev { display: inline-block; font-size: 10px; font-weight: 700; padding: 3px 8px; border-radius: 4px; letter-spacing: 0.05em; }
  .sev-critical { background: rgba(239,68,68,.2); color: #fca5a5; }
  .sev-high { background: rgba(249,115,22,.2); color: #fdba74; }
  .sev-medium { background: rgba(234,179,8,.18); color: #fde047; }
  .sev-low { background: rgba(56,189,248,.18); color: #bae6fd; }
  .sev-info { background: rgba(167,139,250,.18); color: #ddd6fe; }
</style>
</head>
<body>
  <div class="wrap">
    <h1>SequenceSky Evidence Audit Report</h1>
    <p class="muted">Project: ${escapeHtml(project.name)} (${escapeHtml(project.url)}) · Mode: ${escapeHtml(run.mode)} · Completed: ${escapeHtml(formatDate(run.completedAt))}</p>
    ${run.isDemo ? '<div class="demo"><strong>DEMO DATA:</strong> This report was generated from an embedded sample fixture, not a live customer website.</div>' : ''}
    <div class="cards">
      <div class="card"><small>Pages Attempted</small><strong>${run.pagesAttempted}</strong></div>
      <div class="card"><small>Pages Analyzed</small><strong>${run.pagesSucceeded}</strong></div>
      <div class="card"><small>Blocked / Errors</small><strong>${run.pagesBlocked}</strong></div>
      <div class="card"><small>Evidence Findings</small><strong>${run.findings.length}</strong></div>
    </div>
    <h2>Findings (${run.findings.length})</h2>
    <table>
      <thead><tr><th>Severity</th><th>Finding & Evidence</th><th>Source</th><th>Status</th></tr></thead>
      <tbody>${findingsHtml || '<tr><td colspan="4">No findings generated.</td></tr>'}</tbody>
    </table>
    <h2>Action Plan & Approvals (${projectActions.length})</h2>
    ${actionsHtml}
    <h2>Scope & Limitations</h2>
    <ul>${run.notes.map((n) => `<li>${escapeHtml(n)}</li>`).join('')}</ul>
  </div>
</body>
</html>`;
}
