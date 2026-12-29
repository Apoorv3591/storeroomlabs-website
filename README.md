# Storeroom Labs — site

Scroll-driven marketing site for [storeroomlabs.com](https://storeroomlabs.com): a one-person
studio of small, careful apps for Shopify merchants. The site is a day-lit storeroom with four
bays. Scrolling carries the visitor through bay 01 into World 01 (Translation Guard) and back out
past the three sealed bays. Nothing needs a click.

## Structure: one continuous scroll

| # | Stop (`id`) | What the camera does |
| --- | --- | --- |
| 1 | Storeroom (`#storeroom`) | At the room entrance, facing the four bays. Wordmark, lede, three facts, "Scroll to enter World 01". |
| 2 | Threshold (`#threshold`) | Walks to bay 01 and under its lintel ("01 · TRANSLATION GUARD · OPEN"). The bay list lives here. An "Entering World 01" banner fades in and out as the lintel passes overhead. |
| 3 | World 01 (`#translation-guard`) | Down the archive aisle. Headline, body, pricing, early-access link. |
| 4-6 | Stations 1/3, 2/3, 3/3 (`#station-1`..`#station-3`, inside `#stations`) | One hold per instrument panel (real DOM projected onto 3D faces). A station's row gets a cleared tick once the camera leaves it. |
| 7 | The lock (`#lock`) | The signature move: auto-sync re-etches the French plate wrong, clamp and padlock drop, the proofed text sweeps back. |
| 8 | Level clear (`#level-clear`) | "World 01 cleared · three stations, one lock". The camera turns, walks back out through the doorway (the lintel now reads CLEARED) and turns towards the shutters. |
| 9-11 | Sealed bays (`#bay-02`, `#bay-03`, `#bay-04`) | One short stop per shutter: it rattles and its lamp warms up as you arrive (scroll-driven). Paper plate: "World 0N · in development", the hint, "Sealed until it works. Ask about it →". |
| 12 | How we work (`#how`) | The notice board. |
| 13 | Contact (`#contact`) | The desk by the door. |

- `#/translation-guard` is kept as an alias for `#translation-guard`, so old links still land in World 01.
- Every link and click only scrolls: the bay list, the 3D doorway and shutters, the timeline.
- The top bar shows five groups (Storeroom · World 01 · Sealed bays · How we work · Contact) over
  a strip of 13 pips, one per stop, filled as you go. Every pip is a link, so Tab through the
  timeline reaches every stop. A HUD chip reads "World 01 · Station 2/3", "Bay 03 · sealed" and so on.

Stack: Vite 8 + vanilla JavaScript, [three](https://threejs.org) (procedural geometry and canvas
textures only, no downloaded models), [gsap](https://gsap.com) + ScrollTrigger (free tier),
[lenis](https://lenis.darkroom.engineering) smooth scroll, Google Fonts. No analytics, no trackers.

## Run it

```sh
npm install
npm run dev        # http://localhost:5173
npm run build      # writes a static site to dist/
npm run preview    # serves dist/ locally
```

`?quality=high` skips the adaptive quality guard, which drops the shadow and pixel ratio when the
first two seconds average over 20 ms a frame.

## Palette (daylight)

Page tokens in `src/style.css`: paper `#f6f1e8`, paper-2 `#ebe3d5`, ink `#1d1a17`, ink-muted
`#6b625a`, line `rgba(29,26,23,.14)`, accent `#b8651a` (large emphasis, active marks, locked
state), accent-ink `#9a5412` (the same amber for small text, 5.4:1 on paper), brass `#d8a24a`
(3D trim only). The 3D room: plaster walls, pale oak floor, grey-green steel shelves, warm-grey
shutters, brass plates. The slate language plates are the one dark element.

## Where to change things

| What | Where |
| --- | --- |
| All page copy (stops, bay list, sealed plates, Level clear, prompts) | `index.html` |
| Colours, type scale, stop heights, grain, responsive rules | `src/style.css` (tokens at the top) |
| Plate strings, sample rows, bay hints, lintel, sign, board and desk card text (`CONTENT`) | `src/main.js`, top |
| The aisle: shelves, plates, hero plate, lock, panels, lights | `src/main.js`, `start()` up to "THE STOREROOM" |
| The storeroom: far wall, bays, lintel sign, shutters, sign, board, desk | `src/main.js`, "THE STOREROOM" |
| Camera shots and the scroll keys | `src/main.js`, `SHOTS` and `build()` |
| Timeline pips, HUD, cleared ticks, banner | `src/main.js`, `updateProgress()` |
| Shutter rattle, lamp warm-up, lintel CLEARED | `src/main.js`, `updateSealed()` |
| The two isometric figures and the glossary table | `index.html` (`data-fig`) + `initFigures` in `src/main.js` |
| Favicon | `public/favicon.svg` |

The product titles on the plates ("Linen Shirt" in twelve languages) and the rows in the figures
("Veste en laine") are labelled sample data, not merchant data.

## Behaviour notes

- Everything is a function of scroll (camera, lock, rattles, lamps, banner, ticks), so it all
  plays backwards on scroll-up.
- `prefers-reduced-motion`: static framing per stop, no smooth scroll, no banner, no rattle; the
  lock jumps between its before and after states; figures and plates still work.
- No WebGL, or a load slower than 8 s: plain stacked sections on paper with ordinary anchor links.
- Keyboard: Tab through the timeline pips reaches every stop; tabbing into a stop's content
  (bay list, sealed plate link, a panel key) scrolls the camera there.
- Budget: 4 lights (hemisphere, one directional sun as the only shadow caster, a soft key on the
  hero plate, one practical lamp that moves to whichever shutter is warming), about 38k triangles,
  pixel ratio capped at 1.5. The sun follows the camera's focus so one 2048 px shadow map covers
  every stop. The page reports `data-tris` and `data-lights` on `<html>`.

## Deploy

Push to `main`. `.github/workflows/pages.yml` builds with Node 22 and publishes `dist/` to GitHub
Pages; `public/CNAME` keeps the custom domain. This v4 lives on the `hub-worlds` branch until it is
merged.
