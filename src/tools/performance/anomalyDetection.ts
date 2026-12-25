import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';

export const anomalyDetectionTool: ToolDefinition<{ series: number[]; thresholdPct?: number }, { anomalyDetected: boolean; pctChange: number | null; detail: string }> = {
  id: 'anomalyDetection',
  name: 'Metric Regression / Anomaly Detector',
  ownerAgent: 'performance-learning',
  description: 'Detects sharp drops/spikes in any real time-series metric snapshot.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Pure numerical comparison.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'heuristic',
  inputSchemaSummary: '{ series: number[], thresholdPct?: number }',
  outputSchemaSummary: '{ anomalyDetected, pctChange, detail }',
  limitations: ['Requires at least 2 historical data points.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/performance/anomalyDetection.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const s = input.series ?? [];
      if (s.length < 2 || s[s.length - 2] === 0) return { ok: true, data: { anomalyDetected: false, pctChange: null, detail: 'Need >= 2 non-zero snapshots to detect regression.' }, evidence: [], summary: 'Insufficient history for anomaly detection.', warnings: [] };
      const prev = s[s.length - 2];
      const curr = s[s.length - 1];
      const pctChange = Math.round(((curr - prev) / prev) * 1000) / 10;
      const threshold = input.thresholdPct ?? 20;
      const anomalyDetected = Math.abs(pctChange) >= threshold;
      const detail = anomalyDetected ? `Shift of ${pctChange}% exceeds ±${threshold}% threshold.` : `Shift of ${pctChange}% within normal ±${threshold}% band.`;
      return {
        ok: true,
        data: { anomalyDetected, pctChange, detail },
        evidence: [makeEvidence({ sourceType: 'heuristic', sourceName: 'anomalyDetection', confidence: 0.88, confidenceReason: 'Exact period-over-period delta', rawRef: `prev:${prev} curr:${curr} pct:${pctChange}%`, projectId: ctx.projectId, affectedEntity: ctx.projectOrigin })],
        summary: detail,
        warnings: anomalyDetected ? [detail] : [],
      };
    });
  },
};
