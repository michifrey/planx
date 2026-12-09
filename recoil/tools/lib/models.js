// Prozedurale Modelle für den Recoil-Versuch (eigene Entwürfe, keine fremden Assets).
// Jede Funktion baut ein Modell aus gefasten Quadern, glatten Zylindern, Kugeln, Ringen und Prismen.
// Teilenamen folgen der Konvention, die das Einheitenskript scripts/planx_unit.lua erwartet:
//   base (Wurzel), body, turret (dreht zur Zielrichtung), sleeve (neigt), barrel*/flare* (Mündungen),
//   leg1…leg6 (Laufanimation), nano* (Baustrahl), buildspot (Fabrikausgang), spinner (dreht dauernd)
// Gebäude passen in ihre Grundfläche: Basiskern und Werkstatt 96 × 96 Elmos, die übrigen 64 × 64.
// Die Durchfahrt der Fabriken (x −24…24, nach +z) bleibt frei.
'use strict';
const { Model } = require('./s3o');
const { atlas, M, PALETTES } = require('./atlas');

const TAU = Math.PI * 2;

// ---------- Hilfen ----------
function ring(n, r, f) { for (let i = 0; i < n; i++) { const a = (i / n) * TAU; f(Math.cos(a) * r, Math.sin(a) * r, a, i); } }

// Kettenlaufwerk mit Laufrollen und Schürze
function treads(p, x, len, h, w, opt) {
  opt = opt || {};
  for (const sx of [-1, 1]) {
    p.box([sx * x, h / 2, 0], [w, h, len], M.TRACK, { bevel: h * 0.32 });
    const n = Math.max(3, Math.round(len / (h * 0.85)));
    for (let i = 0; i < n; i++) {
      const z = -len / 2 + h * 0.5 + (i * (len - h)) / (n - 1);
      p.cyl([sx > 0 ? sx * x + w / 2 - 0.1 : sx * x - w / 2 - 0.5, h * 0.42, z], h * 0.3, 0.6, M.METAL, { axis: 'x', seg: 8 });
    }
    if (!opt.noSkirt) p.box([sx * (x + w * 0.12), h * 0.92, 0], [w * 1.12, h * 0.3, len * 0.86], M.HULL2, { bevel: 0.4, taperZ: 0.04 });
  }
}

// Bein aus Ober- und Unterschenkel mit Gelenkkugel und Fuss (eigenes Teil für die Laufanimation)
function leg(m, parent, name, at, len, thick, mat, opt) {
  opt = opt || {};
  const L = m.piece(name, parent, at);
  L.sphere([0, 0, 0], thick * 0.75, M.DARK, { seg: 8, rings: 5 });
  L.box([0, -len * 0.26, opt.knee ? -thick * 0.3 : 0], [thick, len * 0.5, thick * 1.25], mat, { bevel: thick * 0.2, taper: -0.15 });
  L.sphere([0, -len * 0.52, opt.knee ? -thick * 0.5 : thick * 0.1], thick * 0.55, M.METAL, { seg: 8, rings: 4 });
  L.box([0, -len * 0.76, thick * 0.15], [thick * 0.8, len * 0.48, thick], M.DARK, { bevel: thick * 0.15 });
  L.box([0, -len + 0.7, thick * 0.45], [thick * 1.5, 1.4, thick * 2.3], opt.foot != null ? opt.foot : M.HULL2, { bevel: 0.45, taper: 0.15 });
  return L;
}

// Mündung als eigenes kleines Teil
function flare(m, parent, name, at) { m.piece(name, parent, at).box([0, 0, 0], [0.2, 0.2, 0.2], M.DARK); }

// Fundamentplatte mit Kante
function pad(p, sx, sz, h, mat) {
  p.box([0, h / 2, 0], [sx, h, sz], mat != null ? mat : M.PAD, { bevel: Math.min(2, h * 0.45), sideMat: M.DARK, frontMat: M.DARK, backMat: M.DARK });
}

// Positionslicht
function beacon(p, c, r, mat) { p.cyl([c[0], c[1], c[2]], r * 0.7, r * 0.6, M.DARK, { seg: 6 }); p.sphere([c[0], c[1] + r * 0.9, c[2]], r * 0.6, mat != null ? mat : M.GLOW, { seg: 6, rings: 4 }); }

// Lüftungskasten
function vent(p, c, s) { p.box(c, s, M.DARK, { bevel: Math.min(s[0], s[2]) * 0.12, topMat: M.DARK }); }

// Rohr zwischen zwei Punkten (achsparallel)
function pipe(p, a, b, r, mat) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const ax = Math.abs(d[0]) > Math.abs(d[1]) ? (Math.abs(d[0]) > Math.abs(d[2]) ? 'x' : 'z') : (Math.abs(d[1]) > Math.abs(d[2]) ? 'y' : 'z');
  const k = { x: 0, y: 1, z: 2 }[ax];
  const start = d[k] >= 0 ? a : b;
  p.cyl(start, r, Math.abs(d[k]), mat, { axis: ax, seg: 6, noTop: true, noBottom: true });
}

