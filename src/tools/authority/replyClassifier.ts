import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';

export type ReplyClass = 'interested' | 'pricing_quote' | 'needs_info' | 'declined' | 'opt_out' | 'unclear';

export const replyClassifierTool: ToolDefinition<{ replyText: string }, { classification: ReplyClass; extractedPrice: number | null; optOutDetected: boolean }> = {
  id: 'replyClassifier',
  name: 'Publisher Reply Classifier',
  ownerAgent: 'authority-pr',
  description: 'Classifies pasted or synced publisher replies, extracts quoted prices, and flags opt-outs immediately.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Deterministic rule-based classifier with strict opt-out detection.',
  requiredPermissions: ['create:campaign'],
  evidenceType: 'heuristic',
  inputSchemaSummary: '{ replyText: string }',
  outputSchemaSummary: '{ classification, extractedPrice, optOutDetected }',
  limitations: ['Nuanced negotiation tone should still be reviewed by a human.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/authority/replyClassifier.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const text = (input.replyText || '').trim();
      const l = text.toLowerCase();
      const optOut = /\b(unsubscribe|remove me|stop emailing|do not contact|opt out)\b/.test(l);
      const priceMatch = text.match(/(?:\$|USD\s?)(\d{2,5})/i);
      const extractedPrice = priceMatch ? Number(priceMatch[1]) : null;
      let classification: ReplyClass = 'unclear';
      if (optOut) classification = 'opt_out';
      else if (/\b(not interested|no thanks|pass|decline|don't accept)\b/.test(l)) classification = 'declined';
      else if (extractedPrice !== null || /\b(rate|fee|price|cost|quote|sponsored fee)\b/.test(l)) classification = 'pricing_quote';
      else if (/\b(sounds good|interested|send (?:the )?(?:draft|outline)|happy to publish|accept)\b/.test(l)) classification = 'interested';
      else if (/\b(more details|what topic|guidelines|deadline|sample)\b/.test(l)) classification = 'needs_info';
      return {
        ok: true,
        data: { classification, extractedPrice, optOutDetected: optOut },
        evidence: [makeEvidence({ sourceType: 'heuristic', sourceName: 'replyClassifier', confidence: optOut ? 0.96 : 0.76, confidenceReason: 'Rule-based keyword & currency extraction', rawRef: `class:${classification} price:${extractedPrice ?? 'none'}`, projectId: ctx.projectId, affectedEntity: ctx.projectOrigin })],
        summary: `Reply classified as "${classification}"${extractedPrice ? ` (quoted $${extractedPrice})` : ''}${optOut ? ' — SUPPRESS FUTURE OUTREACH' : ''}.`,
        warnings: optOut ? ['Opt-out phrase detected. Do not send follow-ups to this contact.'] : [],
      };
    });
  },
};
