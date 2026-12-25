import { runWithTiming, type ToolDefinition } from '../contracts';

export const serpProviderTool: ToolDefinition<{ query?: string; apiKey?: string }, { results: unknown[]; available: boolean }> = {
  id: 'serpProvider',
  name: 'SERP & Keyword Data Provider',
  ownerAgent: 'search-intelligence',
  description: 'Optional paid-provider adapter (DataForSEO / Ahrefs / Semrush). Never scrapes protected search engines.',
  executionMode: 'server',
  status: 'UNAVAILABLE',
  statusReason: 'Paid third-party API subscription required. SequenceSky never scrapes Google or fabricates volumes.',
  requiredPermissions: ['run:readonly_audit'],
  requiredIntegration: 'conn-ahrefs',
  evidenceType: 'third-party',
  inputSchemaSummary: '{ query, apiKey? }',
  outputSchemaSummary: '{ results[], available }',
  limitations: ['Zero free unlimited SERP API exists; bring your own paid provider key in backend phase.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/search/serpProvider.ts',
  async execute(input) {
    return runWithTiming(async () => ({
      ok: false,
      data: { results: [], available: Boolean(input.apiKey) },
      evidence: [],
      summary: 'Third-party SERP/keyword provider not connected. No fake search volume generated.',
      warnings: ['Requires optional customer-owned DataForSEO/Ahrefs/Semrush subscription.'],
      needsConnection: 'conn-ahrefs',
    }));
  },
};
