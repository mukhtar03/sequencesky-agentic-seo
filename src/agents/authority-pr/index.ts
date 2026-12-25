import { invokeTool } from '../../tools/registry';
import { addOutreachDraft, getState } from '../../core/store';
import { getUnifiedProjectContext } from '../../core/projectContext';
import { uid } from '../../core/utils';
import type { AgentDefinition, AgentToolTrace } from '../contracts';

export const authorityPrAgent: AgentDefinition = {
  id: 'authority-pr',
  name: 'Authority & Digital PR Agent',
  shortName: 'Authority & PR',
  description: 'Qualifies and deduplicates supplied publisher candidates, prepares draft outreach, and builds PR angles without fabricating inventory.',
  allowedTools: ['publisherDiscovery', 'publisherQualification', 'prospectDeduplication', 'outreachPersonalizer', 'digitalPrResearch', 'placementVerifier', 'emailOAuthAdapter'],
  async run({ ctx, shared, extra }) {
    const toolCalls: AgentToolTrace[] = [];
    const evidence = [];
    const pctx = getUnifiedProjectContext(ctx.projectId);
    const csvText = typeof extra?.publisherCsv === 'string' ? extra.publisherCsv : undefined;
    const urls = Array.isArray(extra?.publisherUrls) ? (extra.publisherUrls as string[]) : undefined;

    const existingPubs = getState().publishers;
    const targetNiche = pctx?.inferredNiche || 'SEO & Technology';
    const budgetMax = (shared.compiledCampaign as { budgetMax?: number | null } | undefined)?.budgetMax ?? null;

    const discovered = await invokeTool<{ csvText?: string; urls?: string[]; niche?: string }, { prospects: Array<{ domain: string; niche: string; contactEmail?: string; askingPrice?: number | null }> }>('publisherDiscovery', { csvText, urls, niche: targetNiche }, ctx);
    toolCalls.push({ toolId: 'publisherDiscovery', ok: discovered.ok, summary: discovered.summary, latencyMs: discovered.latencyMs });
    evidence.push(...discovered.evidence);

    const candidateDomains = [
      ...(discovered.data?.prospects.map((p) => p.domain) ?? []),
      ...existingPubs.filter((p) => p.qualificationStatus !== 'excluded').map((p) => p.domain),
    ];

    const dedupe = await invokeTool<{ domains: string[]; existingDomains: string[]; excludedDomains: string[] }, { unique: string[]; duplicates: string[]; blocked: string[] }>('prospectDeduplication', {
      domains: candidateDomains,
      existingDomains: [],
      excludedDomains: pctx?.excludedDomains ?? [],
    }, ctx);
    toolCalls.push({ toolId: 'prospectDeduplication', ok: dedupe.ok, summary: dedupe.summary, latencyMs: dedupe.latencyMs });
    evidence.push(...dedupe.evidence);

    let qualifiedCount = 0;
    let draftsCreated = 0;
    for (const dom of (dedupe.data?.unique ?? []).slice(0, 5)) {
      const pubMeta = discovered.data?.prospects.find((p) => p.domain === dom) ?? existingPubs.find((p) => p.domain.toLowerCase() === dom);
      const q = await invokeTool<unknown, { status: string; reasons: string[] }>('publisherQualification', {
        domain: dom,
        publisherNiche: pubMeta?.niche || targetNiche,
        targetNiche,
        askingPrice: pubMeta?.askingPrice ?? null,
        budgetMax,
        excludedDomains: pctx?.excludedDomains ?? [],
      }, ctx);
      toolCalls.push({ toolId: 'publisherQualification', ok: q.ok, summary: q.summary, latencyMs: q.latencyMs });
      evidence.push(...q.evidence);
      if (q.data?.status === 'qualified' || q.data?.status === 'review') {
        qualifiedCount += 1;
        const draft = await invokeTool<unknown, { subject: string; body: string }>('outreachPersonalizer', {
          publisherDomain: dom,
          brandName: pctx?.project.name.replace(/\s*\(DEMO\)/i, '') || ctx.projectOrigin,
          targetUrl: ctx.projectUrl,
          topic: targetNiche,
        }, ctx);
        toolCalls.push({ toolId: 'outreachPersonalizer', ok: draft.ok, summary: draft.summary, latencyMs: draft.latencyMs });
        evidence.push(...draft.evidence);
        if (draft.ok && draft.data) {
          addOutreachDraft({
            id: uid('msg'),
            projectId: ctx.projectId,
            publisherDomain: dom,
            recipientEmail: pubMeta?.contactEmail || `editor@${dom}`,
            subject: draft.data.subject,
            body: draft.data.body,
            direction: 'outbound-draft',
            status: 'awaiting_approval',
            createdAt: new Date().toISOString(),
          });
          draftsCreated += 1;
        }
      }
    }

    const pr = await invokeTool('digitalPrResearch', { niche: targetNiche }, ctx);
    toolCalls.push({ toolId: 'digitalPrResearch', ok: pr.ok, summary: pr.summary, latencyMs: pr.latencyMs });
    evidence.push(...pr.evidence);

    const needsConnection = draftsCreated > 0 ? ['conn-email'] : ['conn-email'];
    const blockers = candidateDomains.length === 0
      ? ['No publisher prospects supplied yet. Import a publisher CSV or add candidates — zero fake inventory created.']
      : [];

    return {
      department: 'authority-pr',
      agentName: this.name,
      ok: true,
      summary: candidateDomains.length
        ? `Qualified ${qualifiedCount} prospect(s), created ${draftsCreated} unsent outreach draft(s) (approval required).`
        : 'Prepared Digital PR angles; waiting on imported publisher CSV or discovery connector.',
      outputs: { uniqueProspects: dedupe.data?.unique.length ?? 0, qualifiedCount, draftsCreated, prAngles: pr.data },
      evidence,
      toolCalls,
      blockers,
      needsApproval: draftsCreated > 0,
      needsConnection,
    };
  },
};
