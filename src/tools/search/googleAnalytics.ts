import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';

export const googleAnalyticsTool: ToolDefinition<{ propertyId?: string; accessToken?: string }, { rows: unknown[]; connected: boolean }> = {
  id: 'googleAnalytics',
  name: 'Google Analytics 4 API',
  ownerAgent: 'search-intelligence',
  description: 'Adapter for GA4 Data API v1beta runReport (analytics.readonly scope).',
  executionMode: 'server',
  status: 'NEEDS_CONNECTION',
  statusReason: 'Requires Google OAuth + GA4 Property ID configured server-side.',
  requiredPermissions: ['run:readonly_audit'],
  requiredIntegration: 'conn-ga4',
  evidenceType: 'first-party',
  inputSchemaSummary: '{ propertyId, accessToken? }',
  outputSchemaSummary: '{ rows[], connected }',
  limitations: ['Requires connected GA4 property via backend OAuth.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/search/googleAnalytics.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      if (!input.accessToken || !input.propertyId) {
        return { ok: false, data: { rows: [], connected: false }, evidence: [], summary: 'GA4 not connected. Configure OAuth in Connections.', warnings: [], needsConnection: 'conn-ga4' };
      }
      const endpoint = `https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(input.propertyId)}:runReport`;
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${input.accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ dateRanges: [{ startDate: '28daysAgo', endDate: 'yesterday' }], dimensions: [{ name: 'landingPage' }], metrics: [{ name: 'sessions' }, { name: 'engagedSessions' }] }),
        signal: ctx.signal,
      });
      if (!resp.ok) return { ok: false, data: { rows: [], connected: true }, evidence: [], summary: `GA4 API HTTP ${resp.status}`, warnings: [], error: `HTTP ${resp.status}` };
      const json = (await resp.json()) as { rows?: unknown[] };
      const rows = json.rows ?? [];
      return {
        ok: true,
        data: { rows, connected: true },
        evidence: [makeEvidence({ sourceType: 'first-party', sourceName: 'GA4 Data API', sourceUrl: endpoint, confidence: 1, confidenceReason: 'Authorized GA4 API response', rawRef: `${rows.length} rows`, projectId: ctx.projectId, affectedEntity: input.propertyId })],
        summary: `Fetched ${rows.length} GA4 landing-page row(s).`,
        warnings: [],
      };
    });
  },
};