// ---------- Terraner: kantige Industrietechnik, Stahlblau ----------
function terranerPioniere() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  const body = m.piece('body', base, [0, 0, 0]);
  treads(body, 6.6, 24, 5.6, 3.6);
  // Wanne und Fahrerkabine vorne
  body.box([0, 8, -1.5], [11, 4.6, 21], M.HULL, { bevel: 1, taper: 0.08, frontMat: M.HULL2 });
  body.box([0, 11.6, 5.5], [9, 3.4, 7], M.HULL, { bevel: 0.9, taper: 0.2, shiftTop: [0, -1], frontMat: M.GLASS });
  body.box([0, 11.8, 8.4], [7.2, 2.2, 0.5], M.GLASS, { taper: 0.1 });
  body.box([0, 6.2, 10.4], [11.6, 2.2, 1.6], M.HAZARD, { bevel: 0.4 });
  // Ladefläche hinten mit Werkzeugkisten
  body.box([0, 10.6, -6.5], [10, 0.8, 9], M.TEAMPANEL);
  body.box([-3.2, 11.8, -9.2], [3, 2, 3], M.HAZARD, { bevel: 0.4 });
  body.box([3.2, 11.6, -9], [2.6, 1.6, 3.4], M.DARK, { bevel: 0.4 });
  beacon(body, [3.6, 13.2, 4], 0.9, M.GLOWW);
  beacon(body, [-3.6, 13.2, 4], 0.9);
  // Kranarm (dreht/neigt zum Bauziel)
  const turret = m.piece('turret', body, [0, 11, -4]);
  turret.cyl([0, 0, 0], 2.6, 1.6, M.DARK, { seg: 10 });
  turret.box([0, 2.2, 0], [3.4, 2.8, 3.4], M.HAZARD, { bevel: 0.5 });
  const arm = m.piece('sleeve', turret, [0, 3, 0]);
  arm.box([0, 1.2, 4.5], [1.6, 1.6, 10], M.HAZARD, { bevel: 0.35 });
  pipe(arm, [0.9, 1.9, 0], [0.9, 1.9, 9], 0.3, M.DARK);
  arm.box([0, 1.2, 9.8], [2.6, 2.6, 2.4], M.METAL, { bevel: 0.5 });
  const nano = m.piece('nano', arm, [0, 1.2, 11.3]);
  nano.cyl([0, 0, -0.6], 0.8, 1.4, M.GLOW, { axis: 'z', seg: 8 });
  return m;
}

function soldier(t, x, z, rot) {
  const c = Math.cos(rot), s = Math.sin(rot);
  const R = (dx, dz) => [x + dx * c + dz * s, z - dx * s + dz * c];
  const at = (dx, y, dz) => { const r = R(dx, dz); return [r[0], y, r[1]]; };
  t.box(at(-0.9, 2.3, 0), [1.3, 4.6, 1.6], M.DARK, { bevel: 0.3 });
  t.box(at(0.9, 2.3, 0), [1.3, 4.6, 1.6], M.DARK, { bevel: 0.3 });
  t.box(at(-0.9, 0.5, 0.4), [1.5, 1, 2.2], M.HULL2, { bevel: 0.3 });
  t.box(at(0.9, 0.5, 0.4), [1.5, 1, 2.2], M.HULL2, { bevel: 0.3 });
  t.box(at(0, 6.4, 0), [4.2, 4, 2.6], M.HULL, { bevel: 0.6, taper: -0.1 });
  t.box(at(0, 6.8, 1.35), [2.6, 2, 0.4], M.TEAM, { bevel: 0.15 });
  t.box(at(0, 6.4, -2), [3.2, 3.4, 1.6], M.DARK, { bevel: 0.4 });
  t.box(at(-2.6, 7.6, 0), [1.6, 1.4, 2.4], M.TEAM, { bevel: 0.35 });
  t.box(at(2.6, 7.6, 0), [1.6, 1.4, 2.4], M.TEAM, { bevel: 0.35 });
  t.sphere(at(0, 9.4, 0.1), 1.35, M.HULL2, { seg: 8, rings: 6 });
  t.box(at(0, 9.5, 1.15), [1.8, 0.6, 0.4], M.GLOW);
  t.box(at(1.6, 6.3, 2.2), [0.8, 1.1, 4.6], M.DARK, { bevel: 0.2 });
  t.box(at(1.6, 6.6, 4.4), [0.5, 0.5, 1.6], M.METAL);
}

function terranerInfanterie() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  const turret = m.piece('turret', base, [0, 0, 0]);
  soldier(turret, 0, 4, 0);
  soldier(turret, -5, -3, 0.15);
  soldier(turret, 5, -3, -0.15);
  flare(m, turret, 'flare', [1.6, 6.6, 9.4]);
  return m;
}

function terranerScout() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  const pelvis = m.piece('body', base, [0, 13, 0]);
  pelvis.box([0, 0, 0], [7.5, 3, 5], M.DARK, { bevel: 0.6 });
  pelvis.cyl([-4, 0, 0], 1.6, 8, M.METAL, { axis: 'x', seg: 8 });
  leg(m, pelvis, 'leg1', [-4.8, 0, 0], 13, 2.6, M.HULL, { knee: true });
  leg(m, pelvis, 'leg2', [4.8, 0, 0], 13, 2.6, M.HULL, { knee: true });
  const turret = m.piece('turret', pelvis, [0, 1.5, 0]);
  turret.box([0, 3.6, -0.5], [10.5, 5.6, 10], M.HULL, { bevel: 1.2, taper: 0.16, frontMat: M.HULL2 });
  turret.box([0, 4.6, 4.4], [6.4, 2.4, 1.6], M.GLASS, { bevel: 0.5, taper: 0.1 });
  turret.box([0, 6.8, -1.5], [7, 0.8, 5], M.TEAMPANEL);
  vent(turret, [0, 5, -5.6], [6, 3, 1.6]);
  turret.cyl([3, 6.4, -4], 0.25, 5, M.METAL, { seg: 4 });
  beacon(turret, [3, 11.4, -4], 0.5);
  const sleeve = m.piece('sleeve', turret, [0, 3, 2]);
  for (const sx of [-1, 1]) {
    sleeve.box([sx * 6.4, 0, 1], [2.6, 2.8, 6.4], M.HULL2, { bevel: 0.5 });
    sleeve.box([sx * 6.4, 1.6, 0.4], [1.8, 0.6, 3], M.TEAM);
    sleeve.cyl([sx * 6.4, 0, 4], 0.7, 6, M.METAL, { axis: 'z', seg: 8 });
    sleeve.cyl([sx * 6.4, 0, 9], 1.0, 1.4, M.DARK, { axis: 'z', seg: 8 });
  }
  flare(m, sleeve, 'flare1', [-6.4, 0, 10.6]);
  flare(m, sleeve, 'flare2', [6.4, 0, 10.6]);
  return m;
}

