import { randomId, validateSafePublicUrl } from './security';

export interface CrawledPageSignals {
  url: string;
  http_status: number;
  content_type: string;
  title: string;
  meta_description: string;
  canonical_url: string;
  robots_meta: string;
  h1_count: number;
  h2_count: number;
  word_count: number;
  img_count: number;
  img_missing_alt_count: number;
  has_structured_data: boolean;
  has_viewport_meta: boolean;
  internal_links_count: number;
  external_links_count: number;
  signals_json: Record<string, unknown>;
}

export interface ExtractedFinding {
  category: string;
  severity: 'critical' | 'high' | 'medium' | 'low' | 'info';
  title: string;
  description: string;
  recommendation: string;
  affected_url: string;
  evidence_snippet: string;
  signal_type: string;
}

const MAX_HTML_BYTES = 512 * 1024;
const MAX_REDIRECTS = 3;
const FETCH_TIMEOUT_MS = 8000;

function stripTags(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getAttr(tag: string, name: string): string {
  const re = new RegExp(`${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = tag.match(re);
  return (m?.[1] ?? m?.[2] ?? m?.[3] ?? '').trim();
}

export function extractHtmlSignals(finalUrl: string, httpStatus: number, contentType: string, html: string): CrawledPageSignals {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? stripTags(titleMatch[1]).slice(0, 300) : '';

  const metaTags = html.match(/<meta\b[^>]*>/gi) || [];
  let metaDescription = '';
  let robotsMeta = '';
  let hasViewport = false;
  for (const tag of metaTags) {
    const name = getAttr(tag, 'name').toLowerCase();
    const content = getAttr(tag, 'content');
    if (name === 'description' && !metaDescription) metaDescription = content.slice(0, 500);
    if (name === 'robots' && !robotsMeta) robotsMeta = content.slice(0, 200);
    if (name === 'viewport') hasViewport = true;
  }

  const linkTags = html.match(/<link\b[^>]*>/gi) || [];
  let canonicalUrl = '';
  for (const tag of linkTags) {
    if (getAttr(tag, 'rel').toLowerCase().split(/\s+/).includes('canonical')) {
      canonicalUrl = getAttr(tag, 'href').slice(0, 500);
      break;
    }
  }

  const h1Count = (html.match(/<h1\b[^>]*>/gi) || []).length;
  const h2Count = (html.match(/<h2\b[^>]*>/gi) || []).length;
  const bodyText = stripTags(html);
  const wordCount = bodyText ? bodyText.split(/\s+/).length : 0;

  const imgTags = html.match(/<img\b[^>]*>/gi) || [];
  let imgMissingAlt = 0;
  for (const tag of imgTags) {
    const alt = getAttr(tag, 'alt');
    if (!alt) imgMissingAlt++;
  }

  const hasStructuredData = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>/i.test(html);

  let originHost = '';
  try { originHost = new URL(finalUrl).hostname.toLowerCase(); } catch { /* ignore */ }
  const anchorTags = html.match(/<a\b[^>]*>/gi) || [];
  let internalLinks = 0;
  let externalLinks = 0;
  for (const tag of anchorTags) {
    const href = getAttr(tag, 'href');
    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:') || href.startsWith('javascript:')) continue;
    try {
      const resolved = new URL(href, finalUrl);
      if (resolved.hostname.toLowerCase() === originHost) internalLinks++;
      else externalLinks++;
    } catch { /* ignore invalid href */ }
  }

  return {
    url: finalUrl,
    http_status: httpStatus,
    content_type: contentType,
    title,
    meta_description: metaDescription,
    canonical_url: canonicalUrl,
    robots_meta: robotsMeta,
    h1_count: h1Count,
    h2_count: h2Count,
    word_count: wordCount,
    img_count: imgTags.length,
    img_missing_alt_count: imgMissingAlt,
    has_structured_data: hasStructuredData,
    has_viewport_meta: hasViewport,
    internal_links_count: internalLinks,
    external_links_count: externalLinks,
    signals_json: {
      titleLength: title.length,
      metaDescriptionLength: metaDescription.length,
      isHttps: finalUrl.startsWith('https://'),
      noindex: /noindex/i.test(robotsMeta),
    },
  };
}

export function deriveFindingsFromSignals(signals: CrawledPageSignals): ExtractedFinding[] {
  const findings: ExtractedFinding[] = [];
  if (signals.http_status >= 400) {
    findings.push({
      category: 'indexability',
      severity: 'critical',
      title: `Page returned HTTP ${signals.http_status}`,
      description: `The target URL responded with error status ${signals.http_status}, preventing reliable indexing.`,
      recommendation: 'Restore a 200 OK response or configure a 301 redirect to a relevant live page.',
      affected_url: signals.url,
      evidence_snippet: `HTTP status: ${signals.http_status}`,
      signal_type: 'http_status',
    });
  }
  if (/noindex/i.test(signals.robots_meta)) {
    findings.push({
      category: 'indexability',
      severity: 'critical',
      title: 'Meta robots noindex directive detected',
      description: `The page includes "${signals.robots_meta}", which blocks search engines from indexing it.`,
      recommendation: 'Remove noindex if this page should appear in search results.',
      affected_url: signals.url,
      evidence_snippet: `<meta name="robots" content="${signals.robots_meta}">`,
      signal_type: 'robots_meta',
    });
  }
  if (!signals.title) {
    findings.push({
      category: 'metadata',
      severity: 'high',
      title: 'Missing <title> tag',
      description: 'No HTML title tag was found on this page.',
      recommendation: 'Add a unique, descriptive 50–60 character <title> targeting the primary query.',
      affected_url: signals.url,
      evidence_snippet: 'No <title> element present in response HTML.',
      signal_type: 'title_tag',
    });
  } else if (signals.title.length < 25 || signals.title.length > 65) {
    findings.push({
      category: 'metadata',
      severity: 'low',
      title: `Suboptimal title length (${signals.title.length} chars)`,
      description: 'Title tags outside 25–65 characters may under-describe the page or truncate in search results.',
      recommendation: 'Rewrite the title tag to stay concisely within 50–60 characters.',
      affected_url: signals.url,
      evidence_snippet: signals.title,
      signal_type: 'title_tag',
    });
  }
  if (!signals.meta_description) {
    findings.push({
      category: 'metadata',
      severity: 'medium',
      title: 'Missing meta description',
      description: 'Search engines may generate less compelling snippets when no meta description is provided.',
      recommendation: 'Add a clear 140–160 character meta description summarizing the page value.',
      affected_url: signals.url,
      evidence_snippet: 'No <meta name="description"> element present.',
      signal_type: 'meta_description',
    });
  }
  if (signals.h1_count === 0) {
    findings.push({
      category: 'headings',
      severity: 'high',
      title: 'Missing H1 heading',
      description: 'No <h1> element was detected on the page.',
      recommendation: 'Add a single descriptive <h1> heading aligned with the page topic.',
      affected_url: signals.url,
      evidence_snippet: 'h1_count = 0',
      signal_type: 'heading_structure',
    });
  } else if (signals.h1_count > 1) {
    findings.push({
      category: 'headings',
      severity: 'low',
      title: `Multiple H1 headings (${signals.h1_count})`,
      description: 'Multiple H1 headings can dilute semantic hierarchy.',
      recommendation: 'Keep one primary <h1> and demote secondary headings to <h2>/<h3>.',
      affected_url: signals.url,
      evidence_snippet: `h1_count = ${signals.h1_count}`,
      signal_type: 'heading_structure',
    });
  }
  if (!signals.canonical_url) {
    findings.push({
      category: 'canonicals',
      severity: 'medium',
      title: 'Missing canonical link tag',
      description: 'No <link rel="canonical"> tag was found, increasing duplicate-URL ambiguity.',
      recommendation: 'Add a self-referencing canonical URL pointing to the preferred HTTPS URL.',
      affected_url: signals.url,
      evidence_snippet: 'No rel="canonical" link element present.',
      signal_type: 'canonical',
    });
  }
  if (!signals.has_viewport_meta) {
    findings.push({
      category: 'mobile',
      severity: 'high',
      title: 'Missing viewport meta tag',
      description: 'Without a viewport meta tag, mobile browsers may scale the page improperly.',
      recommendation: 'Add <meta name="viewport" content="width=device-width, initial-scale=1">.',
      affected_url: signals.url,
      evidence_snippet: 'No viewport meta tag present.',
      signal_type: 'mobile_viewport',
    });
  }
  if (!signals.has_structured_data) {
    findings.push({
      category: 'structured_data',
      severity: 'low',
      title: 'No JSON-LD structured data detected',
      description: 'Structured data helps both traditional search engines and AI search systems understand page entities.',
      recommendation: 'Add appropriate Schema.org JSON-LD (e.g., Organization, WebSite, Article, or Product).',
      affected_url: signals.url,
      evidence_snippet: 'No <script type="application/ld+json"> found.',
      signal_type: 'structured_data',
    });
  }
  if (signals.img_missing_alt_count > 0) {
    findings.push({
      category: 'images',
      severity: 'medium',
      title: `${signals.img_missing_alt_count} image(s) missing alt text`,
      description: 'Images without alt text hurt accessibility and image search visibility.',
      recommendation: 'Add concise, descriptive alt attributes to meaningful images.',
      affected_url: signals.url,
      evidence_snippet: `${signals.img_missing_alt_count} of ${signals.img_count} <img> tags lack alt text.`,
      signal_type: 'image_alt',
    });
  }
  if (signals.word_count > 0 && signals.word_count < 250) {
    findings.push({
      category: 'content',
      severity: 'medium',
      title: `Thin page content (${signals.word_count} words)`,
      description: 'Low word count may limit topical relevance and ranking potential.',
      recommendation: 'Expand the page with helpful, original content addressing user intent.',
      affected_url: signals.url,
      evidence_snippet: `Extracted visible word count: ${signals.word_count}`,
      signal_type: 'word_count',
    });
  }
  return findings;
}

export async function safeFetchHtml(
  rawUrl: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: true; finalUrl: string; status: number; contentType: string; html: string } | { ok: false; error: string }> {
  let currentUrl = rawUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const check = validateSafePublicUrl(currentUrl);
    if (!check.ok) return { ok: false, error: check.reason };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const resp = await fetchImpl(check.url.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'SequenceSkySEO/1.0 (+https://sequencesky.com)',
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
        },
      });
      if (resp.status >= 300 && resp.status < 400) {
        const loc = resp.headers.get('location');
        if (!loc) return { ok: false, error: `Redirect (${resp.status}) missing Location header.` };
        currentUrl = new URL(loc, check.url).toString();
        continue;
      }
      const contentType = resp.headers.get('content-type') || '';
      const rawText = await resp.text();
      const html = rawText.slice(0, MAX_HTML_BYTES);
      return { ok: true, finalUrl: check.url.toString(), status: resp.status, contentType, html };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Network fetch failed.' };
    } finally {
      clearTimeout(timer);
    }
  }
  return { ok: false, error: 'Too many redirects.' };
}

export function buildActionPlanItems(findings: Array<{ id?: string; title: string; severity: string; category: string; recommendation: string; affected_url: string }>) {
  const rank: Record<string, number> = { critical: 1, high: 2, medium: 3, low: 4, info: 5 };
  return [...findings]
    .sort((a, b) => (rank[a.severity] ?? 9) - (rank[b.severity] ?? 9))
    .map((f, idx) => ({
      id: randomId('act'),
      order: idx + 1,
      findingId: f.id || null,
      priority: f.severity,
      category: f.category,
      title: f.title,
      action: f.recommendation,
      affectedUrl: f.affected_url,
      requiresApproval: false,
      status: 'pending',
    }));
}
