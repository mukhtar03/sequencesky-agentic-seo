import { describe, expect, it } from 'vitest';
import {
  analyzeHtmlPage,
  extractRobotsTxt,
  generateFindings,
  isPathAllowedByRobots,
  parseSitemapUrls,
} from '../src/audit/analyzer';
import { exportAuditCsv, exportAuditHtml, exportAuditJson } from '../src/audit/exporter';
import { parseGscCsv } from '../src/audit/gscCsv';
import { DEMO_SITE_FIXTURES, DEMO_SITE_ORIGIN, DEMO_SITE_ROBOTS } from '../src/data/catalog';
import { normalizeUrl } from '../src/core/utils';
import type { AuditRun, Project } from '../src/types/domain';

describe('normalizeUrl', () => {
  it('accepts valid https and bare domains and strips hash fragments', () => {
    expect(normalizeUrl('example.com/page#top')).toEqual({
      url: 'https://example.com/page',
      origin: 'https://example.com',
    });
    expect(normalizeUrl('http://localhost:8080/test')).toEqual({
      url: 'http://localhost:8080/test',
      origin: 'http://localhost:8080',
    });
  });

  it('rejects non-http schemes and empty strings', () => {
    expect(normalizeUrl('javascript:alert(1)')).toBeNull();
    expect(normalizeUrl('   ')).toBeNull();
  });
});

describe('robots.txt & sitemap parsers', () => {
  it('parses disallow paths and sitemaps accurately', () => {
    const robots = extractRobotsTxt(DEMO_SITE_ROBOTS, `${DEMO_SITE_ORIGIN}/robots.txt`);
    expect(robots.disallowAll).toBe(false);
    expect(robots.disallowedPaths).toContain('/wp-admin/');
    expect(robots.sitemaps).toEqual([`${DEMO_SITE_ORIGIN}/sitemap.xml`]);
    expect(isPathAllowedByRobots('/menu', robots.disallowedPaths)).toBe(true);
    expect(isPathAllowedByRobots('/wp-admin/options.php', robots.disallowedPaths)).toBe(false);
  });

  it('detects blanket Disallow: /', () => {
    const robots = extractRobotsTxt('User-agent: *\nDisallow: /', 'https://blocked.example/robots.txt');
    expect(robots.disallowAll).toBe(true);
    expect(isPathAllowedByRobots('/anything', robots.disallowedPaths)).toBe(false);
  });

  it('parses sitemap URLs and filters to same origin', () => {
    const xml = `
      <urlset>
        <url><loc>https://site.example/</loc></url>
        <url><loc>https://site.example/blog#sec</loc></url>
        <url><loc>https://other.example/evil</loc></url>
      </urlset>`;
    expect(parseSitemapUrls(xml, 'https://site.example')).toEqual([
      'https://site.example/',
      'https://site.example/blog',
    ]);
  });
});

describe('analyzeHtmlPage & generateFindings', () => {
  it('extracts core SEO signals and detects realistic issues on demo fixture', () => {
    const pages = DEMO_SITE_FIXTURES.map((f) =>
      analyzeHtmlPage({ url: f.url, html: f.html, status: 200, source: 'browser-crawl' }),
    );
    const robots = extractRobotsTxt(DEMO_SITE_ROBOTS, `${DEMO_SITE_ORIGIN}/robots.txt`);
    const findings = generateFindings(pages, robots);
    const ruleIds = new Set(findings.map((f) => f.ruleId));

    expect(pages.length).toBe(4);
    expect(pages[0].h1s.length).toBe(2);
    expect(pages[0].imagesMissingAlt).toBe(1);
    expect(pages[2].indexable).toBe(false);
    expect(pages[2].jsonLdErrors).toBe(1);
    expect(pages[3].jsonLdTypes).toContain('Organization');
    expect(pages[3].links.some((l) => l.sponsored && l.nofollow)).toBe(true);

    expect(ruleIds.has('SHORT_TITLE')).toBe(true);
    expect(ruleIds.has('MULTIPLE_H1')).toBe(true);
    expect(ruleIds.has('IMAGES_MISSING_ALT')).toBe(true);
    expect(ruleIds.has('MISSING_META_DESCRIPTION')).toBe(true);
    expect(ruleIds.has('META_NOINDEX')).toBe(true);
    expect(ruleIds.has('CROSS_DOMAIN_CANONICAL')).toBe(true);
    expect(ruleIds.has('INVALID_JSON_LD')).toBe(true);
    expect(ruleIds.has('MISSING_H1')).toBe(true);
    expect(ruleIds.has('MISSING_VIEWPORT')).toBe(true);
    expect(ruleIds.has('MISSING_HTML_LANG')).toBe(true);
  });
});

