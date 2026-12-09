// Wandelt die Karte des Prototyp-Generators (Höhenstufen, Rampen, Lagerstätten) in eine Recoil-Karte
// (SMF/SMT + mapinfo.lua). Ein Prototypfeld = 64 Elmos = 8×8 Höhenquadrate = 2×2 Texturkacheln.
'use strict';
const fs = require('fs');
const path = require('path');
const { encodeMips } = require('./dxt');

const LEVEL_H = 32;     // Höhe einer Stufe in Elmos
const BASE_H = 24;      // Grundhöhe (kein Wasser)
const ROCK_H = 26;      // Felsbuckel
const SLOPE = (deg) => 1 - Math.cos(Math.min(60, deg) * 1.5 * Math.PI / 180); // wie Recoils MoveDef

function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
function smooth(e0, e1, x) { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }
function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function hash2(x, y) { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

// Wertrauschen auf einem Gitter (w×h Punkte), Zellgrösse cell
function valueNoise(w, h, cell, seed) {
  const gw = Math.ceil(w / cell) + 2, gh = Math.ceil(h / cell) + 2, r = rng(seed), g = new Float32Array(gw * gh);
  for (let i = 0; i < g.length; i++) g[i] = r();
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const fx = x / cell, fy = y / cell, ix = Math.floor(fx), iy = Math.floor(fy);
    const tx = smooth(0, 1, fx - ix), ty = smooth(0, 1, fy - iy);
    const a = g[iy * gw + ix], b = g[iy * gw + ix + 1], c = g[(iy + 1) * gw + ix], d = g[(iy + 1) * gw + ix + 1];
    out[y * w + x] = (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;
  }
  return out;
}
function boxBlur(src, w, h, r, passes) {
  let a = src, b = new Float32Array(w * h);
  for (let p = 0; p < (passes || 1); p++) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0, n = 0;
      for (let k = -r; k <= r; k++) { const xx = clamp(x + k, 0, w - 1); s += a[y * w + xx]; n++; }
      b[y * w + x] = s / n;
    }
    const c = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0, n = 0;
      for (let k = -r; k <= r; k++) { const yy = clamp(y + k, 0, h - 1); s += b[yy * w + x]; n++; }
      c[y * w + x] = s / n;
    }
    a = c;
  }
  return a;
}

