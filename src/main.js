// Storeroom Labs, variant D "archive".
// A night archive aisle of steel shelves and smoked-glass plates, walked by scroll (from variant A),
// with the mechanism figures of variant B mounted in it as instrument panels.
//  02 What we build: the camera stops at a shelf bay on the left where three panels hang. Each panel
//     is real DOM (an SVG figure or a table) mapped onto its mesh face with a matrix3d homography built
//     from the face's projected corners, so it sits in the world, stays crisp and its keys really work.
//  03 Translation Guard: the signature move. The French plate is re-etched with a wrong translation,
//     a brass clamp and padlock drop onto it, and the etch sweeps back to the proofed text.
// Everything in the world is a pure function of scroll, so it plays backwards on scroll-up.

import './style.css';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

const root = document.documentElement;
root.classList.add('js');
const showPlain = () => root.classList.add('is-plain');
const tooSlow = setTimeout(showPlain, 8000);
const reducedMQ = matchMedia('(prefers-reduced-motion: reduce)');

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
};

const COLORS = { ink: '#f1e7d6', accent: '#f0b86a', bg: 0x0a0908 };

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
// THE WORLD
// ===========================================================================
async function start(THREE, RoundedBoxGeometry, Lenis) {
  gsap.registerPlugin(ScrollTrigger);

  const reduced = reducedMQ.matches;
  const phone = matchMedia('(max-width: 760px)').matches;
  const forceHigh = /[?&]quality=high\b/.test(location.search); // skips the adaptive guard, for side-by-side checks
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

  // Canvas text needs the real fonts before we engrave anything.
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load('400 80px "Instrument Serif"'),
        document.fonts.load('400 30px "IBM Plex Mono"'),
      ]),
      new Promise((r) => setTimeout(r, 2500)),
    ]);
  } catch (_) { /* fallback fonts are fine */ }

  // ---------------------------------------------------------------- renderer
  const canvas = document.getElementById('world');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COLORS.bg);
  scene.fog = new THREE.FogExp2(COLORS.bg, phone ? 0.05 : 0.042);

  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 120);

  // ------------------------------------------------- environment (own panels)
  // The aisle is lit mostly by this: warm ceiling panels reflected into every material.
  {
    const env = new THREE.Scene();
    env.add(new THREE.Mesh(new THREE.BoxGeometry(12, 8, 80), new THREE.MeshBasicMaterial({ color: 0x0b0907, side: THREE.BackSide })));
    const warm = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.72, 0.42).multiplyScalar(2.2) });
    const cool = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 0.42, 0.5).multiplyScalar(0.7) });
    for (let z = 30; z > -40; z -= 9) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), warm);
      p.position.set(0, 3.9, z); p.rotation.x = Math.PI / 2; env.add(p);
    }
    const door = new THREE.Mesh(new THREE.PlaneGeometry(2, 3), warm); door.position.set(0, 1.5, -39); env.add(door);
    const side = new THREE.Mesh(new THREE.PlaneGeometry(30, 1.2), cool); side.position.set(-5.9, 3, 0); side.rotation.y = Math.PI / 2; env.add(side);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(env, 0.03).texture;
    scene.environmentIntensity = 0.62;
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

  // --------------------------------------------------------------- materials
  const steel = new THREE.MeshStandardMaterial({ color: 0x2a2824, metalness: 0.6, roughness: 0.42 });
  const boardMat = new THREE.MeshStandardMaterial({ color: 0x3b3229, metalness: 0.15, roughness: 0.62 });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x141210, roughness: 0.95 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xc8954c, metalness: 1, roughness: 0.3 });
  const glassEdge = new THREE.MeshStandardMaterial({ color: 0x7f9a8c, emissive: 0x16211b, roughness: 0.08, metalness: 0 });
  const glassBack = new THREE.MeshStandardMaterial({ color: 0x0f0e0c, roughness: 0.08, metalness: 0 });

  // concrete floor from noise
  const floorTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const g = c.getContext('2d');
    g.fillStyle = '#4a4540'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9000; i++) {
      const v = 50 + Math.random() * 40 | 0;
      g.fillStyle = `rgba(${v},${v - 3},${v - 6},${0.15 + Math.random() * 0.3})`;
      g.fillRect(Math.random() * 512, Math.random() * 512, 1 + Math.random() * 3, 1 + Math.random() * 3);
    }
    g.strokeStyle = 'rgba(20,18,16,0.5)'; g.lineWidth = 2; g.strokeRect(0, 0, 512, 512); // slab joints
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 34);
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return t;
  })();
  const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughnessMap: floorTex, roughness: 0.9, metalness: 0 });

  // baked glow: a radial falloff texture stands in for the light pool of each unlit pendant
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
  const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.34 });

  // ----------------------------------------------------- room: floor, walls
  const roomLen = 70, roomMid = -26;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, roomLen + 6), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, roomMid - 3); floor.receiveShadow = true; scene.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(6, roomLen), wallMat);
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 4.1, roomMid); scene.add(ceil);
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(roomLen, 4.1), wallMat);
    w.position.set(s * 2.7, 2.05, roomMid); w.rotation.y = -s * Math.PI / 2; scene.add(w);
  }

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
  const cols = 4, rows = 3, CW = 512, CH = 348;
  function plateFace(g, x, y, w, h, o) {
    g.save(); g.translate(x, y);
    g.beginPath(); g.rect(0, 0, w, h); g.clip();
    const bg = g.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#221f1a'); bg.addColorStop(1, '#12110e');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    const ins = h * 0.055;
    g.strokeStyle = 'rgba(241,231,214,0.2)'; g.lineWidth = Math.max(1.5, h * 0.004);
    g.strokeRect(ins, ins, w - ins * 2, h - ins * 2);
    const mono = h * 0.064;
    g.font = `500 ${mono}px "IBM Plex Mono", monospace`;
    g.letterSpacing = `${mono * 0.12}px`;
    g.fillStyle = 'rgba(241,231,214,0.62)'; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.fillText(`${o.lang.toUpperCase()}  ·  ${CONTENT.label}`, ins * 2, ins * 2 + mono);
    const skuY = h - ins * 2.1; // SKU: the glossary term that must never be translated
    if (o.glossary) {
      const tw = g.measureText(CONTENT.sku).width;
      g.fillStyle = 'rgba(240,184,106,0.16)'; g.fillRect(ins * 2 - mono * 0.4, skuY - mono * 1.05, tw + mono * 0.8, mono * 1.5);
      g.strokeStyle = COLORS.accent; g.lineWidth = 2; g.strokeRect(ins * 2 - mono * 0.4, skuY - mono * 1.05, tw + mono * 0.8, mono * 1.5);
      g.fillStyle = COLORS.accent;
    } else g.fillStyle = 'rgba(241,231,214,0.45)';
    g.fillText(CONTENT.sku, ins * 2, skuY);
    if (o.status) {
      const ss = mono * 0.78;
      g.font = `500 ${ss}px "IBM Plex Mono", monospace`; g.letterSpacing = `${ss * 0.1}px`;
      g.textAlign = 'right'; g.fillStyle = o.statusColor || 'rgba(241,231,214,0.55)';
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
      g.save(); g.translate(x, y); drawTitle(g, CW * 0.1, CH * 0.62, title, size, 'rgba(241,231,214,0.95)'); g.restore();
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
    const m = new THREE.MeshStandardMaterial({ roughness: 0.1, metalness: 0, emissive: 0xffffff, emissiveIntensity: 0.34 });
    m.userData.a = cell(atlasA, i); m.userData.b = cell(atlasB, i);
    m.map = m.emissiveMap = m.userData.a;
    return m;
  });

  // place plates, grouped by language (one InstancedMesh per language)
  const perBoard = phone ? [-0.45, 0.45] : [-0.64, 0, 0.64];
  const rand = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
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
  const heroFace = new THREE.MeshStandardMaterial({ map: heroTex, emissiveMap: heroTex, emissive: 0xffffff, emissiveIntensity: 0.4, roughness: 0.08, metalness: 0 });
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
  const keyhole = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.004, 14), new THREE.MeshStandardMaterial({ color: 0x080706, roughness: 0.6 }));
  keyhole.rotation.x = Math.PI / 2; keyhole.position.set(0, -0.012, 0.017); padlock.add(keyhole);
  const shPivot = new THREE.Group(); shPivot.position.set(0.02, 0.0425, 0); padlock.add(shPivot); // shackle hinges on its right leg
  const shackle = new THREE.Group(); shackle.position.set(-0.02, 0, 0); shPivot.add(shackle);
  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.0055, 10, 24, Math.PI), brass); arc.position.y = 0.05; shackle.add(arc);
  const legGeo = new THREE.CylinderGeometry(0.0055, 0.0055, 0.05, 10);
  for (const sx of [-1, 1]) { const l = new THREE.Mesh(legGeo, brass); l.position.set(sx * 0.02, 0.025, 0); shackle.add(l); }
  lock.traverse((o) => { if (o.isMesh) o.castShadow = true; });

  // snapshot scan bar: a sheet of light that sweeps the shelf (additive, no light of its own)
  const scanMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color(COLORS.accent) }, uStrength: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying vec2 vUv; uniform vec3 uColor; uniform float uStrength; void main(){ float x = (vUv.x-0.5)*2.0; float a = exp(-x*x*18.0)*0.5 + exp(-x*x*900.0); a *= smoothstep(0.0,0.15,vUv.y)*smoothstep(1.0,0.85,vUv.y); gl_FragColor = vec4(uColor*a*uStrength, 1.0); }',
  });
  const scan = new THREE.Mesh(new THREE.PlaneGeometry(0.5, SHELF_H), scanMat);
  scan.rotation.y = -Math.PI / 2; scan.position.set(SHELF_X - 0.06, SHELF_H / 2, heroZ); scan.visible = false; scene.add(scan);

  // -------------------------------------------------------- pendant lamps
  // Lights: one shadow-casting spot (the hero plate), one soft spot on the bay, one at the door,
  // one hemisphere. Every other lamp is emissive: bulb, additive cone and a baked floor pool.
  const PENDANTS = [4, -6, -12, -21, -30, -39, -48];
  const shadeGeo = new THREE.CylinderGeometry(0.07, 0.3, 0.2, 24, 1, true);
  const shadeMat = new THREE.MeshStandardMaterial({ color: 0x23201b, metalness: 0.8, roughness: 0.35, side: THREE.DoubleSide, emissive: 0x2a1a0c, emissiveIntensity: 0.6 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.78, 0.5).multiplyScalar(6) });
  const bulbGeo = new THREE.SphereGeometry(0.055, 14, 10);
  const cordGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.7, 6);
  const coneGeo = new THREE.ConeGeometry(1.5, 3.2, 32, 1, true);
  const poolGeo = new THREE.PlaneGeometry(3.6, 3.6);
  const coneMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uColor: { value: new THREE.Color(1.0, 0.7, 0.4) } },
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 wp = modelMatrix*vec4(position,1.0); vN = normalize(mat3(modelMatrix)*normal); vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix*viewMatrix*wp; }',
    fragmentShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; uniform vec3 uColor; void main(){ float f = pow(abs(dot(vN, vV)), 2.5); float a = f * pow(vUv.y, 1.6) * 0.075; gl_FragColor = vec4(uColor*a, 1.0); }',
  });
  for (const z of PENDANTS) {
    const g = new THREE.Group(); g.position.set(0, 3.45, z); scene.add(g);
    const cord = new THREE.Mesh(cordGeo, steel); cord.position.y = 0.35; g.add(cord);
    g.add(new THREE.Mesh(shadeGeo, shadeMat));
    const bulb = new THREE.Mesh(bulbGeo, bulbMat); bulb.position.y = -0.06; g.add(bulb);
    const cone = new THREE.Mesh(coneGeo, coneMat); cone.position.y = -1.7; g.add(cone);
    const pool = new THREE.Mesh(poolGeo, poolMat); pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.006, z); scene.add(pool);
  }
  // 1. the key light: shadow-casting spot on the hero plate
  const spot = new THREE.SpotLight(0xffc98a, 95, 0, 0.85, 0.75, 2);
  spot.position.set(0, 3.38, heroZ);
  spot.target.position.set(HP.x, HP.y - 0.2, HP.z);
  spot.castShadow = true;
  spot.shadow.mapSize.set(phone ? 512 : 1024, phone ? 512 : 1024);
  spot.shadow.bias = -0.0004; spot.shadow.normalBias = 0.02;
  spot.shadow.camera.near = 0.5; spot.shadow.camera.far = 8;
  scene.add(spot, spot.target);
  // 2. soft wash on the instrument bay, no shadow
  const bayLight = new THREE.SpotLight(0xffc48a, 34, 0, 1.05, 0.9, 2);
  bayLight.position.set(0.2, 3.38, panelZ[1]);
  bayLight.target.position.set(PX, 1.2, panelZ[1]);
  scene.add(bayLight, bayLight.target);
  // 3. cold night spill, so shadows are not black
  scene.add(new THREE.HemisphereLight(0x3a4250, 0x0a0806, 0.5));

  // ------------------------------------------------------- the far doorway
  {
    const wall = new THREE.Group(); wall.position.z = DOOR_Z; scene.add(wall);
    const dw = 1.3, dh = 2.5;
    const sideW = (5.4 - dw) / 2;
    for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(sideW, 4.1, 0.25), wallMat); m.position.set(s * (dw / 2 + sideW / 2), 2.05, 0); wall.add(m); }
    const top = new THREE.Mesh(new THREE.BoxGeometry(dw, 4.1 - dh, 0.25), wallMat); top.position.set(0, dh + (4.1 - dh) / 2, 0); wall.add(top);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(6, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.62, 0.3).multiplyScalar(0.95), fog: false }));
    glow.position.set(0, 2, -3.2); wall.add(glow);
    const leaf = new THREE.Mesh(new RoundedBoxGeometry(dw - 0.04, dh - 0.04, 0.05, 2, 0.01), steel);
    leaf.geometry.translate((dw - 0.04) / 2, 0, 0);
    leaf.position.set(-dw / 2, dh / 2, -0.13); leaf.rotation.y = 1.05; wall.add(leaf);
    // 4. the doorway spill
    const doorLight = new THREE.PointLight(0xffb066, 26, 0, 2); doorLight.position.set(0, 1.9, DOOR_Z + 0.7); scene.add(doorLight);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(dw + 0.16, 0.06, 0.32), steel); lintel.position.set(0, dh + 0.03, 0); wall.add(lintel);
    const dpool = new THREE.Mesh(poolGeo, poolMat); dpool.rotation.x = -Math.PI / 2; dpool.position.set(0, 0.006, DOOR_Z + 1.6); dpool.scale.set(0.8, 1.2, 1); scene.add(dpool);
  }

  // ------------------------------------------------------ the instrument bay
  // Steel bezels on arms to the back uprights; a dark glass face under each DOM panel whose
  // baked warm gradient comes up when the panel powers on.
  const panelGlow = (() => {
    const c = document.createElement('canvas'); c.width = 4; c.height = 256;
    const g = c.getContext('2d');
    const lg = g.createLinearGradient(0, 0, 0, 256);
    lg.addColorStop(0, '#5a3f22'); lg.addColorStop(0.3, '#1e160e'); lg.addColorStop(1, '#0c0a08');
    g.fillStyle = lg; g.fillRect(0, 0, 4, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const bezelGeo = new RoundedBoxGeometry(0.05, PANEL.h + 0.08, PANEL.w + 0.08, 2, 0.014);
  const faceGeo = new THREE.PlaneGeometry(PANEL.w, PANEL.h);
  const armGeo = new THREE.BoxGeometry(0.03, 0.035, 0.3);
  const panelMats = panelZ.map((z) => {
    const bez = new THREE.Mesh(bezelGeo, steel); bez.position.set(PX - 0.03, PY, z); bez.receiveShadow = true; scene.add(bez);
    const m = new THREE.MeshStandardMaterial({ color: 0x0b0a08, roughness: 0.12, metalness: 0, emissive: 0xffffff, emissiveMap: panelGlow, emissiveIntensity: 0 });
    const face = new THREE.Mesh(faceGeo, m); face.rotation.y = Math.PI / 2; face.position.set(PX, PY, z); scene.add(face);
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
    if (sig.restore >= 1) return ['LOCKED  ·  RESTORED', COLORS.accent];
    if (sig.restore > 0) return ['RESTORING', COLORS.accent];
    if (sig.drop >= 1) return ['LOCKED', COLORS.accent];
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

  // ------------------------------------------------------------ camera shots
  // pos, look, fov. Phone gets its own framing (m, ml) for the close shots.
  const bayShot = (z) => ({ p: [0.12, PY + 0.02, z], l: [PX, PY, z], f: 40, m: [1.05, PY + 0.1, z], ml: [PX, PY + 0.12, z] });
  const SHOTS = {
    hero: { p: [-0.3, 1.65, 7.6], l: [0.35, 1.9, -30], f: 50 },
    heroDrift: { p: [-0.3, 1.62, 5.4], l: [0.35, 1.9, -30], f: 50 },
    bayFar: { p: [1.05, 1.72, -0.2], l: [PX, 1.5, -4.2], f: 46, m: [1.05, 1.72, -0.6], ml: [PX, 1.4, -5.2] },
    bay0: bayShot(panelZ[0]), bay1: bayShot(panelZ[1]), bay2: bayShot(panelZ[2]),
    tgFar: { p: [-0.75, 1.82, heroZ + 4.4], l: [HP.x, HP.y, heroZ], f: 44 },
    tgClose: { p: [0.42, HP.y + 0.04, heroZ + 0.28], l: [HP.x, HP.y - 0.01, heroZ], f: 36, m: [-0.05, HP.y + 0.05, heroZ + 0.3] },
    tgClose2: { p: [0.56, HP.y + 0.03, heroZ + 0.12], l: [HP.x, HP.y - 0.01, heroZ - 0.02], f: 35, m: [0.05, HP.y + 0.04, heroZ + 0.14] },
    how: { p: [0.35, 0.7, -23], l: [-0.3, 2.9, -48], f: 56 },
    how2: { p: [0.3, 0.78, -27.5], l: [-0.3, 2.9, -50], f: 56 },
    door: { p: [0, 1.65, DOOR_Z + 14], l: [0, 1.5, DOOR_Z], f: 48 },
    door2: { p: [0, 1.6, DOOR_Z + 8.5], l: [0, 1.4, DOOR_Z], f: 44 },
  };
  const shotVals = (s) => {
    const p = phone && s.m ? s.m : s.p, l = phone && s.ml ? s.ml : s.l;
    return { px: p[0], py: p[1], pz: p[2], tx: l[0], ty: l[1], tz: l[2], fov: phone ? Math.min(72, s.f * 1.32) : s.f };
  };
  const cam = shotVals(SHOTS.hero);

  // where each beat sits inside its stop (fractions of the stop's scroll length)
  const BAY_KEYS = { arrive: 0.14, holds: [[0.14, 0.34], [0.46, 0.64], [0.76, 1]] };
  const cardFor = (p) => (p < 0.4 ? 0 : p < 0.7 ? 1 : 2);

  // ------------------------------------------------------------- scrolling
  let lenis = null;
  if (!reduced) {
    lenis = new Lenis({ lerp: 0.085, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  const goTo = (y, dur = 1.6) => { if (lenis) lenis.scrollTo(y, { duration: dur }); else scrollTo(0, y); };

  const stops = [...document.querySelectorAll('.stop')];
  const geo = { top: [], end: [], holdY: [] };
  document.querySelectorAll('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
    const el = document.querySelector(a.getAttribute('href'));
    if (!el) return;
    e.preventDefault();
    let y = el.getBoundingClientRect().top + scrollY;
    if (el.id === 'build') y = geo.holdY[0];
    if (el.id === 'translation-guard') y += (el.offsetHeight - innerHeight) * 0.3;
    goTo(y);
    const f = el.querySelector('h1, h2'); if (f) { f.setAttribute('tabindex', '-1'); f.focus({ preventScroll: true }); }
  }));

  let camTL = null, camST = null, sigTL = null, sigST = null, cardST = null, reducedKeys = [], exits = [];
  const cards = [...document.querySelectorAll('.card')];
  let activeCard = -1;
  const setCard = (i) => { if (i === activeCard) return; activeCard = i; cards.forEach((c, k) => c.classList.toggle('is-active', k === i)); };

  function build() {
    [camTL, camST, sigTL, sigST, cardST].forEach((x) => x && x.kill());
    exits.forEach((t) => { t.scrollTrigger && t.scrollTrigger.kill(); t.kill(); }); exits = [];
    if (!reduced) {
      // words leave as their stop ends, so they never sit on the bright part of the next shot
      stops.slice(0, -1).forEach((stop) => {
        const text = stop.querySelectorAll('.stop__text, .facts');
        gsap.set(text, { clearProps: 'opacity,visibility,transform' });
        exits.push(gsap.fromTo(text, { autoAlpha: 1, y: 0 }, {
          autoAlpha: 0, y: -48, ease: 'power1.in',
          scrollTrigger: { trigger: stop, start: 'bottom bottom', end: 'bottom 62%', scrub: true },
        }));
      });
    }
    const vh = innerHeight;
    const max = Math.max(1, document.documentElement.scrollHeight - vh);
    const top = stops.map((s) => s.offsetTop), end = stops.map((s) => s.offsetTop + s.offsetHeight - vh);
    geo.top = top; geo.end = end;
    const L1 = end[1] - top[1], L2 = end[2] - top[2];
    const at1 = (f) => top[1] + f * L1;
    const H = BAY_KEYS.holds;
    geo.holdY = H.map(([a, b]) => at1(a + (b - a) * 0.4));
    const keys = [
      [0, SHOTS.hero], [end[0], SHOTS.heroDrift],
      [top[1], SHOTS.bayFar],
      [at1(H[0][0]), SHOTS.bay0], [at1(H[0][1]), SHOTS.bay0],
      [at1(H[1][0]), SHOTS.bay1], [at1(H[1][1]), SHOTS.bay1],
      [at1(H[2][0]), SHOTS.bay2], [end[1], SHOTS.bay2],
      [top[2], SHOTS.tgFar], [top[2] + 0.26 * L2, SHOTS.tgClose], [end[2], SHOTS.tgClose2],
      [top[3], SHOTS.how], [end[3], SHOTS.how2],
      [top[4], SHOTS.door], [max, SHOTS.door2],
    ].map(([px, s]) => [Math.min(1, Math.max(0, px / max)), s]);
    reducedKeys = [[0, 0], [top[1], 3], [at1(0.4), 5], [at1(0.7), 7], [top[2], 10], [top[3], 12], [top[4], 14]].map(([px, k]) => [px, keys[k][0]]);

    camTL = gsap.timeline({ paused: true, defaults: { ease: 'sine.inOut' } });
    Object.assign(cam, shotVals(SHOTS.hero));
    for (let i = 1; i < keys.length; i++) {
      const [t0, a] = keys[i - 1], [t1, b] = keys[i];
      if (t1 - t0 <= 0) continue;
      camTL.fromTo(cam, shotVals(a), { ...shotVals(b), duration: t1 - t0, immediateRender: false }, t0);
    }
    camTL.set({}, {}, 1); // timeline spans exactly 0..1 of the page

    // signature: scrubbed across the pinned Translation Guard stop
    sigTL = gsap.timeline({ paused: true, defaults: { ease: 'none' } });
    sigTL
      .fromTo(sig, { scan: 0 }, { scan: 1, duration: 0.2 }, 0.06)
      .fromTo(sig, { over: 0 }, { over: 1, duration: 0.12, ease: 'power1.inOut' }, 0.33)
      .fromTo(sig, { drop: 0 }, { drop: 1, duration: 0.06, ease: 'power3.in' }, 0.47)
      .fromTo(sig, { settle: 0 }, { settle: 1, duration: 0.03 }, 0.53)
      .fromTo(sig, { shackle: 0 }, { shackle: 1, duration: 0.045, ease: 'power2.inOut' }, 0.56)
      .fromTo(sig, { restore: 0 }, { restore: 1, duration: 0.1, ease: 'power1.inOut' }, 0.61)
      .fromTo(sig, { sku: 0 }, { sku: 1, duration: 0.06 }, 0.76)
      .set({}, {}, 1);

    cardST = ScrollTrigger.create({
      trigger: stops[1], start: 'top top', end: 'bottom bottom',
      onUpdate: (self) => setCard(cardFor(self.progress)),
    });
    if (reduced) {
      // no flights: the camera and the plate jump to each stop's resting state
      camST = ScrollTrigger.create({
        start: 0, end: 'max',
        onUpdate: () => {
          const y = scrollY + vh * 0.5;
          let t = 0; for (const [px, kt] of reducedKeys) if (y >= px) t = kt;
          camTL.progress(t);
        },
      });
      sigST = ScrollTrigger.create({
        trigger: stops[2], start: 'top top', end: 'bottom bottom',
        onUpdate: (self) => sigTL.progress(self.progress < 0.5 ? 0.72 : 1),
      });
      camTL.progress(0); sigTL.progress(0);
    } else {
      camST = ScrollTrigger.create({ animation: camTL, start: 0, end: 'max', scrub: 0.9 });
      sigST = ScrollTrigger.create({ animation: sigTL, trigger: stops[2], start: 'top top', end: 'bottom bottom', scrub: 0.6 });
    }
    ScrollTrigger.refresh();
    if (reduced) camST.vars.onUpdate();
    if (cardST) setCard(cardFor(cardST.progress));
  }

  // nav progress + current mark
  const fill = document.getElementById('timeline-fill');
  const marks = [...document.querySelectorAll('.timeline__marks a')];
  let curMark = -1;
  ScrollTrigger.create({
    start: 0, end: 'max',
    onUpdate: (self) => {
      fill.style.transform = `scaleX(${self.progress.toFixed(4)})`;
      const y = scrollY + innerHeight * 0.5;
      let m = 0; stops.forEach((s, i) => { if (y >= s.offsetTop) m = i; });
      if (m !== curMark) { curMark = m; marks.forEach((a, i) => a.classList.toggle('is-current', i === m)); }
    },
  });

  // ------------------------------------------------------------- pointer
  const par = { x: 0, y: 0, tx: 0, ty: 0 };
  if (!reduced && matchMedia('(pointer: fine)').matches) {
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
    const y = scrollY, vh = innerHeight, top = geo.top[1], end = geo.end[1];
    if (top === undefined) return 0;
    if (reduced) return (y + vh * 0.5 >= top && y + vh * 0.5 < geo.top[2]) ? 1 : 0;
    return clamp01(Math.min((y - (top - 0.45 * vh)) / (0.55 * vh), 1 - (y - end) / (0.6 * vh)));
  }
  // which panel the camera is holding at: the others idle at a low glow, behind the words
  function focusAt(i) {
    const top = geo.top[1], L = geo.end[1] - top;
    if (top === undefined || L <= 0) return 1;
    const p = (scrollY - top) / L, H = BAY_KEYS.holds;
    if (reduced) return cardFor(clamp01(p)) === i ? 1 : 0;
    if (p < H[0][0]) return i === 0 ? 1 : 1 - clamp01(p / H[0][0]);
    const [a, b] = H[i];
    const dist = p < a ? a - p : p > b ? p - b : 0;
    return 1 - smooth(0, 0.1, dist);
  }
  function updatePanels(power) {
    camera.updateMatrixWorld();
    const cw = canvas.clientWidth, ch = canvas.clientHeight;
    const Hh = panelW * PANEL.h / PANEL.w;
    panels.forEach((el, i) => {
      const st = pv[i];
      const foc = focusAt(i);
      let o = clamp01(power * 1.5 - i * 0.25) * (0.08 + 0.92 * foc);
      panelMats[i].emissiveIntensity = o * 1.1;
      let m = '';
      if (o > 0.002) {
        const dx = camera.position.x - PX, dy = camera.position.y - PY, dz = camera.position.z - panelZ[i];
        const dist = Math.hypot(dx, dy, dz);
        o *= smooth(0.12, 0.42, dx / dist) * Math.exp(-Math.pow(scene.fog.density * dist, 2));
        if (o > 0.002 && panelQuad(camera, i, cw, ch)) {
          const xs = [quad[0], quad[2], quad[4], quad[6]], ys = [quad[1], quad[3], quad[5], quad[7]];
          const onScreen = Math.max(...xs) > 0 && Math.min(...xs) < cw && Math.max(...ys) > 0 && Math.min(...ys) < ch;
          if (onScreen) m = quadToMatrix(panelW, Hh, quad) || '';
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
  // keyboard: focusing a key in a panel you are not looking at brings the camera to it
  panels.forEach((el, i) => el.addEventListener('focusin', () => {
    const y = geo.holdY[i];
    if (y !== undefined && Math.abs(scrollY - y) > innerHeight * 0.15) goTo(y, 1.2);
  }));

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
  // drop the pixel ratio to 1 and turn shadows off.
  const qg = { done: forceHigh, start: 0, last: 0, sum: 0, frames: 0 };
  function degrade() {
    renderer.setPixelRatio(1);
    renderer.shadowMap.enabled = false;
    spot.castShadow = false;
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

  // ------------------------------------------------------------- loop
  const look = new THREE.Vector3();
  const last = { px: NaN, py: 0, pz: 0, tx: 0, ty: 0, tz: 0, fov: 0, power: -1, sk: -1 };
  let force = true;
  function tick() {
    const now = performance.now();
    const measuring = guard(now);
    const power = powerAt();
    const still = geo.top[1] !== undefined && scrollY > geo.top[1] - innerHeight * 0.3 && scrollY < geo.end[1] + innerHeight * 0.2;
    const k = still ? 0 : 1; // the camera holds steady at the bay, so the keys stay put under the pointer
    par.x += (par.tx * k - par.x) * 0.06; par.y += (par.ty * k - par.y) * 0.06;
    let dirty = force || measuring || applySig();
    let moved = false;
    const px = cam.px + par.x, py = cam.py + par.y;
    if (px !== last.px || py !== last.py || cam.pz !== last.pz || cam.tx !== last.tx || cam.ty !== last.ty || cam.tz !== last.tz || cam.fov !== last.fov) {
      camera.position.set(px, py, cam.pz);
      look.set(cam.tx, cam.ty, cam.tz); camera.lookAt(look);
      if (cam.fov !== last.fov) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }
      last.px = px; last.py = py; last.pz = cam.pz; last.tx = cam.tx; last.ty = cam.ty; last.tz = cam.tz; last.fov = cam.fov;
      dirty = moved = true;
    }
    const sk = power > 0 ? Math.round(scrollY) : -1;
    if (moved || force || power !== last.power || sk !== last.sk) { updatePanels(power); last.power = power; last.sk = sk; dirty = true; }
    if (dirty) { renderer.render(scene, camera); force = false; }
  }

  build();
  applySig();
  gsap.ticker.add(tick);
  tick(); // first frame compiles shaders

  // scene budget, for checking: triangles and lights
  {
    let tris = 0, lights = 0;
    scene.traverse((o) => {
      if (o.isLight) lights++;
      if (o.isMesh) { const g = o.geometry; tris += ((g.index ? g.index.count : g.attributes.position.count) / 3) * (o.isInstancedMesh ? o.count : 1); }
    });
    root.dataset.tris = String(Math.round(tris)); root.dataset.lights = String(lights);
  }

  let rz;
  addEventListener('resize', () => {
    clearTimeout(rz);
    rz = setTimeout(() => { frame(); build(); pv.forEach((s) => { s.m = ''; }); force = true; last.power = -1; }, 150);
  });

  // short arrival: the room lights come up (skipped for reduced motion)
  if (!reduced) {
    const intro = { e: 0.15 };
    gsap.to(intro, { e: 1.2, duration: 1.4, ease: 'power2.out', onUpdate: () => { renderer.toneMappingExposure = intro.e; force = true; } });
  }
}
