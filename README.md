# SequenceSky — Agentic SEO Operating System (MVP)

A browser-first, evidence-driven agentic SEO operating system built with **Vite + TypeScript + vanilla CSS + bundled Three.js**. Zero mandatory paid infrastructure, zero runtime CDN dependencies for 3D rendering, and zero fabricated SEO metrics.

## What changed & root-cause fixes

1. **Normal-browser vs. incognito caching bug fixed:**
   - Switched from unversioned root `styles.css` / `app.js` to **Vite content-hashed bundles** (`assets/index-<hash>.js`, `assets/index-<hash>.css`, `assets/three-<hash>.js`).
   - Added [`public/_headers`](public/_headers) for Cloudflare Pages (`no-cache` on `index.html`, immutable 1-year caching on `/assets/*`).
   - Added [`.github/workflows/pages.yml`](.github/workflows/pages.yml) so GitHub Pages always deploys the fresh built `dist/` bundle.
   - Added defensive unregistering of any legacy service worker in `src/main.ts`.
2. **Broken 3D avatar / intelligence core fixed:**
   - Removed the broken CDN `<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r160/three.min.js">` (which returned HTTP 404 / `ERR_BLOCKED_BY_ORB`).
   - Bundled `three` locally as a **lazy-loaded Vite chunk** (`src/three/intelligenceCore.ts`).
   - Added WebGL capability probe, `try/catch`, `webglcontextlost`/`webglcontextrestored` handling, single-`requestAnimationFrame`-loop guard, capped DPR, visibility/intersection pausing, reduced-motion static rendering, interactive mode switching (`Listening` / `Analyzing` / `Verifying`), and a **designed animated SVG/CSS fallback** when WebGL is unavailable.
3. **Complete marketing site + working browser-first workspace MVP (Day 1 + Day 2 roadmap):**
   - Public pages: Home, Platform (8 departments), How it works, Guest-post / PR, Integrations, Security & autonomy, Pricing (Free Beta), Contact.
   - Working workspace app (`#/app/*`): Overview (honest empty/unavailable states), Projects & explicit Crawl Scope confirmation, **real Site Audit engine** (live bounded browser crawl + Paste/Upload HTML + clearly labeled DEMO bakery fixture, offloaded to a Web Worker), Action Plan & Approval Queue, Search Performance (**real local Google Search Console CSV import**), Content Intelligence, Department 8 Guest-post/PR workflow (briefs, publishers, draft-only outreach, orders, browser-attemptable live link verification), Agent Command Center, Integrations catalog (15 AI providers + SEO + CMS + MCP — honest status), Usage & Limits, and Security/Settings with browser diagnostics and JSON/data wipe controls.
   - Export findings as **JSON**, **CSV**, or standalone **HTML report** matching displayed findings.

## Local setup

```bash
npm install
npm run dev
```

## Verify (typecheck, unit tests, production build, e2e)

```bash
npm run typecheck
npm test
npm run build
npm run preview
# In another shell (requires Python Playwright + Chromium):
python3 tests/e2e/verify_app.py
```

## Deploy

### GitHub Pages (automatic on push to `main`)
1. In GitHub repo **Settings → Pages**, set **Source** to **GitHub Actions**.
2. Push to `main`. `.github/workflows/pages.yml` runs typecheck, unit tests, `npm run build`, and deploys `dist/`.

### Cloudflare Pages (free static tier)
1. Connect `mukhtar03/sequencesky-agentic-seo` to Cloudflare Pages.
2. Build command: `npm run build`
3. Output directory: `dist`
4. `public/_headers` is copied automatically to `dist/_headers`.

## Environment variables

Copy `.env.example` to `.env.local` only when a future backend endpoint is ready. **Never** store AI provider API keys, OAuth client secrets, or database service-role keys in `VITE_*` variables or browser `localStorage`.

## Honest limitations (MVP boundaries)

- **CORS & browser crawl limits:** Browsers cannot bypass CORS, authentication, tab suspension, site rate limits, or `robots.txt`. Use **Paste / Upload HTML** inside Site Audit for CORS-blocked websites until the optional server-side connector is built.
- **No static JS execution on target sites:** Only raw HTML responses are parsed.
- **No fabricated third-party metrics:** Domain Rating, backlink indexes, search volume, and traffic stay marked **Unavailable** unless connected/imported.
- **No backend writes yet:** Live AI BYOK calls, email outreach sending, payment processing, and WordPress/Shopify/GitHub PR execution require the upcoming backend phase with authentication, RLS, encrypted secret storage, and SSRF protection.
- **Local persistence:** Workspace data is stored only in your browser's `localStorage` (non-secret metadata only) and can be exported or deleted at any time in **Security & Log**.
