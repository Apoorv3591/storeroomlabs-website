/**
 * Procedural point-cloud targets. Every shape returns a Float32Array of
 * `count * 3` positions centred on the origin, roughly within radius 1.7.
 *
 * Shapes, in scroll order:
 *   0  crate      — a slatted storage crate (box lattice)
 *   1  shelf      — a shelf grid with a few boxes resting on it
 *   2  sphere     — a globe with latitude bands (all languages)
 *   3  glyphs     — a scattered field of glyph-like strokes
 *   4  ring       — a thin seal / ring with a dense core (the sign-off)
 */

export const SHAPE_COUNT = 5;

/** Deterministic PRNG so the cloud looks identical on every load. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Rng = () => number;

function jitter(rng: Rng, amt: number): number {
  return (rng() - 0.5) * 2 * amt;
}

/* ---------- 0. crate ---------- */
export function crate(count: number, rng: Rng): Float32Array {
  const out = new Float32Array(count * 3);
  const half = 1.25;
  const slats = 5; // lines per face per direction
  for (let i = 0; i < count; i++) {
    const face = Math.floor(rng() * 6);
    const axis = face % 3; // normal axis
    const sign = face < 3 ? 1 : -1;
    // choose a lattice line on the face
    const dir = rng() < 0.5 ? 0 : 1;
    const k = Math.floor(rng() * (slats + 1));
    const lineCoord = -half + (k / slats) * 2 * half;
    const t = -half + rng() * 2 * half;
    // the two in-plane axes
    const u = (axis + 1) % 3;
    const v = (axis + 2) % 3;
    const p = [0, 0, 0];
    p[axis] = sign * half;
    if (dir === 0) {
      p[u] = lineCoord;
      p[v] = t;
    } else {
      p[u] = t;
      p[v] = lineCoord;
    }
    // thicken the edges a little so the silhouette reads
    const edgeBoost = k === 0 || k === slats ? 0.012 : 0.03;
    out[i * 3] = p[0] + jitter(rng, edgeBoost);
    out[i * 3 + 1] = p[1] + jitter(rng, edgeBoost);
    out[i * 3 + 2] = p[2] + jitter(rng, edgeBoost);
  }
  return out;
}

/* ---------- 1. shelf ---------- */
export function shelf(count: number, rng: Rng): Float32Array {
  const out = new Float32Array(count * 3);
  const width = 2.9;
  const depth = 0.85;
  const levels = [-1.35, -0.45, 0.45, 1.35];
  const boxes: Array<[number, number, number, number, number, number]> = [];
  // a few small boxes sitting on the shelves: [cx, cy(bottom), cz, w, h, d]
  const boxRng = mulberry32(7);
  for (let l = 0; l < levels.length - 1; l++) {
    const n = 2 + Math.floor(boxRng() * 2);
    for (let b = 0; b < n; b++) {
      const w = 0.28 + boxRng() * 0.3;
      const h = 0.25 + boxRng() * 0.4;
      const d = 0.3 + boxRng() * 0.3;
      const cx = -width / 2 + 0.3 + boxRng() * (width - 0.6);
      boxes.push([cx, levels[l], -0.05 + (boxRng() - 0.5) * 0.2, w, h, d]);
    }
  }
  for (let i = 0; i < count; i++) {
    const r = rng();
    let x = 0;
    let y = 0;
    let z = 0;
    if (r < 0.52) {
      // shelf planks: fill the plane, denser on front edge
      const level = levels[Math.floor(rng() * levels.length)];
      x = (rng() - 0.5) * width;
      z = rng() < 0.35 ? depth / 2 : (rng() - 0.5) * depth;
      y = level + jitter(rng, 0.012);
    } else if (r < 0.7) {
      // side panels
      x = (rng() < 0.5 ? -1 : 1) * (width / 2) + jitter(rng, 0.01);
      y = -1.4 + rng() * 2.8;
      z = (rng() - 0.5) * depth;
    } else if (r < 0.8) {
      // back panel sparse
      x = (rng() - 0.5) * width;
      y = -1.4 + rng() * 2.8;
      z = -depth / 2;
    } else {
      // boxes (edges only, like wireframe parcels)
      const bx = boxes[Math.floor(rng() * boxes.length)];
      const [cx, by, cz, w, h, d] = bx;
      const e = Math.floor(rng() * 12);
      const t = rng();
      const sx = e & 1 ? 1 : -1;
      const sy = e & 2 ? 1 : -1;
      const sz = e & 4 ? 1 : -1;
      const which = e % 3;
      x = cx + (which === 0 ? (t - 0.5) * w : (sx * w) / 2);
      y = by + (which === 1 ? t * h : sy > 0 ? h : 0);
      z = cz + (which === 2 ? (t - 0.5) * d : (sz * d) / 2);
    }
    out[i * 3] = x;
    out[i * 3 + 1] = y;
    out[i * 3 + 2] = z;
  }
  return out;
}

