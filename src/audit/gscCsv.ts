import type { GscImport, GscRow } from '../types/domain';
import { uid } from '../core/utils';

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

function parseNumeric(raw: string | undefined): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[%$,\s]/g, '');
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

export function parseGscCsv(csvText: string, projectId: string, filename: string): GscImport {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    throw new Error('CSV must include a header row and at least one data row.');
  }

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const clicksIdx = headers.findIndex((h) => h.includes('click'));
  const impIdx = headers.findIndex((h) => h.includes('impression'));
  const ctrIdx = headers.findIndex((h) => h.includes('ctr'));
  const posIdx = headers.findIndex((h) => h.includes('position'));
  const dimIdx = 0;

  if (clicksIdx === -1 && impIdx === -1) {
    throw new Error('Could not find "Clicks" or "Impressions" columns expected in a Google Search Console CSV export.');
  }

  const rows: GscRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const dimension = cols[dimIdx] ?? '';
    if (!dimension) continue;
    const clicks = clicksIdx >= 0 ? parseNumeric(cols[clicksIdx]) : 0;
    const impressions = impIdx >= 0 ? parseNumeric(cols[impIdx]) : 0;
    const ctrRaw = ctrIdx >= 0 ? cols[ctrIdx] : '';
    const ctr = ctrRaw
      ? ctrRaw.includes('%')
        ? parseNumeric(ctrRaw)
        : parseNumeric(ctrRaw) * (parseNumeric(ctrRaw) <= 1 ? 100 : 1)
      : impressions > 0
        ? (clicks / impressions) * 100
        : 0;
    const position = posIdx >= 0 ? parseNumeric(cols[posIdx]) : 0;
    rows.push({
      dimension,
      clicks,
      impressions,
      ctr: Math.round(ctr * 100) / 100,
      position: Math.round(position * 100) / 100,
    });
  }

  if (rows.length === 0) {
    throw new Error('No valid data rows were found in the uploaded CSV.');
  }

  const totalClicks = rows.reduce((acc, r) => acc + r.clicks, 0);
  const totalImpressions = rows.reduce((acc, r) => acc + r.impressions, 0);
  const avgCtr = totalImpressions > 0 ? Math.round((totalClicks / totalImpressions) * 10000) / 100 : 0;
  const posRows = rows.filter((r) => r.position > 0);
  const avgPosition =
    posRows.length > 0
      ? Math.round((posRows.reduce((acc, r) => acc + r.position, 0) / posRows.length) * 100) / 100
      : 0;

  return {
    id: uid('gsc'),
    projectId,
    filename,
    importedAt: new Date().toISOString(),
    dimensionLabel: splitCsvLine(lines[0])[0] || 'Query / Page',
    rows: rows.slice(0, 500),
    totalClicks,
    totalImpressions,
    avgCtr,
    avgPosition,
  };
}
