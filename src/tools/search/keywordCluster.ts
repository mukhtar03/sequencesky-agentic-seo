import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';

const STOP_WORDS = new Set(['the', 'and', 'for', 'with', 'how', 'what', 'best', 'near', 'from', 'your', 'that', 'this', 'are', 'in', 'of', 'to', 'on', 'a', 'an']);

export interface KeywordClusterOutput { clusters: Array<{ topic: string; terms: string[]; count: number }>; }

export const keywordClusterTool: ToolDefinition<{ queries: string[] }, KeywordClusterOutput> = {
  id: 'keywordCluster',
  name: 'Keyword Clusterer',
  ownerAgent: 'search-intelligence',
  description: 'Groups supplied queries/terms by shared primary semantic token without requiring an LLM key.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Deterministic lexical clustering.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'heuristic',
  inputSchemaSummary: '{ queries: string[] }',
  outputSchemaSummary: '{ clusters: [{ topic, terms[], count }] }',
  limitations: ['Lexical grouping only; semantic embeddings require optional AI provider.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/search/keywordCluster.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const queries = (input.queries || []).map((q) => q.trim()).filter(Boolean);
      const tokenCounts = new Map<string, number>();
      for (const q of queries) {
        const words = Array.from(new Set(q.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter((w) => w.length > 2 && !STOP_WORDS.has(w))));
        words.forEach((w) => tokenCounts.set(w, (tokenCounts.get(w) ?? 0) + 1));
      }
      const buckets = new Map<string, string[]>();
      for (const q of queries) {
        const words = q.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter((w) => w.length > 2 && !STOP_WORDS.has(w));
        words.sort((a, b) => (tokenCounts.get(b) ?? 0) - (tokenCounts.get(a) ?? 0));
        const topic = words[0] ?? 'general';
        buckets.set(topic, [...(buckets.get(topic) ?? []), q]);
      }
      const clusters = Array.from(buckets.entries()).map(([topic, terms]) => ({ topic, terms, count: terms.length })).sort((a, b) => b.count - a.count);
      return {
        ok: true,
        data: { clusters },
        evidence: [makeEvidence({ sourceType: 'heuristic', sourceName: 'keywordCluster', confidence: 0.72, confidenceReason: 'Shared-token lexical grouping on supplied queries', rawRef: `${queries.length} queries -> ${clusters.length} cluster(s)`, projectId: ctx.projectId, affectedEntity: ctx.projectOrigin })],
        summary: `Grouped ${queries.length} query term(s) into ${clusters.length} topic cluster(s).`,
        warnings: [],
      };
    });
  },
};
