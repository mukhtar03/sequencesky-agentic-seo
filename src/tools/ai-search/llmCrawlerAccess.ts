import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';

const AI_BOTS = ['GPTBot', 'OAI-SearchBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended', 'Applebot-Extended'];

export const llmCrawlerAccessTool: ToolDefinition<{ robotsTxt: string }, { rules: Array<{ bot: string; blocked: boolean; note: string }>; blockedCount: number }> = {
  id: 'llmCrawlerAccess',
  name: 'AI Crawler Access Check',
  ownerAgent: 'ai-search',
  description: 'Checks robots.txt directives for common AI search/training crawlers without guessing private citation algorithms.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Exact text check of robots.txt rules.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'browser-crawl',
  inputSchemaSummary: '{ robotsTxt: string }',
  outputSchemaSummary: '{ rules: [{ bot, blocked, note }], blockedCount }',
  limitations: ['CDN/WAF bot rules are invisible to robots.txt checks alone.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/ai-search/llmCrawlerAccess.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const lines = (input.robotsTxt || '').split(/\r?\n/).map((l) => l.replace(/#.*$/, '').trim());
      const groups: Record<string, string[]> = {};
      let current = '';
      for (const l of lines) {
        const m = l.match(/^user-agent:\s*(.+)$/i);
        if (m) { current = m[1].trim().toLowerCase(); groups[current] = groups[current] ?? []; continue; }
        const d = l.match(/^disallow:\s*(.*)$/i);
        if (d && current) groups[current].push(d[1].trim());
      }
      const starBlocked = (groups['*'] ?? []).includes('/');
      const rules = AI_BOTS.map((bot) => {
        const specific = groups[bot.toLowerCase()];
        const blocked = specific ? specific.includes('/') : starBlocked;
        return { bot, blocked, note: specific ? `Explicit rule for ${bot}` : starBlocked ? 'Inherited Disallow: / from *' : 'Allowed by default' };
      });
      const blockedCount = rules.filter((r) => r.blocked).length;
      return {
        ok: true,
        data: { rules, blockedCount },
        evidence: [makeEvidence({ sourceType: input.robotsTxt ? 'browser-crawl' : 'unavailable', sourceName: 'llmCrawlerAccess', confidence: input.robotsTxt ? 0.94 : 0.3, confidenceReason: input.robotsTxt ? 'Parsed robots.txt crawler groups' : 'No robots.txt text supplied', rawRef: `${blockedCount}/${AI_BOTS.length} AI crawlers disallowed`, projectId: ctx.projectId, affectedEntity: ctx.projectOrigin })],
        summary: input.robotsTxt ? `${blockedCount}/${AI_BOTS.length} AI crawlers blocked by robots.txt.` : 'No robots.txt supplied — fetch robots.txt or paste contents.',
        warnings: blockedCount ? [`${blockedCount} AI crawler(s) explicitly blocked in robots.txt.`] : [],
      };
    });
  },
};