function terranerAngriffspanzer() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  const body = m.piece('body', base, [0, 0, 0]);
  treads(body, 9.6, 34, 7, 5.4);
  // Wanne mit geneigter Front
  body.box([0, 9.4, -1.5], [16, 5, 28], M.HULL, { bevel: 1.4, taper: 0.1, taperZ: 0.06, frontMat: M.HULL2 });
  body.box([0, 8.4, 14.2], [14, 3.2, 3.4], M.HULL2, { bevel: 0.8, taper: 0.25, shiftTop: [0, -1.2] });
  body.box([0, 12.2, -12], [13, 1, 5], M.TEAMPANEL);
  vent(body, [-4, 12.2, -12.5], [4, 1.2, 4]);
  vent(body, [4, 12.2, -12.5], [4, 1.2, 4]);
  body.box([-5.6, 12.1, 10.5], [2.4, 0.8, 2.4], M.GLOW, { bevel: 0.3 });
  body.box([5.6, 12.1, 10.5], [2.4, 0.8, 2.4], M.GLOW, { bevel: 0.3 });
  body.box([0, 7.6, -15.6], [12, 3, 1.4], M.HAZARD, { bevel: 0.3 });
  pipe(body, [-6.5, 11.5, -15], [-6.5, 11.5, 5], 0.5, M.DARK);
  // Turm
  const turret = m.piece('turret', body, [0, 12, -1]);
  turret.cyl([0, 0, 0], 7.4, 1.6, M.DARK, { seg: 12, r2: 7 });
  turret.box([0, 3.9, -1], [13, 4.8, 15], M.HULL, { bevel: 1.3, taper: 0.2, topMat: M.LIGHT, frontMat: M.HULL2 });
  turret.box([0, 6.6, -3.5], [7.5, 0.7, 6], M.TEAM, { bevel: 0.2 });
  turret.box([0, 4.2, -9.2], [9, 3.6, 2.6], M.DARK, { bevel: 0.6 });
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 3; i++) turret.cyl([sx * 6.6, 4 + i * 1.3, 1], 0.55, 2, M.HULL2, { axis: 'z', seg: 6 });
  }
  turret.cyl([4.6, 6.4, -6], 1.3, 1.4, M.DARK, { seg: 8 });
  turret.sphere([4.6, 8, -6], 1.1, M.GLASS, { seg: 8, rings: 5 });
  turret.cyl([-4.5, 6.2, -7], 0.22, 6, M.METAL, { seg: 4 });
  const sleeve = m.piece('sleeve', turret, [0, 4, 6]);
  sleeve.box([0, 0, 0.5], [8.4, 4.2, 4.4], M.HULL2, { bevel: 0.9 });
  for (const [name, x] of [['barrel1', -2.2], ['barrel2', 2.2]]) {
    const b = m.piece(name, sleeve, [x, 0, 2.5]);
    b.cyl([0, 0, 0], 1.0, 16, M.METAL, { axis: 'z', seg: 10 });
    b.cyl([0, 0, 5], 1.35, 3, M.DARK, { axis: 'z', seg: 10 });
    b.cyl([0, 0, 14.5], 1.55, 3, M.DARK, { axis: 'z', seg: 10 });
    flare(m, b, name === 'barrel1' ? 'flare1' : 'flare2', [0, 0, 18]);
  }
  return m;
}

function terranerSiege() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  const body = m.piece('body', base, [0, 16, 0]);
  body.box([0, 0, 0], [17, 5, 21], M.HULL2, { bevel: 1.2, taper: 0.08 });
  body.box([0, -3.4, 0], [12, 2, 15], M.DARK, { bevel: 0.6 });
  [[-9.5, -7.5], [9.5, -7.5], [-9.5, 7.5], [9.5, 7.5]].forEach(([x, z], i) => {
    const sx = x > 0 ? 1 : -1;
    const L = m.piece('leg' + (i + 1), body, [x, 0, z]);
    L.sphere([0, 0, 0], 2.2, M.DARK, { seg: 8, rings: 5 });
    L.box([sx * 3.4, 1.2, 0], [7, 2.8, 3], M.HULL, { bevel: 0.6, taper: 0.1 });
    L.sphere([sx * 6.8, 1.2, 0], 1.7, M.METAL, { seg: 8, rings: 4 });
    L.box([sx * 6.8, -6.6, 0], [2.8, 14, 2.8], M.HULL2, { bevel: 0.5, taper: -0.12 });
    pipe(L, [sx * 8.4, -12, 0.8], [sx * 8.4, 0, 0.8], 0.35, M.DARK);
    L.box([sx * 6.8, -15, 0], [5.2, 2, 5.2], M.DARK, { bevel: 0.6, taper: 0.2 });
  });
  const turret = m.piece('turret', body, [0, 2.5, 0]);
  turret.cyl([0, 0, 0], 7, 1.4, M.DARK, { seg: 12 });
  turret.box([0, 4.2, -2], [15.5, 7.4, 17], M.HULL, { bevel: 1.5, taper: 0.15, topMat: M.LIGHT, frontMat: M.HULL2 });
  turret.box([0, 8.1, -6.5], [9, 0.7, 6.5], M.TEAM, { bevel: 0.2 });
  turret.box([-4.8, 8.2, 3.5], [3.4, 1.2, 3.4], M.GLASS, { bevel: 0.4 });
  vent(turret, [0, 5, -10.8], [11, 4, 1.6]);
  turret.cyl([6, 7.6, -8], 0.3, 6, M.METAL, { seg: 4 });
  beacon(turret, [6, 13.6, -8], 0.55, M.GLOWW);
  const sleeve = m.piece('sleeve', turret, [0, 5, 6]);
  sleeve.box([0, 0, 0], [7.4, 7, 6.4], M.HULL2, { bevel: 1.1 });
  sleeve.box([0, 3.7, 0], [4, 0.6, 4], M.HAZARD);
  const barrel = m.piece('barrel1', sleeve, [0, 0.5, 3]);
  barrel.cyl([0, 0, 0], 2.1, 25, M.METAL, { axis: 'z', seg: 12, r2: 1.6 });
  barrel.cyl([0, 0, 2], 2.9, 4, M.DARK, { axis: 'z', seg: 12 });
  for (let i = 0; i < 4; i++) barrel.cyl([0, 0, 9 + i * 1.6], 2.2, 0.6, M.HULL2, { axis: 'z', seg: 12 });
  barrel.cyl([0, 0, 23], 2.6, 4, M.DARK, { axis: 'z', seg: 12, r2: 2.8 });
  flare(m, barrel, 'flare1', [0, 0, 27.5]);
  return m;
}