function buildMap(opt) {
  const { PX, seed, out, tile } = opt;
  const R = PX.RULES, T = R.TERRAIN;
  const t0 = Date.now();
  const game = PX.Sim.createGame({ seed, difficulty: 'normal' });
  const W = R.MAP_W, H = R.MAP_H;
  const SQ = 8, mapx = W * tile / SQ, mapy = H * tile / SQ;
  if (mapx % 128 || mapy % 128) throw new Error('Kartengrösse muss Vielfaches von 128 Quadraten sein');
  const VW = mapx + 1, VH = mapy + 1;
  const tileAt = (px, py) => { const tx = clamp(Math.floor(px), 0, W - 1), ty = clamp(Math.floor(py), 0, H - 1); return ty * W + tx; };

  // ---- Masken je Höhenpunkt ----
  const masks = { ore: new Float32Array(VW * VH), crystal: new Float32Array(VW * VH), ice: new Float32Array(VW * VH),
    rock: new Float32Array(VW * VH), ramp: new Float32Array(VW * VH) };
  const hv = new Float32Array(VW * VH);
  for (let vz = 0; vz < VH; vz++) for (let vx = 0; vx < VW; vx++) {
    const px = Math.min(vx * SQ / tile, W - 1e-4), py = Math.min(vz * SQ / tile, H - 1e-4);
    const i = vz * VW + vx, ti = tileAt(px, py), tt = game.terrain[ti];
    hv[i] = BASE_H + PX.Sim.heightAt(game, px, py) * LEVEL_H;
    masks.ore[i] = tt === T.ORE ? 1 : 0;
    masks.crystal[i] = tt === T.CRYSTAL ? 1 : 0;
    masks.ice[i] = tt === T.ICE ? 1 : 0;
    masks.rock[i] = tt === T.ROCK ? 1 : 0;
    masks.ramp[i] = game.ramp[ti] ? 1 : 0;
  }
  for (const k of Object.keys(masks)) masks[k] = boxBlur(masks[k], VW, VH, 2, 2);
  // Klippenkanten leicht weich zeichnen, Rampen bleiben linear
  let hs = boxBlur(hv, VW, VH, 1, 1);
  const nBig = valueNoise(VW, VH, 48, seed * 7 + 1), nMid = valueNoise(VW, VH, 12, seed * 7 + 2), nFine = valueNoise(VW, VH, 3, seed * 7 + 3);
  for (let i = 0; i < hs.length; i++) {
    const rock = masks.rock[i];
    hs[i] += (nBig[i] - 0.5) * 6 + (nMid[i] - 0.5) * 2.2 * (1 - masks.ramp[i])
      + rock * ROCK_H * (0.55 + 0.9 * nMid[i]) + rock * (nFine[i] - 0.5) * 10
      - masks.ore[i] * 2.5 + masks.crystal[i] * (nFine[i] > 0.7 ? 3 : 0);
  }
  let minH = 1e9, maxH = -1e9;
  for (const h of hs) { minH = Math.min(minH, h); maxH = Math.max(maxH, h); }
  minH = Math.floor(minH) - 1; maxH = Math.ceil(maxH) + 1;

  // ---- Neigung je Quadrat wie in Recoil (1 - Normalen-y, gemittelt über 2×2 Quadrate) ----
  const ny = new Float32Array(mapx * mapy);
  for (let z = 0; z < mapy; z++) for (let x = 0; x < mapx; x++) {
    const h00 = hs[z * VW + x], h10 = hs[z * VW + x + 1], h01 = hs[(z + 1) * VW + x], h11 = hs[(z + 1) * VW + x + 1];
    const dx = ((h10 - h00) + (h11 - h01)) / 2 / SQ, dz = ((h01 - h00) + (h11 - h10)) / 2 / SQ;
    ny[z * mapx + x] = 1 / Math.sqrt(dx * dx + 1 + dz * dz);
  }
  const SW = mapx / 2, SH = mapy / 2, slope = new Float32Array(SW * SH);
  for (let z = 0; z < SH; z++) for (let x = 0; x < SW; x++) {
    const a = (2 * z) * mapx + 2 * x;
    slope[z * SW + x] = 1 - (ny[a] + ny[a + 1] + ny[a + mapx] + ny[a + mapx + 1]) / 4;
  }
  // Befahrbarkeit prüfen: Weg zwischen den Startplätzen für Panzer (maxSlope 24) und Infanterie (28), siehe gamedata/movedefs.lua
  const reach = (maxSlopeDeg) => {
    const lim = SLOPE(maxSlopeDeg), seen = new Uint8Array(SW * SH);
    const s0 = game.starts[0], s1 = game.starts[1];
    const toSq = (p) => [Math.floor((p.x + 2.5) * tile / 16), Math.floor((p.y + 2.5) * tile / 16)];
    const [ax, az] = toSq(s0), [bx, bz] = toSq({ x: s1.x, y: s1.y });
    const q = [az * SW + ax]; seen[q[0]] = 1;
    for (let qi = 0; qi < q.length; qi++) {
      const c = q[qi], x = c % SW, z = (c / SW) | 0;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, nz = z + dz;
        if (nx < 0 || nz < 0 || nx >= SW || nz >= SH) continue;
        const n = nz * SW + nx;
        if (seen[n] || slope[n] > lim) continue;
        seen[n] = 1; q.push(n);
      }
    }
    return { ok: !!seen[bz * SW + bx], area: q.length / (SW * SH) };
  };
  const tank = reach(24), inf = reach(28);
  // Rampen- und Klippenneigung in Grad (reale Neigung)
  const deg = (s) => Math.acos(1 - s) * 180 / Math.PI;
  let rampMax = 0, cliffs = [];
  for (let ty = 1; ty < H - 1; ty++) for (let tx = 1; tx < W - 1; tx++) {
    const ti = ty * W + tx;
    const cx = Math.floor((tx + 0.5) * tile / 16), cz = Math.floor((ty + 0.5) * tile / 16);
    if (game.ramp[ti] && game.terrain[ti] !== T.ROCK) rampMax = Math.max(rampMax, deg(slope[cz * SW + cx]));
    const r = ty * W + tx + 1;
    if (game.level[ti] !== game.level[r] && !game.ramp[ti] && !game.ramp[r] && game.terrain[ti] !== T.ROCK && game.terrain[r] !== T.ROCK) {
      const ex = Math.floor((tx + 1) * tile / 16);
      cliffs.push(Math.max(deg(slope[cz * SW + ex - 1]), deg(slope[cz * SW + ex])));
    }
  }
  cliffs.sort((a, b) => a - b);

  // ---- Textur (1 Texel je Elmo) ----
  const TW = mapx * 8, TH = mapy * 8;
  const tex = new Uint8Array(TW * TH * 3);
  const cav = (() => { const b = boxBlur(hs, VW, VH, 4, 2); const c = new Float32Array(VW * VH); for (let i = 0; i < c.length; i++) c[i] = hs[i] - b[i]; return c; })();
  const bil = (arr, fx, fz) => {
    const x0 = Math.min(Math.floor(fx), VW - 2), z0 = Math.min(Math.floor(fz), VH - 2), tx = fx - x0, tz = fz - z0;
    const a = arr[z0 * VW + x0], b = arr[z0 * VW + x0 + 1], c = arr[(z0 + 1) * VW + x0], d = arr[(z0 + 1) * VW + x0 + 1];
    return (a + (b - a) * tx) * (1 - tz) + (c + (d - c) * tx) * tz;
  };
  const C = {
    low: [0.43, 0.31, 0.25], mid: [0.56, 0.44, 0.32], high: [0.69, 0.62, 0.49], tint: [0.47, 0.35, 0.36],
    cliff: [0.29, 0.26, 0.25], cliff2: [0.40, 0.33, 0.28], ore: [0.33, 0.37, 0.43], oreHi: [0.74, 0.79, 0.86],
    crystal: [0.38, 0.27, 0.50], crystalHi: [0.86, 0.62, 1.0], ice: [0.80, 0.87, 0.91], ramp: [0.64, 0.54, 0.42]
  };
  for (let z = 0; z < TH; z++) {
    const fz = z / 8;
    for (let x = 0; x < TW; x++) {
      const fx = x / 8;
      const h = bil(hs, fx, fz), lv = (h - BASE_H) / LEVEL_H;
      const vi = Math.min(Math.round(fz), VH - 1) * VW + Math.min(Math.round(fx), VW - 1);
      const g = hash2(x, z);
      let c = lv < 1 ? mix(C.low, C.mid, smooth(0, 1, lv)) : mix(C.mid, C.high, smooth(1, 2, lv));
      const nb = bil(nBig, fx, fz), nm = bil(nMid, fx, fz);
      c = mix(c, C.tint, clamp((nb - 0.45) * 1.4, 0, 0.45));
      const v = 0.86 + nm * 0.22 + (g - 0.5) * 0.07;
      c = [c[0] * v, c[1] * v, c[2] * v];
      // Rampen: verdichteter, hellerer Boden mit Spurrillen
      const rm = bil(masks.ramp, fx, fz);
      if (rm > 0.01) {
        const ti = tileAt(fx * SQ / tile, fz * SQ / tile), dir = game.rampDir[ti];
        const along = dir < 2 ? z : x;
        const stripe = (along % 22) < 3 ? 0.86 : 1;
        c = mix(c, [C.ramp[0] * stripe, C.ramp[1] * stripe, C.ramp[2] * stripe], rm * 0.75);
      }
      const om = bil(masks.ore, fx, fz);
      if (om > 0.01) {
        let oc = g > 0.94 ? C.oreHi : g < 0.12 ? [0.2, 0.22, 0.26] : C.ore;
        oc = mix(oc, C.ore, 0.3 + nm * 0.3);
        c = mix(c, oc, smooth(0.15, 0.6, om));
      }
      const cm = bil(masks.crystal, fx, fz);
      if (cm > 0.01) {
        const sp = hash2(x >> 2, z >> 2);
        const cc = sp > 0.86 ? C.crystalHi : mix(C.crystal, [0.25, 0.2, 0.3], g * 0.4);
        c = mix(c, cc, smooth(0.15, 0.6, cm));
      }
      const im = bil(masks.ice, fx, fz);
      if (im > 0.01) c = mix(c, mix(C.ice, [0.6, 0.7, 0.78], (g > 0.9 ? 0.6 : 0) + nm * 0.2), smooth(0.15, 0.55, im));
      // Steile Hänge: Fels mit Schichtung
      const sx = clamp(Math.floor(x / 16), 0, SW - 1), sz = clamp(Math.floor(z / 16), 0, SH - 1);
      const s = slope[sz * SW + sx];
      const cliffT = smooth(0.06, 0.22, s);
      if (cliffT > 0) {
        const strata = 0.82 + 0.18 * Math.sin(h * 0.85 + nm * 4);
        const rc = mix(C.cliff, C.cliff2, nb);
        c = mix(c, [rc[0] * strata, rc[1] * strata, rc[2] * strata], cliffT);
      }
      // Mulden abdunkeln, Kanten aufhellen
      const cv = cav[vi];
      const k = clamp(1 + cv * 0.035, 0.62, 1.12);
      const o = (z * TW + x) * 3;
      tex[o] = clamp(c[0] * k * 255, 0, 255); tex[o + 1] = clamp(c[1] * k * 255, 0, 255); tex[o + 2] = clamp(c[2] * k * 255, 0, 255);
    }
  }

  // ---- SMT: eine Kachel je 32×32 Texel, gleiche Kacheln werden geteilt ----
  const tilesX = TW / 32, tilesZ = TH / 32;
  const tileIdx = new Int32Array(tilesX * tilesZ);
  const tileData = [], seenTiles = new Map();
  const buf = new Uint8Array(32 * 32 * 3);
  for (let tz = 0; tz < tilesZ; tz++) for (let tx = 0; tx < tilesX; tx++) {
    for (let y = 0; y < 32; y++) {
      const s = ((tz * 32 + y) * TW + tx * 32) * 3;
      buf.set(tex.subarray(s, s + 96), y * 96);
    }
    const enc = encodeMips(32, 32, buf, 4);
    const key = enc.toString('base64');
    let id = seenTiles.get(key);
    if (id === undefined) { id = tileData.length; tileData.push(enc); seenTiles.set(key, id); }
    tileIdx[tz * tilesX + tx] = id;
  }
  const name = 'PlanX-Landezone';
  const smtHdr = Buffer.alloc(32);
  smtHdr.write('spring tilefile\0', 0, 'latin1');
  smtHdr.writeInt32LE(1, 16); smtHdr.writeInt32LE(tileData.length, 20); smtHdr.writeInt32LE(32, 24); smtHdr.writeInt32LE(1, 28);

  // ---- Minikarte 1024×1024 mit Schummerung ----
  const mm = new Uint8Array(1024 * 1024 * 3);
  for (let y = 0; y < 1024; y++) for (let x = 0; x < 1024; x++) {
    const tx = Math.floor((x + 0.5) * TW / 1024), tz = Math.floor((y + 0.5) * TH / 1024);
    const fx = tx / 8, fz = tz / 8;
    const dhx = bil(hs, Math.min(fx + 2, VW - 1), fz) - bil(hs, Math.max(fx - 2, 0), fz);
    const dhz = bil(hs, fx, Math.min(fz + 2, VH - 1)) - bil(hs, fx, Math.max(fz - 2, 0));
    const shade = clamp(1 - (dhx * 0.6 + dhz * 0.9) * 0.02, 0.55, 1.35);
    const o = (tz * TW + tx) * 3, d = (y * 1024 + x) * 3;
    for (let k = 0; k < 3; k++) mm[d + k] = clamp(tex[o + k] * shade, 0, 255);
  }
  const minimap = encodeMips(1024, 1024, mm, 9);
  if (minimap.length !== 699048) throw new Error('Minikarte hat falsche Grösse ' + minimap.length);

  // ---- SMF ----
  const height = Buffer.alloc(VW * VH * 2);
  for (let i = 0; i < VW * VH; i++) height.writeUInt16LE(Math.round(clamp((hs[i] - minH) / (maxH - minH), 0, 1) * 65535), i * 2);
  const typemap = Buffer.alloc((mapx / 2) * (mapy / 2));
  const metal = Buffer.alloc((mapx / 2) * (mapy / 2));
  for (let z = 0; z < mapy / 2; z++) for (let x = 0; x < mapx / 2; x++) {
    const vi = Math.min(z * 2 + 1, VH - 1) * VW + Math.min(x * 2 + 1, VW - 1);
    metal[z * (mapx / 2) + x] = masks.ore[vi] > 0.45 ? 255 : 0;
  }
  const smtName = Buffer.from(name + '.smt\0', 'latin1');
  const tilesSec = Buffer.alloc(8 + 4 + smtName.length + tileIdx.length * 4);
  tilesSec.writeInt32LE(1, 0); tilesSec.writeInt32LE(tileData.length, 4); tilesSec.writeInt32LE(tileData.length, 8);
  smtName.copy(tilesSec, 12);
  for (let i = 0; i < tileIdx.length; i++) tilesSec.writeInt32LE(tileIdx[i], 12 + smtName.length + i * 4);
  const features = Buffer.alloc(8);
  const hdr = Buffer.alloc(80);
  let off = 80;
  const place = (b) => { const o = off; off += b.length; return o; };
  const pH = place(height), pT = place(typemap), pM = place(minimap), pMe = place(metal), pTi = place(tilesSec), pF = place(features);
  hdr.write('spring map file\0', 0, 'latin1');
  hdr.writeInt32LE(1, 16); hdr.writeInt32LE((seed * 2654435761) | 0, 20); hdr.writeInt32LE(mapx, 24); hdr.writeInt32LE(mapy, 28);
  hdr.writeInt32LE(8, 32); hdr.writeInt32LE(8, 36); hdr.writeInt32LE(32, 40);
  hdr.writeFloatLE(minH, 44); hdr.writeFloatLE(maxH, 48);
  hdr.writeInt32LE(pH, 52); hdr.writeInt32LE(pT, 56); hdr.writeInt32LE(pTi, 60); hdr.writeInt32LE(pM, 64);
  hdr.writeInt32LE(pMe, 68); hdr.writeInt32LE(pF, 72); hdr.writeInt32LE(0, 76);

  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(path.join(out, 'maps'), { recursive: true });
  fs.writeFileSync(path.join(out, 'maps', name + '.smf'), Buffer.concat([hdr, height, typemap, minimap, metal, tilesSec, features]));
  fs.writeFileSync(path.join(out, 'maps', name + '.smt'), Buffer.concat([smtHdr].concat(tileData)));
  const starts = game.starts.map((s) => ({ x: Math.round((s.x + 0.5) * tile), z: Math.round((s.y + 0.5) * tile) }));
  fs.writeFileSync(path.join(out, 'mapinfo.lua'), mapinfo(name, seed, minH, maxH, starts));
  const info = {
    seed, size: [mapx * 8, mapy * 8], tiles: tileData.length, heights: [minH, maxH],
    tankPath: tank.ok, infantryPath: inf.ok, tankArea: +tank.area.toFixed(2),
    rampMaxDeg: +rampMax.toFixed(1), cliffMinDeg: cliffs.length ? +cliffs[0].toFixed(1) : null,
    cliffMedianDeg: cliffs.length ? +cliffs[cliffs.length >> 1].toFixed(1) : null,
    seconds: +((Date.now() - t0) / 1000).toFixed(1)
  };
  fs.writeFileSync(path.join(out, 'build-info.json'), JSON.stringify(info, null, 2) + '\n');
  console.log('Karte:', JSON.stringify(info));
  if (!tank.ok || !inf.ok) throw new Error('Startplätze sind auf der Recoil-Karte nicht verbunden');
  return info;
}

