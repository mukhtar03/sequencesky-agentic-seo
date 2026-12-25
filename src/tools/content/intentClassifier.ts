import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';

export type SearchIntent = 'informational' | 'commercial' | 'transactional' | 'navigational';

export const intentClassifierTool: ToolDefinition<{ items: string[] }, { classified: Array<{ text: string; intent: SearchIntent; cue: string }> }> = {
  id: 'intentClassifier',
  name: 'Search Intent Classifier',
  ownerAgent: 'content-intelligence',
  description: 'Classifies queries or page titles into search intent categories using transparent lexical cues.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Rule-based transparent classification.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'heuristic',
  inputSchemaSummary: '{ items: string[] }',
  outputSchemaSummary: '{ classified: [{ text, intent, cue }] }',
  limitations: ['Ambiguous queries require SERP inspection for final confirmation.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/content/intentClassifier.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const classified = (input.items || []).map((text) => {
        const l = text.toLowerCase();
        if (/\b(buy|order|price|pricing|discount|hire|book|download|trial)\b/.test(l)) return { text, intent: 'transactional' as SearchIntent, cue: 'action/pricing modifier' };
        if (/\b(best|top|vs|compare|comparison|review|alternative|agency|software)\b/.test(l)) return { text, intent: 'commercial' as SearchIntent, cue: 'evaluation modifier' };
        if (/\b(login|sign in|dashboard|contact|about|pricing page)\b/.test(l)) return { text, intent: 'navigational' as SearchIntent, cue: 'brand/page modifier' };
        return { text, intent: 'informational' as SearchIntent, cue: 'default/educational' };
      });
      return {
        ok: true,
        data: { classified },
        evidence: [makeEvidence({ sourceType: 'heuristic', sourceName: 'intentClassifier', confidence: 0.72, confidenceReason: 'Rule-based lexical modifier matching', rawRef: `${classified.length} items classified`, projectId: ctx.projectId, affectedEntity: ctx.projectOrigin })],
        summary: `Classified ${classified.length} item(s) by search intent.`,
        warnings: [],
      };
    });
  },
};