function terranerBasiskern() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  pad(base, 94, 94, 3);
  // Achteckige Halle hinten, Kuppel, Ringe
  base.cyl([0, 3, -14], 25, 16, M.HULL, { seg: 8, r2: 22, rot: Math.PI / 8, capMat: M.LIGHT, smooth: false });
  base.cyl([0, 19, -14], 18, 7, M.HULL2, { seg: 8, r2: 14, rot: Math.PI / 8, smooth: false });
  base.cyl([0, 18.8, -14], 22.6, 1.2, M.TEAM, { seg: 8, r2: 22.2, rot: Math.PI / 8, noBottom: true, smooth: false });
  base.sphere([0, 26, -14], 11, M.GLASS, { dome: true, seg: 16, rings: 10, squash: 0.62 });
  ring(8, 24, (x, z, a, i) => {
    if (i === 2) return; // Front frei für das Tor
    base.box([x, 9, -14 + z], [5, 9, 5], i % 2 ? M.HULL2 : M.TEAMPANEL, { bevel: 0.8, taper: 0.2 });
    base.box([x * 1.03, 12.4, -14 + z * 1.03], [3, 1, 3], M.GLOW);
  });
  // Seitenflügel
  for (const sx of [-1, 1]) {
    base.box([sx * 34, 10, -20], [22, 14, 40], M.HULL, { bevel: 1.6, taper: 0.1, topMat: M.LIGHT });
    base.box([sx * 34, 17.6, -26], [14, 0.8, 18], M.TEAMPANEL);
    base.box([sx * 34, 8, 0.4], [18, 5, 1.2], M.GLASS, { bevel: 0.3 });
    vent(base, [sx * 34, 18.4, -8], [8, 2, 6]);
    base.cyl([sx * 38, 17, -34], 3.4, 9, M.METAL, { seg: 10, r2: 2.4 });
    base.cyl([sx * 38, 25.6, -34], 2.6, 1.2, M.DARK, { seg: 10 });
    pipe(base, [sx * 24, 6, -30], [sx * 24, 6, 4], 0.9, M.DARK);
  }
  // Antennenmast mit Radar
  base.cyl([18, 17, -36], 1, 24, M.METAL, { seg: 6, r2: 0.5 });
  const spinner = m.piece('spinner', base, [18, 41, -36]);
  spinner.box([0, 0, 0], [12, 0.8, 1.6], M.LIGHT, { bevel: 0.2 });
  spinner.box([0, 0.9, 0], [2, 1.2, 2], M.GLOW);
  beacon(base, [-18, 26, -36], 0.9, M.GLOWW);
  // Landefeld vorne über der Durchfahrt
  base.box([0, 3.4, 30], [44, 0.8, 32], M.HAZARD, { bevel: 0.3 });
  base.box([0, 3.9, 30], [38, 0.6, 26], M.PAD);
  ring(8, 15, (x, z) => base.box([x, 4.3, 30 + z], [1.2, 0.4, 1.2], M.GLOW));
  m.piece('buildspot', base, [0, 4, 30]);
  for (const sx of [-1, 1]) {
    base.box([sx * 24, 12, 22], [3.4, 18, 3.4], M.HULL2, { bevel: 0.6 });
    base.box([sx * 24, 21.5, 22], [5, 2, 5], M.DARK, { bevel: 0.5 });
    m.piece(sx < 0 ? 'nano1' : 'nano2', base, [sx * 22, 23, 24]).cyl([0, -1, 0], 1.5, 2, M.GLOW, { seg: 8 });
  }
  return m;
}

function terranerGenerator() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  pad(base, 62, 62, 2.5);
  base.cyl([0, 2.5, 0], 20, 6, M.HULL2, { seg: 16, r2: 18 });
  base.cyl([0, 8.3, 0], 18.4, 1, M.TEAM, { seg: 16, noBottom: true });
  // Kühltürme in den Ecken
  for (const [px, pz] of [[21, 21], [-21, 21], [21, -21], [-21, -21]]) {
    base.cyl([px, 2.5, pz], 5.6, 16, M.HULL, { seg: 12, r2: 4.2, capMat: M.DARK });
    base.cyl([px, 18.5, pz], 4.4, 2, M.HULL2, { seg: 12, r2: 4.8, capMat: M.DARK });
  }
  for (const [x, z] of [[21, 21], [-21, 21], [21, -21], [-21, -21]]) {
    base.cyl([x, 10.6, z], 5.1, 1.2, M.GLOW, { seg: 12, r2: 4.9, noTop: true, noBottom: true });
    pipe(base, [x * 0.5, 6, z], [x, 6, z], 0.9, M.METAL);
  }
  // Reaktorkern mit Leuchtringen
  base.cyl([0, 8.5, 0], 9, 16, M.DARK, { seg: 14, r2: 7 });
  for (let k = 0; k < 3; k++) base.cyl([0, 11 + k * 4.2, 0], 9.2 - k * 0.6, 1.2, M.GLOW, { seg: 14, noBottom: true, noTop: true });
  const spinner = m.piece('spinner', base, [0, 25, 0]);
  spinner.cyl([0, 0, 0], 12, 1.6, M.METAL, { seg: 16 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU;
    spinner.box([Math.cos(a) * 7, 1.6, Math.sin(a) * 7], [3, 1.6, 9], M.HULL, { bevel: 0.4 });
  }
  base.sphere([0, 29, 0], 4.6, M.GLOWW, { seg: 12, rings: 8 });
  vent(base, [0, 4.5, 26], [14, 4, 4]);
  return m;
}

