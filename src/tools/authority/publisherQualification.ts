import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';

export interface QualificationInput { domain: string; publisherNiche: string; targetNiche: string; askingPrice?: number | null; budgetMax?: number | null; excludedDomains?: string[]; linkAttribute?: string; }
export interface QualificationOutput { domain: string; status: 'qualified' | 'rejected' | 'review'; reasons: string[]; }

export const publisherQualificationTool: ToolDefinition<QualificationInput, QualificationOutput> = {
  id: 'publisherQualification',
  name: 'Publisher Qualification Gate',
  ownerAgent: 'authority-pr',
  description: 'Qualifies or rejects a publisher candidate transparently using niche relevance, exclusion list, and budget ceiling — never fake DR.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Transparent deterministic criteria with explicit rejection reasons.',
  requiredPermissions: ['create:campaign'],
  evidenceType: 'heuristic',
  inputSchemaSummary: '{ domain, publisherNiche, targetNiche, askingPrice?, budgetMax?, excludedDomains? }',
  outputSchemaSummary: '{ domain, status, reasons[] }',
  limitations: ['Editorial quality and spam footprints require manual review or connected site data.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/authority/publisherQualification.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const reasons: string[] = [];
      const dom = input.domain.toLowerCase();
      if ((input.excludedDomains ?? []).map((d) => d.toLowerCase()).includes(dom)) {
        return {
          ok: true,
          data: { domain: dom, status: 'rejected', reasons: ['On workspace exclusion / blacklist'] },
          evidence: [makeEvidence({ sourceType: 'heuristic', sourceName: 'publisherQualification', confidence: 1, confidenceReason: 'Matched explicit workspace exclusion list', rawRef: `REJECTED:${dom}`, projectId: ctx.projectId, affectedEntity: dom })],
          summary: `Rejected ${dom}: excluded domain.`,
          warnings: [],
        };
      }
      if (input.budgetMax && input.askingPrice && input.askingPrice > input.budgetMax) {
        return {
          ok: true,
          data: { domain: dom, status: 'rejected', reasons: [`Asking price $${input.askingPrice} exceeds budget ceiling $${input.budgetMax}`] },
          evidence: [makeEvidence({ sourceType: 'heuristic', sourceName: 'publisherQualification', confidence: 1, confidenceReason: 'Price exceeds user-defined budget ceiling', rawRef: `REJECTED:${dom} price>${input.budgetMax}`, projectId: ctx.projectId, affectedEntity: dom })],
          summary: `Rejected ${dom}: exceeds budget ceiling.`,
          warnings: [],
        };
      }
      const pTokens = input.publisherNiche.toLowerCase().split(/\W+/).filter((t) => t.length > 2);
      const tTokens = input.targetNiche.toLowerCase().split(/\W+/).filter((t) => t.length > 2);
      const overlap = pTokens.filter((t) => tTokens.includes(t));
      if (overlap.length > 0) reasons.push(`Topical overlap on: ${overlap.join(', ')}`);
      else reasons.push('Weak lexical niche overlap — review editorial relevance manually');
      if (input.linkAttribute === 'sponsored' || input.linkAttribute === 'nofollow') reasons.push(`Disclosure attribute noted: rel="${input.linkAttribute}"`);
      const status = overlap.length > 0 ? 'qualified' : 'review';
      return {
        ok: true,
        data: { domain: dom, status, reasons },
        evidence: [makeEvidence({ sourceType: 'heuristic', sourceName: 'publisherQualification', confidence: 0.78, confidenceReason: 'Rule-based topical & budget qualification', rawRef: `${status}:${reasons.join('; ')}`, projectId: ctx.projectId, affectedEntity: dom })],
        summary: `${dom}: ${status.toUpperCase()} (${reasons[0]})`,
        warnings: [],
      };
    });
  },
};
