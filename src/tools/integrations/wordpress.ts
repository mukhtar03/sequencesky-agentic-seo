import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';

export const wordpressAdapterTool: ToolDefinition<{ siteUrl?: string; postId?: number; title?: string; content?: string; authHeader?: string; approvalGranted?: boolean }, { applied: boolean; draftMode: boolean; responseId?: number }> = {
  id: 'wordpressAdapter',
  name: 'WordPress REST API (Draft-first)',
  ownerAgent: 'technical-seo',
  description: 'Creates or updates WordPress posts/meta in draft mode via REST API v2. Requires encrypted credentials and explicit approval.',
  executionMode: 'server',
  status: 'NEEDS_CONNECTION',
  statusReason: 'Requires WordPress URL + Application Password stored encrypted server-side.',
  requiredPermissions: ['execute:external_write'],
  requiredIntegration: 'conn-wordpress',
  requiresApproval: true,
  evidenceType: 'first-party',
  inputSchemaSummary: '{ siteUrl, postId?, title?, content?, approvalGranted }',
  outputSchemaSummary: '{ applied, draftMode, responseId? }',
  limitations: ['Never updates live posts without explicit human approval and server-side credentials.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/integrations/wordpress.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      if (!input.approvalGranted) return { ok: false, data: { applied: false, draftMode: true }, evidence: [], summary: 'WordPress write paused — approval required.', warnings: [], needsApproval: true };
      if (!input.siteUrl || !input.authHeader) return { ok: false, data: { applied: false, draftMode: true }, evidence: [], summary: 'WordPress not connected. Configure encrypted credentials in Connections.', warnings: [], needsConnection: 'conn-wordpress' };
      const endpoint = `${input.siteUrl.replace(/\/$/, '')}/wp-json/wp/v2/posts${input.postId ? `/${input.postId}` : ''}`;
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { Authorization: input.authHeader, 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: input.title, content: input.content, status: 'draft' }),
        signal: ctx.signal,
      });
      if (!resp.ok) return { ok: false, data: { applied: false, draftMode: true }, evidence: [], summary: `WordPress API HTTP ${resp.status}`, warnings: [], error: `HTTP ${resp.status}` };
      const json = (await resp.json()) as { id?: number };
      return {
        ok: true,
        data: { applied: true, draftMode: true, responseId: json.id },
        evidence: [makeEvidence({ sourceType: 'first-party', sourceName: 'WordPress REST API', sourceUrl: endpoint, confidence: 0.98, confidenceReason: 'Confirmed draft write response', rawRef: `WP Post ID:${json.id}`, projectId: ctx.projectId, affectedEntity: input.siteUrl })],
        summary: `Saved WordPress draft #${json.id ?? 'unknown'}. Re-crawl after publishing to verify.`,
        warnings: [],
      };
    });
  },
};
