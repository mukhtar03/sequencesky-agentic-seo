import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';

export const googleSearchConsoleTool: ToolDefinition<{ siteUrl?: string; startDate?: string; endDate?: string; accessToken?: string }, { rows: unknown[]; connected: boolean }> = {
  id: 'googleSearchConsole',
  name: 'Google Search Console API',
  ownerAgent: 'search-intelligence',
  description: 'Adapter for Search Analytics API (webmasters.readonly scope). Marked NEEDS CONNECTION until OAuth is configured.',
  executionMode: 'server',
  status: 'NEEDS_CONNECTION',
  statusReason: 'Requires Google OAuth credentials (GOOGLE_CLIENT_ID/SECRET) configured server-side.',
  requiredPermissions: ['run:readonly_audit'],
  requiredIntegration: 'conn-gsc',
  evidenceType: 'first-party',
  inputSchemaSummary: '{ siteUrl, startDate, endDate }',
  outputSchemaSummary: '{ rows[], connected: boolean }',
  limitations: ['Browser cannot store OAuth refresh tokens safely. Use Import GSC CSV locally until backend OAuth is connected.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/search/googleSearchConsole.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      if (!input.accessToken) {
        return {
          ok: false,
          data: { rows: [], connected: false },
          evidence: [],
          summary: 'Google Search Console OAuth not connected. Use Import GSC CSV locally or connect in Connections.',
          warnings: ['No OAuth access token provided.'],
          needsConnection: 'conn-gsc',
        };
      }
      const endpoint = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(input.siteUrl || ctx.projectOrigin)}/searchAnalytics/query`;
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${input.accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ startDate: input.startDate || '2026-11-01', endDate: input.endDate || '2026-12-01', dimensions: ['query', 'page'], rowLimit: 250 }),
        signal: ctx.signal,
      });
      if (!resp.ok) return { ok: false, data: { rows: [], connected: true }, evidence: [], summary: `GSC API HTTP ${resp.status}`, warnings: [], error: `HTTP ${resp.status}` };
      const json = (await resp.json()) as { rows?: unknown[] };
      const rows = json.rows ?? [];
      return {
        ok: true,
        data: { rows, connected: true },
        evidence: [makeEvidence({ sourceType: 'first-party', sourceName: 'Google Search Console API', sourceUrl: endpoint, confidence: 1, confidenceReason: 'Authorized first-party GSC API response', rawRef: `${rows.length} rows`, projectId: ctx.projectId, affectedEntity: input.siteUrl || ctx.projectOrigin })],
        summary: `Fetched ${rows.length} Search Console row(s).`,
        warnings: [],
      };
    });
  },
};
