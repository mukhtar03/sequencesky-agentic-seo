import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';

export const editorialCalendarTool: ToolDefinition<{ topics: string[]; cadenceDays?: number; startDate?: string }, { items: Array<{ date: string; topic: string; status: 'planned' }> }> = {
  id: 'editorialCalendar',
  name: 'Editorial Calendar Builder',
  ownerAgent: 'content-intelligence',
  description: 'Schedules supplied content topics into a realistic draft editorial calendar.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Pure local schedule generator.',
  requiredPermissions: ['run:draft_generation'],
  evidenceType: 'heuristic',
  inputSchemaSummary: '{ topics: string[], cadenceDays?: number, startDate?: string }',
  outputSchemaSummary: '{ items: [{ date, topic, status }] }',
  limitations: ['Calendar is a draft plan — publishing requires human approval.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/content/editorialCalendar.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const start = input.startDate ? new Date(input.startDate) : new Date();
      const cadence = Math.max(1, input.cadenceDays ?? 7);
      const items = (input.topics || []).filter(Boolean).map((topic, idx) => {
        const d = new Date(start.getTime() + idx * cadence * 86400_000);
        return { date: d.toISOString().slice(0, 10), topic, status: 'planned' as const };
      });
      return {
        ok: true,
        data: { items },
        evidence: [makeEvidence({ sourceType: 'heuristic', sourceName: 'editorialCalendar', confidence: 0.9, confidenceReason: 'Deterministic cadence schedule', rawRef: `${items.length} scheduled item(s)`, projectId: ctx.projectId, affectedEntity: ctx.projectOrigin })],
        summary: `Scheduled ${items.length} topic(s) every ${cadence} day(s).`,
        warnings: [],
      };
    });
  },
};
