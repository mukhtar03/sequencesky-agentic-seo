import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';

export const aiSearchReportTool: ToolDefinition<{ blockedBots: number; schemaTypes: string[]; gaps: string[] }, { readinessSummary: string; checklist: string[] }> = {
  id: 'aiSearchReport',
  name: 'AI Search Readiness Report',
  ownerAgent: 'ai-search',
  description: 'Synthesizes crawlability, schema, and entity consistency findings into an honest AI-search readiness checklist.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Strictly reports observable technical signals — zero guaranteed citation claims.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'heuristic',
  inputSchemaSummary: '{ blockedBots, schemaTypes[], gaps[] }',
  outputSchemaSummary: '{ readinessSummary, checklist[] }',
  limitations: ['Cannot predict proprietary LLM ranking or citation selection.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/ai-search/aiSearchReport.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const checklist = [
        input.blockedBots > 0 ? `Review robots.txt: ${input.blockedBots} AI crawler(s) currently blocked.` : 'AI crawlers allowed by robots.txt (verify CDN/WAF rules separately).',
        input.schemaTypes.length > 0 ? `Structured data detected: ${input.schemaTypes.join(', ')}.` : 'Add accurate Organization/Article JSON-LD matching visible content.',
        ...(input.gaps ?? []),
      ];
      return {
        ok: true,
        data: { readinessSummary: `${checklist.length} observable readiness check(s) compiled.`, checklist },
        evidence: [makeEvidence({ sourceType: 'heuristic', sourceName: 'aiSearchReport', confidence: 0.85, confidenceReason: 'Derived from robots.txt, schema & entity observations', rawRef: `${checklist.length} checklist items`, projectId: ctx.projectId, affectedEntity: ctx.projectOrigin })],
        summary: `Compiled ${checklist.length} AI-search technical readiness check(s).`,
        warnings: ['Technical readiness improves accessibility but never guarantees AI citations.'],
      };
    });
  },
};
