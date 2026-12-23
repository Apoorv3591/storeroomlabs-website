# Storeroom Labs — site

Scroll-driven marketing site for [storeroomlabs.com](https://storeroomlabs.com): a one-person
studio building small companion apps for Shopify merchants who sell in more than one language.
First app: Translation Guard.

Stack: Vite 8 + vanilla TypeScript, [three](https://threejs.org) (procedural particle object),
[gsap](https://gsap.com) + ScrollTrigger (free tier), [lenis](https://lenis.darkroom.engineering)
smooth scroll, Google Fonts. No analytics, no trackers, no downloaded 3D models.

## Run it

```sh
npm install
npm run dev        # http://localhost:5173
npm run build      # type-checks, then writes a static site to dist/
npm run preview    # serves dist/ locally
```

Dev-only helper: `http://localhost:5173/?scroll=0.5` jumps to a page fraction (0..1) after load,
reveals everything on screen and freezes the particle morph at that frame. Handy for screenshots.
It is compiled out of production builds (`import.meta.env.DEV`).

## Where to change things

| What | Where |
| --- | --- |
| All copy (headlines, cards, principles, pricing, email) | `index.html` |
| Colours, type scale, spacing, grain, responsive rules | `src/style.css` (CSS variables at the top) |
| The five particle shapes (crate, shelf, sphere, glyph field, ring) | `src/shapes.ts` |
| Particle count, point size, colours, resting angles, camera | `src/scene.ts` |
| Scroll wiring, timeline, reveals, reduced-motion fallback | `src/main.ts` |
| Favicon | `public/favicon.svg` |

Adding a section: add a `<section class="section" data-section="N">` block in `index.html`, a
matching `<li>` in the `.timeline__marks` list, bump `SECTION_COUNT` in `src/main.ts`, and add a
shape in `src/shapes.ts` (`buildAllShapes`) plus one `aPosN` attribute in `src/scene.ts`.

## Behaviour notes

- Particle count drops from 26k to 9k on screens under 700px or touch devices.
- `prefers-reduced-motion: reduce` disables Lenis, ScrollTrigger, grain animation and reveals; the
  object still switches shape per section (instantly) via IntersectionObserver, no pinning.
- If WebGL is unavailable the canvas is removed and the page stays fully readable.
- No horizontal scroll at 390px wide (verified with headless Chrome).

## Deploy for free

### Cloudflare Pages

1. Push this folder to a GitHub repo.
2. Cloudflare dashboard → Workers & Pages → Create → Pages → Connect to Git → pick the repo.
3. Build command `npm run build`, build output directory `dist`, Node version 22 or newer
   (set `NODE_VERSION` environment variable if the default is older).
4. Deploy, then add `storeroomlabs.com` under Custom domains. Cloudflare issues the certificate.

Or without Git: `npm run build`, then `npx wrangler pages deploy dist --project-name storeroomlabs`
(wrangler asks you to log in on first run; nothing is installed globally).

### GitHub Pages

1. In `vite.config.ts` set `base` to `'/<repo-name>/'` for a project site, or leave `'/'` if the
   repo is `<user>.github.io` or you use a custom domain.
2. Add `.github/workflows/pages.yml`:

```yaml
name: Deploy to GitHub Pages
on:
  push:
    branches: [main]
permissions:
  contents: read
  pages: write
  id-token: write
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm }
      - run: npm ci
      - run: npm run build
      - uses: actions/upload-pages-artifact@v3
        with: { path: dist }
  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
```

3. Repo → Settings → Pages → Source: GitHub Actions. For the custom domain add a `CNAME` file
   containing `storeroomlabs.com` to `public/` and point the domain's DNS at GitHub Pages.

## Licence

Code: do what you like with it. Fonts are served from Google Fonts under their own licences.