function terranerBergwerk() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  pad(base, 62, 62, 2.5);
  // Bohrturm über dem Schacht
  base.cyl([0, 2.5, 0], 11, 2, M.HAZARD, { seg: 12 });
  for (const [x, z] of [[-8, -8], [8, -8], [-8, 8], [8, 8]]) base.box([x, 18, z], [2, 31, 2], M.METAL, { shiftTop: [-x * 0.55, -z * 0.55], bevel: 0.3 });
  for (const y of [10, 20]) {
    const s = 16 - (y / 33) * 8.8 * 2;
    base.box([0, y, 0], [s + 2, 1, s + 2], M.HULL2, { bevel: 0.3 });
  }
  base.box([0, 34, 0], [8, 3, 8], M.DARK, { bevel: 0.6 });
  beacon(base, [0, 35.5, 0], 0.8, M.GLOWW);
  const spinner = m.piece('spinner', base, [0, 4.5, 0]);
  spinner.cyl([0, 0, 0], 5, 28, M.DARK, { seg: 10, r2: 3 });
  for (let k = 0; k < 4; k++) spinner.box([0, 4 + k * 6, 0], k % 2 ? [3, 2, 12] : [12, 2, 3], M.METAL, { bevel: 0.3 });
  // Aufbereitung und Förderband
  base.box([-19, 11, -19], [20, 17, 20], M.HULL, { bevel: 1.4, taper: 0.1, topMat: M.LIGHT });
  base.box([-19, 19.8, -19], [12, 0.8, 12], M.TEAMPANEL);
  vent(base, [-19, 12, -8.6], [12, 6, 1.2]);
  base.box([19, 8, -18], [16, 11, 22], M.HULL2, { bevel: 1, topMat: M.HAZARD });
  base.box([19, 6, 14], [18, 5, 26], M.TRACK, { bevel: 0.6 });
  base.box([19, 9.2, 14], [14, 2, 22], M.GLOW, { bevel: 0.4 });
  pipe(base, [-9, 14, -19], [9, 14, -19], 1.4, M.METAL);
  pipe(base, [-19, 4, -9], [-19, 4, 12], 1.1, M.DARK);
  return m;
}

function terranerWerkstatt() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  pad(base, 94, 94, 3);
  // Zwei Hallen links/rechts der Durchfahrt
  for (const sx of [-1, 1]) {
    base.box([sx * 36, 15, -6], [20, 24, 80], M.HULL, { bevel: 1.6, taper: 0.06, topMat: M.LIGHT });
    base.box([sx * 36, 27.4, -22], [14, 0.8, 30], M.TEAMPANEL);
    for (let k = 0; k < 4; k++) base.box([sx * 46.1, 17, -36 + k * 18], [0.8, 4, 10], M.GLASS);
    base.box([sx * 26, 9, 30], [1.6, 12, 18], M.HAZARD, { bevel: 0.3 });
    vent(base, [sx * 36, 28.4, 10], [10, 2, 10]);
    base.box([sx * 26.4, 20, -6], [1.2, 3, 70], M.METAL);
  }
  // Rückwand und Dachträger über der Bahn
  base.box([0, 18, -42], [52, 30, 8], M.HULL2, { bevel: 1.4, frontMat: M.DARK });
  base.box([0, 31, -42], [44, 1.2, 6], M.TEAM, { bevel: 0.3 });
  for (const z of [-20, 4, 28]) base.box([0, 31, z], [54, 3, 3.2], M.METAL, { bevel: 0.6 });
  base.box([0, 3.4, 4], [48, 0.8, 88], M.PAD);
  for (let k = 0; k < 6; k++) base.box([0, 3.9, -30 + k * 14], [2, 0.3, 7], M.GLOW);
  base.box([0, 3.9, 44], [48, 0.4, 5], M.HAZARD);
  m.piece('buildspot', base, [0, 4, 0]);
  // Laufkran
  const crane = m.piece('spinner', base, [0, 33, -8]);
  crane.box([0, 0, 0], [8, 3, 6], M.HAZARD, { bevel: 0.6 });
  crane.box([0, -3, 0], [2, 4, 2], M.DARK);
  for (const [i, x, z] of [[1, -24, -20], [2, 24, -20], [3, -24, 16], [4, 24, 16]]) {
    base.box([x, 26, z], [4, 3, 4], M.DARK, { bevel: 0.5 });
    m.piece('nano' + i, base, [x, 24.5, z]).cyl([0, -1, 0], 1.3, 1.5, M.GLOW, { seg: 8 });
  }
  return m;
}

// ---------- Heliopathen: organisch-solare Formen, Bernstein und Rosé ----------
function tentacles(p, n, r, y, len, mat, thick) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + 0.3;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    p.cyl([x * 1.2, y - len, z * 1.2], thick * 0.35, len * 0.55, mat, { seg: 7, r2: thick * 0.7 });
    p.cyl([x * 1.05, y - len * 0.45, z * 1.05], thick * 0.7, len * 0.5, mat, { seg: 7, r2: thick });
    p.sphere([x * 1.2, y - len, z * 1.2], thick * 0.5, M.GLOW, { seg: 6, rings: 4 });
  }
}

function helioBrutwart() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  const body = m.piece('body', base, [0, 0, 0]);
  tentacles(body, 6, 5.4, 9.5, 9, M.ORGANIC, 1.8);
  body.sphere([0, 13, 0], 8, M.ORGANIC, { seg: 14, rings: 9, squash: 0.78 });
  body.sphere([0, 15.5, -0.8], 7, M.ORGANIC2, { dome: true, seg: 14, rings: 8, squash: 0.62 });
  body.ring([0, 15.2, -0.8], 6.8, 0.6, M.HULL, { seg: 14 });
  body.sphere([0, 19.4, -1.5], 2.6, M.TEAM, { dome: true, seg: 10, rings: 6, squash: 0.5 });
  for (const sx of [-1, 1]) body.cyl([sx * 3, 18, -4], 0.5, 5, M.HULL, { seg: 6, r2: 0.15 });
  const turret = m.piece('turret', body, [0, 13, 0]);
  turret.sphere([0, 0, 6.4], 2.8, M.GLOWW, { seg: 10, rings: 7 });
  turret.ring([0, 0, 6.1], 2.9, 0.5, M.HULL, { seg: 10, axis: 'z' });
  const sleeve = m.piece('sleeve', turret, [0, 0, 6]);
  m.piece('nano', sleeve, [0, 0, 3]).box([0, 0, 0], [0.4, 0.4, 0.4], M.GLOW);
  return m;
}

