import { DEPARTMENTS, INTEGRATIONS_CATALOG } from '../data/catalog';
import { escapeHtml } from '../core/utils';
import {
  mountIntelligenceCore,
  renderFallbackSvg,
  type CoreController,
  type CoreMode,
} from '../three/intelligenceCore';
import { getState } from '../core/store';
import { toast } from '../core/toast';

const MARKETING_NAV = [
  { slug: 'home', label: 'Home', href: '#/' },
  { slug: 'platform', label: 'Platform', href: '#/platform' },
  { slug: 'how-it-works', label: 'How it works', href: '#/how-it-works' },
  { slug: 'marketplace', label: 'Guest-post / PR', href: '#/marketplace' },
  { slug: 'integrations', label: 'Integrations', href: '#/integrations' },
  { slug: 'security', label: 'Security', href: '#/security' },
  { slug: 'pricing', label: 'Pricing', href: '#/pricing' },
  { slug: 'contact', label: 'Contact', href: '#/contact' },
];

function brandHtml(): string {
  return `
    <span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i><b></b></span>
    <span>sequence<span class="brand-light">sky</span></span>
  `;
}

function headerHtml(activePage: string): string {
  return `
    <div class="mkt-progress" id="mkt-progress" aria-hidden="true"></div>
    <header class="mkt-header">
      <nav class="mkt-nav mkt-container" aria-label="Primary navigation">
        <a class="brand" href="#/" aria-label="SequenceSky home">${brandHtml()}</a>
        <div class="mkt-links">
          ${MARKETING_NAV.filter((n) => n.slug !== 'home' && n.slug !== 'contact')
            .map(
              (n) =>
                `<a href="${n.href}" class="${activePage === n.slug ? 'active' : ''}">${escapeHtml(n.label)}</a>`,
            )
            .join('')}
        </div>
        <div class="mkt-actions">
          <a class="btn btn-ghost btn-sm" href="#/contact">Early access</a>
          <a class="btn btn-primary btn-sm" href="#/app/overview" id="launch-workspace-nav">Open workspace ↗</a>
        </div>
        <button type="button" class="mkt-mobile-toggle" id="mkt-mobile-toggle" aria-expanded="false" aria-controls="mkt-mobile-menu" aria-label="Toggle navigation menu">☰</button>
      </nav>
      <div class="mkt-mobile-menu" id="mkt-mobile-menu">
        ${MARKETING_NAV.map((n) => `<a href="${n.href}">${escapeHtml(n.label)}</a>`).join('')}
        <a class="btn btn-primary btn-sm" href="#/app/overview">Open workspace ↗</a>
      </div>
    </header>
  `;
}

function footerHtml(): string {
  return `
    <footer class="mkt-footer">
      <div class="mkt-container mkt-footer-inner">
        <a class="brand" href="#/" style="font-size:15px">${brandHtml()}</a>
        <div class="mkt-footer-links">
          <a href="#/platform">Platform</a>
          <a href="#/how-it-works">How it works</a>
          <a href="#/marketplace">Guest-post / PR</a>
          <a href="#/integrations">Integrations</a>
          <a href="#/security">Security</a>
          <a href="#/pricing">Pricing</a>
          <a href="#/contact">Contact</a>
          <a href="#/app/audit">Audit tool</a>
        </div>
        <span>© 2026 SequenceSky · Browser-first beta</span>
      </div>
    </footer>
  `;
}

