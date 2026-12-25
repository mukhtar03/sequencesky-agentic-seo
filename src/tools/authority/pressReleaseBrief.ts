import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';

export const pressReleaseBriefTool: ToolDefinition<{ announcement: string; brand: string; targetUrl?: string }, { headline: string; subhead: string; keyFacts: string[]; boilerPlate: string }> = {
  id: 'pressReleaseBrief',
  name: 'Press Release Brief Builder',
  ownerAgent: 'authority-pr',
  description: 'Compiles a structured press-release brief from supplied facts only.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Draft template requiring factual human review.',
  requiredPermissions: ['run:draft_generation'],
  evidenceType: 'heuristic',
  inputSchemaSummary: '{ announcement, brand, targetUrl? }',
  outputSchemaSummary: '{ headline, subhead, keyFacts[], boilerPlate }',
  limitations: ['Do not publish without legal/factual review and approval.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/authority/pressReleaseBrief.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => ({
      ok: true,
      data: {
        headline: `${input.brand}: ${input.announcement}`.slice(0, 110),
        subhead: 'Add one concrete sentence summarizing verified impact and availability.',
        keyFacts: ['Who is involved (verified)', 'What launched or changed (exact date)', 'Where readers can verify details', 'Approved spokesperson quote'],
        boilerPlate: `About ${input.brand}: Replace with approved company summary (${input.targetUrl || ctx.projectUrl}).`,
      },
      evidence: [makeEvidence({ sourceType: 'heuristic', sourceName: 'pressReleaseBrief', confidence: 0.85, confidenceReason: 'Structured brief using supplied announcement text', rawRef: input.announcement.slice(0, 80), projectId: ctx.projectId, affectedEntity: input.brand })],
      summary: `Compiled press-release brief for ${input.brand}.`,
      warnings: ['Add verified quotes and facts before drafting final release.'],
    }));
  },
};
