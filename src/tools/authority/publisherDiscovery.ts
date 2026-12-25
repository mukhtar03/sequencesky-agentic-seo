import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';

export interface DiscoveredProspect { domain: string; sourceUrl?: string; niche: string; contactEmail?: string; askingPrice?: number | null; sourceType: 'customer-import' | 'browser-crawl'; note: string; }

export const publisherDiscoveryTool: ToolDefinition<{ csvText?: string; urls?: string[]; niche?: string }, { prospects: DiscoveredProspect[]; needsConnection: boolean }> = {
  id: 'publisherDiscovery',
  name: 'Publisher Discovery (Import / URL List)',
  ownerAgent: 'authority-pr',
  description: 'Discovers publisher candidates strictly from customer-supplied CSVs or permitted public URL lists. Never invents publisher inventory.',
  executionMode: 'import',
  status: 'LOCAL',
  statusReason: 'Imports real user-supplied prospects; licensed discovery API marked NEEDS CONNECTION.',
  requiredPermissions: ['create:campaign'],
  evidenceType: 'customer-import',
  inputSchemaSummary: '{ csvText?, urls?, niche? }',
  outputSchemaSummary: '{ prospects[], needsConnection }',
  limitations: ['No fabricated publisher database; supply CSV/URL list or connect licensed discovery API.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/authority/publisherDiscovery.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const prospects: DiscoveredProspect[] = [];
      if (input.csvText) {
        const lines = input.csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        for (let i = 1; i < lines.length; i++) {
          const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
          if (!cols[0]) continue;
          const domain = cols[0].replace(/^https?:\/\//i, '').split('/')[0].toLowerCase();
          prospects.push({ domain, niche: cols[1] || input.niche || 'General', contactEmail: cols[2] || '', askingPrice: cols[3] ? Number(cols[3]) || null : null, sourceType: 'customer-import', note: 'Imported from supplied CSV' });
        }
      }
      for (const u of input.urls ?? []) {
        try {
          const parsed = new URL(u.startsWith('http') ? u : `https://${u}`);
          prospects.push({ domain: parsed.hostname.toLowerCase(), sourceUrl: parsed.toString(), niche: input.niche || 'General', sourceType: 'customer-import', note: 'Supplied URL candidate' });
        } catch { /* skip invalid */ }
      }
      return {
        ok: true,
        data: { prospects, needsConnection: prospects.length === 0 },
        evidence: [makeEvidence({ sourceType: prospects.length ? 'customer-import' : 'unavailable', sourceName: 'publisherDiscovery', confidence: prospects.length ? 0.9 : 0.1, confidenceReason: prospects.length ? 'Parsed from user-supplied CSV/URLs' : 'No prospects supplied and no licensed discovery API connected', rawRef: `${prospects.length} prospect(s)`, projectId: ctx.projectId, affectedEntity: ctx.projectOrigin })],
        summary: prospects.length ? `Discovered ${prospects.length} real candidate(s) from supplied input.` : 'No prospects supplied. Import a publisher CSV or connect a licensed discovery source — zero fake inventory created.',
        warnings: prospects.length ? [] : ['Add publisher URLs or CSV to run qualification.'],
      };
    });
  },
};