function homePageHtml(): string {
  return `
    <section class="mkt-container hero">
      <div class="hero-copy">
        <div class="hero-kicker">Agentic SEO Operating System</div>
        <h1>SEO doesn’t need more tools. It needs a system that acts.</h1>
        <p class="hero-lead">SequenceSky audits websites directly in your browser, links every recommendation to verifiable evidence, keeps humans in control of approvals, and coordinates eight specialist SEO departments in one workspace.</p>
        <div class="hero-cta-row">
          <a class="btn btn-primary" href="#/app/audit" id="hero-open-audit">Launch site audit ↗</a>
          <a class="btn btn-secondary" href="#/how-it-works">See how it works</a>
        </div>
        <div class="hero-meta">
          <span><strong>Zero fabricated metrics.</strong> Missing data is marked unavailable.</span>
          <span><strong>Human-approved.</strong> No silent publishing or auto-sending.</span>
        </div>
      </div>

      <div class="hero-stage" id="core-stage" data-mode="listening">
        <div class="stage-top-meta">
          <span>SequenceSky Core</span>
          <span id="core-status-pill">Initializing 3D</span>
        </div>
        <div class="stage-halo stage-halo-1" aria-hidden="true"></div>
        <div class="stage-halo stage-halo-2" aria-hidden="true"></div>
        <canvas class="core-canvas" id="core-canvas" aria-label="Interactive 3D SequenceSky intelligence core"></canvas>
        ${renderFallbackSvg()}
        <div class="stage-card stage-card-a">
          <strong>08 Departments</strong>
          <small>One shared evidence context</small>
        </div>
        <div class="stage-card stage-card-b">
          <strong>Evidence First</strong>
          <small>Observe · Approve · Verify</small>
        </div>
        <div class="stage-controls" role="group" aria-label="Intelligence core state">
          <button type="button" class="mode-btn active" data-core-mode="listening">Listening</button>
          <button type="button" class="mode-btn" data-core-mode="analyzing">Analyzing</button>
          <button type="button" class="mode-btn" data-core-mode="verifying">Verifying</button>
        </div>
        <div class="stage-status-note" id="core-status-note">Drag pointer across the core to interact</div>
      </div>
    </section>

    <div class="ticker" aria-hidden="true">
      <div class="ticker-track">
        <span>OBSERVE</span><i>✳</i><span>EVIDENCE</span><i>✳</i><span>PRIORITIZE</span><i>✳</i><span>APPROVE</span><i>✳</i><span>EXECUTE</span><i>✳</i><span>VERIFY</span><i>✳</i>
        <span>OBSERVE</span><i>✳</i><span>EVIDENCE</span><i>✳</i><span>PRIORITIZE</span><i>✳</i><span>APPROVE</span><i>✳</i><span>EXECUTE</span><i>✳</i><span>VERIFY</span><i>✳</i>
      </div>
    </div>

    <section class="mkt-section mkt-container">
      <div class="section-label reveal">01 — The Loop</div>
      <h2 class="reveal">From scattered tasks to connected evidence.</h2>
      <p class="section-intro reveal">Traditional SEO splits work across crawlers, spreadsheets, dashboards, and email threads. SequenceSky keeps observations, proposed actions, human approvals, and verification records together.</p>
      <div class="loop-strip reveal">
        <div class="loop-step">
          <small>01 / OBSERVE</small>
          <h3>Inspect real signals</h3>
          <p>Run bounded browser audits, upload saved HTML, or import Search Console CSV exports locally.</p>
        </div>
        <div class="loop-step">
          <small>02 / PROVE</small>
          <h3>Attach exact evidence</h3>
          <p>Every finding records the URL, raw snippet, evidence source, severity rationale, and uncertainty.</p>
        </div>
        <div class="loop-step">
          <small>03 / APPROVE</small>
          <h3>Keep humans in charge</h3>
          <p>Move items through draft, awaiting approval, approved, or rejected — with a timestamped trail.</p>
        </div>
        <div class="loop-step">
          <small>04 / VERIFY</small>
          <h3>Export & confirm</h3>
          <p>Download JSON, CSV, or standalone HTML reports and verify live updates once connectors ship.</p>
        </div>
      </div>
    </section>

    <section class="mkt-section mkt-section-alt">
      <div class="mkt-container">
        <div class="section-label reveal">02 — Eight Specialist Departments</div>
        <h2 class="reveal">One operating context. Eight coordinated roles.</h2>
        <p class="section-intro reveal">Departments share one project profile, evidence store, and approval log. Each badge shows honestly what is active today vs. planned for the backend phase.</p>
        <div class="dept-grid">
          ${DEPARTMENTS.map(
            (d) => `
            <article class="dept-card reveal">
              <div>
                <div class="dept-card-top">
                  <span>${escapeHtml(d.num)} / ${escapeHtml(d.shortName.toUpperCase())}</span>
                  <span class="glyph" aria-hidden="true">${d.glyph}</span>
                </div>
                <h3>${escapeHtml(d.headline)}</h3>
                <p>${escapeHtml(d.summary)}</p>
              </div>
              <div class="dept-card-foot">
                <span>${escapeHtml(d.outputLabel)}</span>
                <span class="badge ${d.status === 'Active in MVP' ? 'badge-live' : d.status === 'Workflow MVP' || d.status === 'Import-driven MVP' ? 'badge-cyan' : ''}">${escapeHtml(d.status)}</span>
              </div>
            </article>
          `,
          ).join('')}
        </div>
      </div>
    </section>

    <section class="mkt-section mkt-container">
      <div class="cta-banner reveal">
        <div class="section-label" style="margin-bottom:10px">Early Access · Free Browser-First Beta</div>
        <h2>Test the real audit workflow right now.</h2>
        <p>Create a website project, confirm crawl scope, run a bounded browser audit (or load the clearly labeled sample fixture), approve actions, and download your evidence report.</p>
        <div class="hero-cta-row">
          <a class="btn btn-primary" href="#/app/projects">Start a project audit ↗</a>
          <a class="btn btn-secondary" href="#/app/marketplace">Explore guest-post workflow</a>
        </div>
      </div>
    </section>
  `;
}

