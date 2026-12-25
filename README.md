# SequenceSky — Agentic SEO Website

A responsive, motion-led marketing website for SequenceSky. This is a custom implementation inspired by the broad visual direction of premium dark AI/SaaS websites: cinematic hero, luminous central 3D object, restrained purple/cyan lighting, editorial typography, structured product storytelling and smooth scroll reveals. It does not copy Aovix's proprietary source, layouts, illustrations or assets.

## Files
- `index.html` — page structure and content
- `styles.css` — responsive visual system, layouts, animation and reduced-motion support
- `app.js` — navigation, scroll reveals, progress indicator and procedural Three.js intelligence core

## Preview locally
Open `index.html` in a modern browser. The 3D core uses Three.js from cdnjs and fonts from Google Fonts; those two details require internet access. If WebGL or the CDN is unavailable, the rest of the page remains readable.

## Deploy to Cloudflare Pages
1. Push these files to the root of a GitHub repository.
2. In Cloudflare Pages, create a project and connect the repository.
3. Framework preset: **None**.
4. Build command: leave blank.
5. Build output directory: `/` (repository root).
6. Deploy.

## Important
This is a public-facing marketing website prototype, not the logged-in SEO application and not a working backend. Forms, model connections, agent execution, billing and data integrations are not represented as live features. No credentials are collected. The central 3D object is generated procedurally in the browser; it is not a pre-rendered 4K video or a downloaded 3D model. Rendering resolution is device-pixel-ratio aware and capped for performance.
