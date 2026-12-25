import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';
import type { PageAudit } from '../../types/domain';

export const topicalMapTool: ToolDefinition<{ pages: PageAudit[] }, { pillars: Array<{ section: string; pages: string[]; count: number }> }> = {
  id: 'topicalMap',
  name: 'Topical Map Builder',
  ownerAgent: 'content-intelligence',
  description: 'Organizes crawled site URLs into path-based topic pillars and supporting pages.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Derived directly from real audited page paths.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'browser-crawl',
  inputSchemaSummary: '{ pages: PageAudit[] }',
  outputSchemaSummary: '{ pillars: [{ section, pages[], count }] }',
  limitations: ['Flat URL structures group under "root".'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/content/topicalMap.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const map = new Map<string, string[]>();
      for (const p of (input.pages || []).filter((x) => !x.fetchError)) {
        let seg = 'root';
        try {
          const parts = new URL(p.url).pathname.split('/').filter(Boolean);
          seg = parts[0] || 'root';
        } catch { /* ignore */ }
        map.set(seg, [...(map.get(seg) ?? []), p.url]);
      }
      const pillars = Array.from(map.entries()).map(([section, pages]) => ({ section, pages, count: pages.length })).sort((a, b) => b.count - a.count);
      return {
        ok: true,
        data: { pillars },
        evidence: [makeEvidence({ sourceType: 'browser-crawl', sourceName: 'topicalMap', confidence: 0.88, confidenceReason: 'Grouped real crawled URLs by section path', rawRef: `${pillars.length} pillar(s)`, projectId: ctx.projectId, affectedEntity: ctx.projectOrigin })],
        summary: `Mapped site into ${pillars.length} topical section(s).`,
        warnings: [],
      };
    });
  },
};