function platformPageHtml(): string {
  return `
    <div class="mkt-subhero mkt-container">
      <div class="section-label">Platform Architecture</div>
      <h1>Eight modular departments on one shared evidence store.</h1>
      <p>SequenceSky is not eight disconnected chatbots. Every department reads the same project scope, evidence labels, permissions, and audit history.</p>
    </div>
    <section class="mkt-section mkt-container" style="padding-top:48px">
      <div class="dept-grid" style="margin-top:0">
        ${DEPARTMENTS.map(
          (d) => `
          <article class="dept-card">
            <div>
              <div class="dept-card-top">
                <span>${escapeHtml(d.num)} / ${escapeHtml(d.name.toUpperCase())}</span>
                <span class="glyph" aria-hidden="true">${d.glyph}</span>
              </div>
              <h3>${escapeHtml(d.headline)}</h3>
              <p>${escapeHtml(d.summary)}</p>
              <ul style="padding-left:16px;margin:14px 0 0;font-size:12px;color:var(--text-soft)">
                ${d.capabilities.map((c) => `<li style="margin-bottom:4px">${escapeHtml(c)}</li>`).join('')}
              </ul>
            </div>
            <div class="dept-card-foot">
              <span class="badge ${d.status === 'Active in MVP' ? 'badge-live' : 'badge-cyan'}">${escapeHtml(d.status)}</span>
              <a href="#/app/${d.id === 'marketplace-ops' ? 'marketplace' : d.id === 'search-intelligence' ? 'search' : d.id === 'content-intelligence' ? 'content' : d.id === 'technical-seo' ? 'audit' : 'agents'}" style="color:var(--cyan)">Open ↗</a>
            </div>
          </article>
        `,
        ).join('')}
      </div>
    </section>
  `;
}

