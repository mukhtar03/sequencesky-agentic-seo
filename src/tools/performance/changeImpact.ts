import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';

export const changeImpactTool: ToolDefinition<{ beforeFindings: number; afterFindings: number; label?: string }, { delta: number; note: string }> = {
  id: 'changeImpact',
  name: 'Change Impact Snapshot Diff',
  ownerAgent: 'performance-learning',
  description: 'Compares before/after audit finding counts — explicitly labeling correlation, never claiming causation.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Exact snapshot comparison.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'heuristic',
  inputSchemaSummary: '{ beforeFindings, afterFindings, label? }',
  outputSchemaSummary: '{ delta, note }',
  limitations: ['Correlation does not prove causation across external search ranking changes.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/performance/changeImpact.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const delta = (input.afterFindings ?? 0) - (input.beforeFindings ?? 0);
      const note = delta < 0 ? `${Math.abs(delta)} fewer finding(s) observed after change (correlational snapshot).` : delta > 0 ? `${delta} additional finding(s) detected in latest snapshot.` : 'No net change in finding count between snapshots.';
      return {
        ok: true,
        data: { delta, note },
        evidence: [makeEvidence({ sourceType: 'heuristic', sourceName: 'changeImpact', confidence: 0.85, confidenceReason: 'Exact count diff between two audit snapshots', rawRef: `before:${input.beforeFindings} after:${input.afterFindings} delta:${delta}`, projectId: ctx.projectId, affectedEntity: input.label || ctx.projectOrigin })],
        summary: note,
        warnings: ['Correlation alone does not prove causal SEO impact.'],
      };
    });
  },
};
