import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';

export const githubPrAdapterTool: ToolDefinition<{ repo?: string; branch?: string; title?: string; body?: string; token?: string; approvalGranted?: boolean }, { prUrl: string | null; created: boolean }> = {
  id: 'githubPrAdapter',
  name: 'GitHub Pull Request Adapter',
  ownerAgent: 'technical-seo',
  description: 'Opens a reviewable Pull Request for approved static-site SEO fixes — never force-pushes main.',
  executionMode: 'server',
  status: 'NEEDS_CONNECTION',
  statusReason: 'Requires scoped GitHub OAuth token stored server-side.',
  requiredPermissions: ['execute:external_write'],
  requiredIntegration: 'conn-github',
  requiresApproval: true,
  evidenceType: 'first-party',
  inputSchemaSummary: '{ repo, branch, title, body, approvalGranted }',
  outputSchemaSummary: '{ prUrl, created }',
  limitations: ['Requires human approval and GitHub OAuth connection.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/integrations/githubPr.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      if (!input.approvalGranted) return { ok: false, data: { prUrl: null, created: false }, evidence: [], summary: 'PR creation paused — human approval required.', warnings: [], needsApproval: true };
      if (!input.repo || !input.token) return { ok: false, data: { prUrl: null, created: false }, evidence: [], summary: 'GitHub PR adapter needs connection in Connections.', warnings: [], needsConnection: 'conn-github' };
      const endpoint = `https://api.github.com/repos/${input.repo}/pulls`;
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${input.token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: input.title, body: input.body, head: input.branch, base: 'main' }),
        signal: ctx.signal,
      });
      if (!resp.ok) return { ok: false, data: { prUrl: null, created: false }, evidence: [], summary: `GitHub API HTTP ${resp.status}`, warnings: [], error: `HTTP ${resp.status}` };
      const json = (await resp.json()) as { html_url?: string };
      return {
        ok: true,
        data: { prUrl: json.html_url ?? null, created: true },
        evidence: [makeEvidence({ sourceType: 'first-party', sourceName: 'GitHub API', sourceUrl: json.html_url, confidence: 0.99, confidenceReason: 'Confirmed PR creation', rawRef: json.html_url || 'created', projectId: ctx.projectId, affectedEntity: input.repo })],
        summary: `Opened PR: ${json.html_url ?? 'created'}`,
        warnings: [],
      };
    });
  },
};
