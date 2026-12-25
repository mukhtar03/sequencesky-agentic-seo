import type {
  AuditFinding,
  EvidenceSource,
  HeadingItem,
  ImageItem,
  LinkItem,
  PageAudit,
  RobotsCheckResult,
} from '../types/domain';
import { uid } from '../core/utils';

/**
 * Pure regex/parser-based HTML SEO analyzer that works identically inside:
 * - Browser Web Workers (where DOMParser is unavailable)
 * - Node.js (Vitest unit tests)
 * - Main browser thread
 */

function stripCommentsAndScripts(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ');
}

function decodeEntities(raw: string): string {
  return raw
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) ? String.fromCharCode(n) : '';
    });
}

function cleanText(raw: string): string {
  return decodeEntities(raw.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function parseAttributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRe = /([a-zA-Z_:][\w:.-]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  // Skip tag name
  const spaceIdx = tag.search(/\s/);
  if (spaceIdx === -1) return attrs;
  const rest = tag.slice(spaceIdx);
  let match: RegExpExecArray | null;
  while ((match = attrRe.exec(rest)) !== null) {
    const key = match[1].toLowerCase();
    const val = match[2] ?? match[3] ?? match[4] ?? '';
    attrs[key] = decodeEntities(val.trim());
  }
  return attrs;
}

export function extractRobotsTxt(raw: string, robotsUrl: string): RobotsCheckResult {
  const lines = raw.split(/\r?\n/);
  const sitemaps: string[] = [];
  const disallowedPaths: string[] = [];
  let inStarGroup = false;
  let disallowAll = false;

  for (const line of lines) {
    const cleaned = line.replace(/#.*$/, '').trim();
    if (!cleaned) continue;
    const colon = cleaned.indexOf(':');
    if (colon === -1) continue;
    const directive = cleaned.slice(0, colon).trim().toLowerCase();
    const value = cleaned.slice(colon + 1).trim();
    if (directive === 'user-agent') {
      inStarGroup = value === '*';
    } else if (directive === 'sitemap' && value) {
      sitemaps.push(value);
    } else if (directive === 'disallow' && inStarGroup && value) {
      disallowedPaths.push(value);
      if (value === '/') disallowAll = true;
    }
  }

  return {
    fetched: true,
    url: robotsUrl,
    disallowAll,
    sitemaps: Array.from(new Set(sitemaps)),
    disallowedPaths: Array.from(new Set(disallowedPaths)),
    rawSnippet: raw.slice(0, 600),
  };
}

export function isPathAllowedByRobots(pathname: string, disallowedPaths: string[]): boolean {
  for (const rule of disallowedPaths) {
    if (!rule) continue;
    if (rule === '/') return false;
    if (pathname.startsWith(rule)) return false;
  }
  return true;
}

export function parseSitemapUrls(xml: string, allowedOrigin?: string): string[] {
  const locRe = /<loc>\s*([^<\s]+)\s*<\/loc>/gi;
  const urls: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = locRe.exec(xml)) !== null) {
    const candidate = decodeEntities(match[1].trim());
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') continue;
      if (allowedOrigin && parsed.origin !== allowedOrigin) continue;
      parsed.hash = '';
      urls.push(parsed.toString());
    } catch {
      // skip invalid loc
    }
  }
  return Array.from(new Set(urls));
}