/* ---------- 2. sphere ---------- */
export function sphere(count: number, rng: Rng): Float32Array {
  const out = new Float32Array(count * 3);
  const R = 1.55;
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const r = rng();
    let x: number;
    let y: number;
    let z: number;
    if (r < 0.62) {
      // fibonacci shell
      const yy = 1 - (i / (count - 1)) * 2;
      const rad = Math.sqrt(1 - yy * yy);
      const th = golden * i;
      x = Math.cos(th) * rad * R;
      y = yy * R;
      z = Math.sin(th) * rad * R;
    } else if (r < 0.9) {
      // latitude bands (like a globe)
      const bands = 9;
      const b = Math.floor(rng() * bands);
      const lat = -Math.PI / 2 + ((b + 0.5) / bands) * Math.PI;
      const lon = rng() * Math.PI * 2;
      x = Math.cos(lat) * Math.cos(lon) * R;
      y = Math.sin(lat) * R;
      z = Math.cos(lat) * Math.sin(lon) * R;
    } else {
      // a few meridians
      const m = Math.floor(rng() * 6);
      const lon = (m / 6) * Math.PI;
      const lat = -Math.PI / 2 + rng() * Math.PI;
      x = Math.cos(lat) * Math.cos(lon) * R;
      y = Math.sin(lat) * R;
      z = Math.cos(lat) * Math.sin(lon) * R;
    }
    out[i * 3] = x + jitter(rng, 0.01);
    out[i * 3 + 1] = y + jitter(rng, 0.01);
    out[i * 3 + 2] = z + jitter(rng, 0.01);
  }
  return out;
}

/* ---------- 3. glyph field ---------- */
export function glyphs(count: number, rng: Rng): Float32Array {
  const out = new Float32Array(count * 3);
  const glyphRng = mulberry32(21);
  const nGlyphs = 110;
  // each glyph: a short polyline of 2–4 segments in a small cell, arranged in loose rows
  const strokes: number[][] = [];
  const rows = 7;
  const cols = 16;
  for (let g = 0; g < nGlyphs; g++) {
    const row = g % rows;
    const col = Math.floor(g / rows);
    const cx = -1.8 + (col / (cols - 1)) * 3.6 + jitter(glyphRng, 0.08);
    const cy = 1.3 - (row / (rows - 1)) * 2.6 + jitter(glyphRng, 0.05);
    const cz = jitter(glyphRng, 0.9);
    const segs = 2 + Math.floor(glyphRng() * 3);
    const s = 0.11;
    let px = cx + jitter(glyphRng, s);
    let py = cy + jitter(glyphRng, s * 1.4);
    for (let k = 0; k < segs; k++) {
      const nx = cx + jitter(glyphRng, s);
      const ny = cy + jitter(glyphRng, s * 1.4);
      strokes.push([px, py, cz, nx, ny, cz]);
      px = nx;
      py = ny;
    }
  }
  for (let i = 0; i < count; i++) {
    if (rng() < 0.12) {
      // dust between the glyphs
      out[i * 3] = (rng() - 0.5) * 4.8;
      out[i * 3 + 1] = (rng() - 0.5) * 3.2;
      out[i * 3 + 2] = (rng() - 0.5) * 2.2;
      continue;
    }
    const st = strokes[Math.floor(rng() * strokes.length)];
    const t = rng();
    out[i * 3] = st[0] + (st[3] - st[0]) * t + jitter(rng, 0.006);
    out[i * 3 + 1] = st[1] + (st[4] - st[1]) * t + jitter(rng, 0.006);
    out[i * 3 + 2] = st[2] + jitter(rng, 0.01);
  }
  return out;
}

/* ---------- 4. ring ---------- */
export function ring(count: number, rng: Rng): Float32Array {
  const out = new Float32Array(count * 3);
  const R = 1.5;
  for (let i = 0; i < count; i++) {
    const r = rng();
    if (r < 0.7) {
      const a = rng() * Math.PI * 2;
      const tube = 0.025 + rng() * 0.02;
      const b = rng() * Math.PI * 2;
      out[i * 3] = Math.cos(a) * (R + Math.cos(b) * tube);
      out[i * 3 + 1] = Math.sin(a) * (R + Math.cos(b) * tube);
      out[i * 3 + 2] = Math.sin(b) * tube;
    } else if (r < 0.85) {
      // inner thin ring
      const a = rng() * Math.PI * 2;
      out[i * 3] = Math.cos(a) * 1.18 + jitter(rng, 0.008);
      out[i * 3 + 1] = Math.sin(a) * 1.18 + jitter(rng, 0.008);
      out[i * 3 + 2] = jitter(rng, 0.01);
    } else {
      // a dense core: gaussian-ish blob
      const u = rng();
      const v = rng();
      const rad = Math.sqrt(-2 * Math.log(Math.max(u, 1e-6))) * 0.12;
      const a = v * Math.PI * 2;
      out[i * 3] = Math.cos(a) * rad;
      out[i * 3 + 1] = Math.sin(a) * rad;
      out[i * 3 + 2] = jitter(rng, 0.06);
    }
  }
  return out;
}

export function buildAllShapes(count: number): Float32Array[] {
  return [
    crate(count, mulberry32(1)),
    shelf(count, mulberry32(2)),
    sphere(count, mulberry32(3)),
    glyphs(count, mulberry32(4)),
    ring(count, mulberry32(5)),
  ];
}