function helioKrieger() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  const body = m.piece('body', base, [0, 0, 0]);
  leg(m, body, 'leg1', [-3.1, 7.5, 0], 7.5, 2.2, M.ORGANIC2, { knee: true, foot: M.HULL });
  leg(m, body, 'leg2', [3.1, 7.5, 0], 7.5, 2.2, M.ORGANIC2, { knee: true, foot: M.HULL });
  const turret = m.piece('turret', body, [0, 7.5, 0]);
  turret.sphere([0, 4, -0.8], 4.8, M.ORGANIC, { seg: 12, rings: 8, squash: 1.15 });
  turret.sphere([0, 5, 1.4], 4.2, M.HULL, { dome: true, seg: 12, rings: 8, squash: 1.2, stretch: 1.1 });
  turret.box([0, 5.8, 4.6], [3.6, 2, 0.6], M.TEAM, { bevel: 0.25 });
  turret.sphere([0, 10.2, 0], 2.4, M.HULL2, { seg: 10, rings: 6, squash: 1.1 });
  turret.box([0, 10.4, 2.1], [2.4, 0.7, 0.5], M.GLOW);
  turret.cyl([0, 12, -0.6], 0.8, 3, M.HULL, { seg: 6, r2: 0 });
  // Arm mit Strahler rechts, Klinge links
  turret.sphere([4.6, 7, 0], 1.7, M.ORGANIC2, { seg: 8, rings: 5 });
  turret.cyl([4.6, 7, -1], 1.3, 9, M.ORGANIC2, { axis: 'z', seg: 8, r2: 0.9 });
  turret.cyl([4.6, 7, 7.5], 1.4, 1.6, M.GLOW, { axis: 'z', seg: 8, r2: 0.6 });
  turret.sphere([-4.6, 7, 0], 1.7, M.ORGANIC2, { seg: 8, rings: 5 });
  turret.box([-4.8, 5, 3], [0.6, 2, 7], M.HULL, { taper: 0.5, bevel: 0.2 });
  for (let i = 0; i < 3; i++) turret.cyl([-1.8 + i * 1.8, 5, -4.4], 0.5, 4, M.ORGANIC, { seg: 6, r2: 0.15, axis: 'y' });
  flare(m, turret, 'flare', [4.6, 7, 9.6]);
  return m;
}

function helioSonnenspeer() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  const body = m.piece('body', base, [0, 0, 0]);
  leg(m, body, 'leg1', [-2.4, 10, 0], 10, 1.8, M.HULL2, { knee: true, foot: M.HULL });
  leg(m, body, 'leg2', [2.4, 10, 0], 10, 1.8, M.HULL2, { knee: true, foot: M.HULL });
  const turret = m.piece('turret', body, [0, 10, 0]);
  turret.cyl([0, 0, 0], 3.2, 8, M.ORGANIC, { seg: 10, r2: 2.4 });
  turret.sphere([0, 7.5, 0.6], 3.6, M.HULL, { seg: 12, rings: 8, squash: 1.1 });
  turret.box([0, 7.8, 3.8], [2.6, 1.6, 0.5], M.TEAM, { bevel: 0.2 });
  turret.sphere([0, 12.2, 0], 2.2, M.HULL2, { seg: 10, rings: 6, squash: 1.4 });
  turret.cyl([0, 14.8, 0], 1.4, 4, M.CRYSTAL, { seg: 6, r2: 0 });
  // Sonnenkragen
  ring(7, 3.4, (x, z) => turret.box([x, 9.4, z - 1.4], [0.8, 0.5, 3.4], M.GLOW, { taper: 0.6 }));
  turret.ring([0, 9.2, -0.6], 3.8, 0.4, M.HULL, { seg: 12 });
  const sleeve = m.piece('sleeve', turret, [3.8, 7, 0]);
  sleeve.sphere([0, 0, 0], 1.3, M.ORGANIC2, { seg: 8, rings: 5 });
  sleeve.cyl([0, 0, -8], 0.55, 26, M.METAL, { axis: 'z', seg: 8 });
  sleeve.cyl([0, 0, 2], 1.0, 2, M.HULL, { axis: 'z', seg: 8 });
  sleeve.cyl([0, 0, 17], 1.3, 5, M.CRYSTAL, { axis: 'z', seg: 6, r2: 0 });
  sleeve.ring([0, 0, 16.6], 1.5, 0.35, M.GLOW, { seg: 8, axis: 'z' });
  flare(m, sleeve, 'flare', [0, 0, 22.5]);
  return m;
}