export function analyzeHtmlPage(input: {
  url: string;
  html: string;
  status: number | null;
  source: EvidenceSource;
  loadTimeMs?: number | null;
  contentType?: string;
  fetchedAt?: string;
}): PageAudit {
  const fetchedAt = input.fetchedAt ?? new Date().toISOString();
  let pageOrigin = '';
  try {
    pageOrigin = new URL(input.url).origin;
  } catch {
    pageOrigin = '';
  }

  const rawHtml = input.html || '';

  // Extract JSON-LD before stripping scripts
  const jsonLdTypes: string[] = [];
  let jsonLdErrors = 0;
  const ldRe = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let ldMatch: RegExpExecArray | null;
  while ((ldMatch = ldRe.exec(rawHtml)) !== null) {
    const body = ldMatch[1].trim();
    if (!body) continue;
    try {
      const parsed = JSON.parse(body) as unknown;
      const collect = (node: unknown) => {
        if (Array.isArray(node)) {
          node.forEach(collect);
        } else if (node && typeof node === 'object') {
          const obj = node as Record<string, unknown>;
          const t = obj['@type'];
          if (typeof t === 'string') jsonLdTypes.push(t);
          else if (Array.isArray(t)) {
            t.forEach((v) => {
              if (typeof v === 'string') jsonLdTypes.push(v);
            });
          }
          if (Array.isArray(obj['@graph'])) collect(obj['@graph']);
        }
      };
      collect(parsed);
    } catch {
      jsonLdErrors += 1;
    }
  }

  const cleanedHtml = stripCommentsAndScripts(rawHtml);

  // html lang
  const htmlTagMatch = cleanedHtml.match(/<html\b[^>]*>/i);
  const lang = htmlTagMatch ? parseAttributes(htmlTagMatch[0]).lang ?? '' : '';

  // title
  const titleMatch = cleanedHtml.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? cleanText(titleMatch[1]) : '';

  // meta tags
  let metaDescription = '';
  let robotsMeta = '';
  let viewport = '';
  const openGraphTags: Record<string, string> = {};
  const metaRe = /<meta\b[^>]*>/gi;
  let mMatch: RegExpExecArray | null;
  while ((mMatch = metaRe.exec(cleanedHtml)) !== null) {
    const attrs = parseAttributes(mMatch[0]);
    const name = (attrs.name ?? '').toLowerCase();
    const prop = (attrs.property ?? '').toLowerCase();
    const content = attrs.content ?? '';
    if (name === 'description' && !metaDescription) metaDescription = content;
    if (name === 'robots' && !robotsMeta) robotsMeta = content;
    if (name === 'viewport' && !viewport) viewport = content;
    if (prop.startsWith('og:') && content) openGraphTags[prop] = content;
  }

  // canonical
  let canonical = '';
  const linkTagRe = /<link\b[^>]*>/gi;
  let lMatch: RegExpExecArray | null;
  while ((lMatch = linkTagRe.exec(cleanedHtml)) !== null) {
    const attrs = parseAttributes(lMatch[0]);
    const rel = (attrs.rel ?? '').toLowerCase().split(/\s+/);
    if (rel.includes('canonical') && attrs.href) {
      canonical = attrs.href;
      break;
    }
  }

  // headings
  const headings: HeadingItem[] = [];
  const h1s: string[] = [];
  const headingRe = /<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi;
  let hMatch: RegExpExecArray | null;
  while ((hMatch = headingRe.exec(cleanedHtml)) !== null) {
    const level = Number(hMatch[1]);
    const text = cleanText(hMatch[2]);
    if (text) {
      headings.push({ level, text });
      if (level === 1) h1s.push(text);
    }
  }

  // links
  const links: LinkItem[] = [];
  const anchorRe = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let aMatch: RegExpExecArray | null;
  while ((aMatch = anchorRe.exec(cleanedHtml)) !== null) {
    const attrs = parseAttributes(`<a ${aMatch[1]}>`);
    const rawHref = attrs.href ?? '';
    if (!rawHref || rawHref.startsWith('#') || /^javascript:/i.test(rawHref) || /^mailto:/i.test(rawHref) || /^tel:/i.test(rawHref)) {
      continue;
    }
    let resolved = rawHref;
    let internal = false;
    try {
      const parsed = new URL(rawHref, input.url);
      parsed.hash = '';
      resolved = parsed.toString();
      internal = Boolean(pageOrigin && parsed.origin === pageOrigin);
    } catch {
      internal = !/^https?:\/\//i.test(rawHref);
    }
    const rel = (attrs.rel ?? '').toLowerCase();
    links.push({
      href: resolved,
      text: cleanText(aMatch[2]).slice(0, 120),
      internal,
      rel,
      nofollow: /\bnofollow\b/.test(rel),
      sponsored: /\bsponsored\b/.test(rel),
    });
  }

  // images
  const images: ImageItem[] = [];
  const imgRe = /<img\b[^>]*>/gi;
  let iMatch: RegExpExecArray | null;
  while ((iMatch = imgRe.exec(cleanedHtml)) !== null) {
    const attrs = parseAttributes(iMatch[0]);
    const hasAltAttr = 'alt' in attrs;
    const alt = attrs.alt ?? '';
    images.push({
      src: attrs.src ?? '',
      alt,
      hasAlt: hasAltAttr && alt.trim().length > 0,
      loading: attrs.loading ?? '',
    });
  }

  // Body word count
  const bodyMatch = cleanedHtml.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  const bodyText = cleanText(bodyMatch ? bodyMatch[1] : cleanedHtml);
  const words = bodyText ? bodyText.split(/\s+/).filter(Boolean) : [];

  // Indexability
  const robotsLower = robotsMeta.toLowerCase();
  let indexable = true;
  let noindexReason: string | undefined;
  if (input.status !== null && input.status >= 400) {
    indexable = false;
    noindexReason = `HTTP ${input.status} response`;
  } else if (/\bnoindex\b/.test(robotsLower)) {
    indexable = false;
    noindexReason = `meta robots contains "noindex" (${robotsMeta})`;
  }

  return {
    url: input.url,
    status: input.status,
    source: input.source,
    fetchedAt,
    contentType: input.contentType,
    title,
    titleLength: title.length,
    metaDescription,
    metaDescriptionLength: metaDescription.length,
    canonical,
    robotsMeta,
    viewport,
    lang,
    h1s,
    headings,
    wordCount: words.length,
    links,
    internalLinkCount: links.filter((l) => l.internal).length,
    externalLinkCount: links.filter((l) => !l.internal).length,
    images,
    imagesMissingAlt: images.filter((img) => !img.hasAlt).length,
    openGraphTags,
    jsonLdTypes: Array.from(new Set(jsonLdTypes)),
    jsonLdErrors,
    indexable,
    noindexReason,
    loadTimeMs: input.loadTimeMs ?? null,
  };
}