function howItWorksPageHtml(): string {
  return `
    <div class="mkt-subhero mkt-container">
      <div class="section-label">How It Works</div>
      <h1>Evidence → Plan → Approval → Execution → Verification.</h1>
      <p>Every recommendation answers six clear questions: what was observed, where it came from, why it matters, what action is proposed, expected risk/uncertainty, and current status.</p>
    </div>
    <section class="mkt-section mkt-container" style="padding-top:48px">
      <div class="two-col">
        <div>
          <h2 style="font-size:28px">Structured workflow stages</h2>
          <div class="info-list">
            <div class="info-row"><span class="num">01</span><div><b>Onboard & confirm scope</b><p>Enter a website URL and explicitly approve max pages, crawl delay, same-origin boundary, and robots.txt handling.</p></div><span class="badge badge-live">LIVE</span></div>
            <div class="info-row"><span class="num">02</span><div><b>Collect verifiable observations</b><p>Parse accessible HTML inside a Web Worker, import saved HTML for CORS-blocked pages, or upload Search Console CSV exports.</p></div><span class="badge badge-live">LIVE</span></div>
            <div class="info-row"><span class="num">03</span><div><b>Review evidence & severity</b><p>Inspect titles, meta descriptions, headings, canonicals, robots, links, images, Open Graph, and JSON-LD syntax errors.</p></div><span class="badge badge-live">LIVE</span></div>
            <div class="info-row"><span class="num">04</span><div><b>Approve or reject actions</b><p>Queue fixes inside the Action Plan. Human reviewers approve or reject with notes before execution connectors act.</p></div><span class="badge badge-live">LIVE</span></div>
            <div class="info-row"><span class="num">05</span><div><b>Apply via WordPress / GitHub PR</b><p>Server-side execution connectors are planned next so approved changes can be applied safely with rollback.</p></div><span class="badge">PLANNED</span></div>
          </div>
        </div>
        <div>
          <h2 style="font-size:28px">Honest evidence provenance</h2>
          <div class="info-list">
            <div class="info-row"><span class="num">●</span><div><b>First-party connected data</b><p>Owned Search Console / GA4 data authorized directly by you.</p></div><span class="badge badge-live">DIRECT</span></div>
            <div class="info-row"><span class="num">●</span><div><b>Browser-crawl observation</b><p>What the client-side crawler actually read over CORS.</p></div><span class="badge badge-cyan">OBSERVED</span></div>
            <div class="info-row"><span class="num">●</span><div><b>Customer-imported file</b><p>CSV exports or saved HTML files supplied manually.</p></div><span class="badge badge-accent">IMPORTED</span></div>
            <div class="info-row"><span class="num">●</span><div><b>Estimate / heuristic</b><p>Length thresholds or content cues — clearly marked uncertain.</p></div><span class="badge badge-medium">HEURISTIC</span></div>
            <div class="info-row"><span class="num">●</span><div><b>Unavailable / not connected</b><p>Never replaced with made-up DR, traffic, or backlink numbers.</p></div><span class="badge">HONEST GAP</span></div>
          </div>
        </div>
      </div>
      <div class="truth-box">
        <strong>Browser execution limits:</strong> A browser cannot bypass CORS, authentication, tab suspension, site rate limits, or robots.txt. For blocked sites today, SequenceSky provides direct HTML upload/paste parsing instead of failing silently.
      </div>
    </section>
  `;
}

function marketplacePageHtml(): string {
  const stages = [
    ['01', 'Buyer Intelligence', 'Capture niche, target URL, anchor text, budget limit, geography, deadline, and exclusions.'],
    ['02', 'Publisher Discovery', 'Evaluate publisher candidates with transparent source labels and rel attributes — zero invented DR scores.'],
    ['03', 'Outreach Drafts', 'Prepare personalized messages held strictly as drafts until authorized channels and human approval exist.'],
    ['04', 'Negotiation Bounds', 'Record seller replies and keep counteroffers inside customer-approved budget limits.'],
    ['05', 'Order Management', 'Track deadlines, content delivery, payment state (no live payment release), and dispute notes.'],
    ['06', 'Publication Verification', 'Attempt live HTML link, anchor, HTTP status, and rel="sponsored/nofollow" verification with honest CORS reporting.'],
  ];
  return `
    <div class="mkt-subhero mkt-container">
      <div class="section-label">Department 08 — Marketplace & Digital PR</div>
      <h1>Guest-post operations with real accountability.</h1>
      <p>Built for SEO agencies, guest-post buyers, and publishers who need shared briefs, clean outreach tracking, explicit paid-placement transparency, and verifiable live links.</p>
    </div>
    <section class="mkt-section mkt-container" style="padding-top:48px">
      <div class="feature-grid-3" style="margin-top:0">
        ${stages
          .map(
            ([num, title, desc]) => `
          <div class="feature-card">
            <span class="badge badge-accent">${num}</span>
            <h3>${escapeHtml(title)}</h3>
            <p>${escapeHtml(desc)}</p>
          </div>
        `,
          )
          .join('')}
      </div>
      <div class="truth-box">
        <strong>Trust & safety guardrails:</strong> Outreach sending, payments, payment release, and publishing are disabled in this browser-first MVP. Human approval is mandatory, and paid placements are tracked transparently including <code>sponsored</code> / <code>nofollow</code> link attributes.
      </div>
      <div class="hero-cta-row">
        <a class="btn btn-primary" href="#/app/marketplace">Open marketplace workspace ↗</a>
      </div>
    </section>
  `;
}