function helioExolaufer() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  const body = m.piece('body', base, [0, 18, 0]);
  body.sphere([0, 0, 0], 13, M.ORGANIC, { seg: 16, rings: 10, squash: 0.55, stretch: 0.9 });
  body.ring([0, 0.5, 0], 11.6, 1.2, M.HULL2, { seg: 16 });
  for (let i = 0; i < 6; i++) {
    const side = i % 2 ? 1 : -1, row = Math.floor(i / 2) - 1;
    const L = m.piece('leg' + (i + 1), body, [side * 9.5, 0, row * 8.5]);
    L.sphere([0, 0, 0], 2.2, M.ORGANIC2, { seg: 8, rings: 5 });
    L.box([side * 5.6, 3, 0], [11, 2.8, 2.8], M.HULL, { taper: 0.25, bevel: 0.6, shiftTop: [0, 0] });
    L.sphere([side * 11.5, 3.4, 0], 2, M.ORGANIC2, { seg: 8, rings: 5 });
    L.box([side * 12.4, -7.5, 0], [2.4, 20, 2.4], M.HULL2, { taper: 0.45, bevel: 0.4, shiftTop: [side * -1.2, 0] });
    L.cyl([side * 12.8, -18, 0], 0.6, 1.4, M.GLOW, { seg: 6 });
  }
  const turret = m.piece('turret', body, [0, 4.5, 0]);
  turret.sphere([0, 0, -1.5], 11, M.HULL, { dome: true, seg: 16, rings: 10, squash: 0.75 });
  for (let k = 0; k < 3; k++) turret.ring([0, 1 + k * 2.6, -1.5], 10.6 - k * 1.9 - k * k * 0.5, 0.45, k === 1 ? M.TEAM : M.GLOW, { seg: 16 });
  turret.sphere([0, 7.6, -3], 3.2, M.TEAM, { dome: true, seg: 10, rings: 6, squash: 0.5 });
  ring(5, 1, (x, z, a, i) => turret.cyl([-6 + i * 3, 3.6, -11], 0.8, 3, M.GLOW, { seg: 6, r2: 0.2 }));
  const sleeve = m.piece('sleeve', turret, [0, 3, 8]);
  sleeve.sphere([0, 0, 0], 4.4, M.HULL2, { seg: 12, rings: 8 });
  const barrel = m.piece('barrel1', sleeve, [0, 0, 2]);
  barrel.cyl([0, 0, 0], 2.4, 16, M.ORGANIC2, { axis: 'z', seg: 10, r2: 1.6 });
  for (let k = 0; k < 3; k++) barrel.ring([0, 0, 4 + k * 4], 2.2 - k * 0.25, 0.45, M.HULL, { seg: 10, axis: 'z' });
  barrel.cyl([0, 0, 14], 2.6, 3, M.GLOW, { axis: 'z', seg: 10, r2: 2.0 });
  flare(m, barrel, 'flare1', [0, 0, 17.5]);
  return m;
}

function helioDruckkern() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  pad(base, 94, 94, 2.5, M.PAD);
  base.cyl([0, 2.5, -12], 30, 4, M.HULL2, { seg: 20, r2: 29 });
  base.sphere([0, 6.5, -12], 27, M.HULL, { dome: true, seg: 20, rings: 12, squash: 0.68 });
  for (let k = 0; k < 3; k++) base.ring([0, 10 + k * 5.2, -12], 26.2 - k * 3.4 - k * k * 0.9, 0.8, k === 1 ? M.TEAM : M.GLOW, { seg: 20 });
  // Rippen
  ring(8, 1, (x, z, a) => {
    for (let k = 0; k < 4; k++) {
      const t = (k + 0.5) / 4, th = t * Math.PI / 2;
      const r = Math.cos(th) * 27.3, y = 6.5 + Math.sin(th) * 27 * 0.68;
      base.box([Math.cos(a) * r, y, -12 + Math.sin(a) * r], [2.2, 2.2, 2.2], M.ORGANIC2, { bevel: 0.6 });
    }
  });
  base.sphere([0, 24, -12], 8, M.ORGANIC, { seg: 14, rings: 9 });
  const spinner = m.piece('spinner', base, [0, 31, -12]);
  spinner.cyl([0, 0, 0], 2.4, 10, M.GLOWW, { seg: 8, r2: 0 });
  ring(3, 6, (x, z) => spinner.box([x, 2.5, z], [2, 5, 2], M.CRYSTAL, { taper: 0.7 }));
  spinner.ring([0, 1, 0], 6, 0.4, M.HULL, { seg: 12 });
  // Seitliche Brutkammern
  for (const sx of [-1, 1]) {
    base.sphere([sx * 36, 2.5, -30], 9.5, M.ORGANIC, { dome: true, seg: 12, rings: 8, squash: 1.0 });
    base.ring([sx * 36, 5, -30], 9.2, 0.7, M.HULL, { seg: 12 });
    base.cyl([sx * 36, 11.5, -30], 2.2, 6, M.CRYSTAL, { seg: 6, r2: 0 });
    pipe(base, [sx * 26, 4.5, -30], [sx * 18, 4.5, -30], 1.4, M.ORGANIC2);
  }
  // Landeplatz vorne
  base.cyl([0, 2.5, 30], 18, 1, M.HULL2, { seg: 20 });
  base.ring([0, 3.6, 30], 16, 0.6, M.GLOW, { seg: 20 });
  base.cyl([0, 3.4, 30], 14, 0.5, M.PAD, { seg: 20 });
  m.piece('buildspot', base, [0, 4, 30]);
  for (const sx of [-1, 1]) {
    base.cyl([sx * 26, 2.5, 18], 2.2, 14, M.HULL, { seg: 8, r2: 1.4 });
    base.cyl([sx * 26, 16, 18], 1.4, 3, M.HULL, { seg: 8, r2: 2.8 });
    m.piece(sx < 0 ? 'nano1' : 'nano2', base, [sx * 26, 20, 18]).sphere([0, 0, 0], 2, M.GLOWW, { seg: 8, rings: 5 });
  }
  return m;
}

function helioKoronasammler() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  pad(base, 62, 62, 2.5);
  base.sphere([0, 2.5, 0], 15, M.ORGANIC, { dome: true, seg: 16, rings: 10, squash: 0.5 });
  base.ring([0, 3.5, 0], 14.6, 0.8, M.HULL, { seg: 16 });
  base.cyl([0, 8, 0], 3.4, 20, M.HULL2, { seg: 10, r2: 2.2 });
  // Sammelstacheln
  ring(6, 21, (x, z, a, i) => {
    base.cyl([x, 2.5, z], 2.6, 14, i % 2 ? M.HULL : M.ORGANIC2, { seg: 8, r2: 0.7 });
    base.sphere([x, 17, z], 1.5, M.GLOW, { seg: 8, rings: 5 });
  });
  // Schirm
  const spinner = m.piece('spinner', base, [0, 27, 0]);
  spinner.cyl([0, 0, 0], 4, 2.2, M.HULL, { seg: 16, r2: 16 });
  spinner.cyl([0, 2.2, 0], 16, 0.6, M.CRYSTAL, { seg: 16, r2: 15.4, noBottom: true });
  ring(8, 10, (x, z) => spinner.box([x, 2.8, z], [1, 0.6, 1], M.GLOWW));
  base.sphere([0, 33, 0], 4.2, M.GLOWW, { seg: 12, rings: 8 });
  base.sphere([0, 2.5, 22], 4, M.TEAM, { dome: true, seg: 10, rings: 6, squash: 0.6 });
  return m;
}

