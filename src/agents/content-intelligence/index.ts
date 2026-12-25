import { invokeTool } from '../../tools/registry';
import { getLatestAuditForProject, getState } from '../../core/store';
import { getUnifiedProjectContext } from '../../core/projectContext';
import type { AuditRun } from '../../types/domain';
import type { AgentDefinition, AgentToolTrace } from '../contracts';

export const contentIntelligenceAgent: AgentDefinition = {
  id: 'content-intelligence',
  name: 'Content Intelligence Agent',
  shortName: 'Content Intel',
  description: 'Builds topical map, content briefs, thin/image checks, internal-link candidates, and gap analysis.',
  allowedTools: ['detectThinContent', 'detectImageIssues', 'topicalMap', 'internalLinkSuggestions', 'contentBrief', 'contentGap', 'schemaGenerator'],
  async run({ ctx, shared, goal }) {
    const toolCalls: AgentToolTrace[] = [];
    const evidence = [];
    const audit = (shared.auditRun as AuditRun | undefined) ?? getLatestAuditForProject(ctx.projectId);
    const pages = audit?.pages ?? [];
    const gsc = getState().gscImports.find((g) => g.projectId === ctx.projectId);
    const pctx = getUnifiedProjectContext(ctx.projectId);

    const thin = await invokeTool('detectThinContent', { pages }, ctx);
    toolCalls.push({ toolId: 'detectThinContent', ok: thin.ok, summary: thin.summary, latencyMs: thin.latencyMs });
    evidence.push(...thin.evidence);

    const imgs = await invokeTool('detectImageIssues', { pages }, ctx);
    toolCalls.push({ toolId: 'detectImageIssues', ok: imgs.ok, summary: imgs.summary, latencyMs: imgs.latencyMs });
    evidence.push(...imgs.evidence);

    const map = await invokeTool('topicalMap', { pages }, ctx);
    toolCalls.push({ toolId: 'topicalMap', ok: map.ok, summary: map.summary, latencyMs: map.latencyMs });
    evidence.push(...map.evidence);

    const links = await invokeTool('internalLinkSuggestions', { pages }, ctx);
    toolCalls.push({ toolId: 'internalLinkSuggestions', ok: links.ok, summary: links.summary, latencyMs: links.latencyMs });
    evidence.push(...links.evidence);

    const gap = await invokeTool('contentGap', { queries: gsc?.rows ?? [], pages }, ctx);
    toolCalls.push({ toolId: 'contentGap', ok: gap.ok, summary: gap.summary, latencyMs: gap.latencyMs });
    evidence.push(...gap.evidence);

    const brief = await invokeTool('contentBrief', {
      topic: goal || pctx?.inferredNiche || 'Primary landing page',
      targetUrl: ctx.projectUrl,
      existingUrls: pages.slice(0, 5).map((p) => p.url),
      niche: pctx?.inferredNiche,
    }, ctx);
    toolCalls.push({ toolId: 'contentBrief', ok: brief.ok, summary: brief.summary, latencyMs: brief.latencyMs });
    evidence.push(...brief.evidence);

    return {
      department: 'content-intelligence',
      agentName: this.name,
      ok: true,
      summary: `Built topical map, internal-link candidates, content-gap check, and draft brief.`,
      outputs: { thin: thin.data, images: imgs.data, topicalMap: map.data, internalLinks: links.data, gaps: gap.data, brief: brief.data },
      evidence,
      toolCalls,
      blockers: [],
    };
  },
};
