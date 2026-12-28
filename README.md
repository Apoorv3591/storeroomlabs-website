# Storeroom Labs — site

Scroll-driven marketing site for [storeroomlabs.com](https://storeroomlabs.com): a one-person
studio building small companion apps for Shopify merchants who sell in more than one language.
First app: Translation Guard.

The page is a night archive aisle of steel shelves and smoked-glass language plates, walked by
scroll. "What we build" stops at a shelf bay where three instrument panels hang: two interactive
isometric figures (snapshot & diff, lock & restore) and a glossary table, all real DOM projected
onto the 3D faces so the keys work by mouse, touch and keyboard. "Translation Guard" plays the
signature move: an auto-sync re-etches the French plate wrong, a clamp and padlock drop, the
proofed text sweeps back.

Stack: Vite 8 + vanilla JavaScript, [three](https://threejs.org) (procedural geometry only, no
downloaded models), [gsap](https://gsap.com) + ScrollTrigger (free tier), [lenis](https://lenis.darkroom.engineering)
smooth scroll, Google Fonts. No analytics, no trackers.

## Run it

```sh
npm install
npm run dev        # http://localhost:5173
npm run build      # writes a static site to dist/
npm run preview    # serves dist/ locally
```

`?quality=high` on the URL skips the adaptive quality guard (which drops shadows and pixel ratio
when the first two seconds average over 20 ms a frame).

## Where to change things

| What | Where |
| --- | --- |
| All copy (headlines, cards, principles, pricing, email) | `index.html` |
| Colours, type scale, spacing, grain, responsive rules | `src/style.css` (CSS variables at the top) |
| Plate strings, sample snapshot rows, lock text (`CONTENT` at the top) | `src/main.js` |
| Camera shots per section, lights, shelf layout, signature move | `src/main.js` (`start`) |
| The two isometric figures and the glossary table | `index.html` (`data-fig`) + `initFigures` in `src/main.js` |
| Favicon | `public/favicon.svg` |

The product titles on the plates ("Linen Shirt" in twelve languages) and the rows in the figures
("Veste en laine") are labelled sample data, not merchant data.

## Behaviour notes

- Everything in the world is a function of scroll, so it plays backwards on scroll-up.
- `prefers-reduced-motion`: static camera stops, no smooth scroll, figures still work.
- No WebGL, or a load slower than 8 s: the page falls back to plain stacked sections with the same copy.
- Budget: 4 lights with one shadow caster, about 35k triangles, pixel ratio capped at 1.5.

## Deploy

Push to `main`. `.github/workflows/pages.yml` builds with Node 22 and publishes `dist/` to GitHub
Pages; `public/CNAME` keeps the custom domain.
