import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';

export const CAMPAIGN_STAGES = [
  'Understanding goal',
  'Discovering prospects',
  'Checking quality',
  'Shortlist ready',
  'Approval needed',
  'Outreach sent',
  'Replies received',
  'Terms agreed',
  'Order created',
  'Content review',
  'Published',
  'Link verified',
  'Monitoring',
] as const;

export const campaignTimelineTool: ToolDefinition<{ currentStage: string }, { stages: Array<{ label: string; state: 'done' | 'active' | 'pending' }> }> = {
  id: 'campaignTimeline',
  name: 'Campaign Stage Timeline',
  ownerAgent: 'marketplace-ops',
  description: 'Maps persisted campaign state onto the 13-stage transparent editorial placement timeline.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Strictly reflects persisted state — never fakes progressed stages.',
  requiredPermissions: ['read:project'],
  evidenceType: 'heuristic',
  inputSchemaSummary: '{ currentStage: string }',
  outputSchemaSummary: '{ stages: [{ label, state }] }',
  limitations: [],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/marketplace/campaignTimeline.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const idx = Math.max(0, CAMPAIGN_STAGES.findIndex((s) => s.toLowerCase() === (input.currentStage || '').toLowerCase()));
      const stages = CAMPAIGN_STAGES.map((label, i) => ({
        label,
        state: i < idx ? 'done' as const : i === idx ? 'active' as const : 'pending' as const,
      }));
      return {
        ok: true,
        data: { stages },
        evidence: [makeEvidence({ sourceType: 'heuristic', sourceName: 'campaignTimeline', confidence: 1, confidenceReason: 'Mapped persisted stage index', rawRef: `stage:${CAMPAIGN_STAGES[idx]}`, projectId: ctx.projectId, affectedEntity: ctx.projectOrigin })],
        summary: `Campaign currently at "${CAMPAIGN_STAGES[idx]}".`,
        warnings: [],
      };
    });
  },
};