function integrationsPageHtml(): string {
  const groups: Array<{ title: string; key: 'ai' | 'seo' | 'cms' | 'mcp' }> = [
    { title: 'AI model providers (optional BYOK)', key: 'ai' },
    { title: 'SEO & analytics sources', key: 'seo' },
    { title: 'CMS, code & outreach channels', key: 'cms' },
    { title: 'MCP & custom REST connectors', key: 'mcp' },
  ];
  return `
    <div class="mkt-subhero mkt-container">
      <div class="section-label">Integrations & BYOK</div>
      <h1>Bring your own providers. Zero hidden markup.</h1>
      <p>SequenceSky tracks integration status honestly. No provider key is requested or stored in this frontend build — BYOK requires a secure server-side secret store.</p>
    </div>
    <section class="mkt-section mkt-container" style="padding-top:48px">
      ${groups
        .map((g) => {
          const items = INTEGRATIONS_CATALOG.filter((i) => i.category === g.key);
          return `
            <h2 style="font-size:24px;margin:32px 0 14px">${escapeHtml(g.title)}</h2>
            <div class="feature-grid-3" style="margin-top:0">
              ${items
                .map(
                  (item) => `
                <div class="feature-card">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
                    <strong style="font-size:15px">${escapeHtml(item.name)}</strong>
                    <span class="badge ${item.status === 'Local CSV ready' ? 'badge-live' : ''}">${escapeHtml(item.status)}</span>
                  </div>
                  <p style="margin-top:10px">${escapeHtml(item.description)}</p>
                  <div style="margin-top:12px;font-size:11px;color:var(--text-soft)">Billing: ${escapeHtml(item.costNote)}</div>
                </div>
              `,
                )
                .join('')}
            </div>
          `;
        })
        .join('')}
    </section>
  `;
}

function securityPageHtml(): string {
  return `
    <div class="mkt-subhero mkt-container">
      <div class="section-label">Security & Autonomy</div>
      <h1>Read-only by default. Auditable at every step.</h1>
      <p>Designed around strict permission scopes, zero browser-stored secrets, human approvals for irreversible actions, and full export/delete control over your data.</p>
    </div>
    <section class="mkt-section mkt-container" style="padding-top:48px">
      <div class="two-col">
        <div class="feature-card">
          <h3>Current browser-first safeguards</h3>
          <ul style="padding-left:18px;color:var(--text-soft);font-size:13px;line-height:1.75">
            <li>Zero hardcoded secrets or API keys in frontend bundles.</li>
            <li>No credentials saved to <code>localStorage</code>.</li>
            <li>Explicit user confirmation of crawl scope and page limits before audits run.</li>
            <li>Same-origin crawl boundary and <code>robots.txt</code> check enabled by default.</li>
            <li>Strict HTML escaping on all rendered crawl data and CSV exports.</li>
            <li>One-click export and full local deletion inside Workspace Settings.</li>
          </ul>
        </div>
        <div class="feature-card">
          <h3>Required before real multi-tenant backend launch</h3>
          <ul style="padding-left:18px;color:var(--text-soft);font-size:13px;line-height:1.75">
            <li>Authentication, workspace membership, and Postgres Row-Level Security (RLS).</li>
            <li>Server-side authorization checks for every write endpoint.</li>
            <li>Encrypted server-side secret storage for BYOK / OAuth tokens.</li>
            <li>SSRF and private-IP blocking for any server-side URL fetch worker.</li>
            <li>Idempotency keys and CSRF protection for order/outreach writes.</li>
            <li>Trust review and explicit allowlists before enabling any MCP connector.</li>
          </ul>
        </div>
      </div>
    </section>
  `;
}