function mapinfo(name, seed, minH, maxH, starts) {
  return `-- Generiert von recoil/tools/build.js aus dem Kartengenerator des Prototyps (Seed ${seed}).
local mapinfo = {
  name = "${name}",
  shortname = "PXLZ",
  description = "PLANX: Landezone mit Hochplateaus und Rampen (Seed ${seed})",
  author = "PLANX-Prototyp",
  version = "",
  mapfile = "maps/${name}.smf",
  modtype = 3,
  depend = { "Map Helper v1" },
  replace = {},
  maphardness = 140,
  notDeformable = false,
  gravity = 120,
  tidalStrength = 0,
  maxMetal = 0.02,
  extractorRadius = 96,
  voidWater = false,
  autoShowMetal = true,
  smf = { minheight = ${minH}, maxheight = ${maxH} },
  atmosphere = {
    minWind = 4, maxWind = 18,
    fogStart = 0.55, fogEnd = 1.25, fogColor = { 0.62, 0.50, 0.46 },
    sunColor = { 1.0, 0.92, 0.80 }, skyColor = { 0.52, 0.40, 0.42 }, skyDir = { 0.0, 0.0, -1.0 },
    cloudDensity = 0.35, cloudColor = { 0.95, 0.85, 0.80 },
  },
  lighting = {
    sunDir = { -0.45, 0.75, -0.48 },
    groundAmbientColor = { 0.42, 0.38, 0.40 },
    groundDiffuseColor = { 0.95, 0.86, 0.74 },
    groundSpecularColor = { 0.12, 0.10, 0.08 },
    groundShadowDensity = 0.72,
    unitAmbientColor = { 0.45, 0.42, 0.45 },
    unitDiffuseColor = { 0.95, 0.88, 0.78 },
    unitSpecularColor = { 0.8, 0.75, 0.7 },
    unitShadowDensity = 0.72,
    specularExponent = 80.0,
  },
  water = { damage = 0, planeColor = { 0.25, 0.2, 0.2 } },
  teams = {
${starts.map((s, i) => `    [${i}] = { startPos = { x = ${s.x}, z = ${s.z} } },`).join('\n')}
  },
  terrainTypes = {
    [0] = { name = "Staubebene", hardness = 1.0, receiveTracks = true, moveSpeeds = { tank = 1.0, kbot = 1.0, hover = 1.0, ship = 1.0 } },
  },
}

local function lowerkeys(t)
  local fix = {}
  for k, v in pairs(t) do
    if type(k) == "string" and k ~= k:lower() then fix[#fix + 1] = k end
    if type(v) == "table" then lowerkeys(v) end
  end
  for _, k in ipairs(fix) do t[k:lower()] = t[k]; t[k] = nil end
end
lowerkeys(mapinfo)
return mapinfo
`;
}

module.exports = { buildMap, LEVEL_H };
