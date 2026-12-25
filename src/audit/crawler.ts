import type {
  AuditFinding,
  AuditRun,
  EvidenceSource,
  PageAudit,
  Project,
  RobotsCheckResult,
} from '../types/domain';
import { uid } from '../core/utils';
import {
  analyzeHtmlPage,
  extractRobotsTxt,
  generateFindings,
  isPathAllowedByRobots,
  parseSitemapUrls,
} from './analyzer';
import type { WorkerRequest, WorkerResponse } from './audit.worker';
import { DEMO_SITE_FIXTURES, DEMO_SITE_ROBOTS } from '../data/catalog';

class AuditWorkerClient {
  private worker: Worker | null = null;
  private pending = new Map<string, { resolve: (v: WorkerResponse) => void; reject: (e: Error) => void }>();

  constructor() {
    try {
      this.worker = new Worker(new URL('./audit.worker.ts', import.meta.url), { type: 'module' });
      this.worker.addEventListener('message', (e: MessageEvent<WorkerResponse>) => {
        const entry = this.pending.get(e.data.id);
        if (!entry) return;
        this.pending.delete(e.data.id);
        if (e.data.type === 'error') entry.reject(new Error(e.data.message));
        else entry.resolve(e.data);
      });
      this.worker.addEventListener('error', () => {
        this.worker = null;
      });
    } catch {
      this.worker = null;
    }
  }

  async analyzePage(payload: {
    url: string;
    html: string;
    status: number | null;
    source: EvidenceSource;
    loadTimeMs?: number | null;
    contentType?: string;
  }): Promise<PageAudit> {
    if (!this.worker) {
      return analyzeHtmlPage(payload);
    }
    const id = uid('wk');
    const req: WorkerRequest = { type: 'analyze-page', id, payload };
    const resp = await this.send(id, req);
    return resp.type === 'page-result' ? resp.page : analyzeHtmlPage(payload);
  }

  async computeFindings(pages: PageAudit[], robots?: RobotsCheckResult): Promise<AuditFinding[]> {
    if (!this.worker) {
      return generateFindings(pages, robots);
    }
    const id = uid('wk');
    const req: WorkerRequest = { type: 'generate-findings', id, payload: { pages, robots } };
    const resp = await this.send(id, req);
    return resp.type === 'findings-result' ? resp.findings : generateFindings(pages, robots);
  }

  private send(id: string, req: WorkerRequest): Promise<WorkerResponse> {
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker!.postMessage(req);
    });
  }

  dispose(): void {
    this.worker?.terminate();
    this.worker = null;
    this.pending.clear();
  }
}

export interface ProgressUpdate {
  stage: string;
  completed: number;
  total: number;
  message: string;
}

function emptyPageError(url: string, source: EvidenceSource, error: string, status: number | null = null): PageAudit {
  return {
    url,
    status,
    source,
    fetchedAt: new Date().toISOString(),
    fetchError: error,
    title: '',
    titleLength: 0,
    metaDescription: '',
    metaDescriptionLength: 0,
    canonical: '',
    robotsMeta: '',
    viewport: '',
    lang: '',
    h1s: [],
    headings: [],
    wordCount: 0,
    links: [],
    internalLinkCount: 0,
    externalLinkCount: 0,
    images: [],
    imagesMissingAlt: 0,
    openGraphTags: {},
    jsonLdTypes: [],
    jsonLdErrors: 0,
    indexable: false,
    noindexReason: error,
    loadTimeMs: null,
  };
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const id = window.setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        window.clearTimeout(id);
        reject(new DOMException('Audit cancelled', 'AbortError'));
      },
      { once: true },
    );
  });
}

