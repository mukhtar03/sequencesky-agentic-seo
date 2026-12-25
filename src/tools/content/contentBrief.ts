import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';

export interface ContentBriefOutput { topic: string; targetUrl: string; intent: string; audience: string; outline: string[]; internalLinks: string[]; entities: string[]; evidenceNotes: string[]; }

export const contentBriefTool: ToolDefinition<{ topic: string; targetUrl?: string; existingUrls?: string[]; niche?: string }, ContentBriefOutput> = {
  id: 'contentBrief',
  name: 'Content Brief Generator',
  ownerAgent: 'content-intelligence',
  description: 'Builds a structured editorial brief with intent, outline, entities, internal links, and verification notes without inventing citations.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Deterministic structured brief builder; optional LLM enriches prose later.',
  requiredPermissions: ['run:draft_generation'],
  evidenceType: 'heuristic',
  inputSchemaSummary: '{ topic, targetUrl?, existingUrls?, niche? }',
  outputSchemaSummary: 'ContentBriefOutput',
  limitations: ['Does not invent statistics or citations — author must supply verified sources.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/content/contentBrief.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const topic = (input.topic || 'Core SEO page').trim();
      const lower = topic.toLowerCase();
      const intent = /buy|price|cost|pricing|service|agency|hire|quote/.test(lower) ? 'Commercial / Transactional' : /how|what|why|guide|tutorial|vs|compare/.test(lower) ? 'Informational / Comparison' : 'Commercial Investigation';
      const entities = Array.from(new Set(topic.split(/\s+/).filter((w) => w.length > 3).map((w) => w.replace(/[^a-zA-Z0-9-]/g, '')))).slice(0, 8);
      const brief: ContentBriefOutput = {
        topic,
        targetUrl: input.targetUrl || ctx.projectUrl,
        intent,
        audience: input.niche ? `${input.niche} decision-makers and practitioners` : 'Primary target website audience',
        outline: [
          `H1: Clear outcome-led headline for "${topic}"`,
          'H2: Direct answer & summary (for featured snippets and AI answer clarity)',
          'H2: Verified evidence, steps, or comparison criteria',
          'H2: Common pitfalls, limits & transparent tradeoffs',
          'H2: Practical checklist / next action',
          'H2: Frequently asked questions (use real customer questions)',
        ],
        internalLinks: (input.existingUrls ?? [ctx.projectUrl]).slice(0, 4),
        entities,
        evidenceNotes: ['Verify every external claim/statistic before publishing.', 'Never publish automatically without human approval.'],
      };
      return {
        ok: true,
        data: brief,
        evidence: [makeEvidence({ sourceType: 'heuristic', sourceName: 'contentBrief', confidence: 0.78, confidenceReason: 'Structured brief template derived from topic & project context', rawRef: `Brief:${topic} (${intent})`, projectId: ctx.projectId, affectedEntity: brief.targetUrl })],
        summary: `Generated ${intent} content brief for "${topic}".`,
        warnings: ['Citations must be added and verified manually — none were invented.'],
      };
    });
  },
};
