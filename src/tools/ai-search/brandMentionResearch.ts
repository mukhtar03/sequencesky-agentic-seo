import { runWithTiming, type ToolDefinition } from '../contracts';

export const brandMentionResearchTool: ToolDefinition<{ brand: string; apiKey?: string }, { mentions: unknown[]; connected: boolean }> = {
  id: 'brandMentionResearch',
  name: 'Brand Mention Research',
  ownerAgent: 'ai-search',
  description: 'Adapter for licensed web/brand-mention monitoring APIs. Never fabricates citations.',
  executionMode: 'server',
  status: 'NEEDS_CONNECTION',
  statusReason: 'Requires licensed mention/search API credentials.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'third-party',
  inputSchemaSummary: '{ brand, apiKey? }',
  outputSchemaSummary: '{ mentions[], connected }',
  limitations: ['No live ChatGPT/Gemini/Perplexity citation scraping performed.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/ai-search/brandMentionResearch.ts',
  async execute(input) {
    return runWithTiming(async () => ({
      ok: false,
      data: { mentions: [], connected: Boolean(input.apiKey) },
      evidence: [],
      summary: 'Licensed brand-mention API not connected. Use Answer Visibility Import for supplied observations.',
      warnings: [],
      needsConnection: 'brand-mentions-api',
    }));
  },
};