export async function runLiveBrowserAudit(
  project: Project,
  onProgress: (u: ProgressUpdate) => void,
  signal?: AbortSignal,
): Promise<AuditRun> {
  const startedAt = new Date().toISOString();
  const worker = new AuditWorkerClient();
  const notes: string[] = [
    'Browser-first audit runs strictly inside your browser tab.',
    'Cross-origin websites without permissive CORS headers will block fetch() reads; no proxy or bypass is used.',
    'Target-site JavaScript is not executed; only static HTML responses are parsed.',
  ];

  const robotsUrl = `${project.origin}/robots.txt`;
  let robots: RobotsCheckResult = {
    fetched: false,
    url: robotsUrl,
    disallowAll: false,
    sitemaps: [],
    disallowedPaths: [],
    rawSnippet: '',
  };

  try {
    onProgress({ stage: 'robots', completed: 0, total: project.scope.maxPages, message: `Checking ${robotsUrl}…` });
    try {
      const rResp = await fetch(robotsUrl, { method: 'GET', mode: 'cors', credentials: 'omit', signal });
      if (rResp.ok) {
        const text = await rResp.text();
        robots = extractRobotsTxt(text, robotsUrl);
        notes.push(`robots.txt retrieved (${robots.disallowedPaths.length} disallow rule(s), ${robots.sitemaps.length} sitemap(s)).`);
      } else {
        robots.error = `HTTP ${rResp.status} reading robots.txt`;
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') throw err;
      robots.error =
        'Could not fetch robots.txt from browser (likely CORS policy, network block, or offline target).';
    }

    const queue: string[] = [project.url];
    const visited = new Set<string>();
    const pages: PageAudit[] = [];

    // Seed from sitemap if readable
    if (robots.sitemaps.length > 0 && queue.length < project.scope.maxPages) {
      try {
        const smResp = await fetch(robots.sitemaps[0], { mode: 'cors', credentials: 'omit', signal });
        if (smResp.ok) {
          const xml = await smResp.text();
          const discovered = parseSitemapUrls(xml, project.scope.sameOriginOnly ? project.origin : undefined);
          for (const u of discovered) {
            if (queue.length >= project.scope.maxPages * 2) break;
            if (!queue.includes(u)) queue.push(u);
          }
          notes.push(`Discovered ${discovered.length} URL(s) from sitemap.`);
        }
      } catch (err) {
        if ((err as Error).name === 'AbortError') throw err;
        notes.push('Sitemap could not be read from browser due to CORS or network error.');
      }
    }

    while (queue.length > 0 && pages.length < project.scope.maxPages) {
      if (signal?.aborted) break;
      const targetUrl = queue.shift()!;
      if (visited.has(targetUrl)) continue;
      visited.add(targetUrl);

      let parsedTarget: URL;
      try {
        parsedTarget = new URL(targetUrl);
      } catch {
        continue;
      }

      if (project.scope.sameOriginOnly && parsedTarget.origin !== project.origin) continue;
      if (
        project.scope.includeSubpaths.trim() &&
        !parsedTarget.pathname.startsWith(project.scope.includeSubpaths.trim())
      ) {
        continue;
      }
      if (project.scope.respectRobots && robots.fetched && !isPathAllowedByRobots(parsedTarget.pathname, robots.disallowedPaths)) {
        pages.push(
          emptyPageError(targetUrl, 'browser-crawl', 'Skipped: disallowed by robots.txt for User-agent: *'),
        );
        continue;
      }

      onProgress({
        stage: 'crawling',
        completed: pages.length,
        total: project.scope.maxPages,
        message: `Fetching ${targetUrl} (${pages.length + 1}/${project.scope.maxPages})…`,
      });

      const t0 = performance.now();
      try {
        const resp = await fetch(targetUrl, {
          method: 'GET',
          mode: 'cors',
          credentials: 'omit',
          redirect: 'follow',
          signal,
        });
        const elapsed = Math.round(performance.now() - t0);
        const contentType = resp.headers.get('content-type') || '';
        if (contentType && !contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
          pages.push(
            emptyPageError(targetUrl, 'browser-crawl', `Skipped non-HTML response (${contentType})`, resp.status),
          );
        } else {
          const html = await resp.text();
          const analyzed = await worker.analyzePage({
            url: targetUrl,
            html,
            status: resp.status,
            source: 'browser-crawl',
            loadTimeMs: elapsed,
            contentType,
          });
          pages.push(analyzed);

          // Enqueue internal links inside confirmed scope
          for (const link of analyzed.links) {
            if (pages.length + queue.length >= project.scope.maxPages * 3) break;
            if (!link.internal && project.scope.sameOriginOnly) continue;
            if (!visited.has(link.href) && !queue.includes(link.href)) {
              queue.push(link.href);
            }
          }
        }
      } catch (err) {
        if ((err as Error).name === 'AbortError') throw err;
        pages.push(
          emptyPageError(
            targetUrl,
            'browser-crawl',
            'Blocked by browser CORS policy, rate limit, TLS/network error, or unreachable host. Use Paste/Upload HTML to inspect this page.',
          ),
        );
      }

      if (queue.length > 0 && pages.length < project.scope.maxPages && project.scope.delayMs > 0) {
        await sleep(project.scope.delayMs, signal);
      }
    }

    onProgress({
      stage: 'analyzing',
      completed: pages.length,
      total: Math.max(pages.length, 1),
      message: 'Generating evidence-backed findings…',
    });

    const findings = await worker.computeFindings(pages, robots);
    const pagesSucceeded = pages.filter((p) => !p.fetchError).length;
    const pagesBlocked = pages.filter((p) => Boolean(p.fetchError)).length;

    return {
      id: uid('aud'),
      projectId: project.id,
      mode: 'live-crawl',
      isDemo: false,
      startedAt,
      completedAt: new Date().toISOString(),
      scopeConfirmed: Boolean(project.scope.scopeConfirmedAt),
      maxPages: project.scope.maxPages,
      pagesAttempted: pages.length,
      pagesSucceeded,
      pagesBlocked,
      robots,
      pages,
      findings,
      notes,
    };
  } finally {
    worker.dispose();
  }
}

export async function runImportedHtmlAudit(
  project: Project,
  inputs: Array<{ url: string; html: string }>,
  onProgress: (u: ProgressUpdate) => void,
): Promise<AuditRun> {
  const startedAt = new Date().toISOString();
  const worker = new AuditWorkerClient();
  try {
    const pages: PageAudit[] = [];
    for (let i = 0; i < inputs.length; i++) {
      onProgress({
        stage: 'analyzing',
        completed: i,
        total: inputs.length,
        message: `Parsing imported HTML (${i + 1}/${inputs.length})…`,
      });
      pages.push(
        await worker.analyzePage({
          url: inputs[i].url,
          html: inputs[i].html,
          status: 200,
          source: 'customer-import',
          contentType: 'text/html (imported)',
          loadTimeMs: null,
        }),
      );
    }
    const findings = await worker.computeFindings(pages);
    return {
      id: uid('aud'),
      projectId: project.id,
      mode: 'imported-html',
      isDemo: false,
      startedAt,
      completedAt: new Date().toISOString(),
      scopeConfirmed: true,
      maxPages: inputs.length,
      pagesAttempted: inputs.length,
      pagesSucceeded: pages.length,
      pagesBlocked: 0,
      robots: {
        fetched: false,
        url: `${project.origin}/robots.txt`,
        error: 'Not fetched in HTML-import mode.',
        disallowAll: false,
        sitemaps: [],
        disallowedPaths: [],
        rawSnippet: '',
      },
      pages,
      findings,
      notes: [
        'HTML parsed locally in a Web Worker using customer-supplied files/markup.',
        'Source labeled "Customer-imported file". HTTP status headers and robots.txt were not live-fetched.',
      ],
    };
  } finally {
    worker.dispose();
  }
}

export async function runDemoFixtureAudit(
  project: Project,
  onProgress: (u: ProgressUpdate) => void,
): Promise<AuditRun> {
  const startedAt = new Date().toISOString();
  const worker = new AuditWorkerClient();
  try {
    const robots = extractRobotsTxt(DEMO_SITE_ROBOTS, `${project.origin}/robots.txt`);
    const pages: PageAudit[] = [];
    for (let i = 0; i < DEMO_SITE_FIXTURES.length; i++) {
      onProgress({
        stage: 'analyzing',
        completed: i,
        total: DEMO_SITE_FIXTURES.length,
        message: `Analyzing DEMO sample page ${i + 1}/${DEMO_SITE_FIXTURES.length}…`,
      });
      pages.push(
        await worker.analyzePage({
          url: DEMO_SITE_FIXTURES[i].url,
          html: DEMO_SITE_FIXTURES[i].html,
          status: 200,
          source: 'browser-crawl',
          contentType: 'text/html; charset=utf-8',
          loadTimeMs: 42 + i * 11,
        }),
      );
    }
    const findings = await worker.computeFindings(pages, robots);
    return {
      id: uid('aud'),
      projectId: project.id,
      mode: 'demo-fixture',
      isDemo: true,
      startedAt,
      completedAt: new Date().toISOString(),
      scopeConfirmed: true,
      maxPages: DEMO_SITE_FIXTURES.length,
      pagesAttempted: DEMO_SITE_FIXTURES.length,
      pagesSucceeded: pages.length,
      pagesBlocked: 0,
      robots,
      pages,
      findings,
      notes: [
        'DEMO DATA: Uses an embedded fictional bakery HTML fixture parsed LIVE by the real SequenceSky analyzer.',
        'Do not confuse these sample findings with your real connected website.',
      ],
    };
  } finally {
    worker.dispose();
  }
}

/**
 * Real browser-attemptable publication verification check for Department 8.
 * Accurately reports CORS blocks without pretending verification succeeded.
 */
export async function verifyPublishedLink(
  liveArticleUrl: string,
  expectedTargetUrl: string,
  expectedAnchor?: string,
): Promise<{
  verified: boolean;
  corsBlocked: boolean;
  status: number | null;
  foundLink: boolean;
  anchorMatch: boolean;
  relAttributes: string;
  summary: string;
}> {
  try {
    const resp = await fetch(liveArticleUrl, { mode: 'cors', credentials: 'omit' });
    const html = await resp.text();
    const page = analyzeHtmlPage({
      url: liveArticleUrl,
      html,
      status: resp.status,
      source: 'browser-crawl',
    });
    const normTarget = expectedTargetUrl.replace(/\/$/, '').toLowerCase();
    const matched = page.links.find(
      (l) => l.href.replace(/\/$/, '').toLowerCase().includes(normTarget),
    );
    if (!matched) {
      return {
        verified: false,
        corsBlocked: false,
        status: resp.status,
        foundLink: false,
        anchorMatch: false,
        relAttributes: '',
        summary: `Page responded HTTP ${resp.status}, but target URL (${expectedTargetUrl}) was not found in static HTML links.`,
      };
    }
    const anchorOk = expectedAnchor
      ? matched.text.toLowerCase().includes(expectedAnchor.toLowerCase())
      : true;
    return {
      verified: resp.ok && anchorOk,
      corsBlocked: false,
      status: resp.status,
      foundLink: true,
      anchorMatch: anchorOk,
      relAttributes: matched.rel || '(none / follow)',
      summary: `HTTP ${resp.status} · Target link FOUND · Anchor "${matched.text}" (${anchorOk ? 'matches' : 'differs'}) · rel="${matched.rel || 'none'}"`,
    };
  } catch {
    return {
      verified: false,
      corsBlocked: true,
      status: null,
      foundLink: false,
      anchorMatch: false,
      relAttributes: 'unavailable',
      summary:
        'Could not fetch live article from browser (CORS or network policy blocked). Paste the article HTML manually or wait for backend verification worker.',
    };
  }
}