function pricingPageHtml(): string {
  return `
    <div class="mkt-subhero mkt-container">
      <div class="section-label">Pricing</div>
      <h1>Early Access — Free Browser-First Beta.</h1>
      <p>We do not invent fake paid tiers or unverified quotas. During early access, the browser-first SequenceSky workspace runs locally on your device at zero cost.</p>
    </div>
    <section class="mkt-section mkt-container" style="padding-top:48px">
      <div class="two-col">
        <div class="feature-card">
          <span class="badge badge-live">Available Now</span>
          <h3 style="font-size:26px;margin-top:14px">Browser-First Beta — \$0</h3>
          <p>Runs locally in your browser. Zero credit card, zero mandatory paid infrastructure.</p>
          <ul style="padding-left:18px;color:var(--text-soft);font-size:13px;line-height:1.8;margin-top:14px">
            <li>Bounded same-origin browser site audit + Web Worker parsing</li>
            <li>Paste / upload HTML inspection for CORS-protected pages</li>
            <li>Google Search Console CSV local import</li>
            <li>Evidence-backed findings, action plan, and approval queue</li>
            <li>JSON, CSV, and standalone HTML report exports</li>
            <li>Department 8 guest-post brief, publisher, draft, and order tracker</li>
          </ul>
          <div style="margin-top:20px">
            <a class="btn btn-primary" href="#/app/overview">Open beta workspace ↗</a>
          </div>
        </div>
        <div class="feature-card">
          <span class="badge">Future Backend Phase</span>
          <h3 style="font-size:26px;margin-top:14px">Managed / BYOK Cloud — TBA</h3>
          <p>Paid tiers will only be published after actual server hosting, worker compute, and security costs are measured.</p>
          <ul style="padding-left:18px;color:var(--muted);font-size:13px;line-height:1.8;margin-top:14px">
            <li>Optional AI provider BYOK — billed directly by your provider</li>
            <li>Optional server-side crawler for CORS-restricted sites</li>
            <li>OAuth connectors (Search Console, GA4, WordPress, GitHub)</li>
            <li>Shared agency team workspaces with RLS isolation</li>
          </ul>
        </div>
      </div>
    </section>
  `;
}

function contactPageHtml(): string {
  const endpoint = import.meta.env.VITE_CONTACT_ENDPOINT as string | undefined;
  return `
    <div class="mkt-subhero mkt-container">
      <div class="section-label">Contact & Early Access</div>
      <h1>Talk to the SequenceSky team.</h1>
      <p>Share your SEO agency or guest-post workflow goals, report an issue, or follow the open build on GitHub.</p>
    </div>
    <section class="mkt-section mkt-container" style="padding-top:48px">
      <div class="two-col">
        <div class="feature-card">
          <h3>Direct channels</h3>
          <p style="margin-bottom:18px">Because no backend mail endpoint is configured yet, this page never fakes form submission success.</p>
          <div style="display:flex;flex-direction:column;gap:12px">
            <a class="btn btn-primary" href="mailto:hello@sequencesky.com?subject=SequenceSky%20Early%20Access">Email hello@sequencesky.com ↗</a>
            <a class="btn btn-secondary" href="https://github.com/mukhtar03/sequencesky-agentic-seo" target="_blank" rel="noopener">View GitHub repository ↗</a>
          </div>
        </div>
        <div class="feature-card">
          <h3>Early access note</h3>
          ${
            endpoint
              ? `<form id="contact-form">
                   <div class="field"><label for="cf-email">Work email</label><input class="input" id="cf-email" type="email" required placeholder="you@agency.com"></div>
                   <div class="field"><label for="cf-msg">What SEO workflow matters most?</label><textarea class="textarea" id="cf-msg" required placeholder="Client site audits, WordPress fixes, guest-post ops…"></textarea></div>
                   <button type="submit" class="btn btn-primary">Send message</button>
                 </form>`
              : `<p>Contact form endpoint (<code>VITE_CONTACT_ENDPOINT</code>) is not configured in this static build. Use the direct email link to reach the team, or test the workspace immediately.</p>
                 <div style="margin-top:16px"><a class="btn btn-secondary btn-sm" href="#/app/audit">Try the site audit tool →</a></div>`
          }
        </div>
      </div>
    </section>
  `;
}

