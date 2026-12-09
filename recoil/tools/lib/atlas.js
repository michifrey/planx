// Prozeduraler Texturatlas je Volk: 4×4 Materialzellen à 128 px (512×512).
// tex1: RGB Grundfarbe, A Teamfarbanteil. tex2: R Selbstleuchten, G Glanz, B ungenutzt, A Deckkraft.
// Zell-Koordinaten: u nach rechts, v = 0 ist die Unterkante einer Fläche (erste Bildzeile der Zelle).
'use strict';
const { ATLAS_COLS, ATLAS_ROWS, CELL_PX } = require('./s3o');

// Materialzellen
const M = { HULL: 0, HULL2: 1, DARK: 2, TEAM: 3, TEAMPANEL: 4, GLOW: 5, GLASS: 6, LIGHT: 7, METAL: 8,
  PAD: 9, HAZARD: 10, ORGANIC: 11, GLOWW: 12, ORGANIC2: 13, CRYSTAL: 14, TRACK: 15 };

const PALETTES = {
  terraner: { HULL: '#8d98a3', HULL2: '#55606d', DARK: '#272c33', LIGHT: '#c9d1d8', METAL: '#a2abb3', GLOW: '#74d4ff',
    GLASS: '#14212e', PAD: '#53575c', ORGANIC: '#3b4048', ORGANIC2: '#6f7882', CRYSTAL: '#9fe3ff', TRACK: '#212428',
    VEIN: '#5bc8ff', TEAMBASE: '#5d6876' },
  heliopathen: { HULL: '#b48a5c', HULL2: '#7a5034', DARK: '#33241d', LIGHT: '#e6cfa6', METAL: '#c9a46f', GLOW: '#ffb347',
    GLASS: '#3b1e14', PAD: '#5e4a3a', ORGANIC: '#8d4f5f', ORGANIC2: '#c4888c', CRYSTAL: '#ffd47a', TRACK: '#2d211b',
    VEIN: '#ffae3d', TEAMBASE: '#7a5034' }
};

function hex(c) { return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; }
function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function smooth(e0, e1, x) { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }

