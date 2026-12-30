// Storeroom Labs v4: one continuous scroll through a day-lit storeroom.
//  The visitor never has to click. Scroll walks the camera from the room entrance to bay 01, under its
//  lintel ("Entering World 01") and into the archive aisle (World 01, Translation Guard): three stations
//  (instrument panels, real DOM mapped onto mesh faces with a matrix3d homography), the lock (the
//  signature move) and Level clear. The camera then turns, walks back out through the doorway and pans
//  along the three sealed shutters (each rattles and warms its lamp as you arrive), then turns to the
//  notice board (How we work) and the desk by the door (Contact).
// Everything is a pure function of scroll, so it all plays backwards. Links and clicks only scroll.

import './style.css';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

const root = document.documentElement;
root.classList.add('js');
const showPlain = () => root.classList.add('is-plain');
const tooSlow = setTimeout(showPlain, 8000);
const reducedMQ = matchMedia('(prefers-reduced-motion: reduce)');
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

// ---------------------------------------------------------------------------
// CONTENT: everything the world draws. Page copy lives in index.html (real DOM).
// The product title and SKU are illustrative sample data engraved on the plates,
// and the figures' screens show labelled sample data.
// ---------------------------------------------------------------------------
const CONTENT = {
  plates: [
    ['en', 'Linen Shirt'], ['fr', 'Chemise en lin'], ['de', 'Leinenhemd'], ['es', 'Camisa de lino'],
    ['it', 'Camicia di lino'], ['ja', 'リネンシャツ'], ['pt', 'Camisa de linho'], ['nl', 'Linnen overhemd'],
    ['sv', 'Linneskjorta'], ['pl', 'Lniana koszula'], ['ko', '린넨 셔츠'], ['zh', '亚麻衬衫'],
  ],
  hero: { lang: 'fr', right: 'Chemise en lin', wrong: 'Chemise de ligne' },
  sku: 'SKU LS-0412',
  label: 'PRODUCT TITLE',
  snapshots: [
    { t: '09:00', diff: [], note: 'baseline recorded' },
    { t: '09:30', diff: [['title', 'Veste en laine', 'Wool jacket']], note: 'auto-sync changed 1 field' },
    { t: '10:00', diff: [], note: 'nothing changed since 09:30' },
    { t: '10:30', diff: [['seo', 'Laine mérinos', 'Merino wool'], ['tag', 'Hiver', 'Winter']], note: '2 fields changed' },
    { t: '11:00', diff: [['title', 'Wool jacket', 'Veste en laine']], note: 'title back to the 09:00 text' },
    { t: '11:30', diff: [], note: 'nothing changed since 11:00' },
  ],
  lock: { original: 'Veste en laine', synced: 'Wool jacket' },
  // the four bays: only a category hint for the sealed ones, nothing more
  bays: [
    { num: '01', world: 'World 01', hint: 'Translation Guard', state: 'open' },
    { num: '02', world: 'World 02', hint: 'wholesale invoices', state: 'in development' },
    { num: '03', world: 'World 03', hint: 'returns evidence', state: 'in development' },
    { num: '04', world: 'World 04', hint: '••••• ••••', state: 'in development' },
  ],
  lintel: ['01 · TRANSLATION GUARD · ', 'OPEN', 'CLEARED'],
  sign: ['Storeroom', 'Labs'],
  board: [['01', 'Ship small'], ['02', 'Sealed until it works'], ['03', 'Built around the tools you already use']],
  desk: { name: 'Storeroom Labs', email: 'support@storeroomlabs.com', note: 'Replies come from a person' },
};

// Daylight palette. The page tokens live in style.css; these are the ones the canvas textures need.
const COLORS = {
  paper: '#f6f1e8', paper2: '#ebe3d5', ink: '#1d1a17', inkMuted: '#6b625a', accent: '#b8651a', brass: '#d8a24a',
  plateInk: '#f1e7d6', plateAccent: '#f0b86a', // the slate language plates stay dark: cream engraving, amber marks
  sky: 0xece6da,
};

// ===========================================================================
// ANCHORS. Every stop has a plain id; #/translation-guard is kept as an alias for old links.
// Without the 3D world these are ordinary in-page links.
// ===========================================================================
const ALIASES = { '/translation-guard': 'translation-guard', '/': 'storeroom', '': 'storeroom' };
const nav = { goToId: null }; // start() sets this: a smooth scroll to a stop's resting point
function hashTarget() {
  let raw = location.hash.slice(1);
  try { raw = decodeURIComponent(raw); } catch (_) { /* keep raw */ }
  raw = raw.split('?')[0];
  if (raw in ALIASES) return ALIASES[raw];
  if (raw.startsWith('/')) return 'storeroom';
  return document.getElementById(raw) ? raw : null;
}
function plainGo(id) {
  const el = document.getElementById(id);
  if (!el) return;
  if (id === 'storeroom') scrollTo(0, 0); else el.scrollIntoView();
}
addEventListener('hashchange', () => {
  const id = hashTarget();
  if (!id) return;
  if (nav.goToId) nav.goToId(id); else plainGo(id);
});

// ---------------------------------------------------------------- boot
initFigures(); // the figures work in every mode, including the plain fallback

try {
  const [THREE, { RoundedBoxGeometry }, { default: Lenis }] = await Promise.all([
    import('three'),
    import('three/addons/geometries/RoundedBoxGeometry.js'),
    import('lenis'),
  ]);
  await start(THREE, RoundedBoxGeometry, Lenis);
  root.classList.remove('is-plain');
} catch (err) {
  console.warn('[storeroom] plain mode:', err && err.message);
  showPlain();
  nav.goToId = null;
  const id = location.hash ? hashTarget() : null;
  if (id) plainGo(id);
} finally {
  clearTimeout(tooSlow);
}

// ===========================================================================
// FIGURES (from variant B): isometric hairline drawings with keys that work.
// ===========================================================================
function initFigures() {
  const C = Math.cos(Math.PI / 6), S = Math.sin(Math.PI / 6);
  const f = (n) => +n.toFixed(4);
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

  function scene() {
    const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    const P = (x, y, z) => [(x - y) * C, (x + y) * S - z];
    const ext = (x, y, z) => { const [a, c] = P(x, y, z);
      b.x0 = Math.min(b.x0, a); b.x1 = Math.max(b.x1, a); b.y0 = Math.min(b.y0, c); b.y1 = Math.max(b.y1, c); };
    const plane = (O, U, V) => { const o = P(...O), u = P(...U), v = P(...V);
      return `matrix(${f(u[0])} ${f(u[1])} ${f(v[0])} ${f(v[1])} ${f(o[0])} ${f(o[1])})`; };
    const TOP = (x, y, z) => plane([x, y, z], [1, 0, 0], [0, 1, 0]);
    const FRONT = (x, y, z) => plane([x, y, z], [1, 0, 0], [0, 0, -1]);
    const SIDE = (x, y, z) => plane([x, y, z], [0, -1, 0], [0, 0, -1]);
    const rect = (t, w, h, r = 0, cls = 'face') =>
      `<g transform="${t}"><rect class="${cls}" width="${w}" height="${h}" rx="${r}"/></g>`;
    const box = (x, y, z, w, d, h, r = 0) => {
      for (const X of [x, x + w]) for (const Y of [y, y + d]) for (const Z of [z, z + h]) ext(X, Y, Z);
      return rect(SIDE(x + w, y + d, z + h), d, h, Math.min(r, h / 4), 'face side') +
             rect(FRONT(x, y + d, z + h), w, h, Math.min(r, h / 4), 'face') +
             rect(TOP(x, y, z + h), w, d, r, 'face top');
    };
    const viewBox = (m = 0.05) => {
      const w = b.x1 - b.x0, h = b.y1 - b.y0, mx = w * m, my = h * m;
      return `${f(b.x0 - mx)} ${f(b.y0 - my)} ${f(w + 2 * mx)} ${f(h + 2 * my)}`;
    };
    return { TOP, FRONT, SIDE, box, ext, viewBox };
  }

  // shared object: a base slab and a display block whose front face carries a screen
  function console3d(sc) {
    let s = sc.box(0, 0, 0, 330, 260, 16, 10);
    s += sc.box(24, 24, 16, 282, 40, 136, 8);
    let vents = '';
    for (let x = 22; x <= 260; x += 9) vents += `<path class="detail" d="M${x} 12V28"/>`;
    s += `<g transform="${sc.TOP(24, 24, 152)}">${vents}</g>`;
    s += `<g transform="${sc.FRONT(24, 64, 152)}">
      <rect class="face glass" x="14" y="14" width="254" height="100" rx="6"/>
      <g class="screen"></g>
      <text x="16" y="128" font-size="7" letter-spacing="1.6" class="scr-dim">STOREROOM LABS</text>
      <circle class="detail" cx="262" cy="125.5" r="3"/>
    </g>`;
    let ribs = '';
    for (let x = 18; x <= 312; x += 14) ribs += `<path class="detail" d="M${x} 5V11"/>`;
    s += `<g transform="${sc.FRONT(0, 260, 16)}">${ribs}</g>`;
    return s;
  }

  function key(sc, { x, y, w, d, label, act, aria, fs = 11 }) {
    const tx = 12, ty = d - 14;
    return `<g class="press" data-act="${act}" role="button" tabindex="0" aria-label="${aria}">
      ${sc.box(x, y, 16, w, d, 14, 6)}
      <g transform="${sc.TOP(x, y, 30)}"><text class="lbl" x="${tx}" y="${ty}" font-size="${fs}">${label}</text>
      <path class="detail" d="M${tx} 14H${w - 12}"/></g>
    </g>`;
  }

  function wireKeys(svg, onAct) {
    const go = (el) => {
      if (!el) return;
      el.classList.add('down');
      setTimeout(() => el.classList.remove('down'), 120);
      onAct(el.dataset.act, el);
    };
    svg.addEventListener('click', (e) => go(e.target.closest('.press')));
    svg.addEventListener('keydown', (e) => {
      const el = e.target.closest && e.target.closest('.press');
      if (!el) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(el); }
    });
  }

  // ---------- Fig. 1: Snapshot & diff
  function figSnap(svg) {
    const sc = scene();
    const SNAPS = CONTENT.snapshots, MAX = SNAPS.length;
    const state = { n: 1 };
    const SX = 190, SY = 142, SW = 120, SD = 98;
    let s = console3d(sc);
    s += key(sc, { x: 40, y: 142, w: 112, d: 90, label: 'SNAPSHOT', act: 'snap', aria: 'Snapshot: record the current translations', fs: 12 });
    sc.ext(SX, SY, 16 + MAX * 6 + 3); sc.ext(SX + SW, SY + SD, 16); // reserve a full stack so the frame never shifts
    s += `<g class="stack"></g>`;
    svg.setAttribute('viewBox', sc.viewBox());
    svg.innerHTML = s;
    const screen = svg.querySelector('.screen'), stack = svg.querySelector('.stack');
    const readout = svg.closest('figure').querySelector('[data-readout="snap"]');

    function sheet(i, isTop, isNew) {
      const z = 16 + i * 6;
      let g = sc.box(SX - i * 1.5, SY + i * 1.5, z, SW, SD, 3, 3);
      if (isTop) {
        let lines = '';
        for (let k = 0; k < 4; k++) lines += `<path class="detail" d="M14 ${30 + k * 14}H${k === 1 ? 70 : 100}"/>`;
        g += `<g transform="${sc.TOP(SX - i * 1.5, SY + i * 1.5, z + 3)}">
          <text class="lbl" x="14" y="20" font-size="10">SNAP ${i + 1}</text>${lines}</g>`;
      }
      return `<g class="sheet${isNew ? ' is-new' : ''}">${g}</g>`;
    }
    function render(isNew) {
      const snap = SNAPS[state.n - 1];
      let st = '';
      for (let i = 0; i < state.n; i++) st += sheet(i, i === state.n - 1, isNew && i === state.n - 1);
      stack.innerHTML = st;
      let t = `<text class="scr" x="26" y="33" font-size="11.5" font-weight="500">SNAP ${state.n} · ${snap.t}</text>`;
      t += `<text class="scr-dim" x="256" y="33" font-size="10" text-anchor="end">${state.n > 1 ? 'vs SNAP ' + (state.n - 1) : 'first'}</text>`;
      t += `<path class="detail" d="M26 40H256"/>`;
      let y = 57;
      if (!snap.diff.length) t += `<text class="scr-dim" x="26" y="${y}" font-size="10.5">no differences</text>`;
      for (const [field, from, to] of snap.diff) {
        t += `<text class="scr-cool" x="26" y="${y}" font-size="10.5">− ${field}.fr  ${esc(from)}</text>`;
        t += `<text class="scr" x="26" y="${y + 13}" font-size="10.5">+ ${field}.fr  ${esc(to)}</text>`;
        y += 28;
      }
      t += `<text class="scr-dim" x="26" y="108" font-size="9.5">${esc(snap.note)}</text>`;
      screen.innerHTML = t;
      const c = snap.diff.length;
      readout.textContent = `${state.n} snapshot${state.n > 1 ? 's' : ''} · ${c ? c + ' change' + (c > 1 ? 's' : '') : 'no changes'}`;
    }
    wireKeys(svg, () => { state.n = state.n >= MAX ? 1 : state.n + 1; render(true); });
    render(false);
  }

  // ---------- Fig. 2: Lock & restore (amber marks the locked state only)
  function figLock(svg) {
    const sc = scene();
    const { original: ORIGINAL, synced: SYNCED } = CONTENT.lock;
    const state = { locked: false, value: ORIGINAL, proofed: null, restored: false, event: 'press LOCK to keep this text' };
    let s = console3d(sc);
    s += key(sc, { x: 36, y: 150, w: 78, d: 78, label: 'LOCK', act: 'lock', aria: 'Lock: freeze the proofed title' });
    s += key(sc, { x: 128, y: 150, w: 78, d: 78, label: 'AUTO-SYNC', act: 'sync', aria: 'Auto-sync: simulate Translate and Adapt overwriting the title', fs: 10 });
    s += key(sc, { x: 220, y: 150, w: 78, d: 78, label: 'RESTORE', act: 'restore', aria: 'Restore: put the locked text back', fs: 10.5 });
    svg.setAttribute('viewBox', sc.viewBox());
    svg.innerHTML = s;
    const screen = svg.querySelector('.screen');
    const lockKey = svg.querySelector('[data-act="lock"]');
    const readout = svg.closest('figure').querySelector('[data-readout="lock"]');

    function render() {
      lockKey.classList.toggle('latched', state.locked);
      lockKey.setAttribute('aria-pressed', String(state.locked));
      const changed = state.value !== ORIGINAL;
      const conflict = state.locked && state.value !== state.proofed;
      let t = `<text class="scr-dim" x="26" y="33" font-size="10.5">title · fr</text>`;
      t += `<text class="${state.locked ? 'scr-amber' : 'scr-dim'}" x="256" y="33" font-size="10.5" font-weight="500" text-anchor="end">${state.locked ? 'LOCKED' : 'UNLOCKED'}</text>`;
      t += `<path class="detail" d="M26 40H256"/>`;
      t += `<text class="${changed ? 'scr-cool' : 'scr'}" x="26" y="67" font-size="19" font-weight="500">${esc(state.value)}</text>`;
      if (conflict) t += `<path class="cool-rule" d="M26 73H${26 + state.value.length * 11.4}"/>`;
      t += `<text class="${state.locked ? 'scr-amber' : 'scr-dim'}" x="26" y="90" font-size="10">${state.locked ? 'locked copy  ' + esc(state.proofed) : 'no locked copy'}</text>`;
      t += `<text class="scr-dim" x="26" y="106" font-size="9.5">${esc(state.event)}</text>`;
      screen.innerHTML = t;
      const where = state.value === ORIGINAL ? 'original' : 'overwritten';
      readout.textContent = `${state.locked ? 'locked' : 'unlocked'} · ${state.locked && state.value === state.proofed && state.restored ? 'restored' : where}`;
    }
    wireKeys(svg, (act) => {
      state.restored = false;
      if (act === 'lock') {
        state.locked = !state.locked;
        state.proofed = state.locked ? state.value : null;
        state.event = state.locked ? 'proofed text frozen' : 'lock released';
      } else if (act === 'sync') {
        if (state.value === SYNCED) state.event = 'auto-sync ran · no new change';
        else { state.value = SYNCED; state.event = state.locked ? 'auto-sync overwrote a locked field' : 'auto-sync overwrote the title'; }
      } else if (act === 'restore') {
        if (!state.locked) state.event = 'nothing locked to restore';
        else if (state.value === state.proofed) state.event = 'already matches the locked copy';
        else { state.value = state.proofed; state.restored = true; state.event = 'restored in one click'; }
      }
      render();
    });
    render();
  }

  // ---------- Fig. 3: Glossary guard (a check you can re-run)
  function figGlossary(fig) {
    const btn = fig.querySelector('[data-act="check"]');
    const rows = [...fig.querySelectorAll('tbody tr')];
    const readout = fig.querySelector('[data-readout="check"]');
    let timers = [], run = 1;
    btn.addEventListener('click', () => {
      timers.forEach(clearTimeout); timers = [];
      btn.classList.add('down'); setTimeout(() => btn.classList.remove('down'), 120);
      run++;
      const step = reducedMQ.matches ? 0 : 280;
      rows.forEach((r) => {
        r.classList.remove('is-flagged');
        const st = r.querySelector('.status'); st.className = 'status status--pending'; st.textContent = '...';
      });
      readout.textContent = `run ${run} · checking ${rows.length} terms`;
      rows.forEach((r, i) => timers.push(setTimeout(() => {
        const flagged = r.dataset.state === 'flagged';
        r.classList.toggle('is-flagged', flagged);
        const st = r.querySelector('.status');
        st.className = 'status' + (flagged ? ' status--flag' : ''); st.textContent = flagged ? 'flagged' : 'kept';
        if (i === rows.length - 1) {
          const n = rows.filter((x) => x.dataset.state === 'flagged').length;
          readout.textContent = `run ${run} · ${rows.length} terms · ${n} flagged`;
        }
      }, step * (i + 1))));
    });
  }

  document.querySelectorAll('svg.iso').forEach((svg) => {
    if (svg.dataset.fig === 'snap') figSnap(svg);
    if (svg.dataset.fig === 'lock') figLock(svg);
  });
  const g = document.getElementById('fig-glossary');
  if (g) figGlossary(g);
}

