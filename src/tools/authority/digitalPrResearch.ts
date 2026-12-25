import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';

export const digitalPrResearchTool: ToolDefinition<{ niche: string; angles?: string[] }, { pitchAngles: string[]; targetBeatTypes: string[] }> = {
  id: 'digitalPrResearch',
  name: 'Digital PR Angle Research',
  ownerAgent: 'authority-pr',
  description: 'Generates structured journalist angle hypotheses and target editorial beats for a niche (zero fake journalist contacts).',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Generates structured angle framework; never fabricates journalist emails or guarantees press coverage.',
  requiredPermissions: ['run:draft_generation'],
  evidenceType: 'heuristic',
  inputSchemaSummary: '{ niche: string, angles?: string[] }',
  outputSchemaSummary: '{ pitchAngles[], targetBeatTypes[] }',
  limitations: ['Does not include proprietary journalist database or guarantee publication.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/authority/digitalPrResearch.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const niche = input.niche || 'SEO & technology';
      const pitchAngles = [
        `Original benchmark/data angle from ${niche} customer workflows (verify numbers before pitching)`,
        `Practical trend explainer: what changed for ${niche} teams in 2026`,
        `Founder commentary / contrarian insight grounded in real experience`,
        `Step-by-step case note showing transparent before/after methodology`,
      ];
      const targetBeatTypes = [`${niche} trade publications`, 'Small business & operations desks', 'Product/workflow newsletters', 'Industry podcasts & roundups'];
      return {
        ok: true,
        data: { pitchAngles, targetBeatTypes },
        evidence: [makeEvidence({ sourceType: 'heuristic', sourceName: 'digitalPrResearch', confidence: 0.72, confidenceReason: 'Structured PR angle templates — verify data sources before outreach', rawRef: `${pitchAngles.length} angles for ${niche}`, projectId: ctx.projectId, affectedEntity: ctx.projectOrigin })],
        summary: `Created ${pitchAngles.length} Digital PR angle hypotheses for ${niche}.`,
        warnings: ['Never invent survey stats or guarantee publication.'],
      };
    });
  },
};
