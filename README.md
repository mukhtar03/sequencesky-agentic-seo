# SequenceSky Agentic SEO — Frontend Preview

A lightweight, static browser-first frontend prototype for SequenceSky. It is intentionally plain HTML, CSS and JavaScript so it can be hosted on Cloudflare Pages without a build step.

## Preview locally

Open `index.html` in a modern browser, or serve this folder with any static file server. The 3D avatar loads Three.js from jsDelivr when WebGL is available; a reduced-motion setting skips the animation.

## Deploy to Cloudflare Pages

1. Create a new GitHub repository (suggested name: `sequencesky-agentic-seo`).
2. Upload the contents of this folder to the repository root.
3. In Cloudflare Pages, create a project connected to that repository.
4. Choose **None** as the framework preset. Leave build command empty. Set output directory to `/`.
5. Deploy. No backend or secrets are required for this frontend preview.

## Important preview boundaries

- All dashboard counts, inbox items, order records and activity are illustrative sample data.
- The workflow planner creates a simulated execution plan only. It does not crawl websites, send email, negotiate, place orders, change sites, or call AI providers.
- Integration buttons are catalogue previews. Do not enter real API keys; the secure BYOK/MCP connection layer is a separate backend task.
- No credentials are collected or persisted by this preview.
- Provider availability, API access and quotas depend on each provider's current terms and customer account.

## Project files

- `index.html` — all screens and semantic structure
- `styles.css` — responsive visual system and interaction states
- `app.js` — navigation, preview data, simulated workflow and lazy-loaded 3D avatar

## Performance notes

- No framework or bundler.
- No Python or local runtime.
- Three.js is dynamically imported only for the avatar canvas.
- Pixel ratio is capped and reduced-motion preferences are respected.
- Browser-based crawling and AI inference are not implemented in this visual preview; those require careful resource budgets and browser capability testing.