export function generateFindings(
  pages: PageAudit[],
  robots?: RobotsCheckResult,
): AuditFinding[] {
  const findings: AuditFinding[] = [];

  if (robots?.fetched && robots.disallowAll) {
    findings.push({
      id: uid('fnd'),
      ruleId: 'ROBOTS_DISALLOW_ALL',
      pageUrl: robots.url,
      department: 'ai-search',
      severity: 'critical',
      title: 'robots.txt blocks all crawlers',
      observed: 'Detected "Disallow: /" under User-agent: * in robots.txt.',
      evidence: robots.rawSnippet.slice(0, 220),
      source: 'browser-crawl',
      whyItMatters:
        'Search engines and AI answer crawlers respecting robots.txt will not crawl public pages on this site.',
      proposedAction: 'Review robots.txt rules and remove the blanket Disallow: / if the site should be indexed.',
      riskAndImpact: 'High impact — accidental full-site de-indexing risk. Verify staging vs. production first.',
      uncertainty: 'Applies to crawlers obeying User-agent: * rules; specific bot overrides may differ.',
      actionStatus: 'awaiting_approval',
    });
  }

  // Track duplicate titles across successfully analyzed pages
  const titleMap = new Map<string, string[]>();
  for (const page of pages) {
    if (page.fetchError || !page.title) continue;
    const key = page.title.toLowerCase();
    const list = titleMap.get(key) ?? [];
    list.push(page.url);
    titleMap.set(key, list);
  }

  for (const page of pages) {
    if (page.fetchError) {
      findings.push({
        id: uid('fnd'),
        ruleId: 'FETCH_BLOCKED_OR_ERROR',
        pageUrl: page.url,
        department: 'site-intelligence',
        severity: 'info',
        title: 'Page could not be read from browser',
        observed: page.fetchError,
        evidence: `HTTP status: ${page.status ?? 'unavailable (blocked before reading)'}`,
        source: page.source,
        whyItMatters:
          'Browsers enforce CORS and site rate limits. A blocked browser fetch does not automatically mean Googlebot is blocked.',
        proposedAction:
          'Use "Paste / Upload HTML" in Projects for immediate inspection, or run a server-side connector later.',
        riskAndImpact: 'Diagnostic note only — no website issue confirmed from a CORS block alone.',
        uncertainty: 'Cannot distinguish server-side blocking from standard browser CORS policy.',
        actionStatus: 'draft',
      });
      continue;
    }

    if (page.status !== null && page.status >= 400) {
      findings.push({
        id: uid('fnd'),
        ruleId: 'HTTP_ERROR_STATUS',
        pageUrl: page.url,
        department: 'technical-seo',
        severity: 'critical',
        title: `Page returned HTTP ${page.status}`,
        observed: `Status code ${page.status} observed on ${page.url}.`,
        evidence: `HTTP ${page.status}`,
        source: page.source,
        whyItMatters: 'Error status codes prevent indexing and waste crawl budget for visitors and search engines.',
        proposedAction: 'Restore the page, add a 301 redirect to the closest replacement, or remove internal links to it.',
        riskAndImpact: 'High impact. Verify linked URLs before applying redirects.',
        uncertainty: 'Transient outages can produce temporary 5xx responses.',
        actionStatus: 'awaiting_approval',
      });
    }

    if (/\bnoindex\b/i.test(page.robotsMeta)) {
      findings.push({
        id: uid('fnd'),
        ruleId: 'META_NOINDEX',
        pageUrl: page.url,
        department: 'technical-seo',
        severity: 'high',
        title: 'Page carries meta robots noindex',
        observed: `Meta robots directive is "${page.robotsMeta}".`,
        evidence: `<meta name="robots" content="${page.robotsMeta}">`,
        source: page.source,
        whyItMatters: 'A noindex directive instructs search engines not to show this page in search results.',
        proposedAction: 'Confirm whether this page should stay hidden. If it targets organic traffic, remove noindex.',
        riskAndImpact: 'High impact if unintentional; harmless if intended (e.g., thank-you or private page).',
        uncertainty: 'Intent cannot be determined from HTML alone.',
        actionStatus: 'awaiting_approval',
      });
    }

    if (!page.title) {
      findings.push({
        id: uid('fnd'),
        ruleId: 'MISSING_TITLE',
        pageUrl: page.url,
        department: 'technical-seo',
        severity: 'critical',
        title: 'Missing <title> tag',
        observed: 'No non-empty <title> element was found in the document.',
        evidence: '<title> not present or empty',
        source: page.source,
        whyItMatters: 'Title tags are a primary relevance signal and frequently form the clickable headline in search results.',
        proposedAction: 'Add a unique, descriptive 30–60 character <title> reflecting the primary page topic.',
        riskAndImpact: 'Low risk, high clarity improvement.',
        uncertainty: 'Search engines may still rewrite titles for specific queries.',
        actionStatus: 'awaiting_approval',
      });
    } else if (page.titleLength < 25) {
      findings.push({
        id: uid('fnd'),
        ruleId: 'SHORT_TITLE',
        pageUrl: page.url,
        department: 'technical-seo',
        severity: 'medium',
        title: `Title tag is very short (${page.titleLength} chars)`,
        observed: `Found title "${page.title}".`,
        evidence: `<title>${page.title}</title> (${page.titleLength} characters)`,
        source: page.source,
        whyItMatters: 'Generic or ultra-short titles like "Home" miss clear topic and brand context.',
        proposedAction: 'Expand the title with primary subject + brand name (aim for roughly 35–60 characters).',
        riskAndImpact: 'Low risk. Verify brand tone before editing.',
        uncertainty: 'Length thresholds are heuristic guidelines, not strict ranking factors.',
        actionStatus: 'draft',
      });
    } else if (page.titleLength > 68) {
      findings.push({
        id: uid('fnd'),
        ruleId: 'LONG_TITLE',
        pageUrl: page.url,
        department: 'technical-seo',
        severity: 'low',
        title: `Title tag may truncate in SERPs (${page.titleLength} chars)`,
        observed: `Title exceeds typical display width.`,
        evidence: `<title>${page.title}</title> (${page.titleLength} characters)`,
        source: page.source,
        whyItMatters: 'Long titles are frequently truncated or rewritten in desktop and mobile search snippets.',
        proposedAction: 'Front-load the key phrase and tighten phrasing toward ~55–65 characters.',
        riskAndImpact: 'Low risk.',
        uncertainty: 'Actual truncation depends on pixel width, not strictly character count.',
        actionStatus: 'draft',
      });
    }

    if (page.title && (titleMap.get(page.title.toLowerCase())?.length ?? 0) > 1) {
      const others = titleMap.get(page.title.toLowerCase())!.filter((u) => u !== page.url);
      findings.push({
        id: uid('fnd'),
        ruleId: 'DUPLICATE_TITLE',
        pageUrl: page.url,
        department: 'technical-seo',
        severity: 'medium',
        title: 'Duplicate <title> tag across audited pages',
        observed: `"${page.title}" also appears on ${others.join(', ')}.`,
        evidence: `Shared title across ${others.length + 1} pages`,
        source: page.source,
        whyItMatters: 'Identical titles make it harder for users and crawlers to distinguish page purpose.',
        proposedAction: 'Write a unique <title> for each distinct page.',
        riskAndImpact: 'Low risk.',
        uncertainty: 'Only compared across pages included in this bounded audit.',
        actionStatus: 'draft',
      });
    }

    if (!page.metaDescription) {
      findings.push({
        id: uid('fnd'),
        ruleId: 'MISSING_META_DESCRIPTION',
        pageUrl: page.url,
        department: 'content-intelligence',
        severity: 'medium',
        title: 'Missing meta description',
        observed: 'No <meta name="description"> tag was found.',
        evidence: 'meta[name="description"] absent',
        source: page.source,
        whyItMatters: 'A clear meta description helps search engines show a compelling summary snippet and improve CTR.',
        proposedAction: 'Draft a concise 120–155 character description summarizing page value accurately.',
        riskAndImpact: 'Low risk.',
        uncertainty: 'Search engines frequently override descriptions based on the query.',
        actionStatus: 'draft',
      });
    } else if (page.metaDescriptionLength < 70) {
      findings.push({
        id: uid('fnd'),
        ruleId: 'SHORT_META_DESCRIPTION',
        pageUrl: page.url,
        department: 'content-intelligence',
        severity: 'low',
        title: `Short meta description (${page.metaDescriptionLength} chars)`,
        observed: `Meta description is brief: "${page.metaDescription}".`,
        evidence: `<meta name="description" content="${page.metaDescription}">`,
        source: page.source,
        whyItMatters: 'Brief descriptions may miss useful context that helps searchers choose your result.',
        proposedAction: 'Consider expanding to ~120–155 characters with factual value and clear intent.',
        riskAndImpact: 'Low risk.',
        uncertainty: 'Heuristic guideline only.',
        actionStatus: 'draft',
      });
    }

    if (page.h1s.length === 0) {
      findings.push({
        id: uid('fnd'),
        ruleId: 'MISSING_H1',
        pageUrl: page.url,
        department: 'content-intelligence',
        severity: 'high',
        title: 'Missing H1 main heading',
        observed: 'No <h1> element was detected on this page.',
        evidence: `Found ${page.headings.length} total headings, zero <h1>.`,
        source: page.source,
        whyItMatters: 'An explicit H1 clarifies the primary topic for readers, assistive tech, and search parsers.',
        proposedAction: 'Add one clear <h1> describing the main subject of the page.',
        riskAndImpact: 'Low risk.',
        uncertainty: 'Client-side JS frameworks may inject headings after initial HTML load.',
        actionStatus: 'awaiting_approval',
      });
    } else if (page.h1s.length > 1) {
      findings.push({
        id: uid('fnd'),
        ruleId: 'MULTIPLE_H1',
        pageUrl: page.url,
        department: 'content-intelligence',
        severity: 'low',
        title: `Multiple H1 headings detected (${page.h1s.length})`,
        observed: `Found ${page.h1s.length} H1 tags on the page.`,
        evidence: page.h1s.map((h) => `<h1>${h}</h1>`).join(' | '),
        source: page.source,
        whyItMatters: 'Using a single top-level H1 keeps document outline and semantic hierarchy unambiguous.',
        proposedAction: 'Keep the primary page headline as H1 and demote secondary headlines to H2.',
        riskAndImpact: 'Low risk; cosmetic outline improvement.',
        uncertainty: 'HTML5 permits multiple H1s, so this is a best-practice recommendation rather than a hard error.',
        actionStatus: 'draft',
      });
    }

    // Heading skip check (e.g. H1 -> H3)
    for (let i = 1; i < page.headings.length; i++) {
      const prev = page.headings[i - 1];
      const curr = page.headings[i];
      if (curr.level - prev.level > 1) {
        findings.push({
          id: uid('fnd'),
          ruleId: 'HEADING_SKIP',
          pageUrl: page.url,
          department: 'content-intelligence',
          severity: 'low',
          title: `Heading level skipped (H${prev.level} → H${curr.level})`,
          observed: `"${prev.text}" (H${prev.level}) jumps directly to "${curr.text}" (H${curr.level}).`,
          evidence: `H${prev.level} -> H${curr.level}`,
          source: page.source,
          whyItMatters: 'Sequential headings improve screen-reader navigation and machine-readable content structure.',
          proposedAction: `Adjust "${curr.text}" to H${prev.level + 1} or add an intermediate heading.`,
          riskAndImpact: 'Low risk.',
          uncertainty: 'Heuristic accessibility/outline signal.',
          actionStatus: 'draft',
        });
        break;
      }
    }

    if (!page.canonical) {
      findings.push({
        id: uid('fnd'),
        ruleId: 'MISSING_CANONICAL',
        pageUrl: page.url,
        department: 'technical-seo',
        severity: 'medium',
        title: 'Missing canonical link tag',
        observed: 'No <link rel="canonical"> element found.',
        evidence: 'link[rel="canonical"] absent',
        source: page.source,
        whyItMatters: 'Self-referencing canonicals reduce duplicate-URL ambiguity from parameters or trailing slashes.',
        proposedAction: `Add <link rel="canonical" href="${page.url}"> (confirm preferred URL version first).`,
        riskAndImpact: 'Medium risk if set to the wrong URL; always verify before applying.',
        uncertainty: 'Canonical URLs are hints, not strict directives.',
        actionStatus: 'awaiting_approval',
      });
    } else {
      try {
        const canonOrigin = new URL(page.canonical, page.url).origin;
        const pageOrigin = new URL(page.url).origin;
        if (canonOrigin !== pageOrigin) {
          findings.push({
            id: uid('fnd'),
            ruleId: 'CROSS_DOMAIN_CANONICAL',
            pageUrl: page.url,
            department: 'technical-seo',
            severity: 'high',
            title: 'Canonical points to a different domain',
            observed: `Canonical URL points to ${page.canonical} instead of ${pageOrigin}.`,
            evidence: `<link rel="canonical" href="${page.canonical}">`,
            source: page.source,
            whyItMatters:
              'A cross-domain canonical tells search engines to credit another domain instead of this page.',
            proposedAction:
              'Confirm if intentional (syndicated article). Otherwise update to this page’s self-referencing URL.',
            riskAndImpact: 'High impact if accidental (often left over after staging or domain migration).',
            uncertainty: 'May be intentional for syndicated content.',
            actionStatus: 'awaiting_approval',
          });
        }
      } catch {
        findings.push({
          id: uid('fnd'),
          ruleId: 'INVALID_CANONICAL',
          pageUrl: page.url,
          department: 'technical-seo',
          severity: 'high',
          title: 'Canonical URL appears invalid',
          observed: `Could not parse canonical value "${page.canonical}".`,
          evidence: `<link rel="canonical" href="${page.canonical}">`,
          source: page.source,
          whyItMatters: 'Malformed canonical tags are ignored by search engines.',
          proposedAction: 'Replace with a valid absolute HTTPS URL.',
          riskAndImpact: 'Low risk once verified.',
          uncertainty: 'None.',
          actionStatus: 'awaiting_approval',
        });
      }
    }

    if (page.imagesMissingAlt > 0) {
      const sampleSrcs = page.images
        .filter((img) => !img.hasAlt)
        .slice(0, 3)
        .map((img) => img.src || '(no src)')
        .join(', ');
      findings.push({
        id: uid('fnd'),
        ruleId: 'IMAGES_MISSING_ALT',
        pageUrl: page.url,
        department: 'content-intelligence',
        severity: 'medium',
        title: `${page.imagesMissingAlt} image${page.imagesMissingAlt > 1 ? 's' : ''} missing alt text`,
        observed: `${page.imagesMissingAlt} of ${page.images.length} images lack descriptive alt attributes.`,
        evidence: sampleSrcs,
        source: page.source,
        whyItMatters: 'Alt text supports accessibility, image search discovery, and semantic page comprehension.',
        proposedAction: 'Add concise descriptive alt text for meaningful images; use alt="" only for decorative icons.',
        riskAndImpact: 'Low risk.',
        uncertainty: 'Cannot automatically determine which images are purely decorative.',
        actionStatus: 'draft',
      });
    }

    if (!page.viewport) {
      findings.push({
        id: uid('fnd'),
        ruleId: 'MISSING_VIEWPORT',
        pageUrl: page.url,
        department: 'technical-seo',
        severity: 'high',
        title: 'Missing mobile viewport meta tag',
        observed: 'No <meta name="viewport"> tag detected.',
        evidence: 'meta[name="viewport"] absent',
        source: page.source,
        whyItMatters: 'Without a viewport directive, mobile browsers zoom out the desktop layout and hurt usability.',
        proposedAction: 'Add <meta name="viewport" content="width=device-width, initial-scale=1">.',
        riskAndImpact: 'Low risk; test responsive layout afterward.',
        uncertainty: 'None.',
        actionStatus: 'awaiting_approval',
      });
    }

    if (!page.lang) {
      findings.push({
        id: uid('fnd'),
        ruleId: 'MISSING_HTML_LANG',
        pageUrl: page.url,
        department: 'ai-search',
        severity: 'low',
        title: 'Missing language attribute on <html>',
        observed: 'The <html> element does not specify a lang attribute.',
        evidence: '<html> missing lang attribute',
        source: page.source,
        whyItMatters: 'Explicit lang declarations help screen readers, translators, and search/AI parsers.',
        proposedAction: 'Add the page language attribute, e.g. <html lang="en">.',
        riskAndImpact: 'Low risk.',
        uncertainty: 'Low standalone SEO weight; strong accessibility win.',
        actionStatus: 'draft',
      });
    }

    if (page.jsonLdErrors > 0) {
      findings.push({
        id: uid('fnd'),
        ruleId: 'INVALID_JSON_LD',
        pageUrl: page.url,
        department: 'ai-search',
        severity: 'high',
        title: `Invalid JSON-LD structured data (${page.jsonLdErrors} block${page.jsonLdErrors > 1 ? 's' : ''})`,
        observed: `Detected ${page.jsonLdErrors} malformed <script type="application/ld+json"> block(s).`,
        evidence: 'JSON.parse failed on structured data block',
        source: page.source,
        whyItMatters: 'Invalid JSON-LD cannot be parsed for rich results or entity extraction.',
        proposedAction: 'Fix JSON syntax errors and validate against Schema.org requirements.',
        riskAndImpact: 'Low risk once validated.',
        uncertainty: 'Syntax validity checked; semantic Schema.org property compliance requires further validation.',
        actionStatus: 'awaiting_approval',
      });
    } else if (page.jsonLdTypes.length === 0) {
      findings.push({
        id: uid('fnd'),
        ruleId: 'NO_JSON_LD',
        pageUrl: page.url,
        department: 'ai-search',
        severity: 'info',
        title: 'No JSON-LD structured data detected',
        observed: 'No application/ld+json script block found in raw HTML.',
        evidence: '0 JSON-LD blocks detected',
        source: page.source,
        whyItMatters:
          'Accurate structured data helps search crawlers and AI answer systems understand entities unambiguously.',
        proposedAction: 'Consider adding appropriate Schema.org JSON-LD (e.g. Organization, Article, Product, LocalBusiness).',
        riskAndImpact: 'Low risk if schema matches visible page content.',
        uncertainty: 'Structured data does not guarantee rich results or AI citations.',
        actionStatus: 'draft',
      });
    }

    if (!page.openGraphTags['og:title'] || !page.openGraphTags['og:description']) {
      findings.push({
        id: uid('fnd'),
        ruleId: 'INCOMPLETE_OPEN_GRAPH',
        pageUrl: page.url,
        department: 'content-intelligence',
        severity: 'low',
        title: 'Incomplete Open Graph social tags',
        observed: `Missing: ${[!page.openGraphTags['og:title'] ? 'og:title' : '', !page.openGraphTags['og:description'] ? 'og:description' : ''].filter(Boolean).join(', ')}.`,
        evidence: `Present OG keys: ${Object.keys(page.openGraphTags).join(', ') || 'none'}`,
        source: page.source,
        whyItMatters: 'Open Graph tags control previews when links are shared across social platforms and messaging apps.',
        proposedAction: 'Add og:title, og:description, and og:image matching the page content.',
        riskAndImpact: 'Low risk.',
        uncertainty: 'Indirect discovery/CTR benefit rather than direct ranking factor.',
        actionStatus: 'draft',
      });
    }

    if (page.wordCount < 120) {
      findings.push({
        id: uid('fnd'),
        ruleId: 'THIN_RAW_HTML_CONTENT',
        pageUrl: page.url,
        department: 'content-intelligence',
        severity: 'medium',
        title: `Low raw-HTML word count (${page.wordCount} words)`,
        observed: `Extracted approximately ${page.wordCount} visible words from static HTML.`,
        evidence: `Word count: ${page.wordCount}`,
        source: page.source,
        whyItMatters:
          'Very thin static HTML can indicate either sparse content or a client-side JavaScript shell that crawlers may not render reliably.',
        proposedAction: 'Confirm whether content renders via JS or needs deeper, helpful copy addressing user intent.',
        riskAndImpact: 'Medium relevance/renderability impact.',
        uncertainty: 'Browser-first HTML parsing does not execute target-site JavaScript.',
        actionStatus: 'draft',
      });
    }
  }

  const order: Record<AuditFinding['severity'], number> = {
    critical: 0,
    high: 1,
    medium: 2,
    low: 3,
    info: 4,
  };
  return findings.sort((a, b) => order[a.severity] - order[b.severity]);
}
