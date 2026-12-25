import { invokeTool } from '../../tools/registry';
import { addActionItem, getLatestAuditForProject } from '../../core/store';
import type { AuditRun } from '../../types/domain';
import { uid } from '../../core/utils';
import type { AgentDefinition, AgentToolTrace } from '../contracts';

export const technicalSeoAgent: AgentDefinition = {
  id: 'technical-seo',
  name: 'Technical SEO Agent',
  shortName: 'Technical SEO',
  description: 'Runs structured data, canonical, indexability, duplicate metadata, mobile, and broken-link checks and queues approval-gated actions.',
  allowedTools: ['detectStructuredData', 'detectCanonicalIssues', 'detectIndexability', 'detectDuplicateMetadata', 'detectMobileSignals', 'detectBrokenLinks', 'detectInternalLinkIssues', 'generateTechnicalReport', 'wordpressAdapter', 'githubPrAdapter'],
  async run({ ctx, shared }) {
    const toolCalls: AgentToolTrace[] = [];
    const evidence = [];
    const audit = (shared.auditRun as AuditRun | undefined) ?? getLatestAuditForProject(ctx.projectId);
    const pages = audit?.pages ?? [];
    if (!pages.length) {
      return {
        department: 'technical-seo',
        agentName: this.name,
        ok: false,
        summary: 'No audited pages available yet. Run Site Intelligence first.',
        outputs: {},
        evidence: [],
        toolCalls,
        blockers: ['Missing audit run'],
      };
    }

    const checks = [
      ['detectCanonicalIssues', { pages }],
      ['detectIndexability', { pages }],
      ['detectStructuredData', { pages }],
      ['detectDuplicateMetadata', { pages }],
      ['detectMobileSignals', { pages }],
      ['detectBrokenLinks', { pages }],
      ['detectInternalLinkIssues', { pages }],
    ] as const;

    const results: Record<string, unknown> = {};
    for (const [toolId, input] of checks) {
      const r = await invokeTool(toolId, input, ctx);
      toolCalls.push({ toolId, ok: r.ok, summary: r.summary, latencyMs: r.latencyMs, error: r.error });
      evidence.push(...r.evidence);
      results[toolId] = r.data;
    }

    // Queue top critical/high findings for human approval automatically
    const priority = (audit?.findings ?? []).filter((f) => f.severity === 'critical' || f.severity === 'high').slice(0, 8);
    const now = new Date().toISOString();
    for (const f of priority) {
      addActionItem({
        id: uid('act'),
        projectId: ctx.projectId,
        findingId: f.id,
        title: f.title,
        pageUrl: f.pageUrl,
        department: f.department,
        severity: f.severity,
        proposedAction: f.proposedAction,
        evidence: f.evidence,
        source: f.source,
        riskAndImpact: f.riskAndImpact,
        status: 'awaiting_approval',
        createdAt: now,
        updatedAt: now,
      });
    }

    return {
      department: 'technical-seo',
      agentName: this.name,
      ok: true,
      summary: `Completed ${checks.length} technical checks; queued ${priority.length} high-priority item(s) for approval.`,
      outputs: { checks: results, queuedApprovals: priority.length },
      evidence,
      toolCalls,
      blockers: [],
      needsApproval: priority.length > 0,
      needsConnection: ['conn-wordpress', 'conn-github'],
    };
  },
};