export function renderMarketingPage(
  root: HTMLElement,
  page: string,
): () => void {
  const validPages: Record<string, () => string> = {
    home: homePageHtml,
    platform: platformPageHtml,
    'how-it-works': howItWorksPageHtml,
    marketplace: marketplacePageHtml,
    integrations: integrationsPageHtml,
    security: securityPageHtml,
    pricing: pricingPageHtml,
    contact: contactPageHtml,
  };
  const body = (validPages[page] ?? homePageHtml)();
  root.innerHTML = `
    <a class="ss-skip-link" href="#mkt-main">Skip to content</a>
    ${headerHtml(page in validPages ? page : 'home')}
    <main id="mkt-main">${body}</main>
    ${footerHtml()}
  `;

  // Progress bar
  const progress = document.getElementById('mkt-progress');
  const onScroll = () => {
    if (!progress) return;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    progress.style.width = `${max > 0 ? (window.scrollY / max) * 100 : 0}%`;
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Mobile menu
  const toggle = document.getElementById('mkt-mobile-toggle');
  const mobileMenu = document.getElementById('mkt-mobile-menu');
  const onToggle = () => {
    if (!mobileMenu || !toggle) return;
    const open = mobileMenu.classList.toggle('open');
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? '×' : '☰';
  };
  toggle?.addEventListener('click', onToggle);

  // Reveal observer
  const reveals = Array.from(root.querySelectorAll('.reveal'));
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add('visible');
          io.unobserve(e.target);
        }
      });
    },
    { threshold: 0.08 },
  );
  reveals.forEach((el) => io.observe(el));

  // Mount bundled 3D intelligence core on home page
  let core: CoreController | null = null;
  if (page === 'home' || !(page in validPages)) {
    const stage = document.getElementById('core-stage');
    const canvas = document.getElementById('core-canvas') as HTMLCanvasElement | null;
    const pill = document.getElementById('core-status-pill');
    const note = document.getElementById('core-status-note');
    if (stage && canvas) {
      const override = getState().settings.reducedMotionOverride;
      const reducedMotion =
        override === 'reduce'
          ? true
          : override === 'no-preference'
            ? false
            : window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      core = mountIntelligenceCore(stage, canvas, {
        reducedMotion,
        onStatusChange: ({ webgl, message }) => {
          if (pill) pill.textContent = webgl ? 'WebGL 3D Live' : '2D Fallback';
          if (note) note.textContent = message;
        },
      });
      stage.querySelectorAll<HTMLButtonElement>('[data-core-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const next = (btn.dataset.coreMode as CoreMode) || 'listening';
          stage.querySelectorAll('[data-core-mode]').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          core?.setMode(next);
        });
      });
    }
  }

  // Optional contact form handler when endpoint configured
  const contactForm = document.getElementById('contact-form') as HTMLFormElement | null;
  if (contactForm) {
    contactForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const endpoint = import.meta.env.VITE_CONTACT_ENDPOINT as string | undefined;
      if (!endpoint) return;
      const email = (document.getElementById('cf-email') as HTMLInputElement).value.trim();
      const message = (document.getElementById('cf-msg') as HTMLTextAreaElement).value.trim();
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, message }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        toast('Message sent successfully.', 'success');
        contactForm.reset();
      } catch (err) {
        toast(`Could not send message: ${err instanceof Error ? err.message : 'network error'}`, 'error');
      }
    });
  }

  window.scrollTo({ top: 0, behavior: 'auto' });

  return () => {
    window.removeEventListener('scroll', onScroll);
    io.disconnect();
    core?.dispose();
  };
}
