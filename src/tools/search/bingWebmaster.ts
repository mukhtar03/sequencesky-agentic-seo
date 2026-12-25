import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';

export const bingWebmasterTool: ToolDefinition<{ siteUrl?: string; apiKey?: string }, { rows: unknown[]; connected: boolean }> = {
  id: 'bingWebmaster',
  name: 'Bing Webmaster Tools API',
  ownerAgent: 'search-intelligence',
  description: 'Adapter for Bing Webmaster GetQueryStats endpoint.',
  executionMode: 'server',
  status: 'NEEDS_CONNECTION',
  statusReason: 'Requires BING_WEBMASTER_API_KEY configured server-side.',
  requiredPermissions: ['run:readonly_audit'],
  requiredIntegration: 'conn-bing',
  evidenceType: 'first-party',
  inputSchemaSummary: '{ siteUrl, apiKey? }',
  outputSchemaSummary: '{ rows[], connected }',
  limitations: ['Verified Bing Webmaster property required.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/search/bingWebmaster.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      if (!input.apiKey) {
        return { ok: false, data: { rows: [], connected: false }, evidence: [], summary: 'Bing Webmaster API not connected.', warnings: [], needsConnection: 'conn-bing' };
      }
      const endpoint = `https://ssl.bing.com/webmaster/api.svc/json/GetQueryStats?siteUrl=${encodeURIComponent(input.siteUrl || ctx.projectOrigin)}&apikey=${encodeURIComponent(input.apiKey)}`;
      const resp = await fetch(endpoint, { signal: ctx.signal });
      if (!resp.ok) return { ok: false, data: { rows: [], connected: true }, evidence: [], summary: `Bing API HTTP ${resp.status}`, warnings: [], error: `HTTP ${resp.status}` };
      const json = (await resp.json()) as { d?: unknown[] };
      const rows = json.d ?? [];
      return {
        ok: true,
        data: { rows, connected: true },
        evidence: [makeEvidence({ sourceType: 'first-party', sourceName: 'Bing Webmaster API', confidence: 0.95, confidenceReason: 'Authorized Bing Webmaster API', rawRef: `${rows.length} rows`, projectId: ctx.projectId, affectedEntity: input.siteUrl || ctx.projectOrigin })],
        summary: `Fetched ${rows.length} Bing query row(s).`,
        warnings: [],
      };
    });
  },
};
