# Storeroom Labs — site

Scroll-driven marketing site for [storeroomlabs.com](https://storeroomlabs.com): a one-person
studio of small, careful apps for Shopify merchants. The site is a storeroom with several worlds:
a hub with four bays, and one world open behind bay 01.

## Structure: a hub with doors, scroll inside a world

| Route | View | Stops |
| --- | --- | --- |
| `#/` (or no hash) | **Hub**: a dark loading-dock antechamber at the near end of the archive aisle | 01 Storeroom · 02 Worlds · 03 How we work · 04 Contact |
| `#/translation-guard` | **World 01**: the night archive aisle (Translation Guard) | 01 Translation Guard · 02 Stations · 03 The lock · 04 Level clear |

- **Hub.** The camera walks in from the entrance toward the far wall, where four bays stand under a
  hanging "Storeroom Labs" sign. Bay 01 is an open doorway onto the lit aisle. Bays 02-04 are steel
  roller shutters, down, stencilled 02/03/04, each with a brass plate carrying only a category hint
  and "in development". How we work turns the camera to a notice board; Contact turns it to a small
  desk by the entrance door.
- **Entering a world.** Clicking bay 01 (the doorway in 3D, or its row in the Worlds list) flies the
  camera through the doorway into the aisle, then the page switches to the world's sections with
  scroll at the top. "Back to the storeroom" (top bar, and on Level clear) flies back out and lands
  on the Worlds stop. Back/forward work. Loading `#/translation-guard` directly lands inside the
  world with no flight.
- **Sealed bays.** Clicking a shutter (3D or list row) dollies to it, the shutter rattles, its lamp
  warms and a plate reads "World 0N · in development", the hint, and "Sealed until it works. Ask
  about it →" (to Contact). Esc, Close, or scrolling returns to the Worlds stop. "Next bay: 02" on
  World 01's Level clear goes back to the hub and opens shutter 02.
- **World 01.** Stations are the three instrument panels (two interactive isometric figures and a
  glossary table), real DOM projected onto 3D faces, framed one by one (Station 1/3, 2/3, 3/3 in
  the top bar). The lock is the signature move: an auto-sync re-etches the French plate wrong, a
  clamp and padlock drop, the proofed text sweeps back.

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

`?quality=high` (in the query or after the hash, e.g. `#/translation-guard?quality=high`) skips the
adaptive quality guard, which drops shadows and pixel ratio when the first two seconds average over
20 ms a frame.

## Where to change things

| What | Where |
| --- | --- |
| All page copy (both views, bay list, sealed plate, Level clear) | `index.html` |
| Colours, type scale, spacing, grain, responsive rules | `src/style.css` (CSS variables at the top) |
| Plate strings, sample rows, bay hints, sign, board and desk card text (`CONTENT`) | `src/main.js`, top |
| Routing, sealed-bay open/close (works without WebGL) | `src/main.js`, "VIEWS + ROUTER" |
| The aisle: shelves, plates, hero plate, lock, panels | `src/main.js`, `start()` up to "THE HUB" |
| The hub: far wall, bays, shutters, sign, board, desk, hub lights | `src/main.js`, "THE HUB" |
| Camera shots for both views, flights, sealed-bay dolly | `src/main.js`, `SHOTS`, `build()`, `app.transition` |
| The two isometric figures and the glossary table | `index.html` (`data-fig`) + `initFigures` in `src/main.js` |
| Favicon | `public/favicon.svg` |

The product titles on the plates ("Linen Shirt" in twelve languages) and the rows in the figures
("Veste en laine") are labelled sample data, not merchant data.

## Behaviour notes

- Inside a view, everything is a function of scroll, so it plays backwards on scroll-up.
- `prefers-reduced-motion`: hard cuts between views and to shutters, static camera stops, no smooth
  scroll; figures and plates still work.
- No WebGL, or a load slower than 8 s: both views fall back to plain stacked sections with ordinary
  links between them (`#/`, `#/translation-guard`), and the sealed plate opens inline under the list.
- Keyboard: Tab through the bay list (it brings the camera to the bays), Enter opens, Esc closes a
  sealed plate. Every door and shutter has a real focusable element; 3D hit-testing is extra.
- Budget: 6 lights (aisle key spot, bay wash, far-door point, hemisphere, hub key spot, one
  practical lamp that moves between bay 01, the board, the desk and a knocked shutter), one shadow
  caster at a time (the aisle spot in the world, the hub spot in the hub), about 38k triangles,
  pixel ratio capped at 1.5. The page reports `data-tris` and `data-lights` on `<html>`.

## Deploy

Push to `main`. `.github/workflows/pages.yml` builds with Node 22 and publishes `dist/` to GitHub
Pages; `public/CNAME` keeps the custom domain. This v3 lives on the `hub-worlds` branch until it is
merged.
