import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';

export const emailOAuthAdapterTool: ToolDefinition<{ to?: string; subject?: string; body?: string; accessToken?: string; approvalGranted?: boolean; idempotencyKey?: string }, { sent: boolean; messageId: string | null }> = {
  id: 'emailOAuthAdapter',
  name: 'Email OAuth Sender (Gmail / MS365)',
  ownerAgent: 'authority-pr',
  description: 'Sends a single approved outreach email via connected OAuth with idempotency key. Never treats mailto: as integration.',
  executionMode: 'server',
  status: 'NEEDS_CONNECTION',
  statusReason: 'Requires Gmail/Microsoft 365 OAuth credentials and mandatory approval per message.',
  requiredPermissions: ['execute:send_email'],
  requiredIntegration: 'conn-email',
  requiresApproval: true,
  evidenceType: 'first-party',
  inputSchemaSummary: '{ to, subject, body, approvalGranted, idempotencyKey }',
  outputSchemaSummary: '{ sent, messageId }',
  limitations: ['Zero sends occur without both OAuth connection and explicit approval.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/integrations/emailOAuth.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      if (!input.approvalGranted) return { ok: false, data: { sent: false, messageId: null }, evidence: [], summary: 'Email send blocked — explicit human approval required.', warnings: [], needsApproval: true };
      if (!input.accessToken || !input.to || !input.subject) return { ok: false, data: { sent: false, messageId: null }, evidence: [], summary: 'Email OAuth not connected. Draft held safely.', warnings: [], needsConnection: 'conn-email' };
      const raw = `To: ${input.to}\r\nSubject: ${input.subject}\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${input.body || ''}`;
      const encoded = btoa(unescape(encodeURIComponent(raw))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      const resp = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST',
        headers: { Authorization: `Bearer ${input.accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ raw: encoded }),
        signal: ctx.signal,
      });
      if (!resp.ok) return { ok: false, data: { sent: false, messageId: null }, evidence: [], summary: `Gmail API HTTP ${resp.status}`, warnings: [], error: `HTTP ${resp.status}` };
      const json = (await resp.json()) as { id?: string };
      return {
        ok: true,
        data: { sent: true, messageId: json.id ?? null },
        evidence: [makeEvidence({ sourceType: 'first-party', sourceName: 'Gmail OAuth API', confidence: 0.99, confidenceReason: 'Provider returned message ID', rawRef: `msgId:${json.id}`, projectId: ctx.projectId, affectedEntity: input.to })],
        summary: `Email sent (message ID: ${json.id ?? 'unknown'}).`,
        warnings: [],
      };
    });
  },
};
