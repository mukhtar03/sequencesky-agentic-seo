import { addActionItem, getActiveProject, getLatestAuditForProject } from '../../core/store';
import { escapeHtml, uid } from '../../core/utils';
import { toast } from '../../core/toast';

export function renderContent(container: HTMLElement): void {
  const project = getActiveProject();
  const audit = project ? getLatestAuditForProject(project.id) : null;
  const pages = audit ? audit.pages.filter((p) => !p.fetchError) : [];

  container.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">Department 04 · Content Intelligence</div>
        <h1>Content intelligence</h1>
        <p>Heading structure, raw-HTML word counts, metadata gaps, and internal link candidates derived strictly from real audited pages.</p>
      </div>
    </div>

    ${
      !project || pages.length === 0
        ? `<div class="empty-state"><h3>No audited pages available</h3><p>Run a site audit or paste/upload HTML in <a href="#/app/audit" style="color:var(--cyan);text-decoration:underline">Site Audit</a> to analyze page depth, headings, and internal links.</p></div>`
        : `
      ${audit?.isDemo ? '<div class="notice-bar warn"><strong>DEMO DATA:</strong> Content analysis below is derived from the embedded fictional bakery fixture.</div>' : ''}
      <div class="panel">
        <div class="panel-head">
          <div>
            <h2>Page Content Signals (${pages.length})</h2>
            <p>Raw static HTML counts only — client-side JS content is noted as uncertainty.</p>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Page</th>
                <th>Word Count</th>
                <th>H1</th>
                <th>Headings</th>
                <th>Internal Links</th>
                <th>Meta Desc</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              ${pages
                .map(
                  (p) => `
                <tr>
                  <td class="cell-url" style="max-width:220px">${escapeHtml(p.url)}</td>
                  <td>${p.wordCount < 120 ? `<span class="badge badge-medium">${p.wordCount} (thin)</span>` : p.wordCount}</td>
                  <td>${p.h1s.length === 1 ? '<span class="badge badge-live">1 H1</span>' : `<span class="badge badge-high">${p.h1s.length} H1</span>`}</td>
                  <td>${p.headings.length}</td>
                  <td>${p.internalLinkCount}</td>
                  <td>${p.metaDescription ? `${p.metaDescriptionLength} chars` : '<span class="badge badge-medium">Missing</span>'}</td>
                  <td><button type="button" class="btn btn-secondary btn-sm" data-brief-url="${escapeHtml(p.url)}">Draft brief task</button></td>
                </tr>
              `,
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>`
    }
  `;

  container.querySelectorAll<HTMLButtonElement>('[data-brief-url]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!project) return;
      const url = btn.dataset.briefUrl || project.url;
      const page = pages.find((p) => p.url === url);
      const now = new Date().toISOString();
      addActionItem({
        id: uid('act'),
        projectId: project.id,
        title: `Content refresh brief for ${url.replace(project.origin, '') || '/'}`,
        pageUrl: url,
        department: 'content-intelligence',
        severity: page && page.wordCount < 120 ? 'medium' : 'low',
        proposedAction: `Review search intent, expand thin sections (currently ${page?.wordCount ?? 0} words in static HTML), ensure one clear H1, and add contextual internal links.`,
        evidence: `Title: "${page?.title || 'missing'}", H1 count: ${page?.h1s.length ?? 0}, Words: ${page?.wordCount ?? 0}`,
        source: audit?.mode === 'imported-html' ? 'customer-import' : 'browser-crawl',
        riskAndImpact: 'Draft brief only — never auto-publishes without human approval.',
        status: 'draft',
        createdAt: now,
        updatedAt: now,
      });
      toast('Added content brief draft to Action Plan.', 'success');
    });
  });
}