// ===========================================================================
// THE WORLD: one day-lit scene holds the storeroom and the aisle behind bay 01.
// ===========================================================================
async function start(THREE, RoundedBoxGeometry, Lenis) {
  gsap.registerPlugin(ScrollTrigger);

  const reduced = reducedMQ.matches;
  const phone = matchMedia('(max-width: 760px)').matches;
  const forceHigh = /[?&]quality=high\b/.test(location.search + location.hash); // skips the adaptive guard, for side-by-side checks
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

  // Canvas text needs the real fonts before we engrave anything.
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load('400 80px "Instrument Serif"'),
        document.fonts.load('400 30px "IBM Plex Mono"'),
        document.fonts.load('500 30px "IBM Plex Mono"'),
        document.fonts.load('italic 400 80px "Instrument Serif"'),
      ]),
      new Promise((r) => setTimeout(r, 2500)),
    ]);
  } catch (_) { /* fallback fonts are fine */ }

  // ---------------------------------------------------------------- renderer
  const canvas = document.getElementById('world');
  { // no WebGL: go plain quietly instead of letting the renderer log its failure
    const probe = document.createElement('canvas');
    if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) throw new Error('no WebGL');
  }
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = THREE.NeutralToneMapping; // keeps the plaster and paper colours honest
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COLORS.sky);
  const FOG = phone ? 0.03 : 0.024; // a little daylight haze down the long aisle
  scene.fog = new THREE.FogExp2(COLORS.sky, FOG);

  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 120);

  // ------------------------------------------------- environment (own skylights)
  // Reflections come from a pale plaster box with a row of bright skylights in its ceiling.
  {
    const env = new THREE.Scene();
    env.add(new THREE.Mesh(new THREE.BoxGeometry(14, 8, 90), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xd8cfbf).multiplyScalar(0.85), side: THREE.BackSide })));
    const sky = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.98, 0.94).multiplyScalar(3.2) });
    for (let z = 34; z > -50; z -= 6) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.4), sky);
      p.position.set(0, 3.9, z); p.rotation.x = Math.PI / 2; env.add(p);
    }
    const oak = new THREE.Mesh(new THREE.PlaneGeometry(14, 90), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.78, 0.66, 0.5) }));
    oak.rotation.x = -Math.PI / 2; oak.position.y = -3.9; env.add(oak);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(env, 0.04).texture;
    scene.environmentIntensity = 0.5;
    pm.dispose();
  }

  // ------------------------------------------------------------- dimensions
  const SHELF_X = 1.9, SHELF_D = 0.55, UNIT_W = 2, UNITS = 28, SHELF_H = 3.3;
  const BOARDS = [0.12, 0.82, 1.52, 2.22, 2.92];
  const DOOR_Z = -58;
  const HERO = { unit: 6, board: 2, side: 1 }; // right-hand shelf, eye height
  const heroZ = -HERO.unit * UNIT_W;
  const PLATE = { w: 0.5, h: 0.34, t: 0.014 };
  const HERO_PLATE = { w: 0.74, h: 0.5, t: 0.016 };
  const LEAN = 0.16;
  // the instrument bay: three units on the left-hand shelf, middle boards removed, panels on the back
  const BAY = { side: -1, units: [2, 3, 4] };
  const PANEL = phone ? { w: 1.4, h: 1.52 } : { w: 1.4, h: 1.25 }; // phone panels run taller: width is what the screen lacks
  const PX = -(SHELF_X + SHELF_D) + 0.1; // panel face plane, facing +x into the aisle
  const PY = 1.5;
  const panelZ = BAY.units.map((u) => -u * UNIT_W);
  const inBay = (side, u) => side === BAY.side && BAY.units.includes(u);
  const rand = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

  // --------------------------------------------------------------- materials
  const steel = new THREE.MeshStandardMaterial({ color: 0xa9b3a7, metalness: 0.35, roughness: 0.5 });   // light grey-green
  const boardMat = new THREE.MeshStandardMaterial({ color: 0xd3bc96, metalness: 0, roughness: 0.72 });  // pale oak
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xece4d6, roughness: 0.95 });                 // plaster
  const ceilMat = new THREE.MeshStandardMaterial({ color: 0xf2ede4, roughness: 0.95 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xd8a24a, metalness: 1, roughness: 0.32 });
  const glassEdge = new THREE.MeshStandardMaterial({ color: 0x8b9c93, roughness: 0.15, metalness: 0 });
  const glassBack = new THREE.MeshStandardMaterial({ color: 0x2b2f33, roughness: 0.3, metalness: 0 });
  const skyMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.985, 0.95).multiplyScalar(1.25) });

  // pale oak floor boards, drawn once
  const floorTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const g = c.getContext('2d');
    const N = 10, pw = 512 / N;
    for (let k = 0; k < N; k++) {
      const v = rand(k * 4.3);
      g.fillStyle = `rgb(${214 + v * 16 | 0},${190 + v * 14 | 0},${152 + v * 12 | 0})`;
      g.fillRect(k * pw, 0, pw, 512);
      for (let i = 0; i < 26; i++) { // grain
        g.fillStyle = `rgba(150,112,70,${0.05 + rand(k * 31 + i) * 0.08})`;
        g.fillRect(k * pw + rand(k * 7 + i * 3.1) * pw, 0, 1 + rand(i * 2.7) * 1.5, 512);
      }
      const butt = rand(k * 9.7) * 512; // end joint
      g.fillStyle = 'rgba(110,84,54,0.4)'; g.fillRect(k * pw, butt, pw, 2);
      g.fillStyle = 'rgba(110,84,54,0.45)'; g.fillRect(k * pw, 0, 2, 512);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 34);
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return t;
  })();
  const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.7, metalness: 0 });

  // baked glow: a radial falloff texture stands in for the light pool of a lamp warming up
  const poolTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    r.addColorStop(0, 'rgba(255,196,130,0.9)'); r.addColorStop(0.35, 'rgba(255,170,100,0.38)');
    r.addColorStop(0.7, 'rgba(255,150,80,0.08)'); r.addColorStop(1, 'rgba(255,150,80,0)');
    g.fillStyle = r; g.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.2 });
  const poolGeo = new THREE.PlaneGeometry(3.6, 3.6);

  // light shafts under the skylights: two crossed quads leaning with the sun, additive and faint
  const SUN_DIR = new THREE.Vector3(-2.4, 9, 2.8).normalize(); // in through the high windows on the left
  const shaftMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(1.0, 0.92, 0.78).multiplyScalar(0.075) } },
    vertexShader: 'varying vec2 vUv; varying float vD; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying vec2 vUv; varying float vD; uniform vec3 uColor; void main(){ float e = smoothstep(0.0,0.35,vUv.x)*smoothstep(1.0,0.65,vUv.x); float a = e * pow(vUv.y, 1.4) * smoothstep(1.2, 4.5, vD); gl_FragColor = vec4(uColor*a, 1.0); }',
  });
  const shaftGeo = (() => {
    const L = 4.3 / SUN_DIR.y, ox = -SUN_DIR.x * L, oy = -SUN_DIR.y * L, oz = -SUN_DIR.z * L;
    const pos = [], uv = [], idx = [];
    const quad = (ax, az, bx, bz) => {
      const b = pos.length / 3;
      pos.push(ax, 0, az, bx, 0, bz, bx + ox, oy, bz + oz, ax + ox, oy, az + oz);
      uv.push(0, 1, 1, 1, 1, 0, 0, 0);
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    };
    quad(-0.45, 0, 0.45, 0); quad(0, -1.1, 0, 1.1);
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    gg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    gg.setIndex(idx);
    return gg;
  })();
  const skylight = (x, y, z, w, d, shaft = true) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), skyMat);
    p.rotation.x = Math.PI / 2; p.position.set(x, y - 0.005, z); scene.add(p);
    if (shaft) { const s = new THREE.Mesh(shaftGeo, shaftMat); s.position.set(x, y - 0.01, z); s.renderOrder = 2; scene.add(s); }
  };

  // ----------------------------------------------------- room: floor, walls
  const roomLen = 71, roomMid = -25.5; // the aisle runs from the storeroom's far wall (z = 10) to past the far door
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, roomLen + 6), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, roomMid - 3); floor.receiveShadow = true; scene.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(6, roomLen), ceilMat);
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 4.1, roomMid); scene.add(ceil);
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(roomLen, 4.1), wallMat);
    w.position.set(s * 2.7, 2.05, roomMid); w.rotation.y = -s * Math.PI / 2; w.receiveShadow = true; scene.add(w);
  }
  for (let z = 5; z > -56; z -= 6) skylight(0, 4.1, z, 1.0, 2.4, z > -40);

  // ---------------------------------------------------------------- shelves
  const boardGeo = new THREE.BoxGeometry(UNIT_W - 0.06, 0.035, SHELF_D); // flat: the steel lip in front carries the edge highlight
  const uprightGeo = new RoundedBoxGeometry(0.045, SHELF_H, 0.045, 1, 0.012);
  const braceGeo = new THREE.BoxGeometry(0.012, Math.hypot(UNIT_W, SHELF_H), 0.008);
  const lipGeo = new THREE.BoxGeometry(UNIT_W - 0.08, 0.05, 0.012); // front lip, catches the light
  const d = new THREE.Object3D();
  const mUp = [], mBoard = [], mLip = [], mBrace = [];
  for (const side of [-1, 1]) {
    const xf = side * (SHELF_X + 0.02), xb = side * (SHELF_X + SHELF_D - 0.02), xm = side * (SHELF_X + SHELF_D / 2);
    for (let u = 0; u <= UNITS; u++) {
      const z = -u * UNIT_W + UNIT_W / 2;
      for (const x of [xf, xb]) { d.position.set(x, SHELF_H / 2, z); d.rotation.set(0, 0, 0); d.updateMatrix(); mUp.push(d.matrix.clone()); }
    }
    for (let u = 0; u < UNITS; u++) {
      const z = -u * UNIT_W;
      for (let b = 0; b < BOARDS.length; b++) {
        if (inBay(side, u) && b > 0 && b < BOARDS.length - 1) continue; // the bay keeps only floor and top boards
        d.position.set(xm, BOARDS[b], z); d.rotation.set(0, Math.PI / 2, 0); d.updateMatrix(); mBoard.push(d.matrix.clone());
        d.position.set(side * (SHELF_X - 0.004), BOARDS[b] - 0.01, z); d.updateMatrix(); mLip.push(d.matrix.clone());
      }
      const ang = Math.atan2(UNIT_W, SHELF_H);
      if (!inBay(side, u)) for (const sgn of [-1, 1]) {
        d.position.set(side * (SHELF_X + SHELF_D - 0.01), SHELF_H / 2, z);
        d.rotation.set(sgn * ang, 0, 0); d.updateMatrix(); mBrace.push(d.matrix.clone());
      }
    }
  }
  const instanced = (geo, mat, list) => {
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = true; im.receiveShadow = true; scene.add(im);
    return im;
  };
  instanced(uprightGeo, steel, mUp); instanced(boardGeo, boardMat, mBoard);
  instanced(lipGeo, steel, mLip); instanced(braceGeo, steel, mBrace);

  // -------------------------------------------------------- engraved plates
  // The one dark element in the room: slate plates with cream engraving. They are the product.
  const cols = 4, rows = 3, CW = 512, CH = 348;
  function plateFace(g, x, y, w, h, o) {
    g.save(); g.translate(x, y);
    g.beginPath(); g.rect(0, 0, w, h); g.clip();
    g.fillStyle = '#2b3034'; g.fillRect(0, 0, w, h);
    const ins = h * 0.055;
    g.strokeStyle = 'rgba(241,231,214,0.24)'; g.lineWidth = Math.max(1.5, h * 0.004);
    g.strokeRect(ins, ins, w - ins * 2, h - ins * 2);
    const mono = h * 0.064;
    g.font = `500 ${mono}px "IBM Plex Mono", monospace`;
    g.letterSpacing = `${mono * 0.12}px`;
    g.fillStyle = 'rgba(241,231,214,0.66)'; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.fillText(`${o.lang.toUpperCase()}  ·  ${CONTENT.label}`, ins * 2, ins * 2 + mono);
    const skuY = h - ins * 2.1; // SKU: the glossary term that must never be translated
    if (o.glossary) {
      const tw = g.measureText(CONTENT.sku).width;
      g.fillStyle = 'rgba(240,184,106,0.18)'; g.fillRect(ins * 2 - mono * 0.4, skuY - mono * 1.05, tw + mono * 0.8, mono * 1.5);
      g.strokeStyle = COLORS.plateAccent; g.lineWidth = 2; g.strokeRect(ins * 2 - mono * 0.4, skuY - mono * 1.05, tw + mono * 0.8, mono * 1.5);
      g.fillStyle = COLORS.plateAccent;
    } else g.fillStyle = 'rgba(241,231,214,0.5)';
    g.fillText(CONTENT.sku, ins * 2, skuY);
    if (o.status) {
      const ss = mono * 0.78;
      g.font = `500 ${ss}px "IBM Plex Mono", monospace`; g.letterSpacing = `${ss * 0.1}px`;
      g.textAlign = 'right'; g.fillStyle = o.statusColor || 'rgba(241,231,214,0.6)';
      g.fillText(o.status, w - ins * 2, skuY);
    }
    g.letterSpacing = '0px';
    g.restore();
  }
  function fitSerif(g, texts, maxW, size) {
    for (;;) {
      g.font = `400 ${size}px "Instrument Serif", Georgia, serif`;
      if (texts.every((t) => g.measureText(t).width <= maxW) || size < 10) return size;
      size *= 0.93;
    }
  }
  function drawTitle(g, x, y, text, size, color) {
    g.font = `400 ${size}px "Instrument Serif", Georgia, serif`;
    g.fillStyle = color; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillText(text, x, y);
  }
  function makeAtlas(glossary) {
    const c = document.createElement('canvas'); c.width = CW * cols; c.height = CH * rows;
    const g = c.getContext('2d');
    CONTENT.plates.forEach(([lang, title], i) => {
      const x = (i % cols) * CW, y = Math.floor(i / cols) * CH;
      plateFace(g, x, y, CW, CH, { lang, glossary });
      const size = fitSerif(g, [title], CW * 0.8, CH * 0.24);
      g.save(); g.translate(x, y); drawTitle(g, CW * 0.1, CH * 0.62, title, size, 'rgba(241,231,214,0.96)'); g.restore();
    });
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return t;
  }
  const atlasA = makeAtlas(false), atlasB = makeAtlas(true);
  const cell = (tex, i) => {
    const t = tex.clone(); // shares the image source: one upload per atlas
    t.repeat.set(1 / cols, 1 / rows);
    t.offset.set((i % cols) / cols, 1 - (Math.floor(i / cols) + 1) / rows);
    t.needsUpdate = true;
    return t;
  };
  const faceMats = CONTENT.plates.map((_, i) => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.2, metalness: 0, emissive: 0xffffff, emissiveIntensity: 0.3 });
    m.userData.a = cell(atlasA, i); m.userData.b = cell(atlasB, i);
    m.map = m.emissiveMap = m.userData.a;
    return m;
  });

  // place plates, grouped by language (one InstancedMesh per language)
  const perBoard = phone ? [-0.45, 0.45] : [-0.64, 0, 0.64];
  const slots = CONTENT.plates.map(() => []);
  let n = 0;
  for (const side of [-1, 1]) for (let u = 0; u < UNITS; u++) for (let b = 0; b < BOARDS.length; b++) {
    if (side === HERO.side && u === HERO.unit && b === HERO.board) continue;
    if (inBay(side, u)) continue;
    for (const off of perBoard) {
      n++;
      if (rand(n * 3.1) < 0.1) continue; // a few gaps, like a real archive
      const lang = Math.floor(rand(n) * CONTENT.plates.length);
      slots[lang].push({ side, z: -u * UNIT_W + off + (rand(n * 7.7) - 0.5) * 0.08, y: BOARDS[b], s: 0.9 + rand(n * 1.3) * 0.2, lean: LEAN + (rand(n * 5.3) - 0.5) * 0.1, tw: (rand(n * 9.1) - 0.5) * 0.08 });
    }
  }
  const plateGeo = new THREE.BoxGeometry(1, 1, 1);
  slots.forEach((list, li) => {
    const im = new THREE.InstancedMesh(plateGeo, [glassEdge, glassEdge, glassEdge, glassEdge, faceMats[li], glassBack], list.length);
    list.forEach((p, k) => {
      const h = PLATE.h * p.s, w = PLATE.w * p.s;
      d.rotation.set(-p.lean, -p.side * Math.PI / 2 + p.tw, 0, 'YXZ');
      d.position.set(p.side * (SHELF_X + 0.2) + p.side * Math.sin(p.lean) * h / 2, p.y + 0.0175 + Math.cos(p.lean) * h / 2, p.z);
      d.scale.set(w, h, PLATE.t);
      d.updateMatrix(); im.setMatrixAt(k, d.matrix);
    });
    d.scale.set(1, 1, 1); d.rotation.order = 'XYZ';
    im.castShadow = true; im.receiveShadow = true;
    scene.add(im);
  });

  // ------------------------------------------------------ the hero plate
  const heroCanvas = document.createElement('canvas'); heroCanvas.width = 1024; heroCanvas.height = Math.round(1024 * HERO_PLATE.h / HERO_PLATE.w);
  const hg = heroCanvas.getContext('2d');
  const heroTex = new THREE.CanvasTexture(heroCanvas);
  heroTex.colorSpace = THREE.SRGBColorSpace; heroTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const heroFace = new THREE.MeshStandardMaterial({ map: heroTex, emissiveMap: heroTex, emissive: 0xffffff, emissiveIntensity: 0.4, roughness: 0.38, metalness: 0 });
  const heroGroup = new THREE.Group();
  heroGroup.position.set(HERO.side * (SHELF_X + 0.2), BOARDS[HERO.board] + 0.0175, heroZ);
  heroGroup.rotation.set(-LEAN, -Math.PI / 2, 0, 'YXZ');
  scene.add(heroGroup);
  const heroPlate = new THREE.Mesh(new THREE.BoxGeometry(HERO_PLATE.w, HERO_PLATE.h, HERO_PLATE.t), [glassEdge, glassEdge, glassEdge, glassEdge, heroFace, glassBack]);
  heroPlate.position.y = HERO_PLATE.h / 2; heroPlate.castShadow = heroPlate.receiveShadow = true;
  heroGroup.add(heroPlate);
  const HP = { x: HERO.side * (SHELF_X + 0.2 + Math.sin(LEAN) * HERO_PLATE.h / 2), y: BOARDS[HERO.board] + 0.0175 + Math.cos(LEAN) * HERO_PLATE.h / 2, z: heroZ };

  // brass clamp + padlock (local to the plate: x across, y up, z towards the aisle)
  const lock = new THREE.Group();
  heroGroup.add(lock);
  const clampBar = new THREE.Mesh(new RoundedBoxGeometry(HERO_PLATE.w + 0.05, 0.034, 0.05, 2, 0.008), brass);
  lock.add(clampBar);
  const tabGeo = new RoundedBoxGeometry(0.04, 0.075, 0.01, 2, 0.003);
  for (const sx of [-1, 1]) { const t = new THREE.Mesh(tabGeo, brass); t.position.set(sx * (HERO_PLATE.w / 2 - 0.01), -0.04, 0.028); lock.add(t); }
  const eye = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.004, 8, 20), brass); eye.position.set(0.25, -0.02, 0.03); lock.add(eye);
  const padlock = new THREE.Group(); padlock.position.set(0.25, -0.115, 0.05); lock.add(padlock);
  const body = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.085, 0.032, 3, 0.01), brass); padlock.add(body);
  const keyhole = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.004, 14), new THREE.MeshStandardMaterial({ color: 0x1d1a17, roughness: 0.6 }));
  keyhole.rotation.x = Math.PI / 2; keyhole.position.set(0, -0.012, 0.017); padlock.add(keyhole);
  const shPivot = new THREE.Group(); shPivot.position.set(0.02, 0.0425, 0); padlock.add(shPivot); // shackle hinges on its right leg
  const shackle = new THREE.Group(); shackle.position.set(-0.02, 0, 0); shPivot.add(shackle);
  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.0055, 10, 24, Math.PI), brass); arc.position.y = 0.05; shackle.add(arc);
  const legGeo = new THREE.CylinderGeometry(0.0055, 0.0055, 0.05, 10);
  for (const sx of [-1, 1]) { const l = new THREE.Mesh(legGeo, brass); l.position.set(sx * 0.02, 0.025, 0); shackle.add(l); }
  lock.traverse((o) => { if (o.isMesh) o.castShadow = true; });

  // snapshot scan bar: a sheet of amber that sweeps the shelf (normal blending, so it reads on pale steel too)
  const scanMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uColor: { value: new THREE.Color('#e0902f') }, uStrength: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying vec2 vUv; uniform vec3 uColor; uniform float uStrength; void main(){ float x = (vUv.x-0.5)*2.0; float a = exp(-x*x*18.0)*0.35 + exp(-x*x*900.0); a *= smoothstep(0.0,0.15,vUv.y)*smoothstep(1.0,0.85,vUv.y); gl_FragColor = vec4(uColor, min(1.0, a*uStrength)); }',
  });
  const scan = new THREE.Mesh(new THREE.PlaneGeometry(0.5, SHELF_H), scanMat);
  scan.rotation.y = -Math.PI / 2; scan.position.set(SHELF_X - 0.06, SHELF_H / 2, heroZ); scan.visible = false; scene.add(scan);

  // -------------------------------------------------------- pendant lamps (off: it is daytime)
  const PENDANTS = [4, -6, -12, -21, -30, -39, -48];
  const shadeGeo = new THREE.CylinderGeometry(0.07, 0.3, 0.2, 24, 1, true);
  const shadeMat = new THREE.MeshStandardMaterial({ color: 0x8f9d90, metalness: 0.4, roughness: 0.45, side: THREE.DoubleSide });
  const bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.9, 0.75).multiplyScalar(1.1) });
  const bulbGeo = new THREE.SphereGeometry(0.055, 14, 10);
  const cordGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.7, 6);
  const coneGeo = new THREE.ConeGeometry(1.5, 3.2, 32, 1, true);
  const coneMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uColor: { value: new THREE.Color(1.0, 0.7, 0.4) } },
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 wp = modelMatrix*vec4(position,1.0); vN = normalize(mat3(modelMatrix)*normal); vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix*viewMatrix*wp; }',
    fragmentShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; uniform vec3 uColor; void main(){ float f = pow(abs(dot(vN, vV)), 2.5); float a = f * pow(vUv.y, 1.6) * 0.075; gl_FragColor = vec4(uColor*a, 1.0); }',
  });
  function pendant(x, z, y = 3.45, ceilY = 4.15) {
    const g = new THREE.Group(); g.position.set(x, y, z); scene.add(g);
    const len = ceilY - y;
    const cord = new THREE.Mesh(cordGeo, steel); cord.scale.y = len / 0.7; cord.position.y = len / 2; g.add(cord);
    g.add(new THREE.Mesh(shadeGeo, shadeMat));
    const bulb = new THREE.Mesh(bulbGeo, bulbMat); bulb.position.y = -0.06; g.add(bulb);
  }
  for (const z of PENDANTS) pendant(0, z);

  // ---------------------------------------------------------------- lights
  // Four in all: hemisphere (sky and floor bounce), ONE directional sun (the only shadow caster; it
  // follows the camera so its shadow map stays sharp), a soft key on the hero plate for the lock, and
  // one practical lamp that warms up over whichever sealed shutter you arrive at.
  scene.add(new THREE.HemisphereLight(0xfff6e8, 0xc4b395, 1.6));
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.5, far: 34 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  const plateKey = new THREE.SpotLight(0xffe4bd, 26, 0, 0.75, 0.8, 2);
  plateKey.position.set(0, 3.38, heroZ);
  plateKey.target.position.set(HP.x, HP.y - 0.2, HP.z);
  scene.add(plateKey, plateKey.target);
  const practical = new THREE.PointLight(0xffb066, 0, 0, 2);
  scene.add(practical);

  // ------------------------------------------------------- the far doorway: daylight beyond
  {
    const wall = new THREE.Group(); wall.position.z = DOOR_Z; scene.add(wall);
    const dw = 1.3, dh = 2.5;
    const sideW = (5.4 - dw) / 2;
    for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(sideW, 4.1, 0.25), wallMat); m.position.set(s * (dw / 2 + sideW / 2), 2.05, 0); wall.add(m); }
    const top = new THREE.Mesh(new THREE.BoxGeometry(dw, 4.1 - dh, 0.25), wallMat); top.position.set(0, dh + (4.1 - dh) / 2, 0); wall.add(top);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(6, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.98, 0.93).multiplyScalar(1.2), fog: false }));
    glow.position.set(0, 2, -3.2); wall.add(glow);
    const leaf = new THREE.Mesh(new RoundedBoxGeometry(dw - 0.04, dh - 0.04, 0.05, 2, 0.01), steel);
    leaf.geometry.translate((dw - 0.04) / 2, 0, 0);
    leaf.position.set(-dw / 2, dh / 2, -0.13); leaf.rotation.y = 1.05; wall.add(leaf);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(dw + 0.16, 0.06, 0.32), steel); lintel.position.set(0, dh + 0.03, 0); wall.add(lintel);
  }

  // ------------------------------------------------------ the instrument bay
  // Steel bezels on arms to the back uprights; a paper face under each DOM panel.
  const bezelGeo = new RoundedBoxGeometry(0.05, PANEL.h + 0.08, PANEL.w + 0.08, 2, 0.014);
  const faceGeo = new THREE.PlaneGeometry(PANEL.w, PANEL.h);
  const armGeo = new THREE.BoxGeometry(0.03, 0.035, 0.3);
  const panelMats = panelZ.map((z) => {
    const bez = new THREE.Mesh(bezelGeo, steel); bez.position.set(PX - 0.03, PY, z); bez.receiveShadow = true; scene.add(bez);
    const m = new THREE.MeshStandardMaterial({ color: 0xebe3d5, roughness: 0.85, metalness: 0, emissive: 0xebe3d5, emissiveIntensity: 0 });
    const face = new THREE.Mesh(faceGeo, m); face.rotation.y = Math.PI / 2; face.position.set(PX, PY, z); face.receiveShadow = true; scene.add(face);
    for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const a = new THREE.Mesh(armGeo, steel); a.position.set(PX - 0.07, PY + sy * (PANEL.h / 2 - 0.14), z + sz * (PANEL.w / 2 + 0.17)); scene.add(a);
    }
    return m;
  });
  // ------------------------------------------------------------- hero state
  const sig = { scan: 0, over: 0, drop: 0, settle: 0, shackle: 0, restore: 0, sku: 0 };
  let heroKey = '';
  const scramble = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzéèçàô#%&/*+=';
  function statusFor() {
    if (sig.restore >= 1) return ['LOCKED  ·  RESTORED', COLORS.plateAccent];
    if (sig.restore > 0) return ['RESTORING', COLORS.plateAccent];
    if (sig.drop >= 1) return ['LOCKED', COLORS.plateAccent];
    if (sig.over >= 1) return ['OVERWRITTEN', 'rgba(190,205,220,0.85)'];
    if (sig.over > 0) return ['AUTO-SYNC', 'rgba(190,205,220,0.85)'];
    return ['PROOFED', 'rgba(241,231,214,0.55)'];
  }
  function drawHero() {
    const q = (v) => Math.round(v * 240);
    const [status, statusColor] = statusFor();
    const glossary = sig.sku > 0.5;
    const key = `${q(sig.over)}|${q(sig.restore)}|${glossary}|${status}`;
    if (key === heroKey) return false;
    heroKey = key;
    const W = heroCanvas.width, H = heroCanvas.height, g = hg;
    plateFace(g, 0, 0, W, H, { lang: CONTENT.hero.lang, glossary, status, statusColor });
    const { right, wrong } = CONTENT.hero;
    const x0 = W * 0.09, y = H * 0.62;
    const size = fitSerif(g, [right, wrong], W * 0.8, H * 0.21);
    g.font = `400 ${size}px "Instrument Serif", Georgia, serif`;
    const span = Math.max(g.measureText(right).width, g.measureText(wrong).width) + 60;
    const restoring = sig.restore > 0;
    const s = restoring ? sig.restore : sig.over;
    const leftText = restoring ? right : wrong, rightText = restoring ? wrong : right;
    const RIGHT_C = 'rgba(241,231,214,0.96)', WRONG_C = 'rgba(178,196,214,0.9)';
    const leftC = restoring ? RIGHT_C : WRONG_C, rightC = restoring ? WRONG_C : RIGHT_C;
    const ww = g.measureText(wrong).width; // diff mark: a dashed rule under whatever part of the title is currently wrong
    const wrongFrom = restoring ? x0 - 30 + s * span : x0, wrongTo = restoring ? x0 + ww : Math.min(x0 + ww, x0 - 30 + s * span);
    if ((sig.over > 0) && (sig.restore < 1) && wrongTo > wrongFrom) {
      g.save(); g.strokeStyle = 'rgba(178,196,214,0.8)'; g.lineWidth = 3; g.setLineDash([10, 8]);
      g.beginPath(); g.moveTo(Math.max(x0, wrongFrom), y + size * 0.2); g.lineTo(wrongTo, y + size * 0.2); g.stroke(); g.restore();
    }
    if (s <= 0) drawTitle(g, x0, y, right, size, RIGHT_C);
    else if (s >= 1) drawTitle(g, x0, y, leftText, size, leftC);
    else {
      const bx = x0 - 30 + s * span, band = size * 0.9;
      const top = y - size, hgt = size * 1.35;
      g.save(); g.beginPath(); g.rect(0, top, bx - band / 2, hgt); g.clip(); drawTitle(g, x0, y, leftText, size, leftC); g.restore();
      g.save(); g.beginPath(); g.rect(bx + band / 2, top, W, hgt); g.clip(); drawTitle(g, x0, y, rightText, size, rightC); g.restore();
      g.save(); g.beginPath(); g.rect(bx - band / 2, top, band, hgt); g.clip(); // the etching head: scrambled glyphs under a hot line
      const tick = q(s);
      let str = '';
      for (let i = 0; i < 18; i++) str += scramble[Math.floor(rand(i * 13.7 + tick * 3.1) * scramble.length)];
      drawTitle(g, x0, y, str, size, restoring ? 'rgba(240,184,106,0.9)' : 'rgba(200,215,230,0.8)');
      g.restore();
      const lg = g.createLinearGradient(bx - 40, 0, bx + 40, 0);
      const hot = restoring ? '240,184,106' : '210,225,240';
      lg.addColorStop(0, `rgba(${hot},0)`); lg.addColorStop(0.5, `rgba(${hot},0.55)`); lg.addColorStop(1, `rgba(${hot},0)`);
      g.fillStyle = lg; g.fillRect(bx - 40, top - 10, 80, hgt + 20);
      g.fillStyle = `rgba(${hot},1)`; g.fillRect(bx - 1.5, top - 10, 3, hgt + 20);
    }
    heroTex.needsUpdate = true;
    return true;
  }
  drawHero();

  let skuSwapped = false;
  function applySig() {
    let changed = drawHero();
    const sOn = sig.scan > 0 && sig.scan < 1;
    scan.visible = sOn;
    if (sOn) scan.position.z = heroZ + 2.6 - sig.scan * 5.2;
    scanMat.uniforms.uStrength.value = 1.6 * (sOn ? Math.sin(Math.PI * sig.scan) : 0);
    // clamp falls (gravity), lands with a knock, shackle swings shut then seats
    lock.visible = sig.drop > 0.001;
    const knock = Math.sin(Math.PI * sig.settle);
    lock.position.set(0, HERO_PLATE.h + 0.017 + (1 - sig.drop) * 0.75 + knock * 0.012, 0);
    heroGroup.rotation.x = -LEAN - knock * 0.035;
    const a = Math.min(1, sig.shackle / 0.65), b = Math.max(0, (sig.shackle - 0.65) / 0.35);
    shPivot.rotation.y = (1 - a) * 1.5;
    shPivot.position.y = 0.0425 + (1 - b) * 0.022;
    heroFace.emissiveIntensity = 0.4 + 0.35 * Math.sin(Math.PI * sig.restore);
    const wantB = sig.sku > 0.5; // glossary: SKU lines light up on every plate
    if (wantB !== skuSwapped) {
      skuSwapped = wantB;
      for (const m of faceMats) { m.map = m.emissiveMap = wantB ? m.userData.b : m.userData.a; }
      changed = true;
    }
    return changed;
  }

  // ===========================================================================
  // THE STOREROOM: the room in front of the aisle, same materials, lit from high windows.
  // Far wall (z = 10) holds four bays; bay 01's doorway opens straight onto the aisle.
  // ===========================================================================
  const HUB = { z: 10, front: 10.15, end: 30, x0: -2.3, x1: 10.4, h: 4.6 };
  const HCX = (HUB.x0 + HUB.x1) / 2, HW = HUB.x1 - HUB.x0, HD = HUB.end - HUB.z, HZ = (HUB.z + HUB.end) / 2;
  const BAYS_X = [0, 2.7, 5.4, 8.1];
  const OPEN = { w: 1.9, h: 2.7 };
  const BOARD = { x: HUB.x1, z: 20, y: 1.75, w: 3, h: 1.7 };
  const DESK = { x: 6.0, z: 29.62 };
  const DOOR_X = 8.0;
  const hubHits = [];   // meshes the pointer can hit: the doorway, the shutters, and the sign (a blocker)
  const lamps = [];     // one wall lamp over each bay
  const shutters = [];  // curtain groups, index = bay (0 is the open doorway)

  const canvasTex = (w, h, draw) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return t;
  };
  const serif = (g, px, italic = false) => { g.font = `${italic ? 'italic ' : ''}400 ${px}px "Instrument Serif", Georgia, serif`; };
  const mono = (g, px, w = 500) => { g.font = `${w} ${px}px "IBM Plex Mono", monospace`; };
  const wrap = (g, text, maxW) => {
    const out = []; let line = '';
    for (const word of text.split(' ')) {
      const t = line ? line + ' ' + word : word;
      if (g.measureText(t).width > maxW && line) { out.push(line); line = word; } else line = t;
    }
    if (line) out.push(line);
    return out;
  };
  const speckle = (g, w, h, count, rgb, a0, a1) => {
    for (let i = 0; i < count; i++) {
      g.fillStyle = `rgba(${rgb},${a0 + rand(i * 1.7 + w) * (a1 - a0)})`;
      g.fillRect(rand(i * 3.3 + h) * w, rand(i * 7.1 + 2) * h, 1 + rand(i * 5.9) * 2, 1 + rand(i * 2.3) * 2);
    }
  };

  // roller shutter in warm grey: corrugated slats with a stencilled number painted across them
  const shutterTex = (num) => canvasTex(512, 728, (g, W, H) => {
    g.fillStyle = '#a8a198'; g.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 24) {
      g.fillStyle = 'rgba(255,250,240,0.22)'; g.fillRect(0, y, W, 3);
      g.fillStyle = 'rgba(60,52,44,0.2)'; g.fillRect(0, y + 17, W, 7);
    }
    mono(g, 250); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(29,26,23,0.72)'; g.fillText(num, W / 2, H * 0.37);
    g.fillStyle = '#a8a198'; // stencil bridges
    for (const bx of [W / 2 - 72, W / 2 + 72]) g.fillRect(bx - 5, H * 0.37 - 112, 10, 30);
    speckle(g, W, H, 1200, '70,62,54', 0.05, 0.18);
    g.fillStyle = 'rgba(60,52,44,0.3)'; g.fillRect(0, H - 26, W, 26);
  });
  // small brass plate: the category hint and its state, nothing more
  const brassTex = (bay) => canvasTex(512, 266, (g, W, H) => {
    g.fillStyle = '#c99a4e'; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(52,32,12,0.55)'; g.lineWidth = 4; g.strokeRect(16, 16, W - 32, H - 32);
    g.fillStyle = 'rgba(60,38,14,0.8)';
    for (const [x, y] of [[34, 34], [W - 34, 34], [34, H - 34], [W - 34, H - 34]]) { g.beginPath(); g.arc(x, y, 6, 0, Math.PI * 2); g.fill(); }
    let size = 74; serif(g, size);
    while (g.measureText(bay.hint).width > W * 0.8 && size > 30) { size -= 3; serif(g, size); }
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.fillStyle = '#2a1a0a'; g.fillText(bay.hint, W / 2, H * 0.53);
    mono(g, 25); g.letterSpacing = '5px';
    g.fillStyle = 'rgba(42,26,10,0.85)'; g.fillText(bay.state.toUpperCase(), W / 2, H * 0.79);
    g.letterSpacing = '0px';
  });
  // the enamel sign over bay 01's doorway; it changes to CLEARED once World 01 is done
  const lintelTex = (state) => canvasTex(1024, 128, (g, W, H) => {
    g.fillStyle = '#f3ede2'; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(29,26,23,0.8)'; g.lineWidth = 4; g.strokeRect(8, 8, W - 16, H - 16);
    mono(g, 44); g.letterSpacing = '6px'; g.textBaseline = 'middle'; g.textAlign = 'left';
    const a = CONTENT.lintel[0], wa = g.measureText(a).width, wb = g.measureText(state).width;
    const x0 = (W - wa - wb) / 2;
    g.fillStyle = COLORS.ink; g.fillText(a, x0, H / 2 + 3);
    g.fillStyle = COLORS.accent; g.fillText(state, x0 + wa, H / 2 + 3);
    g.letterSpacing = '0px';
  });
  const lintelTexes = [lintelTex(CONTENT.lintel[1]), lintelTex(CONTENT.lintel[2])];
  let lintelMat = null;

  const wallShadeGeo = new THREE.CylinderGeometry(0.045, 0.15, 0.13, 18, 1, true);
  const lampBulbGeo = new THREE.SphereGeometry(0.036, 10, 8);
  {
    const add = (mesh, x, y, z, cast = false) => { mesh.position.set(x, y, z); mesh.castShadow = cast; mesh.receiveShadow = true; scene.add(mesh); return mesh; };
    const box = (w, h, dd, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, dd), mat);

    // floor, ceiling, side walls and the entrance wall
    const ft = floorTex.clone(); ft.repeat.set(HW / 3, HD / 2.2); ft.needsUpdate = true;
    const hubFloor = new THREE.Mesh(new THREE.PlaneGeometry(HW, HD), new THREE.MeshStandardMaterial({ map: ft, roughness: 0.7, metalness: 0 }));
    hubFloor.rotation.x = -Math.PI / 2; add(hubFloor, HCX, 0, HZ);
    const hubCeil = new THREE.Mesh(new THREE.PlaneGeometry(HW, HD), ceilMat); hubCeil.rotation.x = Math.PI / 2; add(hubCeil, HCX, HUB.h, HZ);
    for (const [x, ry] of [[HUB.x0, Math.PI / 2], [HUB.x1, -Math.PI / 2]]) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(HD, HUB.h), wallMat); w.rotation.y = ry; add(w, x, HUB.h / 2, HZ);
    }
    const entrance = new THREE.Mesh(new THREE.PlaneGeometry(HW, HUB.h), wallMat); entrance.rotation.y = Math.PI; add(entrance, HCX, HUB.h / 2, HUB.end);
    // skylights in the roof, and a row of high windows along the left-hand wall
    for (const z of [14.2, 20, 25.8]) for (const x of [0.9, 7.2]) skylight(x, HUB.h, z, 1.2, 2.6, true);
    for (const z of [13.5, 17.5, 21.5, 25.5]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.8), skyMat); win.rotation.y = Math.PI / 2; win.position.set(HUB.x0 + 0.01, 3.75, z); scene.add(win);
      const sill = box(0.08, 0.05, 2.3, steel); add(sill, HUB.x0 + 0.04, 3.33, z);
    }

    // the far wall, built around four openings
    const T = 0.3;
    const edges = [HUB.x0, ...BAYS_X.flatMap((x) => [x - OPEN.w / 2, x + OPEN.w / 2]), HUB.x1];
    for (let k = 0; k < edges.length; k += 2) add(box(edges[k + 1] - edges[k], OPEN.h, T, wallMat), (edges[k] + edges[k + 1]) / 2, OPEN.h / 2, HUB.z);
    add(box(HW, HUB.h - OPEN.h, T, wallMat), HCX, (HUB.h + OPEN.h) / 2, HUB.z);
    // painted line along the bays
    const line = new THREE.Mesh(new THREE.PlaneGeometry(HW - 0.8, 0.05), new THREE.MeshStandardMaterial({ color: 0xb8651a, roughness: 0.9 }));
    line.rotation.x = -Math.PI / 2; add(line, HCX, 0.004, HUB.front + 1.45);

    const railGeo = new THREE.BoxGeometry(0.07, OPEN.h, 0.12);
    const barGeo = new THREE.BoxGeometry(OPEN.w - 0.06, 0.07, 0.06);

    BAYS_X.forEach((x, i) => {
      const bay = CONTENT.bays[i];
      if (i === 0) {
        // bay 01: an open doorway. Steel jambs, a lintel with its enamel sign, a threshold plate, an invisible hit plane.
        for (const s of [-1, 1]) add(box(0.09, OPEN.h, 0.36, steel), x + s * (OPEN.w / 2 + 0.02), OPEN.h / 2, HUB.z, true);
        add(box(OPEN.w + 0.22, 0.1, 0.36, steel), x, OPEN.h + 0.05, HUB.z, true);
        add(box(OPEN.w, 0.02, 0.4, steel), x, 0.01, HUB.z);
        const hit = new THREE.Mesh(new THREE.PlaneGeometry(OPEN.w, OPEN.h), new THREE.MeshBasicMaterial({ visible: false }));
        hit.position.set(x, OPEN.h / 2, HUB.front); hit.userData.bay = 0; scene.add(hit); hubHits.push(hit);
        lintelMat = new THREE.MeshStandardMaterial({ map: lintelTexes[0], emissiveMap: lintelTexes[0], emissive: 0xffffff, emissiveIntensity: 0.18, roughness: 0.4 });
        add(new THREE.Mesh(new THREE.BoxGeometry(OPEN.w + 0.2, 0.25, 0.02), [steel, steel, steel, steel, lintelMat, steel]), x, OPEN.h + 0.31, HUB.front + 0.012);
        shutters.push(null);
      } else {
        // bays 02-04: a roller shutter, down. The curtain group is what rattles.
        const curtain = new THREE.Group(); curtain.position.set(x, 0, HUB.z + 0.06); scene.add(curtain);
        const face = new THREE.Mesh(new THREE.PlaneGeometry(OPEN.w - 0.06, OPEN.h - 0.02),
          new THREE.MeshStandardMaterial({ map: shutterTex(bay.num), metalness: 0.3, roughness: 0.55 }));
        face.position.y = OPEN.h / 2 + 0.01; face.receiveShadow = true; face.userData.bay = i; curtain.add(face); hubHits.push(face);
        const bar = new THREE.Mesh(barGeo, steel); bar.position.set(0, 0.05, 0.03); bar.castShadow = true; curtain.add(bar);
        for (const s of [-1, 1]) add(new THREE.Mesh(railGeo, steel), x + s * (OPEN.w / 2 - 0.005), OPEN.h / 2, HUB.z + 0.12, true);
        add(box(OPEN.w + 0.3, 0.34, 0.42, steel), x, OPEN.h + 0.17, HUB.z + 0.12, true);
        shutters.push(curtain);
      }
      // the brass plate on the pier to the right of the bay
      const pt = brassTex(bay);
      const pm = new THREE.MeshStandardMaterial({ map: pt, emissiveMap: pt, emissive: 0xffffff, emissiveIntensity: 0.12, metalness: 0.5, roughness: 0.38 });
      add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.26, 0.012), [brass, brass, brass, brass, pm, brass]), x + OPEN.w / 2 + 0.4, 1.5, HUB.front + 0.006);
      // its lamp: shade, bulb, a faint cone and a floor pool, all baked; warming up is scroll-driven (sealed bays only)
      const ly = OPEN.h + 0.74, lz = HUB.front + 0.2;
      add(box(0.03, 0.03, 0.22, steel), x, ly + 0.08, HUB.front + 0.1);
      const shade = new THREE.Mesh(wallShadeGeo, shadeMat); shade.position.set(x, ly, lz); scene.add(shade);
      const bulbM = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const bulb = new THREE.Mesh(lampBulbGeo, bulbM); bulb.position.set(x, ly - 0.035, lz); scene.add(bulb);
      const coneM = coneMat.clone(); coneM.uniforms = { uColor: { value: new THREE.Color() } };
      const cone = new THREE.Mesh(coneGeo, coneM); cone.scale.set(0.42, 0.62, 0.42); cone.position.set(x, ly - 0.99, lz + 0.05); scene.add(cone);
      const poolM = poolMat.clone();
      const pool = new THREE.Mesh(poolGeo, poolM); pool.rotation.x = -Math.PI / 2; pool.scale.set(0.5, 0.42, 1);
      pool.position.set(x, 0.006, HUB.front + 0.75); scene.add(pool);
      lamps.push({ bulbM, coneM, poolM, v: 0, h: 0, pos: new THREE.Vector3(x, ly - 0.15, lz + 0.35) });
    });

    // the hanging sign: painted paper board
    const signTex = canvasTex(1024, 220, (g, W, H) => {
      g.fillStyle = '#f3ede2'; g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(29,26,23,0.55)'; g.lineWidth = 3; g.strokeRect(14, 14, W - 28, H - 28);
      const [a, b] = CONTENT.sign;
      serif(g, 128); const wa = g.measureText(a + ' ').width; serif(g, 128, true); const wb = g.measureText(b).width;
      const x0 = (W - wa - wb) / 2, y = H * 0.7;
      g.textBaseline = 'alphabetic'; g.textAlign = 'left';
      serif(g, 128); g.fillStyle = COLORS.ink; g.fillText(a, x0, y);
      serif(g, 128, true); g.fillStyle = COLORS.accent; g.fillText(b, x0 + wa, y);
    });
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: 0xffffff, emissiveIntensity: 0.12, roughness: 0.6 });
    const sign = new THREE.Group(); sign.position.set(HCX, 3.5, 15.6); scene.add(sign);
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.62, 0.05), [steel, steel, steel, steel, signMat, steel]);
    signBoard.castShadow = true; sign.add(signBoard); hubHits.push(signBoard);
    const signCord = HUB.h - 3.5 - 0.31;
    for (const s of [-1, 1]) { const c = new THREE.Mesh(cordGeo, steel); c.scale.y = signCord / 0.7; c.position.set(s * 1.2, 0.31 + signCord / 2, 0); sign.add(c); }

    // the notice board on the right-hand wall (How we work): cork, paper cards, brass pins
    const boardTex = canvasTex(1024, 580, (g, W, H) => {
      g.fillStyle = '#cdb48a'; g.fillRect(0, 0, W, H);
      speckle(g, W, H, 2600, '120,90,56', 0.12, 0.32);
      g.strokeStyle = 'rgba(29,26,23,0.35)'; g.lineWidth = 3; g.strokeRect(12, 12, W - 24, H - 24);
      mono(g, 22); g.letterSpacing = '4px'; g.fillStyle = 'rgba(29,26,23,0.78)'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      g.fillText('HOW WE WORK', 44, 62); g.letterSpacing = '0px';
      const cw = 288, chh = 360, gap = (W - 88 - cw * 3) / 2;
      CONTENT.board.forEach(([num, title], k) => {
        g.save(); g.translate(44 + k * (cw + gap) + cw / 2, 104 + chh / 2); g.rotate([-0.025, 0.018, -0.012][k]);
        g.fillStyle = 'rgba(60,40,20,0.18)'; g.fillRect(-cw / 2 + 5, -chh / 2 + 7, cw, chh);
        g.fillStyle = '#f6f1e8'; g.fillRect(-cw / 2, -chh / 2, cw, chh);
        mono(g, 26); g.fillStyle = '#9a5412'; g.fillText(num, -cw / 2 + 24, -chh / 2 + 62);
        serif(g, 46); g.fillStyle = COLORS.ink;
        wrap(g, title, cw - 48).forEach((l, j) => g.fillText(l, -cw / 2 + 24, -chh / 2 + 124 + j * 46));
        g.strokeStyle = 'rgba(29,26,23,0.2)'; g.lineWidth = 2;
        for (let r = 0; r < 3; r++) { g.beginPath(); g.moveTo(-cw / 2 + 24, chh / 2 - 92 + r * 26); g.lineTo(cw / 2 - 24 - (r === 2 ? 70 : 0), chh / 2 - 92 + r * 26); g.stroke(); }
        g.fillStyle = COLORS.brass; g.beginPath(); g.arc(0, -chh / 2 + 18, 9, 0, Math.PI * 2); g.fill();
        g.restore();
      });
    });
    const nb = new THREE.Mesh(new THREE.PlaneGeometry(BOARD.w, BOARD.h), new THREE.MeshStandardMaterial({ map: boardTex, emissiveMap: boardTex, emissive: 0xffffff, emissiveIntensity: 0.12, roughness: 0.85 }));
    nb.rotation.y = -Math.PI / 2; add(nb, BOARD.x - 0.07, BOARD.y, BOARD.z);
    add(box(0.05, BOARD.h + 0.12, BOARD.w + 0.12, boardMat), BOARD.x - 0.02, BOARD.y, BOARD.z);

    // the entrance door, and a small desk beside it (Contact)
    for (const s of [-1, 1]) add(box(0.08, 2.2, 0.12, steel), DOOR_X + s * 0.53, 1.1, HUB.end - 0.05);
    add(box(1.14, 0.08, 0.12, steel), DOOR_X, 2.24, HUB.end - 0.05);
    add(new THREE.Mesh(new RoundedBoxGeometry(0.98, 2.12, 0.05, 2, 0.01), steel), DOOR_X, 1.07, HUB.end - 0.03);
    add(box(0.7, 0.04, 0.05, brass), DOOR_X, 1.02, HUB.end - 0.08);
    add(box(1.3, 0.04, 0.6, boardMat), DESK.x, 0.76, DESK.z, true);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(box(0.04, 0.74, 0.04, steel), DESK.x + sx * 0.6, 0.37, DESK.z + sz * 0.26, true);
    add(box(1.2, 0.36, 0.02, steel), DESK.x, 0.54, DESK.z + 0.27);
    add(box(0.32, 0.05, 0.24, boardMat), DESK.x - 0.4, 0.805, DESK.z + 0.04, true);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.02, 16), steel), DESK.x + 0.46, 0.79, DESK.z + 0.06, true);
    const arm = add(new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.42, 6), steel), DESK.x + 0.44, 1.0, DESK.z + 0.06, true); arm.rotation.z = 0.12;
    const dshade = add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.09, 0.12, 16, 1, true), shadeMat), DESK.x + 0.36, 1.2, DESK.z + 0.02, true); dshade.rotation.z = 0.45;
    add(new THREE.Mesh(lampBulbGeo, bulbMat), DESK.x + 0.35, 1.16, DESK.z + 0.02);
    const cardTex = canvasTex(512, 300, (g, W, H) => {
      g.fillStyle = '#f6f1e8'; g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(29,26,23,0.45)'; g.lineWidth = 3; g.strokeRect(14, 14, W - 28, H - 28);
      g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      serif(g, 62); g.fillStyle = COLORS.ink; g.fillText(CONTENT.desk.name, 36, 112);
      mono(g, 25); g.fillStyle = 'rgba(29,26,23,0.86)'; g.fillText(CONTENT.desk.email, 36, 178);
      mono(g, 18); g.letterSpacing = '3px'; g.fillStyle = COLORS.inkMuted; g.fillText(CONTENT.desk.note.toUpperCase(), 36, 240); g.letterSpacing = '0px';
    });
    const card = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.235), new THREE.MeshStandardMaterial({ map: cardTex, emissiveMap: cardTex, emissive: 0xffffff, emissiveIntensity: 0.12, roughness: 0.8 }));
    card.rotation.set(-0.5, Math.PI, 0, 'YXZ'); add(card, DESK.x - 0.02, 0.86, DESK.z - 0.12);

    // a few crates along the left wall: it is a storeroom
    const crate = (w, h, dd, x, y, z, r) => { const m = add(box(w, h, dd, boardMat), x, y, z, true); m.rotation.y = r; };
    crate(0.8, 0.8, 0.8, HUB.x0 + 0.6, 0.4, 14.4, 0.08);
    crate(0.6, 0.55, 0.6, HUB.x0 + 0.62, 1.075, 14.45, -0.1);
    crate(1.2, 0.14, 1.0, HUB.x0 + 0.8, 0.07, 25.2, 0.04);
    crate(1.0, 0.6, 0.8, HUB.x0 + 0.8, 0.44, 25.2, -0.03);

    // three pendants down the middle of the room
    for (const z of [13.8, 19.6, 25.4]) pendant(HCX, z, 3.75, HUB.h);
  }

  // a sealed bay's lamp: v is scroll-driven (arriving at its stop), h is a hover on its row in the bay list
  const LAMP_BASE = new THREE.Color(1.0, 0.78, 0.5), CONE_BASE = new THREE.Color(1.0, 0.7, 0.4);
  const lampKey = lamps.map(() => -1);
  function applyLamp(i) {
    const L = lamps[i], v = Math.max(L.v, L.h * 0.45);
    if (Math.abs(v - lampKey[i]) < 0.002) return false;
    lampKey[i] = v;
    L.bulbM.color.copy(LAMP_BASE).multiplyScalar(0.6 + 4.4 * v);
    L.coneM.uniforms.uColor.value.copy(CONE_BASE).multiplyScalar(0.0 + 1.2 * v);
    L.poolM.opacity = 0.3 * v;
    return true;
  }
  lamps.forEach((_, i) => applyLamp(i));

  // ------------------------------------------------------------ camera shots
  // pos, look, fov. Phone gets its own framing (m, ml, mf) where the wide shots need it.
  const bayShot = (z) => ({ p: [0.12, PY + 0.02, z], l: [PX, PY, z], f: 40, m: [1.05, PY + 0.1, z], ml: [PX, PY + 0.12, z] });
  // sealed bays: the shutter sits right of centre, the plate is in the words column on the left
  const sealShot = (i) => ({ p: [BAYS_X[i] - 0.9, 1.58, 15.0], l: [BAYS_X[i] - 0.9, 1.42, HUB.z], f: 42, m: [BAYS_X[i], 1.72, 16.4], ml: [BAYS_X[i], 1.3, HUB.z], mf: 56 });
  const SHOTS = {
    // 1. the storeroom: at the entrance, facing the four bays
    hHero: { p: [HCX, 1.72, 28.6], l: [HCX + 0.2, 2.05, HUB.z], f: 50, m: [HCX, 1.85, 29.2], ml: [HCX, 2.0, HUB.z], mf: 74 },
    hDrift: { p: [HCX - 0.1, 1.68, 26.8], l: [HCX, 1.95, HUB.z], f: 50, m: [HCX, 1.8, 28.4], ml: [HCX, 1.85, HUB.z], mf: 76 },
    // 2. the threshold: walk to bay 01, then under its lintel
    thrA: { p: [2.1, 1.68, 21.4], l: [0.3, 1.85, HUB.z], f: 50, m: [1.6, 1.8, 23.4], ml: [0.1, 1.75, HUB.z], mf: 70 },
    thrB: { p: [0.15, 1.64, 13.6], l: [0, 1.95, 4], f: 50, m: [0.05, 1.7, 14.2], ml: [0, 1.85, 4], mf: 68 },
    // 3-5. World 01
    hero: { p: [-0.3, 1.65, 7.6], l: [0.35, 1.9, -30], f: 50 },
    heroDrift: { p: [-0.3, 1.62, 5.4], l: [0.35, 1.9, -30], f: 50 },
    bayFar: { p: [1.05, 1.72, -0.2], l: [PX, 1.5, -4.2], f: 46, m: [1.05, 1.72, -0.6], ml: [PX, 1.4, -5.2] },
    bay0: bayShot(panelZ[0]), bay1: bayShot(panelZ[1]), bay2: bayShot(panelZ[2]),
    tgFar: { p: [-0.75, 1.82, heroZ + 4.4], l: [HP.x, HP.y, heroZ], f: 44 },
    tgClose: { p: [0.42, HP.y + 0.04, heroZ + 0.28], l: [HP.x, HP.y - 0.01, heroZ], f: 36, m: [-0.05, HP.y + 0.05, heroZ + 0.3] },
    tgClose2: { p: [0.56, HP.y + 0.03, heroZ + 0.12], l: [HP.x, HP.y - 0.01, heroZ - 0.02], f: 35, m: [0.05, HP.y + 0.04, heroZ + 0.14] },
    // 6. level clear: turn round, walk back out through the doorway, turn left towards the shutters
    clrA: { p: [0.35, 1.66, heroZ + 2.2], l: [0.1, 1.75, HUB.z], f: 50 },
    clrB: { p: [0.05, 1.64, 6.6], l: [0.5, 1.75, 16], f: 52 },
    clrC: { p: [0.9, 1.66, 12.7], l: [3.7, 1.55, 11.3], f: 54 },
    // 7. sealed bays
    seal1: sealShot(1), seal2: sealShot(2), seal3: sealShot(3),
    // 8-9. the notice board, then the desk by the door
    how: { p: [6.1, 1.64, 20.7], l: [BOARD.x, 1.62, BOARD.z], f: 50, m: [4.9, 1.8, BOARD.z], ml: [BOARD.x, 1.55, BOARD.z], mf: 68 },
    how2: { p: [6.5, 1.62, 20.3], l: [BOARD.x, 1.66, BOARD.z], f: 50, m: [5.3, 1.78, BOARD.z], ml: [BOARD.x, 1.58, BOARD.z], mf: 68 },
    contact: { p: [4.9, 1.72, 25.0], l: [DESK.x + 0.2, 0.98, HUB.end], f: 48, m: [5.6, 1.9, 25.4], ml: [DESK.x, 0.92, HUB.end], mf: 66 },
    contact2: { p: [5.2, 1.62, 25.8], l: [DESK.x + 0.15, 0.95, HUB.end], f: 46, m: [5.75, 1.82, 26.0], ml: [DESK.x, 0.9, HUB.end], mf: 64 },
  };
  const shotVals = (s) => {
    const p = phone && s.m ? s.m : s.p, l = phone && s.ml ? s.ml : s.l;
    return { px: p[0], py: p[1], pz: p[2], tx: l[0], ty: l[1], tz: l[2], fov: phone ? (s.mf || Math.min(72, s.f * 1.32)) : s.f };
  };
  const cam = shotVals(SHOTS.hHero);
  const eff = { ...cam }; // what the camera showed last frame, before parallax

  // where each beat sits inside the stations stop (fractions of its scroll length)
  const BAY_KEYS = { holds: [[0.14, 0.34], [0.46, 0.64], [0.76, 1]] };
  const cardFor = (p) => (p < 0.4 ? 0 : p < 0.7 ? 1 : 2);

  // ------------------------------------------------------------- the stops
  const stops = [...document.querySelectorAll('main > .stop')];
  const S = { hero: 0, thr: 1, tg: 2, st: 3, lock: 4, clear: 5, seal: [6, 7, 8], how: 9, contact: 10 };
  const geo = { top: [], end: [], holdY: [], pipY: [], pipAt: [], max: 1, vh: innerHeight };
  const at = (i, f) => geo.top[i] + f * (geo.end[i] - geo.top[i]);

  // ------------------------------------------------------------- scrolling
  let lenis = null;
  if (!reduced) {
    lenis = new Lenis({ lerp: 0.085, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  const goTo = (y, dur) => {
    y = Math.max(0, Math.min(geo.max, y));
    const dist = Math.abs(y - scrollY) / innerHeight;
    if (lenis) lenis.scrollTo(y, { duration: dur || Math.min(3.4, 0.9 + dist * 0.12) }); else scrollTo(0, y);
  };
  const jump = (y) => { if (lenis) lenis.scrollTo(y, { immediate: true, force: true }); scrollTo(0, y); };

  // the resting scroll for any anchor on the page
  function yFor(id) {
    const el = document.getElementById(id);
    if (!el) return 0;
    const m = /^station-(\d)$/.exec(id);
    if (m) return geo.holdY[+m[1] - 1];
    let i = stops.indexOf(el);
    if (i < 0) { const s = el.closest('main > .stop'); i = s ? stops.indexOf(s) : -1; }
    if (i <= 0) return 0;
    if (i === S.st) return geo.holdY[0];
    if (i === S.lock) return at(i, 0.3);
    if (S.seal.includes(i)) return at(i, 0.15);
    return Math.min(geo.top[i], geo.max);
  }
  let suppressFocus = false;
  function focusQuiet(el) {
    if (!el) return;
    if (!el.matches('a, button')) el.setAttribute('tabindex', '-1');
    suppressFocus = true;
    el.focus({ preventScroll: true });
    suppressFocus = false;
  }
  nav.goToId = (id) => goTo(yFor(id));

  // every in-page link scrolls; nothing changes view
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    const href = a.getAttribute('href');
    if (href === '#main') return;
    const id = ALIASES[href.slice(1)] || href.slice(1);
    const el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    goTo(yFor(id));
    if (a.closest('.topbar') && e.detail === 0) return; // keyboard on the timeline: keep focus there, so Tab walks on to the next stop
    if (!a.closest('.topbar')) focusQuiet(el.closest('main > .stop').querySelector('h1, h2'));
  });
  // keyboard: tabbing to something in another stop brings the camera there
  document.addEventListener('focusin', (e) => {
    if (suppressFocus) return;
    const t = e.target;
    if (!t.closest) return;
    const panel = t.closest('.panel');
    if (panel) {
      const y = geo.holdY[+panel.dataset.panel];
      if (y !== undefined && Math.abs(scrollY - y) > innerHeight * 0.15) goTo(y, 1.2);
      return;
    }
    const stop = t.closest('main > .stop');
    if (!stop) return;
    const i = stops.indexOf(stop);
    if (i !== curStop) goTo(yFor(stop.id), 1.2);
  });

  let camTL = null, camST = null, sigST = null, reducedKeys = [], exits = [];
  const cards = [...document.querySelectorAll('.card')];
  const stationEls = [...document.querySelectorAll('[data-station]')];
  let activeCard = -1;
  const setCard = (i) => {
    if (i === activeCard) return;
    activeCard = i;
    cards.forEach((c, k) => c.classList.toggle('is-active', k === i));
    stationEls.forEach((el) => { el.textContent = `Station ${i + 1}/3`; });
  };

  // the signature move, scrubbed across the pinned lock stop (layout-free, built once)
  const sigTL = gsap.timeline({ paused: true, defaults: { ease: 'none' } });
  sigTL
    .fromTo(sig, { scan: 0 }, { scan: 1, duration: 0.2 }, 0.06)
    .fromTo(sig, { over: 0 }, { over: 1, duration: 0.12, ease: 'power1.inOut' }, 0.33)
    .fromTo(sig, { drop: 0 }, { drop: 1, duration: 0.06, ease: 'power3.in' }, 0.47)
    .fromTo(sig, { settle: 0 }, { settle: 1, duration: 0.03 }, 0.53)
    .fromTo(sig, { shackle: 0 }, { shackle: 1, duration: 0.045, ease: 'power2.inOut' }, 0.56)
    .fromTo(sig, { restore: 0 }, { restore: 1, duration: 0.1, ease: 'power1.inOut' }, 0.61)
    .fromTo(sig, { sku: 0 }, { sku: 1, duration: 0.06 }, 0.76)
    .set({}, {}, 1);
  sigTL.progress(0);

  function build() {
    [camTL, camST, sigST].forEach((x) => x && x.kill());
    camTL = camST = sigST = null;
    exits.forEach((t) => { t.scrollTrigger && t.scrollTrigger.kill(); t.kill(); }); exits = [];
    gsap.set(document.querySelectorAll('.stop__text, .facts'), { clearProps: 'opacity,visibility,transform' });
    if (!reduced) {
      // words leave as their stop ends, so they never sit over the next shot
      stops.slice(0, -1).forEach((stop) => {
        const text = stop.querySelectorAll('.stop__text, .facts');
        exits.push(gsap.fromTo(text, { autoAlpha: 1, y: 0 }, {
          autoAlpha: 0, y: -48, ease: 'power1.in',
          scrollTrigger: { trigger: stop, start: 'bottom bottom', end: 'bottom 62%', scrub: true },
        }));
      });
    }
    const vh = innerHeight;
    const max = Math.max(1, document.documentElement.scrollHeight - vh);
    const top = stops.map((s) => s.offsetTop), end = stops.map((s) => s.offsetTop + s.offsetHeight - vh);
    Object.assign(geo, { top, end, max, vh });
    const H = BAY_KEYS.holds;
    geo.holdY = H.map(([a, b]) => at(S.st, a + (b - a) * 0.4));
    // the 13 stops of the timeline: where each one rests, and where it begins
    geo.pipY = [0, top[S.thr], top[S.tg], ...geo.holdY, at(S.lock, 0.3), top[S.clear], ...S.seal.map((i) => at(i, 0.15)), top[S.how], Math.min(top[S.contact], max)];
    const begin = (i) => top[i] - vh * (phone ? 0.15 : 0.35); // phone stops overlap by half a screen
    geo.pipAt = [-Infinity, begin(S.thr), begin(S.tg), begin(S.st), at(S.st, 0.4), at(S.st, 0.7), begin(S.lock), begin(S.clear), ...S.seal.map(begin), begin(S.how), begin(S.contact)];

    const keys = [];
    const K = (px, shot) => { keys.push([px, shot]); return keys.length - 1; };
    const rk = []; // reduced motion: [scroll where a stop's static frame begins, key]
    const [b2, b3, b4] = S.seal;
    rk.push([0, K(0, SHOTS.hHero)]); K(end[0], SHOTS.hDrift);
    rk.push([top[1], K(top[1], SHOTS.thrA)]); K(end[1], SHOTS.thrB);
    rk.push([top[2], K(top[2], SHOTS.hero)]); K(end[2], SHOTS.heroDrift);
    K(top[3], SHOTS.bayFar);
    rk.push([top[3], K(at(3, H[0][0]), SHOTS.bay0)]); K(at(3, H[0][1]), SHOTS.bay0);
    rk.push([at(3, 0.4), K(at(3, H[1][0]), SHOTS.bay1)]); K(at(3, H[1][1]), SHOTS.bay1);
    rk.push([at(3, 0.7), K(at(3, H[2][0]), SHOTS.bay2)]); K(end[3], SHOTS.bay2);
    K(top[4], SHOTS.tgFar); rk.push([top[4], K(at(4, 0.26), SHOTS.tgClose)]); K(end[4], SHOTS.tgClose2);
    rk.push([top[5], K(top[5], SHOTS.clrA)]); K(at(5, 0.5), SHOTS.clrA); K(end[5], SHOTS.clrB);
    K(end[5] + 0.5 * (top[b2] - end[5]), SHOTS.clrC);
    rk.push([top[b2], K(top[b2], SHOTS.seal1)]); K(end[b2], SHOTS.seal1);
    rk.push([top[b3], K(top[b3], SHOTS.seal2)]); K(end[b3], SHOTS.seal2);
    rk.push([top[b4], K(top[b4], SHOTS.seal3)]); K(end[b4], SHOTS.seal3);
    rk.push([top[9], K(top[9], SHOTS.how)]); K(end[9], SHOTS.how2);
    rk.push([top[10], K(top[10], SHOTS.contact)]); K(max, SHOTS.contact2);
    const tk = keys.map(([px, s]) => [Math.min(1, Math.max(0, px / max)), s]);
    reducedKeys = rk.map(([px, k]) => [px, tk[k][0]]);

    camTL = gsap.timeline({ paused: true, defaults: { ease: 'sine.inOut' } });
    Object.assign(cam, shotVals(tk[0][1]));
    for (let i = 1; i < tk.length; i++) {
      const [t0, a] = tk[i - 1], [t1, b] = tk[i];
      if (t1 - t0 <= 0) continue;
      camTL.fromTo(cam, shotVals(a), { ...shotVals(b), duration: t1 - t0, immediateRender: false }, t0);
    }
    camTL.set({}, {}, 1); // timeline spans exactly 0..1 of the page

    if (reduced) {
      // static framing: the camera and the plate jump to each stop's resting state
      camST = ScrollTrigger.create({
        start: 0, end: 'max',
        onUpdate: () => {
          const y = scrollY + vh * 0.5;
          let t = 0; for (const [px, kt] of reducedKeys) if (y >= px) t = kt;
          camTL.progress(t);
        },
      });
      sigST = ScrollTrigger.create({
        trigger: stops[S.lock], start: 'top top', end: 'bottom bottom',
        onUpdate: (self) => sigTL.progress(self.progress < 0.5 ? 0.72 : 1),
      });
      camTL.progress(0);
    } else {
      camST = ScrollTrigger.create({ animation: camTL, start: 0, end: 'max', scrub: 0.9 });
      sigST = ScrollTrigger.create({ animation: sigTL, trigger: stops[S.lock], start: 'top top', end: 'bottom bottom', scrub: 0.6 });
    }
    ScrollTrigger.refresh();
    if (reduced) camST.vars.onUpdate();
  }
  // jump the scrubbed timelines to wherever the scroll is now
  function settle() {
    ScrollTrigger.update();
    for (const st of [camST, sigST]) {
      if (!st) continue;
      const tw = st.getTween && st.getTween();
      if (tw) tw.progress(1);
      if (st.animation) st.animation.progress(st.progress);
    }
    if (reduced && camST) camST.vars.onUpdate();
    if (reduced && sigST) sigST.vars.onUpdate(sigST);
  }

  // ------------------------------------------------------------- progress: timeline, HUD, ticks
  const fill = document.getElementById('timeline-fill');
  const pips = [...document.querySelectorAll('.timeline__pips a')];
  const groups = [...document.querySelectorAll('.timeline__marks a')];
  const GROUP_OF = [0, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 3, 4];
  const HUD = ['', 'Bay 01 · open', 'World 01 · Translation Guard', 'World 01 · Station 1/3', 'World 01 · Station 2/3', 'World 01 · Station 3/3',
    'World 01 · The lock', 'World 01 · cleared', 'Bay 02 · sealed', 'Bay 03 · sealed', 'Bay 04 · sealed', '', ''];
  const hud = document.getElementById('hud');
  const banner = document.getElementById('banner');
  let curPip = -1, curStop = 0, lastFill = '', lastBanner = '';
  function updateProgress() {
    const y = scrollY;
    // which stop holds the words now
    const ym = y + innerHeight * 0.5;
    let m = 0; stops.forEach((s, i) => { if (ym >= s.offsetTop) m = i; });
    curStop = m;
    // which of the 13 timeline stops we are at
    let p = 0; geo.pipAt.forEach((v, k) => { if (y >= v) p = k; });
    if (p !== curPip) {
      curPip = p;
      pips.forEach((a, k) => {
        a.classList.toggle('is-done', k < p);
        a.classList.toggle('is-current', k === p);
        if (k === p) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current');
      });
      groups.forEach((a, g) => a.classList.toggle('is-current', g === GROUP_OF[p]));
      hud.textContent = HUD[p]; hud.hidden = !HUD[p];
      root.classList.toggle('has-hud', !!HUD[p]);
      cards.forEach((c, i) => c.classList.toggle('is-cleared', p > 3 + i)); // a station is cleared once the camera leaves it
    }
    // the fill runs continuously between the stops' resting points
    const P = geo.pipY;
    let f = P.length - 1;
    for (let k = 0; k < P.length - 1; k++) if (y < P[k + 1]) { f = k + clamp01((y - P[k]) / Math.max(1, P[k + 1] - P[k])); break; }
    const fs = (f / (P.length - 1)).toFixed(4);
    if (fs !== lastFill) { fill.style.transform = `scaleX(${fs})`; lastFill = fs; }
    // the stations: which card is lit
    const st = clamp01((y - geo.top[S.st]) / Math.max(1, geo.end[S.st] - geo.top[S.st]));
    setCard(cardFor(st));
    // "Entering World 01" while the lintel passes overhead (not on the way back out, not for reduced motion)
    let bo = 0;
    if (!reduced && y < geo.top[S.st]) bo = 1 - smooth(0.6, 2.4, Math.abs(cam.pz - 10.2));
    const bs = bo.toFixed(3);
    if (bs !== lastBanner) { banner.style.opacity = bs; banner.classList.toggle('is-on', bo > 0.01); lastBanner = bs; }
  }

  // ------------------------------------------------------------- pointer
  const par = { x: 0, y: 0, tx: 0, ty: 0 };
  const finePointer = matchMedia('(pointer: fine)').matches;
  if (!reduced && finePointer) {
    addEventListener('pointermove', (e) => { par.tx = (e.clientX / innerWidth - 0.5) * 0.16; par.ty = (e.clientY / innerHeight - 0.5) * -0.08; }, { passive: true });
  }

  // ------------------------------------------------------------- panels
  const panels = [...document.querySelectorAll('.panel')];
  const pv = panels.map(() => ({ o: -1, m: '', live: null }));
  const v4 = new THREE.Vector4();
  const quad = new Float64Array(8);
  let panelW = 680;
  const projectTo = (cam3, x, y, z, cw, ch, out, k) => {
    v4.set(x, y, z, 1).applyMatrix4(cam3.matrixWorldInverse).applyMatrix4(cam3.projectionMatrix);
    if (v4.w < 0.05) return false;
    out[k] = (v4.x / v4.w + 1) / 2 * cw; out[k + 1] = (1 - v4.y / v4.w) / 2 * ch;
    return true;
  };
  // corners of panel i on screen, clockwise from top-left (camera looks along -x, so screen-right is -z)
  const panelQuad = (cam3, i, cw, ch) => {
    const z = panelZ[i], hw = PANEL.w / 2, hh = PANEL.h / 2;
    return projectTo(cam3, PX, PY + hh, z + hw, cw, ch, quad, 0) && projectTo(cam3, PX, PY + hh, z - hw, cw, ch, quad, 2) &&
           projectTo(cam3, PX, PY - hh, z - hw, cw, ch, quad, 4) && projectTo(cam3, PX, PY - hh, z + hw, cw, ch, quad, 6);
  };
  // the element (0,0)-(W,H) onto that quad: a projective map, written as matrix3d
  function quadToMatrix(W, Hh, q) {
    const [x0, y0, x1, y1, x2, y2, x3, y3] = q;
    const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
    const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
    const den = dx1 * dy2 - dx2 * dy1;
    if (Math.abs(den) < 1e-9) return null;
    const g = (dx3 * dy2 - dx2 * dy3) / den, h = (dx1 * dy3 - dx3 * dy1) / den;
    const a = (x1 - x0 + g * x1) / W, b = (x3 - x0 + h * x3) / Hh;
    const dd = (y1 - y0 + g * y1) / W, e = (y3 - y0 + h * y3) / Hh;
    const F = (v, p) => v.toFixed(p);
    return `matrix3d(${F(a, 6)},${F(dd, 6)},0,${F(g / W, 10)},${F(b, 6)},${F(e, 6)},0,${F(h / Hh, 10)},0,0,1,0,${F(x0, 3)},${F(y0, 3)},0,1)`;
  }
  // size each panel to its on-screen width at the hold, so text renders 1:1 when you stop to read it
  function sizePanels() {
    const c2 = camera.clone();
    const s = shotVals(SHOTS.bay0);
    c2.position.set(s.px, s.py, s.pz); c2.lookAt(s.tx, s.ty, s.tz); c2.fov = s.fov; c2.updateProjectionMatrix(); c2.updateMatrixWorld();
    if (panelQuad(c2, 0, canvas.clientWidth, canvas.clientHeight)) panelW = Math.round(Math.hypot(quad[2] - quad[0], quad[3] - quad[1]));
    panels.forEach((el) => { el.style.setProperty('--pw', `${panelW}px`); el.style.aspectRatio = `${PANEL.w} / ${PANEL.h}`; });
  }
  function powerAt() {
    const y = scrollY, vh = innerHeight, top = geo.top[S.st], end = geo.end[S.st];
    if (top === undefined) return 0;
    if (reduced) return (y + vh * 0.5 >= top && y + vh * 0.5 < geo.top[S.lock]) ? 1 : 0;
    return clamp01(Math.min((y - (top - 0.45 * vh)) / (0.55 * vh), 1 - (y - end) / (0.6 * vh)));
  }
  // which panel the camera is holding at: the others idle faintly, behind the words
  function focusAt(i) {
    const top = geo.top[S.st], L = geo.end[S.st] - top;
    if (top === undefined || L <= 0) return 1;
    const p = (scrollY - top) / L, H = BAY_KEYS.holds;
    if (reduced) return cardFor(clamp01(p)) === i ? 1 : 0;
    if (p < H[0][0]) return i === 0 ? 1 : 1 - clamp01(p / H[0][0]);
    const [a, b] = H[i];
    const dist = p < a ? a - p : p > b ? p - b : 0;
    return 1 - smooth(0, 0.1, dist);
  }
  let colCache = 0;
  const textCol = () => colCache || (colCache = (document.querySelector('.stop--stations .stop__text').getBoundingClientRect().right || 560));
  addEventListener('resize', () => { colCache = 0; });
  function updatePanels(power) {
    camera.updateMatrixWorld();
    const cw = canvas.clientWidth, ch = canvas.clientHeight;
    const Hh = panelW * PANEL.h / PANEL.w;
    panels.forEach((el, i) => {
      const st = pv[i];
      const foc = focusAt(i);
      let o = clamp01(power * 1.5 - i * 0.25) * (0.08 + 0.92 * foc);
      panelMats[i].emissiveIntensity = o * 0.3;
      let m = '';
      if (o > 0.002) {
        const dx = camera.position.x - PX, dy = camera.position.y - PY, dz = camera.position.z - panelZ[i];
        const dist = Math.hypot(dx, dy, dz);
        o *= smooth(0.12, 0.42, dx / dist) * Math.exp(-Math.pow(scene.fog.density * dist, 2));
        if (o > 0.002 && panelQuad(camera, i, cw, ch)) {
          const xs = [quad[0], quad[2], quad[4], quad[6]], ys = [quad[1], quad[3], quad[5], quad[7]];
          const onScreen = Math.max(...xs) > 0 && Math.min(...xs) < cw && Math.max(...ys) > 0 && Math.min(...ys) < ch;
          if (onScreen) m = quadToMatrix(panelW, Hh, quad) || '';
          // desktop: a panel passing behind the words column fades, so it never sits under the text
          if (!phone) { const colR = textCol(); o *= smooth(colR * 0.55, colR, (xs[0] + xs[1] + xs[2] + xs[3]) / 4); }
        }
        if (!m) o = 0;
      }
      if (m && m !== st.m) { el.style.transform = m; st.m = m; }
      const oo = o.toFixed(3);
      if (oo !== st.o) { el.style.opacity = oo; st.o = oo; }
      const live = o > 0.6;
      if (live !== st.live) { el.classList.toggle('is-live', live); st.live = live; }
    });
  }

  // ------------------------------------------------------------- sealed bays (scroll-driven)
  // Arriving at a sealed stop, its shutter gives a small rattle and its lamp warms up. Both are pure
  // functions of scroll, so they replay backwards; the practical light moves to the brightest lamp.
  const rattleKey = [0, '', '', ''];
  let lintelCleared = false;
  function updateSealed() {
    let changed = false;
    const y = scrollY, vh = geo.vh, top = geo.top, end = geo.end;
    if (top[S.how] === undefined) return false;
    let best = -1, bestV = 0;
    S.seal.forEach((s, k) => {
      const b = k + 1, L = lamps[b];
      const v = reduced
        ? (y + vh * 0.5 >= top[s] && y + vh * 0.5 < top[s + 1] ? 1 : 0)
        : smooth(top[s] - 0.45 * vh, top[s] + 0.1 * vh, y) * (1 - smooth(end[s] + 0.25 * vh, end[s] + 0.75 * vh, y));
      L.v = v;
      if (applyLamp(b)) changed = true;
      if (v > bestV) { bestV = v; best = b; }
      // the rattle: a damped bounce of the curtain, keyed to the camera arriving
      let dy = 0, dx = 0;
      if (!reduced) {
        const t = (y - (top[s] - 0.25 * vh)) / (0.7 * vh);
        if (t > 0 && t < 1) {
          const env = Math.pow(1 - t, 2);
          dy = (0.045 * Math.abs(Math.sin(t * Math.PI * 5))) * env;
          dx = 0.006 * Math.sin(t * Math.PI * 9) * env;
        }
      }
      const key = `${dy.toFixed(4)}|${dx.toFixed(4)}`;
      if (key !== rattleKey[b]) { rattleKey[b] = key; shutters[b].position.set(BAYS_X[b] + dx, dy, HUB.z + 0.06); changed = true; }
    });
    const inten = best > 0 ? 7 * bestV : 0;
    if (best > 0 && !practical.position.equals(lamps[best].pos)) { practical.position.copy(lamps[best].pos); changed = true; }
    if (Math.abs(practical.intensity - inten) > 0.01) { practical.intensity = inten; changed = true; }
    // bay 01's lintel sign reads CLEARED once you have reached Level clear
    const cleared = y >= top[S.clear] - 0.5 * vh;
    if (cleared !== lintelCleared) {
      lintelCleared = cleared;
      lintelMat.map = lintelMat.emissiveMap = lintelTexes[cleared ? 1 : 0];
      lintelMat.needsUpdate = true; changed = true;
    }
    return changed;
  }
  // hovering a row in the bay list warms that bay's lamp a little
  document.querySelectorAll('.bayrow').forEach((row) => {
    const i = +row.dataset.bay;
    const on = (h) => () => { gsap.to(lamps[i], { h, duration: 0.35, overwrite: 'auto', onUpdate: () => { applyLamp(i); force = true; } }); };
    row.addEventListener('pointerenter', on(1)); row.addEventListener('pointerleave', on(0));
    row.addEventListener('focus', on(1)); row.addEventListener('blur', on(0));
  });

  // the bays in the 3D wall: click or tap one and the scroll takes you to its stop
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const BAY_IDS = ['translation-guard', 'bay-02', 'bay-03', 'bay-04'];
  function pick(e) {
    if (eff.pz < HUB.z + 0.4) return -1; // only from inside the storeroom
    ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(hubHits, false)[0];
    return hit && hit.object.userData.bay !== undefined ? hit.object.userData.bay : -1;
  }
  const UI = 'a, button, input, .stop__text, .topbar, .facts, .panel, .footer';
  document.addEventListener('click', (e) => {
    if (e.target.closest && e.target.closest(UI)) return;
    const b = pick(e);
    if (b >= 0) goTo(yFor(BAY_IDS[b]));
  });
  if (finePointer) {
    let hot = false, queued = null;
    addEventListener('pointermove', (e) => {
      if (queued) { queued = e; return; }
      queued = e;
      requestAnimationFrame(() => {
        const ev = queued; queued = null;
        const h = !(ev.target.closest && ev.target.closest(UI)) && pick(ev) >= 0;
        if (h !== hot) { hot = h; root.classList.toggle('is-hot', h); }
      });
    }, { passive: true });
  }

  // ------------------------------------------------------------- framing
  function frame() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    if (w <= 760) camera.setViewOffset(w, h, 0, h * 0.2, w, h);  // subject in the top half, words below
    else camera.setViewOffset(w, h, -w * 0.15, 0, w, h);           // subject right, words left
    camera.updateProjectionMatrix();
    sizePanels();
  }
  frame();

  // ------------------------------------------------- adaptive quality guard
  // Average the frame time over the first two seconds of drawing; if it is over 20 ms,
  // drop the pixel ratio to 1 and turn the sun's shadow off.
  const qg = { done: forceHigh, start: 0, last: 0, sum: 0, frames: 0 };
  function degrade() {
    renderer.setPixelRatio(1);
    renderer.shadowMap.enabled = false;
    sun.castShadow = false;
    scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); });
    frame();
    root.dataset.quality = 'low';
  }
  function guard(now) {
    if (qg.done) return false;
    if (!qg.start) { qg.start = now; qg.last = now; return true; }
    qg.sum += now - qg.last; qg.frames++; qg.last = now;
    if (now - qg.start >= 2000) {
      qg.done = true;
      const avg = qg.sum / Math.max(1, qg.frames);
      root.dataset.frameMs = avg.toFixed(1);
      if (avg > 20) degrade(); else root.dataset.quality = 'high';
    }
    return true; // keep drawing every frame while measuring
  }

  // the sun follows what the camera looks at, so one tight shadow map covers every stop
  const sunFocus = { x: NaN, z: NaN };
  const fwd = new THREE.Vector3();
  function followSun() {
    camera.getWorldDirection(fwd);
    const fx = Math.round((camera.position.x + fwd.x * 3.5) * 2) / 2, fz = Math.round((camera.position.z + fwd.z * 3.5) * 2) / 2;
    if (fx === sunFocus.x && fz === sunFocus.z) return;
    sunFocus.x = fx; sunFocus.z = fz;
    sun.target.position.set(fx, 0, fz); sun.target.updateMatrixWorld();
    sun.position.set(fx + SUN_DIR.x * 16, SUN_DIR.y * 16, fz + SUN_DIR.z * 16);
  }

  // ------------------------------------------------------------- loop
  const look = new THREE.Vector3();
  const last = { px: NaN, py: 0, pz: 0, tx: 0, ty: 0, tz: 0, fov: 0, power: -1, sk: -1 };
  const CAM_KEYS = ['px', 'py', 'pz', 'tx', 'ty', 'tz', 'fov'];
  let force = true;
  function tick() {
    const now = performance.now();
    const measuring = guard(now);
    const power = powerAt();
    const still = geo.top[S.st] !== undefined && scrollY > geo.top[S.st] - innerHeight * 0.3 && scrollY < geo.end[S.st] + innerHeight * 0.2;
    const k = still ? 0 : 1; // the camera holds steady at the stations, so the keys stay put under the pointer
    par.x += (par.tx * k - par.x) * 0.06; par.y += (par.ty * k - par.y) * 0.06;
    let dirty = force || measuring || applySig();
    if (updateSealed()) dirty = true;
    updateProgress();
    let moved = false;
    for (const key of CAM_KEYS) eff[key] = cam[key];
    const px = eff.px + par.x, py = eff.py + par.y;
    if (px !== last.px || py !== last.py || eff.pz !== last.pz || eff.tx !== last.tx || eff.ty !== last.ty || eff.tz !== last.tz || eff.fov !== last.fov) {
      camera.position.set(px, py, eff.pz);
      look.set(eff.tx, eff.ty, eff.tz); camera.lookAt(look);
      if (eff.fov !== last.fov) { camera.fov = eff.fov; camera.updateProjectionMatrix(); }
      last.px = px; last.py = py; last.pz = eff.pz; last.tx = eff.tx; last.ty = eff.ty; last.tz = eff.tz; last.fov = eff.fov;
      followSun();
      dirty = moved = true;
    }
    const sk = power > 0 ? Math.round(scrollY) : -1;
    if (moved || force || power !== last.power || sk !== last.sk) { updatePanels(power); last.power = power; last.sk = sk; dirty = true; }
    if (dirty) { renderer.render(scene, camera); force = false; }
  }

  // first frame: straight to wherever the link pointed
  build();
  {
    const id = location.hash ? hashTarget() : null;
    if (id) jump(yFor(id));
    settle();
  }
  applySig();
  gsap.ticker.add(tick);
  tick(); // first frame compiles shaders

  // scene budget, for checking: triangles and lights
  {
    let tris = 0, lights = 0;
    scene.traverse((o) => {
      if (o.isLight) lights++;
      if (o.isMesh && o.visible !== false) { const g = o.geometry; tris += ((g.index ? g.index.count : g.attributes.position.count) / 3) * (o.isInstancedMesh ? o.count : 1); }
    });
    root.dataset.tris = String(Math.round(tris)); root.dataset.lights = String(lights);
  }

  let rz;
  addEventListener('resize', () => {
    clearTimeout(rz);
    rz = setTimeout(() => {
      frame(); build(); settle();
      pv.forEach((s) => { s.m = ''; }); force = true; last.power = -1;
    }, 150);
  });

  // short arrival: the daylight comes up (skipped for reduced motion)
  if (!reduced) {
    const intro = { e: 0.55 };
    gsap.to(intro, { e: 1, duration: 1.2, ease: 'power2.out', onUpdate: () => { renderer.toneMappingExposure = intro.e; force = true; } });
  }
}
