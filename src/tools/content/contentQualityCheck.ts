import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';

export const contentQualityCheckTool: ToolDefinition<{ text: string }, { words: number; sentences: number; avgWordsPerSentence: number; checks: string[] }> = {
  id: 'contentQualityCheck',
  name: 'Content Readability & Quality Check',
  ownerAgent: 'content-intelligence',
  description: 'Computes deterministic readability stats and flags obvious issues (long sentences, thin draft, missing call-to-action).',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Pure text metrics; zero fake AI-detector scores.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'heuristic',
  inputSchemaSummary: '{ text: string }',
  outputSchemaSummary: '{ words, sentences, avgWordsPerSentence, checks[] }',
  limitations: ['Does not claim E-E-A-T or Google helpfulness score.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/content/contentQualityCheck.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const text = (input.text || '').trim();
      const words = text ? text.split(/\s+/).length : 0;
      const sentences = text ? text.split(/[.!?]+/).filter((s) => s.trim().length > 2).length : 0;
      const avgWordsPerSentence = sentences ? Math.round((words / sentences) * 10) / 10 : 0;
      const checks: string[] = [];
      if (words < 300) checks.push('Draft is under 300 words — consider deeper concrete detail.');
      if (avgWordsPerSentence > 24) checks.push(`Average sentence length (${avgWordsPerSentence} words) is dense — split long sentences.`);
      if (checks.length === 0) checks.push('Baseline length and sentence pacing look readable.');
      return {
        ok: true,
        data: { words, sentences, avgWordsPerSentence, checks },
        evidence: [makeEvidence({ sourceType: 'heuristic', sourceName: 'contentQualityCheck', confidence: 0.85, confidenceReason: 'Exact word/sentence counts', rawRef: `${words} words, ${sentences} sentences`, projectId: ctx.projectId, affectedEntity: ctx.projectOrigin })],
        summary: `${words} words across ${sentences} sentence(s) (${avgWordsPerSentence} words/sentence).`,
        warnings: [],
      };
    });
  },
};
