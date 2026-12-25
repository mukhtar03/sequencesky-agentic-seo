import { invokeTool } from '../../tools/registry';
import { getState } from '../../core/store';
import type { AuditRun } from '../../types/domain';
import type { AgentDefinition, AgentToolTrace } from '../contracts';

export const searchIntelligenceAgent: AgentDefinition = {
  id: 'search-intelligence',
  name: 'Search Intelligence Agent',
  shortName: 'Search Intel',
  description: 'Clusters real imported Search Console queries, scores CTR opportunities, and maps queries to audited pages.',
  allowedTools: ['importGscCsv', 'keywordCluster', 'queryPageMapper', 'opportunityScorer', 'googleSearchConsole', 'googleAnalytics'],
  async run({ ctx, shared }) {
    const toolCalls: AgentToolTrace[] = [];
    const evidence = [];
    const needsConnection: string[] = [];
    const gsc = getState().gscImports.find((g) => g.projectId === ctx.projectId);
    const audit = shared.auditRun as AuditRun | undefined;

    if (!gsc) {
      needsConnection.push('conn-gsc');
      return {
        department: 'search-intelligence',
        agentName: this.name,
        ok: true,
        summary: 'No Search Console data connected or imported yet — marked Unavailable (zero fake metrics).',
        outputs: { connected: false, opportunities: [] },
        evidence: [],
        toolCalls,
        blockers: ['Import a Google Search Console CSV or connect GSC OAuth to unlock query opportunities.'],
        needsConnection,
      };
    }

    const opp = await invokeTool('opportunityScorer', { rows: gsc.rows }, ctx);
    toolCalls.push({ toolId: 'opportunityScorer', ok: opp.ok, summary: opp.summary, latencyMs: opp.latencyMs });
    evidence.push(...opp.evidence);

    const cluster = await invokeTool('keywordCluster', { queries: gsc.rows.map((r) => r.dimension) }, ctx);
    toolCalls.push({ toolId: 'keywordCluster', ok: cluster.ok, summary: cluster.summary, latencyMs: cluster.latencyMs });
    evidence.push(...cluster.evidence);

    const mapper = await invokeTool('queryPageMapper', { rows: gsc.rows, pages: audit?.pages ?? [] }, ctx);
    toolCalls.push({ toolId: 'queryPageMapper', ok: mapper.ok, summary: mapper.summary, latencyMs: mapper.latencyMs });
    evidence.push(...mapper.evidence);

    shared.gscRows = gsc.rows;
    return {
      department: 'search-intelligence',
      agentName: this.name,
      ok: true,
      summary: `${gsc.rows.length} real GSC rows analyzed (${gsc.totalClicks} clicks, ${gsc.totalImpressions} impressions).`,
      outputs: { opportunities: opp.data, clusters: cluster.data, mappings: mapper.data },
      evidence,
      toolCalls,
      blockers: [],
      needsConnection,
    };
  },
};
