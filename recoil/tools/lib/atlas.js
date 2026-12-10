// Prozeduraler Texturatlas je Volk: 4×4 Materialzellen à 128 px (512×512).
// tex1: RGB Grundfarbe, A Teamfarbanteil. tex2: R Selbstleuchten, G Glanz, B ungenutzt, A Deckkraft.
// Zell-Koordinaten: u nach rechts, v = 0 ist die Unterkante einer Fläche (erste Bildzeile der Zelle).
'use strict';
const { ATLAS_COLS, ATLAS_ROWS, CELL_PX } = require('./s3o');

// Materialzellen
const M = { HULL: 0, HULL2: 1, DARK: 2, TEAM: 3, TEAMPANEL: 4, GLOW: 5, GLASS: 6, LIGHT: 7, METAL: 8,
  PAD: 9, HAZARD: 10, ORGANIC: 11, GLOWW: 12, ORGANIC2: 13, CRYSTAL: 14, TRACK: 15 };

const PALETTES = {
  // Nach den Konzeptbildern: dunkles Geschützmetall, gelbe Kennzeichnungen, blaue Lichtleisten
  terraner: { HULL: '#5d636b', HULL2: '#41464d', DARK: '#1d2025', LIGHT: '#7b8189', METAL: '#8e949b', GLOW: '#4cb6ff',
    GLASS: '#0f1a26', PAD: '#4d5156', ORGANIC: '#2e3238', ORGANIC2: '#565c64', CRYSTAL: '#9fe3ff', TRACK: '#1a1c20',
    VEIN: '#4cb6ff', TEAMBASE: '#4a5058', MARK: '#d9a521', LAMP: '#5cc4ff' },
  // Geschwärzte Bronze mit Goldkanten, glühende Spalten, mauvefarbenes Tentakelgewebe
  heliopathen: { HULL: '#5a3f2a', HULL2: '#33251c', DARK: '#1d140e', LIGHT: '#8a6433', METAL: '#c4964f', GLOW: '#ff9a2e',
    GLASS: '#2a120a', PAD: '#4a3c31', ORGANIC: '#8e6470', ORGANIC2: '#3b2a22', CRYSTAL: '#ffc46a', TRACK: '#21170f',
    VEIN: '#ff9a2e', TEAMBASE: '#3e2b1f', MARK: '#d2a04e', LAMP: '#ffa040' }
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
    let illum = 0;
    if (opt.marks !== false) {
      const h = ((p.id * 2654435761) >>> 0) % 97;
      if (helio) {
        // Goldkante entlang der Fugen, vereinzelt glühende Spalte
        if (px >= 1.0 && px < 2.6) c = mix(c, C.MARK, 0.7);
        if (h < 9 && p.fv > 0.42 && p.fv < 0.58 && p.fu > 0.2 && p.fu < 0.8 && px > 3) { c = mix(C.LAMP, [255, 230, 170], 0.3); illum = 210; }
      } else {
        // Gelbe Kennzeichen in einer Paneelecke und blaue Lichtpunkte
        const cu = h % 2 ? p.fu : 1 - p.fu, cv = h % 3 ? p.fv : 1 - p.fv;
        if (h < 22 && cu > 0.1 && cu < (h < 8 ? 0.55 : 0.28) && cv > 0.12 && cv < 0.24) c = mix(C.MARK, [255, 255, 255], 0).map((x) => x * (0.85 + n1 * 0.2));
        if (h >= 22 && h < 28 && cv > 0.7 && cv < 0.82) {
          const dots = (p.fu * 5) % 1;
          if (p.fu > 0.15 && p.fu < 0.85 && dots > 0.25 && dots < 0.75) { c = mix(C.LAMP, [255, 255, 255], 0.35); illum = 230; }
        }
        if (h >= 28 && h < 33 && Math.abs(p.fu - 0.5) < 0.35 && Math.abs(p.fv - 0.5) < 0.05) c = C.MARK.map((x) => x * 0.9);
      }
    }
    return { c, illum, gloss: (opt.gloss || 70) * (1 - grime * 0.7) + wear * 60 };
  }

  const paint = {
    [M.HULL]: (u, v) => painted(u, v, C.HULL, { rows: 4, cols: [3, 4, 2, 3] }),
    [M.HULL2]: (u, v) => painted(u, v, C.HULL2, { rows: 4, cols: [3, 5, 4, 2] }),
    [M.LIGHT]: (u, v) => painted(u, v, C.LIGHT, { rows: 3, cols: [3, 2, 4], gloss: 90 }),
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
      // Heliopathen: feuchtes Tentakelgewebe mit Saugnäpfen und schwach glühenden Adern; Terraner: Kabel/Gummi
      const cc = cells(u, v), n1 = nz(u, v, 8, 4), n2 = nz(u + 0.4, v, 24, 3);
      if (helio) {
        let c = mix(C.ORGANIC.map((x) => x * 0.62), C.ORGANIC.map((x) => x * 1.25), smooth(0.2, 0.75, n1));
        c = mix(c, [70, 38, 48], smooth(0.62, 0.8, n2) * 0.5);
        // Saugnäpfe: Reihen kleiner Ringe
        const su = (u * 6) % 1, sv = (v * 6 + (Math.floor(u * 6) % 2) * 0.5) % 1;
        const d = Math.hypot(su - 0.5, sv - 0.5);
        if (d < 0.32) c = d > 0.22 ? c.map((x) => Math.min(255, x * 1.35)) : c.map((x) => x * 0.6);
        let illum = 0;
        if (cc.edge < 0.006) { c = mix(c, C.VEIN, 0.4); illum = 70; }
        return { c, illum, gloss: 175 };
      }
      let c = C.ORGANIC.map((x) => x * (0.75 + cc.d1 * 1.2 + n1 * 0.15));
      if (cc.edge < 0.018) c = c.map((x) => x * 0.6);
      return { c, gloss: 40 };
    },
    [M.ORGANIC2]: (u, v) => {
      // Segmentierte Panzerschuppen mit hellen Kanten (Heliopathen: Gold auf geschwärzter Bronze)
      const sc = scales(u, v), n1 = nz(u, v, 16, 3);
      const k = 0.75 + clamp(sc.edge * 9, 0, 0.4) + n1 * 0.15;
      let c = C.ORGANIC2.map((x) => x * k);
      if (sc.edge < 0.016) c = sc.edge < 0.007 ? c.map((x) => x * 0.4) : mix(c, C.MARK, 0.75);
      return { c, gloss: 160 };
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