// Kachelbares Wertrauschen
function makeNoise(seed) {
  const N = 64, g = new Float32Array(N * N);
  let s = seed >>> 0 || 1;
  for (let i = 0; i < g.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; g[i] = s / 4294967296; }
  const at = (x, y) => g[((y % N + N) % N) * N + ((x % N + N) % N)];
  const vn = (x, y) => {
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = at(x0, y0), b = at(x0 + 1, y0), c = at(x0, y0 + 1), d = at(x0 + 1, y0 + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
  // fbm über eine Periode von 'per' Gitterzellen (kachelbar, wenn x,y in [0,1) * per)
  return (u, v, per, oct) => {
    let sum = 0, amp = 0.5, f = 1;
    for (let o = 0; o < (oct || 4); o++) {
      const P = per * f;
      const x = u * P, y = v * P;
      // Kacheln durch Modulo auf das Periodengitter
      const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
      const w = (xx, yy) => at(((xx % P) + P) % P + o * 7, ((yy % P) + P) % P + o * 13);
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const a = w(x0, y0), b = w(x0 + 1, y0), c = w(x0, y0 + 1), d = w(x0 + 1, y0 + 1);
      sum += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
      amp *= 0.5; f *= 2;
    }
    void vn;
    return sum;
  };
}

// Paneelraster: Fugenabstand (0 = auf der Fuge) und Paneel-ID
function panels(u, v, rows, colsPerRow) {
  const r = Math.floor(v * rows), fv = v * rows - r;
  const cols = colsPerRow[r % colsPerRow.length];
  const shift = (r * 0.37) % 1;
  const uu = (u + shift) % 1;
  const c = Math.floor(uu * cols), fu = uu * cols - c;
  const du = Math.min(fu, 1 - fu) / cols, dv = Math.min(fv, 1 - fv) / rows;
  return { d: Math.min(du, dv), id: r * 17 + c, fu, fv, du, dv };
}

// Voronoi-Zellen (kachelbar) für organische Muster
function makeCells(seed, n) {
  let s = seed >>> 0 || 7;
  const pts = [];
  for (let i = 0; i < n; i++) { s = (s * 1664525 + 1013904223) >>> 0; const a = s / 4294967296; s = (s * 1664525 + 1013904223) >>> 0; pts.push([a, s / 4294967296]); }
  return (u, v) => {
    let d1 = 9, d2 = 9;
    for (const [px, py] of pts) for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
      const d = Math.hypot(u - px - ox, v - py - oy);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    return { d1, edge: d2 - d1 };
  };
}

function atlas(faction, seed) {
  const pal = PALETTES[faction];
  const C = {}; for (const k of Object.keys(pal)) C[k] = hex(pal[k]);
  const W = ATLAS_COLS * CELL_PX, H = ATLAS_ROWS * CELL_PX;
  const t1 = new Uint8Array(W * H * 4), t2 = new Uint8Array(W * H * 4);
  const nz = makeNoise(seed || 1);
  const cells = makeCells((seed || 1) * 3 + 11, 14);
  const scales = makeCells((seed || 1) * 5 + 3, 26);
  const helio = faction === 'heliopathen';

  // Lackiertes Metall mit Fugen, Nieten, Kantenabrieb und Schmutz unten
  function painted(u, v, base, opt) {
    opt = opt || {};
    const p = panels(u, v, opt.rows || 2, opt.cols || [2, 3]);
    const n1 = nz(u, v, 8, 4), n2 = nz(u + 0.3, v, 32, 2);
    let c = base.slice();
    // Paneele leicht unterschiedlich getönt
    const tint = 1 + (((p.id * 37) % 11) / 11 - 0.5) * 0.08;
    c = c.map((x) => x * tint * (0.94 + n1 * 0.12));
    // Fuge mit Lichtkante
    const px = p.d * CELL_PX;
    if (px < 1.0) c = c.map((x) => x * 0.42);
    else if (px < 2.0) c = c.map((x) => Math.min(255, x * 1.12 + 6));
    // Nieten entlang der waagrechten Fugen
    if (opt.rivets !== false) {
      const rv = p.dv * CELL_PX, ru = ((u * 16) % 1);
      if (rv > 3 && rv < 6.5 && Math.abs(ru - 0.5) < 0.09) c = c.map((x) => x * 0.72);
    }
    // Abrieb an den Fugen, Schmutz und Laufspuren nach unten
    const wear = smooth(0.82, 0.95, n2) * (px < 5 ? 1 : 0.25);
    c = mix(c, C.METAL, wear * 0.45);
    const drip = nz(u * 4, v * 0.25, 16, 2);
    const grime = clamp((0.28 - v) * 2.6, 0, 1) * 0.55 + smooth(0.62, 0.8, drip) * 0.18 * (1 - v);
    c = mix(c, [42, 34, 28], grime);
    return { c, gloss: (opt.gloss || 70) * (1 - grime * 0.7) + wear * 60 };
  }

  const paint = {
    [M.HULL]: (u, v) => painted(u, v, C.HULL, { rows: 2, cols: [2, 3] }),
    [M.HULL2]: (u, v) => painted(u, v, C.HULL2, { rows: 3, cols: [2, 4, 3] }),
    [M.LIGHT]: (u, v) => painted(u, v, C.LIGHT, { rows: 2, cols: [3, 2], gloss: 90 }),
    [M.DARK]: (u, v) => {
      // Maschinenteile: Lüftungsgitter und Schrauben
      const r = painted(u, v, C.DARK, { rows: 2, cols: [2, 2], rivets: false, gloss: 50 });
      const inGrill = u > 0.12 && u < 0.88 && ((v > 0.12 && v < 0.38) || (v > 0.62 && v < 0.88));
      if (inGrill && ((v * CELL_PX) % 6) < 2.5) r.c = r.c.map((x) => x * 0.45);
      const bx = (u * 4) % 1, by = (v * 4) % 1;
      if (Math.hypot(bx - 0.5, by - 0.5) < 0.07 && !inGrill) r.c = r.c.map((x) => x * 1.9);
      return r;
    },
    [M.METAL]: (u, v) => {
      // Gebürstetes Metall
      const streak = nz(u * 0.08, v * 6, 32, 3);
      const c = C.METAL.map((x) => x * (0.86 + streak * 0.26));
      return { c: mix(c, [60, 55, 50], clamp((0.18 - v) * 3, 0, 1) * 0.5), gloss: 190 };
    },
    [M.TEAM]: (u, v) => {
      const p = panels(u, v, 2, [2, 2]);
      const px = p.d * CELL_PX;
      const n1 = nz(u, v, 8, 3);
      let team = px < 1.5 ? 0 : 1;
      // Abgeplatzte Farbe
      if (n1 > 0.74) team = 0;
      const c = team ? [214, 214, 214].map((x) => x * (0.9 + n1 * 0.15)) : C.HULL2.map((x) => x * (px < 1.5 ? 0.5 : 0.95));
      return { c, team: team * 255, gloss: 110 };
    },
    [M.TEAMPANEL]: (u, v) => {
      // Rumpf mit Teamstreifen in der Mitte und Kennungsbalken
      const r = painted(u, v, C.TEAMBASE, { rows: 1, cols: [2] });
      const inBand = v > 0.3 && v < 0.7;
      const chevron = Math.abs(((u * 6) % 1) - 0.5) * 0.4 + 0.4;
      if (inBand && Math.abs(v - 0.5) < chevron * 0.5) {
        const edge = Math.min(v - 0.3, 0.7 - v) * CELL_PX < 1.5;
        return { c: edge ? [60, 60, 60] : [215, 215, 215], team: edge ? 0 : 255, gloss: 100 };
      }
      return r;
    },
    [M.GLOW]: (u, v) => {
      // Leuchtstreifen mit hellem Kern
      const band = 1 - Math.abs(((v * 4) % 1) - 0.5) * 2;
      const core = smooth(0.35, 0.85, band);
      const c = mix(C.GLOW.map((x) => x * 0.55), mix(C.GLOW, [255, 255, 255], 0.45), core);
      return { c, illum: 140 + core * 115, gloss: 0 };
    },
    [M.GLOWW]: (u, v) => {
      const n1 = nz(u, v, 8, 3);
      return { c: [255, 246 - n1 * 20, 220 - n1 * 40], illum: 235 + n1 * 20, gloss: 0 };
    },
    [M.GLASS]: (u, v) => {
      // Dunkles Glas mit Reflexstreifen und Rahmen
      const frame = Math.min(u, 1 - u, v, 1 - v) * CELL_PX < 4;
      const refl = smooth(0.05, 0, Math.abs(u - v * 0.6 - 0.25)) * 0.6 + smooth(0.03, 0, Math.abs(u - v * 0.6 - 0.42)) * 0.35;
      const c = frame ? C.HULL2.map((x) => x * 0.7) : mix(C.GLASS, [190, 220, 240], refl * 0.55);
      const light = !frame && nz(u, v, 4, 1) > 0.62;
      return { c: light ? mix(c, C.GLOW, 0.35) : c, illum: frame ? 0 : (light ? 90 : 25), gloss: frame ? 60 : 240 };
    },
    [M.PAD]: (u, v) => {
      // Betonplatten mit Fugen, Rissen und Markierungen
      const p = panels(u, v, 4, [4]);
      const n1 = nz(u, v, 16, 4), crack = nz(u, v, 6, 5);
      let c = C.PAD.map((x) => x * (0.84 + n1 * 0.3));
      if (p.d * CELL_PX < 1.2) c = c.map((x) => x * 0.55);
      if (Math.abs(crack - 0.5) < 0.008) c = c.map((x) => x * 0.6);
      const stain = smooth(0.6, 0.78, nz(u + 0.5, v, 4, 3));
      c = mix(c, [40, 36, 32], stain * 0.35);
      return { c, gloss: 18 };
    },
    [M.HAZARD]: (u, v) => {
      const stripe = (((u + v) * 5) % 1) < 0.5;
      const n1 = nz(u, v, 16, 3);
      let c = stripe ? [222, 178, 52] : [32, 30, 28];
      if (n1 > 0.7) c = mix(c, C.METAL, 0.6);
      c = mix(c, [45, 38, 30], clamp((0.25 - v) * 2.5, 0, 1) * 0.5);
      return { c: c.map((x) => x * (0.9 + n1 * 0.15)), gloss: 60 };
    },
    [M.TRACK]: (u, v) => {
      // Kettenglieder quer zur Laufrichtung
      const link = (v * 10) % 1;
      const n1 = nz(u, v, 16, 2);
      let k = link < 0.18 ? 0.45 : (link < 0.3 ? 1.35 : 1);
      if (Math.abs(u - 0.5) < 0.06) k *= 0.7;
      return { c: C.TRACK.map((x) => x * k * (0.85 + n1 * 0.3)), gloss: 40 + (link > 0.18 && link < 0.3 ? 80 : 0) };
    },
    [M.ORGANIC]: (u, v) => {
      // Gewebe mit Zellen und leuchtenden Adern (Heliopathen) bzw. Kabel/Gummi (Terraner)
      const cc = cells(u, v), n1 = nz(u, v, 8, 4);
      let c = C.ORGANIC.map((x) => x * (0.75 + cc.d1 * 1.2 + n1 * 0.15));
      let illum = 0;
      if (cc.edge < 0.018) {
        if (helio) { c = mix(c, C.VEIN, 0.75); illum = 150; } else c = c.map((x) => x * 0.6);
      }
      return { c, illum, gloss: helio ? 150 : 40 };
    },
    [M.ORGANIC2]: (u, v) => {
      // Chitinschuppen
      const sc = scales(u, v * 1.0), n1 = nz(u, v, 16, 3);
      const k = 0.7 + clamp(sc.edge * 9, 0, 0.45) + n1 * 0.12;
      const c = C.ORGANIC2.map((x) => x * k);
      return { c: sc.edge < 0.012 ? c.map((x) => x * 0.5) : c, gloss: 170 };
    },
    [M.CRYSTAL]: (u, v) => {
      const fac = Math.abs(((u * 3 + v * 2) % 1) - 0.5);
      const c = mix(C.CRYSTAL, [255, 255, 255], smooth(0.4, 0.5, fac) * 0.6);
      return { c, illum: 150 + fac * 150, gloss: 230 };
    }
  };

  for (let cell = 0; cell < ATLAS_COLS * ATLAS_ROWS; cell++) {
    const cx = (cell % ATLAS_COLS) * CELL_PX, cy = Math.floor(cell / ATLAS_COLS) * CELL_PX;
    const fn = paint[cell];
    for (let y = 0; y < CELL_PX; y++) for (let x = 0; x < CELL_PX; x++) {
      const u = (x + 0.5) / CELL_PX, v = (y + 0.5) / CELL_PX;
      const r = fn(u, v);
      const o = ((cy + y) * W + cx + x) * 4;
      t1[o] = clamp(r.c[0], 0, 255); t1[o + 1] = clamp(r.c[1], 0, 255); t1[o + 2] = clamp(r.c[2], 0, 255);
      t1[o + 3] = r.team || 0;
      t2[o] = clamp(r.illum || 0, 0, 255); t2[o + 1] = clamp(r.gloss || 0, 0, 255); t2[o + 2] = 0; t2[o + 3] = 255;
    }
  }
  return { w: W, h: H, t1, t2 };
}

module.exports = { atlas, M, PALETTES, hex };