describe('exporters', () => {
  it('exports matching JSON, CSV, and HTML containing all findings and demo label', () => {
    const pages = DEMO_SITE_FIXTURES.map((f) =>
      analyzeHtmlPage({ url: f.url, html: f.html, status: 200, source: 'browser-crawl' }),
    );
    const robots = extractRobotsTxt(DEMO_SITE_ROBOTS, `${DEMO_SITE_ORIGIN}/robots.txt`);
    const findings = generateFindings(pages, robots);
    const project: Project = {
      id: 'prj_test',
      name: 'Demo Bakery',
      url: `${DEMO_SITE_ORIGIN}/`,
      origin: DEMO_SITE_ORIGIN,
      isDemo: true,
      niche: 'Bakery',
      notes: '',
      createdAt: '2026-12-25T00:00:00Z',
      scope: {
        sameOriginOnly: true,
        maxPages: 4,
        delayMs: 250,
        respectRobots: true,
        includeSubpaths: '',
        scopeConfirmedAt: '2026-12-25T00:00:00Z',
      },
    };
    const run: AuditRun = {
      id: 'aud_test',
      projectId: project.id,
      mode: 'demo-fixture',
      isDemo: true,
      startedAt: '2026-12-25T00:00:00Z',
      completedAt: '2026-12-25T00:00:02Z',
      scopeConfirmed: true,
      maxPages: 4,
      pagesAttempted: 4,
      pagesSucceeded: 4,
      pagesBlocked: 0,
      robots,
      pages,
      findings,
      notes: ['Demo test'],
    };

    const json = JSON.parse(exportAuditJson(project, run, []));
    expect(json.findings.length).toBe(findings.length);
    expect(json.isDemoData).toBe(true);

    const csv = exportAuditCsv(run);
    expect(csv.split('\n').length).toBe(findings.length + 1);
    expect(csv).toContain('YES (DEMO)');

    const html = exportAuditHtml(project, run, []);
    expect(html).toContain('DEMO DATA');
    expect(html).toContain('Demo Bakery');
    expect(html).toContain(findings[0].ruleId.replaceAll('_', ' ') ? findings[0].title : '');
  });
});

describe('parseGscCsv', () => {
  it('parses a standard Google Search Console Queries export', () => {
    const csv = [
      'Top queries,Clicks,Impressions,CTR,Position',
      'artisan sourdough bakery,120,2400,5%,4.2',
      'sourdough catering,30,1000,3.0%,9.5',
    ].join('\n');
    const parsed = parseGscCsv(csv, 'prj_1', 'Queries.csv');
    expect(parsed.rows.length).toBe(2);
    expect(parsed.totalClicks).toBe(150);
    expect(parsed.totalImpressions).toBe(3400);
    expect(parsed.avgCtr).toBe(4.41);
    expect(parsed.avgPosition).toBe(6.85);
  });

  it('throws clear error when required columns are missing', () => {
    expect(() => parseGscCsv('foo,bar\n1,2', 'prj_1', 'bad.csv')).toThrow(/Clicks/);
  });
});
