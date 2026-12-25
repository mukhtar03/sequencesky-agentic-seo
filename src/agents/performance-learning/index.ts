import { invokeTool } from '../../tools/registry';
import { getState } from '../../core/store';
import type { AuditRun } from '../../types/domain';
import type { AgentDefinition, AgentToolTrace } from '../contracts';

export const performanceLearningAgent: AgentDefinition = {
  id: 'performance-learning',
  name: 'Performance & Learning Agent',
  shortName: 'Performance',
  description: 'Compiles workspace evidence digest, compares audit snapshots, and flags regressions without claiming causation.',
  allowedTools: ['reporting', 'changeImpact', 'anomalyDetection', 'generateTechnicalReport', 'lighthouseImport', 'pageSpeed'],
  async run({ ctx, shared }) {
    const toolCalls: AgentToolTrace[] = [];
    const evidence = [];

    const digest = await invokeTool('reporting', { projectId: ctx.projectId }, ctx);
    toolCalls.push({ toolId: 'reporting', ok: digest.ok, summary: digest.summary, latencyMs: digest.latencyMs });
    evidence.push(...digest.evidence);

    const projectAudits = getState().audits.filter((a) => a.projectId === ctx.projectId);
    if (projectAudits.length >= 2) {
      const diff = await invokeTool('changeImpact', {
        beforeFindings: projectAudits[1].findings.length,
        afterFindings: projectAudits[0].findings.length,
        label: ctx.projectOrigin,
      }, ctx);
      toolCalls.push({ toolId: 'changeImpact', ok: diff.ok, summary: diff.summary, latencyMs: diff.latencyMs });
      evidence.push(...diff.evidence);
    }

    const latest = (shared.auditRun as AuditRun | undefined) ?? projectAudits[0];
    if (latest) {
      const rep = await invokeTool('generateTechnicalReport', { run: latest }, ctx);
      toolCalls.push({ toolId: 'generateTechnicalReport', ok: rep.ok, summary: rep.summary, latencyMs: rep.latencyMs });
      evidence.push(...rep.evidence);
    }

    return {
      department: 'performance-learning',
      agentName: this.name,
      ok: true,
      summary: digest.summary,
      outputs: { digest: digest.data },
      evidence,
      toolCalls,
      blockers: [],
      needsConnection: ['conn-psi'],
    };
  },
};
