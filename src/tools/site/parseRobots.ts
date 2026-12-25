import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';
import { extractRobotsTxt } from '../../audit/analyzer';
import type { RobotsCheckResult } from '../../types/domain';

export const parseRobotsTool: ToolDefinition<{ raw: string; url: string }, RobotsCheckResult> = {
  id: 'parseRobots',
  name: 'Parse robots.txt',
  ownerAgent: 'site-intelligence',
  description: 'Extracts User-agent rules, Disallow paths, and Sitemap directives from robots.txt content.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Pure deterministic parser.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'browser-crawl',
  inputSchemaSummary: '{ raw: string, url: string }',
  outputSchemaSummary: 'RobotsCheckResult',
  limitations: ['Evaluates User-agent: * directives primarily.'],
  testRef: 'tests/analyzer.test.ts',
  sourcePath: 'src/tools/site/parseRobots.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const parsed = extractRobotsTxt(input.raw || '', input.url || `${ctx.projectOrigin}/robots.txt`);
      return {
        ok: true,
        data: parsed,
        evidence: [makeEvidence({ sourceType: 'browser-crawl', sourceName: 'parseRobots', sourceUrl: parsed.url, confidence: 1, confidenceReason: 'Deterministic RFC-style directive parse', rawRef: `${parsed.disallowedPaths.length} disallow, ${parsed.sitemaps.length} sitemap`, projectId: ctx.projectId, affectedEntity: parsed.url })],
        summary: `Disallow all: ${parsed.disallowAll ? 'YES' : 'no'}, ${parsed.disallowedPaths.length} rule(s), ${parsed.sitemaps.length} sitemap(s).`,
        warnings: parsed.disallowAll ? ['robots.txt blocks all crawlers with Disallow: /'] : [],
      };
    });
  },
};
