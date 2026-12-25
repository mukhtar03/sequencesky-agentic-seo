import { invokeTool } from '../../tools/registry';
import { getLatestAuditForProject } from '../../core/store';
import { getUnifiedProjectContext } from '../../core/projectContext';
import type { AuditRun } from '../../types/domain';
import type { AgentDefinition, AgentToolTrace } from '../contracts';

export const aiSearchAgent: AgentDefinition = {
  id: 'ai-search',
  name: 'AI Search Intelligence Agent',
  shortName: 'AI Search',
  description: 'Audits AI crawler robots.txt access, entity consistency, and schema readiness honestly without guessing private AI rankings.',
  allowedTools: ['llmCrawlerAccess', 'entityProfile', 'aiSearchReport', 'citationEvidence', 'answerVisibilityImport'],
  async run({ ctx, shared }) {
    const toolCalls: AgentToolTrace[] = [];
    const evidence = [];
    const audit = (shared.auditRun as AuditRun | undefined) ?? getLatestAuditForProject(ctx.projectId);
    const pctx = getUnifiedProjectContext(ctx.projectId);

    const robotsRes = await invokeTool<{ robotsTxt: string }, { blockedCount: number }>('llmCrawlerAccess', {
      robotsTxt: audit?.robots.rawSnippet ?? '',
    }, ctx);
    toolCalls.push({ toolId: 'llmCrawlerAccess', ok: robotsRes.ok, summary: robotsRes.summary, latencyMs: robotsRes.latencyMs });
    evidence.push(...robotsRes.evidence);

    const entityRes = await invokeTool<{ brand: string; pages: unknown[] }, { schemaTypes: string[]; gaps: string[] }>('entityProfile', {
      brand: pctx?.project.name.replace(/\s*\(DEMO\)/i, '') || ctx.projectOrigin,
      pages: audit?.pages ?? [],
    }, ctx);
    toolCalls.push({ toolId: 'entityProfile', ok: entityRes.ok, summary: entityRes.summary, latencyMs: entityRes.latencyMs });
    evidence.push(...entityRes.evidence);

    const reportRes = await invokeTool('aiSearchReport', {
      blockedBots: robotsRes.data?.blockedCount ?? 0,
      schemaTypes: entityRes.data?.schemaTypes ?? [],
      gaps: entityRes.data?.gaps ?? [],
    }, ctx);
    toolCalls.push({ toolId: 'aiSearchReport', ok: reportRes.ok, summary: reportRes.summary, latencyMs: reportRes.latencyMs });
    evidence.push(...reportRes.evidence);

    return {
      department: 'ai-search',
      agentName: this.name,
      ok: true,
      summary: reportRes.summary,
      outputs: { robots: robotsRes.data, entity: entityRes.data, report: reportRes.data },
      evidence,
      toolCalls,
      blockers: [],
    };
  },
};
