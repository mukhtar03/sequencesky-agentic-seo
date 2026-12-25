import { invokeTool } from '../../tools/registry';
import { addAuditRun, getLatestAuditForProject, getState } from '../../core/store';
import { DEMO_SITE_ROBOTS } from '../../data/catalog';
import type { AuditRun } from '../../types/domain';
import type { AgentDefinition, AgentToolTrace } from '../contracts';

export const siteIntelligenceAgent: AgentDefinition = {
  id: 'site-intelligence',
  name: 'Site Intelligence Agent',
  shortName: 'Site Intel',
  description: 'Discovers robots.txt/sitemap, runs bounded crawl (or reuses/runs DEMO fixture), and builds page inventory.',
  allowedTools: ['discoverSite', 'crawlSite', 'parseRobots', 'detectCms', 'detectOrphanCandidates'],
  async run({ ctx, shared }) {
    const toolCalls: AgentToolTrace[] = [];
    const blockers: string[] = [];
    const evidence = [];

    const project = getState().projects.find((p) => p.id === ctx.projectId);
    const existingAudit = shared.auditRun as AuditRun | undefined ?? getLatestAuditForProject(ctx.projectId);

    let sitemapUrls: string[] = [];
    if (project?.isDemo) {
      const parsedRobots = await invokeTool<unknown, { sitemaps: string[] }>('parseRobots', { raw: DEMO_SITE_ROBOTS, url: `${ctx.projectOrigin}/robots.txt` }, ctx);
      toolCalls.push({ toolId: 'parseRobots', ok: parsedRobots.ok, summary: `${parsedRobots.summary} (DEMO fixture)`, latencyMs: parsedRobots.latencyMs });
      evidence.push(...parsedRobots.evidence);
      sitemapUrls = parsedRobots.data?.sitemaps ?? [];
    } else {
      const disc = await invokeTool<unknown, { sitemapUrls: string[] }>('discoverSite', { url: ctx.projectUrl }, ctx);
      toolCalls.push({ toolId: 'discoverSite', ok: disc.ok, summary: disc.summary, latencyMs: disc.latencyMs, error: disc.error });
      evidence.push(...disc.evidence);
      sitemapUrls = disc.data?.sitemapUrls ?? [];
    }

    let auditRun = existingAudit;
    if (!auditRun || shared.forceFreshAudit === true) {
      const crawled = await invokeTool<unknown, AuditRun>('crawlSite', { projectId: ctx.projectId }, ctx);
      toolCalls.push({ toolId: 'crawlSite', ok: crawled.ok, summary: crawled.summary, latencyMs: crawled.latencyMs, error: crawled.error });
      evidence.push(...crawled.evidence);
      if (crawled.ok && crawled.data) {
        auditRun = crawled.data;
        addAuditRun(auditRun);
      } else if (crawled.error) {
        blockers.push(crawled.error);
      }
    }

    const pages = auditRun?.pages ?? [];
    const orphans = await invokeTool('detectOrphanCandidates', { pages, sitemapUrls }, ctx);
    toolCalls.push({ toolId: 'detectOrphanCandidates', ok: orphans.ok, summary: orphans.summary, latencyMs: orphans.latencyMs });
    evidence.push(...orphans.evidence);

    if (auditRun) shared.auditRun = auditRun;
    if (auditRun && auditRun.pagesBlocked > 0 && auditRun.pagesSucceeded === 0) {
      blockers.push('All live fetch attempts were blocked by CORS/network policy. Use Paste/Upload HTML.');
    }

    return {
      department: 'site-intelligence',
      agentName: this.name,
      ok: Boolean(auditRun),
      summary: auditRun
        ? `${auditRun.pagesSucceeded}/${auditRun.pagesAttempted} pages analyzed (${auditRun.findings.length} findings).`
        : 'Could not obtain audit snapshot.',
      outputs: { auditRunId: auditRun?.id ?? null, pagesAnalyzed: auditRun?.pagesSucceeded ?? 0, orphans: orphans.data },
      evidence,
      toolCalls,
      blockers,
    };
  },
};
