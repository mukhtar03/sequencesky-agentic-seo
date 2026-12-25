import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';
import { runDemoFixtureAudit, runLiveBrowserAudit } from '../../audit/crawler';
import { getState } from '../../core/store';
import type { AuditRun } from '../../types/domain';

export interface CrawlSiteInput { projectId?: string; useDemoIfDemo?: boolean; }

export const crawlSiteTool: ToolDefinition<CrawlSiteInput, AuditRun> = {
  id: 'crawlSite',
  name: 'Crawl Site (Bounded)',
  ownerAgent: 'site-intelligence',
  description: 'Runs bounded same-origin crawl (or live-parses embedded DEMO fixture when project is marked demo) inside a Web Worker.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Uses existing Web Worker crawler with robots.txt, rate limit & page caps.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'browser-crawl',
  inputSchemaSummary: '{ projectId?: string }',
  outputSchemaSummary: 'AuditRun',
  limitations: ['Respects CORS, robots.txt, and max page caps; does not execute target-site JS.'],
  testRef: 'tests/orchestrator.test.ts',
  sourcePath: 'src/tools/site/crawlSite.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const project = getState().projects.find((p) => p.id === (input.projectId || ctx.projectId));
      if (!project) return { ok: false, data: null as unknown as AuditRun, evidence: [], summary: 'Project not found', warnings: [], error: 'Project not found' };
      const run = project.isDemo
        ? await runDemoFixtureAudit(project, (u) => ctx.emitProgress?.(u.message, Math.round((u.completed / Math.max(u.total, 1)) * 100)))
        : await runLiveBrowserAudit(project, (u) => ctx.emitProgress?.(u.message, Math.round((u.completed / Math.max(u.total, 1)) * 100)), ctx.signal);
      return {
        ok: true,
        data: run,
        evidence: [makeEvidence({ sourceType: run.isDemo ? 'heuristic' : 'browser-crawl', sourceName: run.isDemo ? 'DEMO Fixture Parser' : 'Browser Crawler', sourceUrl: project.url, confidence: run.isDemo ? 0.5 : 0.9, confidenceReason: run.isDemo ? 'Parsed live from embedded DEMO fixture' : `Analyzed ${run.pagesSucceeded}/${run.pagesAttempted} accessible pages`, rawRef: `AuditRun:${run.id} (${run.findings.length} findings)`, projectId: ctx.projectId, affectedEntity: project.origin })],
        summary: `${run.pagesSucceeded}/${run.pagesAttempted} pages analyzed (${run.pagesBlocked} blocked), ${run.findings.length} findings.`,
        warnings: run.pagesBlocked > 0 ? [`${run.pagesBlocked} page(s) blocked by CORS, robots.txt, or HTTP errors.`] : [],
      };
    });
  },
};