function helioSchoepfstelle() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  pad(base, 62, 62, 2.5);
  base.cyl([0, 2.5, 0], 14, 4, M.HULL2, { seg: 16, r2: 12 });
  base.ring([0, 6.5, 0], 12, 0.6, M.GLOW, { seg: 16 });
  for (const sx of [-1, 1]) {
    base.sphere([sx * 18, 9, -14], 7.5, M.ORGANIC, { seg: 12, rings: 8, squash: 1.15 });
    base.sphere([sx * 18, 15, -14], 3.8, M.TEAM, { dome: true, seg: 10, rings: 6, squash: 0.6 });
    pipe(base, [sx * 10, 4, -14], [sx * 4, 4, -14], 1.4, M.ORGANIC2);
  }
  const spinner = m.piece('spinner', base, [0, 6.5, 0]);
  spinner.cyl([0, 0, 0], 8.5, 11, M.HULL, { seg: 12, r2: 6 });
  ring(4, 8.5, (x, z) => spinner.box([x, 7, z], [2.6, 12, 2.6], M.METAL, { taper: 0.5, bevel: 0.4 }));
  spinner.ring([0, 11, 0], 6.2, 0.6, M.HULL2, { seg: 12 });
  base.sphere([0, 21, 0], 3.8, M.GLOW, { seg: 10, rings: 7 });
  base.sphere([15, 2.5, 18], 9, M.ORGANIC2, { dome: true, seg: 12, rings: 8, squash: 0.7 });
  base.cyl([15, 8, 18], 2, 4, M.CRYSTAL, { seg: 6, r2: 0 });
  return m;
}

function helioExoschmiede() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  pad(base, 94, 94, 2.5);
  // Bogenschale über der Bahn, doppelseitig, mit Rippen
  const seg = 10, RX = 34, RY = 32;
  for (let i = 0; i < seg; i++) {
    const a0 = Math.PI * (i / seg), a1 = Math.PI * ((i + 1) / seg);
    const p0 = [Math.cos(a0) * RX, Math.sin(a0) * RY], p1 = [Math.cos(a1) * RX, Math.sin(a1) * RY];
    for (const [z0, z1] of [[-40, -14], [-14, 12]]) {
      const q = [[p0[0], p0[1] + 2.5, z0], [p1[0], p1[1] + 2.5, z0], [p1[0], p1[1] + 2.5, z1], [p0[0], p0[1] + 2.5, z1]];
      base.face(q, i === 4 || i === 5 ? M.TEAM : M.HULL);
      base.face(q.slice().reverse(), M.ORGANIC);
    }
    for (const z of [-40, -14, 12]) {
      base.box([(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2 + 2.5, z], [Math.abs(p1[0] - p0[0]) + 2.6, Math.abs(p1[1] - p0[1]) + 2.6, 3.4], M.HULL2, { bevel: 0.8 });
    }
  }
  base.box([0, 3.2, 2], [44, 1.2, 84], M.PAD, { bevel: 0.4 });
  for (let k = 0; k < 5; k++) base.ring([0, 3.9, -30 + k * 14], 4, 0.4, M.GLOW, { seg: 10 });
  // Hintere Kammer
  base.cyl([0, 2.5, -44], 10, 10, M.HULL2, { seg: 12, r2: 7 });
  base.sphere([0, 14, -44], 5.4, M.GLOWW, { seg: 12, rings: 8 });
  // Brutkuppeln an den Ecken vorne (ausserhalb der Durchfahrt)
  for (const sx of [-1, 1]) {
    base.sphere([sx * 38, 2.5, 34], 8, M.ORGANIC, { dome: true, seg: 12, rings: 8, squash: 1.2 });
    base.ring([sx * 38, 4.5, 34], 7.8, 0.6, M.HULL, { seg: 12 });
    base.cyl([sx * 38, 11.5, 34], 1.8, 6, M.CRYSTAL, { seg: 6, r2: 0 });
  }
  m.piece('buildspot', base, [0, 4, 0]);
  const sp = m.piece('spinner', base, [0, 33, -14]);
  sp.sphere([0, 0, 0], 3, M.CRYSTAL, { seg: 8, rings: 5 });
  sp.ring([0, 0, 0], 4.6, 0.35, M.GLOW, { seg: 10 });
  m.piece('nano1', base, [-22, 26, -14]).sphere([0, 0, 0], 2.2, M.GLOWW, { seg: 8, rings: 5 });
  m.piece('nano2', base, [22, 26, -14]).sphere([0, 0, 0], 2.2, M.GLOWW, { seg: 8, rings: 5 });
  return m;
}

const BUILDERS = {
  terraner_pioniere: terranerPioniere,
  terraner_infanterie: terranerInfanterie,
  terraner_scout: terranerScout,
  terraner_angriffspanzer: terranerAngriffspanzer,
  terraner_siege: terranerSiege,
  terraner_basiskern: terranerBasiskern,
  terraner_generator: terranerGenerator,
  terraner_bergwerk: terranerBergwerk,
  terraner_werkstatt: terranerWerkstatt,
  heliopathen_brutwart: helioBrutwart,
  heliopathen_krieger: helioKrieger,
  heliopathen_sonnenspeer: helioSonnenspeer,
  heliopathen_exolaufer: helioExolaufer,
  heliopathen_basiskern: helioDruckkern,
  heliopathen_generator: helioKoronasammler,
  heliopathen_bergwerk: helioSchoepfstelle,
  heliopathen_werkstatt: helioExoschmiede
};

module.exports = { BUILDERS, atlas, M, PALETTES };
