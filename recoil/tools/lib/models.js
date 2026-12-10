// Prozedurale Modelle für den Recoil-Versuch (eigene Entwürfe, keine fremden Assets).
// Jede Funktion baut ein Modell aus gefasten Quadern, glatten Zylindern, Kugeln, Ringen und Prismen.
// Teilenamen folgen der Konvention, die das Einheitenskript scripts/planx_unit.lua erwartet:
//   base (Wurzel), body, turret (dreht zur Zielrichtung), sleeve (neigt), barrel*/flare* (Mündungen),
//   leg1…leg6 (Laufanimation), nano* (Baustrahl), buildspot (Fabrikausgang), spinner (dreht dauernd)
// Gebäude passen in ihre Grundfläche: Basiskern und Werkstatt 96 × 96 Elmos, die übrigen 64 × 64.
// Die Durchfahrt der Fabriken (x −24…24, nach +z) bleibt frei.
'use strict';
const { Model, norm, cross, add, scale } = require('./s3o');
const { atlas, M, PALETTES } = require('./atlas');

const TAU = Math.PI * 2;

// ---------- Hilfen ----------
function ring(n, r, f) { for (let i = 0; i < n; i++) { const a = (i / n) * TAU; f(Math.cos(a) * r, Math.sin(a) * r, a, i); } }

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

// ---------- Formhilfen für Gliedmassen, Tentakel und Klauen ----------
function bez(a, b, c, n) {
  const out = [];
  for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; out.push([0, 1, 2].map((k) => u * u * a[k] + 2 * u * t * b[k] + t * t * c[k])); }
  return out;
}
function bez3(a, b, c, d, n) {
  const out = [];
  for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; out.push([0, 1, 2].map((k) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k])); }
  return out;
}
function lerpR(n, r0, r1, pw) { const out = []; for (let i = 0; i < n; i++) out.push(r0 + (r1 - r0) * Math.pow(i / (n - 1), pw || 1)); return out; }

// Tentakel: Gewebeschlauch mit Panzerbändern (Heliopathen)
function tentacle(p, pts, r0, r1, opt) {
  opt = opt || {};
  const rad = lerpR(pts.length, r0, r1, opt.pow || 1);
  p.tube(pts, rad, M.ORGANIC, { seg: opt.seg || 7 });
  const every = opt.bands || 0;
  if (every) for (let i = 1; i < pts.length - 2; i += every) {
    p.along(pts[i], pts[i + 1], null, (q, len) => q.cyl([0, 0, len * 0.15], rad[i] * 1.18, len * 0.55, opt.bandMat != null ? opt.bandMat : M.HULL2, { axis: 'z', seg: 7, r2: rad[i + 1] * 1.12 }));
  }
}

// Gebogene Klauen: n Finger um die Richtung dir, aufgefächert
function claws(p, at, dir, size, n, mat, spread) {
  const d = norm(dir);
  const side = norm(cross(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d)), up = cross(d, side);
  for (let i = 0; i < n; i++) {
    const a = n === 1 ? 0 : ((i / (n - 1)) - 0.5) * (spread || 1.6);
    const s = add(scale(side, Math.sin(a)), scale(up, Math.cos(a) * 0.35));
    const p0 = at, p1 = add(at, add(scale(d, size * 0.55), scale(s, size * 0.35))), p2 = add(at, add(scale(d, size * 0.95), add(scale(s, size * 0.2), scale(up, -size * 0.45))));
    p.tube(bez(p0, p1, p2, 4), lerpR(5, size * 0.16, size * 0.015, 1.2), mat != null ? mat : M.METAL, { seg: 5 });
  }
}

// Blaue Lichtleiste (Terraner): dunkler Rahmen mit Leuchtpunkten, an der Vorderseite (+z) einer Fläche bei z
function lights(p, c, n, w, h, step) {
  p.box([c[0], c[1], c[2] - 0.15], [n * step + 0.5, h + 0.5, 0.4], M.DARK, { bevel: 0.1 });
  for (let i = 0; i < n; i++) p.box([c[0] + (i - (n - 1) / 2) * step, c[1], c[2] + 0.1], [w, h, 0.25], M.GLOW);
}

// Kettenlaufwerk im Stil der Konzeptbilder: Laufrollen unten sichtbar, gepanzerte Schürze darüber
function trackPod(p, x, len, h, w) {
  for (const sx of [-1, 1]) {
    const cx = sx * x;
    p.box([cx, h * 0.5, 0], [w, h, len], M.TRACK, { bevel: h * 0.3 });
    const n = Math.max(4, Math.round(len / (h * 0.62)));
    for (let i = 0; i < n; i++) {
      const z = -len / 2 + h * 0.55 + (i * (len - h * 1.1)) / (n - 1);
      const rr = i === 0 || i === n - 1 ? h * 0.36 : h * 0.3;
      p.cyl([sx > 0 ? cx + w / 2 - 0.05 : cx - w / 2 - 0.55, rr + 0.25, z], rr, 0.6, M.METAL, { axis: 'x', seg: 8, capMat: M.DARK });
    }
    // Schürze aus drei Platten mit Fasen und Kennzeichen
    p.box([cx + sx * 0.5, h * 0.98, 0], [w * 0.75, h * 0.6, len * 0.92], M.HULL, { bevel: 0.6, taperZ: 0.05 });
    for (let k = -1; k <= 1; k++) p.box([cx + sx * (w * 0.42 + 0.35), h * 0.98, k * len * 0.3], [0.6, h * 0.48, len * 0.27], k ? M.HULL2 : M.HULL, { bevel: 0.2 });
  }
}

// ---------- Terraner: dunkles Geschützmetall, kantige Panzerung, blaue Lichter, gelbe Kennzeichen ----------
function terranerPioniere() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  const body = m.piece('body', base, [0, 0, 0]);
  trackPod(body, 6.8, 24, 5, 3.6);
  body.box([0, 7.8, -1.5], [11, 4.4, 21], M.HULL2, { bevel: 1, taper: 0.06 });
  // gepanzerte Kabine vorne mit Sichtschlitzen
  body.box([0, 11.6, 5.2], [9.4, 3.8, 7.4], M.HULL, { bevel: 1, taper: 0.2, shiftTop: [0, -1] });
  lights(body, [0, 11.6, 8.7], 3, 1.6, 0.7, 2.1);
  body.box([0, 6.6, 10.2], [11.4, 2.4, 1.6], M.HULL, { bevel: 0.5 });
  for (const sx of [-1, 1]) body.box([sx * 4.2, 7.1, 11.05], [1.4, 0.7, 0.3], M.GLOWW);
  // Ladefläche mit Bauteilen und Kisten
  body.box([0, 10.4, -6.5], [10, 0.8, 9], M.DARK, { bevel: 0.2 });
  body.box([-3, 11.8, -9], [3.2, 2, 3.2], M.HULL, { bevel: 0.4 });
  body.box([3, 11.5, -9.2], [3, 1.4, 3.4], M.HAZARD, { bevel: 0.3 });
  body.cyl([0, 10.8, -11.4], 0.7, 4, M.METAL, { seg: 6 });
  beacon(body, [0, 14.8, -11.4], 0.6, M.GLOWW);
  // Kranarm
  const turret = m.piece('turret', body, [0, 11, -4]);
  turret.cyl([0, 0, 0], 2.6, 1.4, M.DARK, { seg: 10 });
  turret.box([0, 2.1, 0], [3.6, 2.8, 3.6], M.HULL, { bevel: 0.5 });
  const arm = m.piece('sleeve', turret, [0, 3, 0]);
  arm.box([0, 1.2, 4.5], [1.8, 1.8, 10], M.HULL2, { bevel: 0.35 });
  arm.box([0, 2.2, 3], [1.9, 0.3, 4], M.HAZARD);
  pipe(arm, [0.95, 1.9, 0], [0.95, 1.9, 9], 0.3, M.METAL);
  arm.box([0, 1.2, 9.8], [2.8, 2.8, 2.4], M.DARK, { bevel: 0.5 });
  const nano = m.piece('nano', arm, [0, 1.2, 11.3]);
  nano.cyl([0, 0, -0.6], 0.8, 1.4, M.GLOW, { axis: 'z', seg: 8 });
  return m;
}

// Konvent-Marine in Körperpanzerung, gerade Proportionen (etwa 9 Elmos gross), Gewehr im Anschlag
function marine(p, o, rot) {
  const c = Math.cos(rot), s = Math.sin(rot);
  p.frame(o, [c, 0, -s], [0, 1, 0], [s, 0, c], (q) => {
    for (const [sx, fz] of [[-1, 0.7], [1, -0.5]]) {
      const hip = [sx * 0.62, 4.3, 0], knee = [sx * 0.68, 2.35, fz + 0.3], ank = [sx * 0.68, 0.55, fz - 0.15];
      q.beam(hip, knee, 1.0, 1.1, M.HULL2, { bevel: 0.25 });
      q.beam(knee, ank, 0.9, 1.0, M.HULL, { bevel: 0.25 });
      q.box([knee[0], knee[1], knee[2] + 0.45], [0.9, 0.8, 0.5], M.HULL2, { bevel: 0.15 });
      q.box([ank[0], 0.3, ank[2] + 0.3], [1.0, 0.6, 1.7], M.DARK, { bevel: 0.2 });
    }
    q.box([0, 4.55, 0], [2.0, 0.9, 1.25], M.DARK, { bevel: 0.25 });
    q.box([0, 5.9, 0.05], [2.3, 2.1, 1.45], M.HULL, { bevel: 0.35, taper: -0.12 });
    q.box([0, 6.2, 0.8], [1.5, 1.0, 0.25], M.TEAM, { bevel: 0.08 });
    q.box([0, 6.0, -1.05], [1.8, 2.1, 0.9], M.HULL2, { bevel: 0.25 });
    q.cyl([0.55, 7.0, -1.2], 0.08, 2.0, M.METAL, { seg: 4 });
    for (const sx of [-1, 1]) q.box([sx * 1.35, 6.75, 0], [0.9, 0.7, 1.4], M.HULL, { bevel: 0.22, taper: 0.2 });
    q.box([0, 7.15, 0.05], [0.6, 0.35, 0.6], M.DARK);
    q.sphere([0, 7.75, 0.05], 0.62, M.HULL2, { seg: 8, rings: 6, squash: 1.12 });
    q.box([0, 7.8, 0.52], [0.85, 0.24, 0.2], M.GLOW);
    // Arme zum Gewehr
    q.beam([1.35, 6.5, 0], [1.2, 5.4, 0.9], 0.62, 0.62, M.HULL2, { bevel: 0.15 });
    q.beam([1.2, 5.4, 0.9], [0.45, 5.75, 1.6], 0.55, 0.55, M.DARK, { bevel: 0.12 });
    q.beam([-1.35, 6.5, 0], [-1.1, 5.6, 1.0], 0.62, 0.62, M.HULL2, { bevel: 0.15 });
    q.beam([-1.1, 5.6, 1.0], [0.15, 6.0, 2.7], 0.55, 0.55, M.DARK, { bevel: 0.12 });
    // Gewehr
    q.beam([0.35, 5.85, -0.4], [0.3, 6.05, 2.6], 0.42, 0.75, M.DARK, { bevel: 0.1 });
    q.beam([0.3, 6.05, 2.6], [0.28, 6.1, 4.0], 0.2, 0.2, M.METAL);
    q.box([0.33, 5.35, 1.2], [0.3, 0.8, 0.45], M.DARK);
    q.box([0.33, 6.45, 1.3], [0.2, 0.25, 0.9], M.GLOW);
  });
}

function terranerInfanterie() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  const turret = m.piece('turret', base, [0, 0, 0]);
  marine(turret, [0, 0, 3.5], 0);
  marine(turret, [-4.2, 0, -2.5], 0.12);
  marine(turret, [4.2, 0, -2.5], -0.12);
  flare(m, turret, 'flare', [0.3, 6.1, 7.6]);
  return m;
}

// Rückwärts geknicktes Bein (Laufwerk der Walker)
function digiLeg(m, parent, name, at, k, opt) {
  opt = opt || {};
  const L = m.piece(name, parent, at);
  const hip = [0, 0, 0], knee = [0, -4.6 * k, 3.0 * k], ank = [0, -9.4 * k, -0.9 * k];
  L.sphere(hip, 1.4 * k, M.DARK, { seg: 8, rings: 5 });
  L.beam(hip, knee, 2.3 * k, 2.7 * k, M.HULL, { bevel: 0.45 * k, extra: 1.2 * k });
  L.beam([0.9 * k, -0.4 * k, 0.6 * k], [0.9 * k, -4 * k, 2.6 * k], 0.4 * k, 1.4 * k, M.HULL2, { bevel: 0.1 * k });
  L.sphere(knee, 1.25 * k, M.METAL, { seg: 8, rings: 5 });
  L.beam(knee, ank, 1.8 * k, 2.1 * k, M.HULL2, { bevel: 0.35 * k, extra: 0.8 * k });
  L.beam([0, -1.2 * k, 1 * k], [0, -8 * k, -0.6 * k], 0.5 * k, 0.5 * k, M.METAL);
  L.sphere(ank, 0.95 * k, M.DARK, { seg: 8, rings: 4 });
  const fy = -10.75 * k;
  for (const tx of [-1.1, 0, 1.1]) L.beam(ank, [tx * k, fy + 0.3 * k, 2.8 * k], 0.8 * k, 0.6 * k, M.DARK, { bevel: 0.15 * k });
  L.beam(ank, [0, fy + 0.3 * k, -2.4 * k], 0.8 * k, 0.6 * k, M.DARK, { bevel: 0.15 * k });
  L.box([0, fy + 0.35 * k, 0.4 * k], [3 * k, 0.7 * k, 3.6 * k], M.HULL2, { bevel: 0.25 * k, taper: 0.1 });
  return L;
}

function terranerScout() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  const pelvis = m.piece('body', base, [0, 11, 0]);
  pelvis.box([0, 0, 0], [6.4, 2.4, 4], M.DARK, { bevel: 0.5 });
  pelvis.cyl([-4, 0, 0], 1.3, 8, M.METAL, { axis: 'x', seg: 8 });
  digiLeg(m, pelvis, 'leg1', [-4.4, 0, 0], 1);
  digiLeg(m, pelvis, 'leg2', [4.4, 0, 0], 1);
  // Kopfmodul mit Lichtaugen und Antennen
  const turret = m.piece('turret', pelvis, [0, 1.2, 0]);
  turret.box([0, 3.2, 0.2], [7.6, 5.2, 8.6], M.HULL, { bevel: 1, taper: 0.12, topMat: M.HULL2 });
  turret.box([0, 5.95, -0.6], [4.4, 0.5, 4.6], M.HULL, { bevel: 0.2 });
  turret.box([0, 3.0, 4.6], [6.2, 3.6, 0.8], M.HULL2, { bevel: 0.35, taper: 0.1 });
  lights(turret, [-1.5, 3.7, 5.1], 2, 0.8, 0.7, 1.05);
  lights(turret, [1.5, 3.7, 5.1], 2, 0.8, 0.7, 1.05);
  lights(turret, [0, 2.3, 5.1], 3, 0.5, 0.35, 0.8);
  for (const sx of [-1, 1]) turret.box([sx * 4, 3.6, -0.5], [0.7, 3.4, 6], M.HULL2, { bevel: 0.2 });
  vent(turret, [0, 3.2, -4.4], [5.4, 3, 1]);
  turret.cyl([-2.2, 5.6, -2.6], 0.14, 6, M.METAL, { seg: 4 });
  turret.cyl([2.0, 5.6, -3.0], 0.14, 4.4, M.METAL, { seg: 4 });
  beacon(turret, [-2.2, 11.7, -2.6], 0.35);
  const sleeve = m.piece('sleeve', turret, [0, 1.4, 1.5]);
  for (const sx of [-1, 1]) {
    sleeve.box([sx * 4.7, 0, 0.6], [1.8, 1.8, 4.4], M.HULL2, { bevel: 0.35 });
    sleeve.cyl([sx * 4.7, 0, 2.8], 0.42, 4.2, M.METAL, { axis: 'z', seg: 8 });
    sleeve.cyl([sx * 4.7, 0, 6.2], 0.6, 1.0, M.DARK, { axis: 'z', seg: 8 });
  }
  flare(m, sleeve, 'flare1', [-4.7, 0, 7.4]);
  flare(m, sleeve, 'flare2', [4.7, 0, 7.4]);
  return m;
}

function terranerAngriffspanzer() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  const body = m.piece('body', base, [0, 0, 0]);
  trackPod(body, 10.2, 34, 6.6, 5.6);
  body.box([0, 9.2, -1], [15, 5.4, 29], M.HULL2, { bevel: 1.4, taper: 0.08 });
  body.box([0, 9.0, 14.4], [14, 4.4, 3.6], M.HULL, { bevel: 0.8, taper: 0.3, shiftTop: [0, -1.6] });
  lights(body, [0, 9.4, 16.3], 4, 0.8, 0.6, 1.5);
  for (const sx of [-1, 1]) { body.box([sx * 5.6, 8.0, 16.2], [1.4, 0.9, 0.3], M.GLOW); body.box([sx * 5.6, 12.1, 9.5], [3, 0.8, 4], M.HULL, { bevel: 0.3 }); }
  vent(body, [-3.6, 12.2, -12], [5, 1.1, 5]);
  vent(body, [3.6, 12.2, -12], [5, 1.1, 5]);
  body.box([0, 8.2, -15.8], [12, 3.4, 1.2], M.HULL, { bevel: 0.3 });
  pipe(body, [-6.6, 11.8, -14], [-6.6, 11.8, 6], 0.45, M.METAL);
  // Turm mit Zusatzpanzerung, Lichtfenstern und Antennen
  const turret = m.piece('turret', body, [0, 12, -1]);
  turret.cyl([0, 0, 0], 7, 1.4, M.DARK, { seg: 12, r2: 6.6 });
  turret.box([0, 3.6, -0.5], [12.5, 4.6, 14.5], M.HULL, { bevel: 1.2, taper: 0.2, topMat: M.HULL2 });
  for (const sx of [-1, 1]) {
    turret.box([sx * 6.7, 3.3, 0.5], [1.4, 3.6, 10], M.HULL2, { bevel: 0.35, taper: 0.1 });
    turret.box([sx * 7.45, 3.6, -1.5], [0.25, 0.7, 4], M.GLOW);
  }
  lights(turret, [-3.8, 4.2, 6.6], 2, 0.6, 0.6, 0.9);
  lights(turret, [3.8, 4.2, 6.6], 2, 0.6, 0.6, 0.9);
  turret.box([0, 3.6, -8.6], [9, 3.4, 2.6], M.DARK, { bevel: 0.5 });
  turret.box([3.6, 6.6, -3.5], [3, 1.6, 3], M.HULL2, { bevel: 0.4 });
  lights(turret, [3.6, 6.7, -1.9], 2, 0.6, 0.5, 0.9);
  turret.cyl([-4.4, 5.8, -6.5], 0.14, 7, M.METAL, { seg: 4 });
  turret.cyl([-3.4, 5.8, -7.5], 0.12, 4.5, M.METAL, { seg: 4 });
  const sleeve = m.piece('sleeve', turret, [0, 3.6, 6.4]);
  sleeve.box([0, 0, 0.4], [8.4, 4, 4], M.HULL2, { bevel: 0.8 });
  for (const [name, x] of [['barrel1', -2.1], ['barrel2', 2.1]]) {
    const b = m.piece(name, sleeve, [x, 0.2, 2.2]);
    b.cyl([0, 0, 0], 1.2, 2.5, M.DARK, { axis: 'z', seg: 10 });
    b.cyl([0, 0, 2], 0.75, 16, M.METAL, { axis: 'z', seg: 10 });
    b.cyl([0, 0, 8], 1.05, 2.4, M.HULL2, { axis: 'z', seg: 10 });
    b.cyl([0, 0, 16.4], 1.15, 2.2, M.DARK, { axis: 'z', seg: 8 });
    flare(m, b, name === 'barrel1' ? 'flare1' : 'flare2', [0, 0, 19]);
  }
  return m;
}

// Vierbeiniger Belagerungswalker mit schweren, kantigen Beinen und Zwillingsgeschütz
function terranerSiege() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  const body = m.piece('body', base, [0, 13.5, 0]);
  body.box([0, 0, 0], [15, 6, 20], M.HULL2, { bevel: 1.4, taper: 0.1 });
  body.box([0, -3.6, 0], [10, 2.2, 14], M.DARK, { bevel: 0.6 });
  lights(body, [0, 0.6, 10.2], 4, 0.7, 0.6, 1.4);
  body.box([0, -0.4, 10.6], [8, 1.2, 1], M.HULL, { bevel: 0.3 });
  for (const sx of [-1, 1]) body.box([sx * 7.7, 0.4, 0], [0.6, 3, 12], M.HULL, { bevel: 0.2 });
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz], i) => {
    const L = m.piece('leg' + (i + 1), body, [sx * 6.8, -0.5, sz * 6.2]);
    // Schulter, kurzer Oberschenkel schräg nach aussen-unten, senkrechtes Schienbein, breiter Fuss
    L.box([sx * 1.2, 0.6, 0], [5.4, 5.6, 6], M.HULL, { bevel: 1 });
    L.box([sx * 3.9, 0.8, 0], [0.6, 3.6, 4.4], M.HULL2, { bevel: 0.2 });
    const knee = [sx * 5.6, -2.2, sz * 2.2], foot = [sx * 6.4, -11.8, sz * 3];
    L.beam([sx * 1.6, 0, 0], knee, 4.6, 4.4, M.HULL, { bevel: 0.8, extra: 2 });
    L.box(knee, [5, 5, 5], M.HULL2, { bevel: 1 });
    lights(L, [knee[0], knee[1] + 0.4, knee[2] + sz * 2.6 + (sz > 0 ? 0 : 0)], 2, 0.6, 0.5, 1);
    L.beam(knee, foot, 4, 4.4, M.HULL2, { bevel: 0.8, extra: 1 });
    L.beam([knee[0] + sx * 2.2, knee[1] - 1.5, knee[2]], [foot[0] + sx * 2.1, foot[1] + 3.5, foot[2]], 0.9, 3, M.HULL, { bevel: 0.25 });
    L.beam([knee[0] - sx * 1.4, knee[1] - 2, knee[2] - sz * 1.4], [foot[0] - sx * 1.4, foot[1] + 3, foot[2] - sz * 1.4], 0.6, 0.6, M.METAL);
    L.box([foot[0], -12.3, foot[2]], [6, 1.8, 6.4], M.DARK, { bevel: 0.6, taper: 0.22 });
    L.box([foot[0], -12.9, foot[2] + 3], [5.2, 0.6, 1.4], M.HULL2, { bevel: 0.15 });
  });
  const turret = m.piece('turret', body, [0, 3, -1]);
  turret.cyl([0, 0, 0], 6, 1.4, M.DARK, { seg: 12 });
  turret.box([0, 3.4, -1], [12.5, 5.6, 13], M.HULL, { bevel: 1.2, taper: 0.16, topMat: M.HULL2 });
  for (const sx of [-1, 1]) turret.box([sx * 6.7, 3.2, -1], [1.2, 4, 9], M.HULL2, { bevel: 0.3 });
  lights(turret, [0, 4.4, 5.5], 3, 0.7, 0.6, 1.2);
  vent(turret, [0, 3.6, -7.8], [8, 3.4, 1.2]);
  turret.cyl([4.4, 6.2, -5], 0.15, 6, M.METAL, { seg: 4 });
  beacon(turret, [4.4, 12.4, -5], 0.4, M.GLOWW);
  const sleeve = m.piece('sleeve', turret, [0, 3.8, 5.2]);
  sleeve.box([0, 0, 0.4], [9.4, 4.6, 4.6], M.HULL2, { bevel: 0.9 });
  for (const [name, x] of [['barrel1', -2.4], ['barrel2', 2.4]]) {
    const b = m.piece(name, sleeve, [x, 0.2, 2.6]);
    b.cyl([0, 0, 0], 1.6, 3, M.DARK, { axis: 'z', seg: 10 });
    b.cyl([0, 0, 2.5], 1.05, 15, M.METAL, { axis: 'z', seg: 10, r2: 0.9 });
    for (let k = 0; k < 3; k++) b.cyl([0, 0, 6 + k * 1.4], 1.25, 0.6, M.HULL2, { axis: 'z', seg: 10 });
    b.cyl([0, 0, 16.5], 1.5, 2.6, M.DARK, { axis: 'z', seg: 10 });
    flare(m, b, name === 'barrel1' ? 'flare1' : 'flare2', [0, 0, 19.5]);
  }
  return m;
}

// ---------- Heliopathen: Tentakelwesen in geschwärzten Bronze-Exoskeletten mit Goldkanten und Glut ----------
// Kopf: nach hinten geneigter Mantel, leuchtende Augen, Stachelkamm, Gesichtstentakel
function helioHead(p, at, s, opt) {
  opt = opt || {};
  const ay = norm([0, 1, -0.75]), ax = [1, 0, 0], az = cross(ax, ay);
  p.frame(at, ax, ay, az, (q) => {
    q.sphere([0, s * 0.95, 0], s, M.ORGANIC, { seg: 10, rings: 8, squash: 1.55 });
    q.sphere([0, s * 0.55, s * 0.22], s * 0.92, M.HULL2, { seg: 10, rings: 7, squash: 1.0, dome: true });
  });
  for (const sx of [-1, 1]) p.sphere([at[0] + sx * s * 0.5, at[1] + s * 0.5, at[2] + s * 0.74], s * 0.14, M.GLOW, { seg: 6, rings: 4 });
  // Kamm: gefächerte Stacheln nach hinten-oben
  const n = opt.crest || 7;
  for (let i = 0; i < n; i++) {
    const a = ((i / (n - 1)) - 0.5) * 2.2;
    const root = [at[0] + Math.sin(a) * s * 0.7, at[1] + s * 1.1, at[2] - s * 0.6];
    const tip = [at[0] + Math.sin(a) * s * 2.2, at[1] + s * (2.6 - Math.abs(a) * 0.5), at[2] - s * 2.4];
    const mid = [(root[0] + tip[0]) / 2, Math.max(root[1], tip[1]) + s * 0.4, (root[2] + tip[2]) / 2];
    p.tube(bez(root, mid, tip, 4), lerpR(5, s * 0.16, s * 0.02), i % 2 ? M.METAL : M.LIGHT, { seg: 5 });
  }
  // Gesichtstentakel
  const ft = opt.face || 5;
  for (let i = 0; i < ft; i++) {
    const a = ((i / (ft - 1)) - 0.5) * 1.6;
    const root = [at[0] + Math.sin(a) * s * 0.45, at[1] + s * 0.05, at[2] + s * 0.55];
    const end = [at[0] + Math.sin(a) * s * 0.9, at[1] - s * 1.5, at[2] + s * (0.9 + Math.cos(a * 2) * 0.3)];
    tentacle(p, bez(root, [root[0], root[1] - s * 0.6, root[2] + s * 0.6], end, 4), s * 0.16, s * 0.04, { seg: 5 });
  }
}

// Exoskelett-Bein: gepanzerter Oberschenkel, Knie mit Goldstachel, Schienbein, Klauenfuss
function helioLeg(m, parent, name, at, k, sx) {
  const L = m.piece(name, parent, at);
  const knee = [sx * 0.6 * k, -4.2 * k, 2.4 * k], ank = [sx * 0.4 * k, -8.6 * k, -0.6 * k], fy = -9.6 * k;
  L.sphere([0, 0, 0], 1.6 * k, M.ORGANIC2, { seg: 8, rings: 5 });
  tentacle(L, bez([0, -0.5 * k, 0], [sx * 0.3 * k, -2.4 * k, 1.8 * k], knee, 3), 1.35 * k, 1.0 * k, { seg: 7 });
  L.beam([0, 0.3 * k, 0.4 * k], knee, 2.4 * k, 2.0 * k, M.HULL, { bevel: 0.45 * k, extra: 0.4 * k });
  L.box([knee[0], knee[1] + 0.3 * k, knee[2] + 0.5 * k], [1.8 * k, 1.8 * k, 1.6 * k], M.ORGANIC2, { bevel: 0.4 * k });
  L.tube(bez([knee[0], knee[1] + 0.6 * k, knee[2] + 1 * k], [knee[0], knee[1] + 1.2 * k, knee[2] + 2 * k], [knee[0], knee[1] + 2.4 * k, knee[2] + 2.4 * k], 3), lerpR(4, 0.4 * k, 0.03 * k), M.LIGHT, { seg: 5 });
  L.beam(knee, ank, 1.9 * k, 1.7 * k, M.HULL2, { bevel: 0.35 * k, extra: 0.6 * k });
  L.beam([knee[0], knee[1] - 0.6 * k, knee[2] + 0.9 * k], [ank[0], ank[1] + 1 * k, ank[2] + 0.9 * k], 1.3 * k, 0.4 * k, M.LIGHT, { bevel: 0.1 * k });
  L.sphere(ank, 0.9 * k, M.ORGANIC, { seg: 7, rings: 4 });
  L.box([ank[0], fy + 0.6 * k, ank[2] + 0.6 * k], [2.4 * k, 1.1 * k, 2.6 * k], M.HULL2, { bevel: 0.3 * k, taper: 0.2 });
  claws(L, [ank[0], fy + 1.0 * k, ank[2] + 1.6 * k], [0, -0.35, 1], 2.4 * k, 3, M.LIGHT, 1.3);
  claws(L, [ank[0], fy + 1.0 * k, ank[2] - 0.6 * k], [0, -0.5, -1], 1.4 * k, 1, M.LIGHT);
  return L;
}

// Rumpf eines aufrechten Exokriegers. Gibt Schulterpunkte zurück.
function helioTorso(p, y, k) {
  p.box([0, y + 0.4 * k, 0], [3.6 * k, 1.8 * k, 2.6 * k], M.HULL2, { bevel: 0.5 * k });
  for (let i = 0; i < 3; i++) p.box([0, y + (1.6 + i * 1.0) * k, 0.15 * k], [(3.4 + i * 0.5) * k, 0.9 * k, (2.5 + i * 0.2) * k], M.ORGANIC2, { bevel: 0.35 * k });
  p.box([0, y + 5.4 * k, -0.1 * k], [5.6 * k, 3.2 * k, 3.4 * k], M.HULL, { bevel: 0.8 * k, taper: -0.18 });
  p.box([0, y + 5.2 * k, 1.62 * k], [0.7 * k, 2.4 * k, 0.3 * k], M.GLOWW);
  for (const sx of [-1, 1]) {
    p.box([sx * 1.1 * k, y + 5.3 * k, 1.5 * k], [1.2 * k, 2.6 * k, 0.4 * k], M.HULL2, { bevel: 0.15 * k });
    p.box([sx * 3.3 * k, y + 6.6 * k, -0.2 * k], [2.2 * k, 1.4 * k, 3.2 * k], M.HULL2, { bevel: 0.5 * k, taper: 0.25 });
    p.box([sx * 3.4 * k, y + 7.4 * k, -0.2 * k], [1.6 * k, 0.4 * k, 2.6 * k], M.LIGHT, { bevel: 0.1 * k });
  }
  p.box([0, y + 6.9 * k, -0.3 * k], [3 * k, 0.6 * k, 2.6 * k], M.LIGHT, { bevel: 0.2 * k });
  return { l: [-3.2 * k, y + 6.2 * k, 0], r: [3.2 * k, y + 6.2 * k, 0], neck: [0, y + 7.4 * k, 0.4 * k] };
}

// Rückententakel, die sich nach oben einrollen
function backTentacles(p, at, k, n) {
  for (let i = 0; i < n; i++) {
    const sx = i % 2 ? 1 : -1, row = Math.floor(i / 2);
    const root = [at[0] + sx * 1.2 * k, at[1] - row * 1.2 * k, at[2] - 1.2 * k];
    tentacle(p, bez3(root, [root[0] + sx * 1.5 * k, root[1] + 1.5 * k, root[2] - 3 * k], [root[0] + sx * 4.5 * k, root[1] + 3 * k, root[2] - 2.5 * k], [root[0] + sx * 4.5 * k, root[1] + 5 * k, root[2] - 0.5 * k], 7),
      0.7 * k, 0.08 * k, { seg: 6, bands: 2 });
  }
}

function helioKrieger() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  const body = m.piece('body', base, [0, 0, 0]);
  const k = 0.95, hipY = 9.6 * k;
  helioLeg(m, body, 'leg1', [-2.2 * k, hipY, 0], k, -1);
  helioLeg(m, body, 'leg2', [2.2 * k, hipY, 0], k, 1);
  const turret = m.piece('turret', body, [0, hipY, 0]);
  const sh = helioTorso(turret, 0, k);
  helioHead(turret, [0, sh.neck[1] + 0.2, 0.6], 1.6 * k);
  backTentacles(turret, [0, sh.neck[1] - 0.6, -1.2], k, 2);
  // Rechter Tentakelarm mit Sonnenstrahler zwischen den Klauen, linker Arm mit Greifklauen
  const rh = [sh.r[0] + 1.2, sh.r[1] - 1.6, 5.4];
  tentacle(turret, bez3(sh.r, [sh.r[0] + 2.6, sh.r[1] - 0.5, 0], [sh.r[0] + 1.8, sh.r[1] - 2.6, 2.6], rh, 6), 1.0, 0.65, { seg: 7, bands: 2 });
  turret.along(rh, [rh[0], rh[1] + 0.3, rh[2] + 3], null, (q) => {
    q.cyl([0, 0, 0], 0.9, 1.6, M.HULL2, { axis: 'z', seg: 8, r2: 1.1 });
    q.sphere([0, 0, 1.9], 0.75, M.GLOW, { seg: 8, rings: 5 });
  });
  claws(turret, [rh[0], rh[1], rh[2] + 1.2], [0, 0.1, 1], 2.2, 3, M.LIGHT, 2.2);
  const lh = [sh.l[0] - 1.6, sh.l[1] - 3.6, 3.4];
  tentacle(turret, bez3(sh.l, [sh.l[0] - 2.8, sh.l[1] - 0.4, 0], [sh.l[0] - 2.6, sh.l[1] - 3, 1.4], lh, 6), 1.0, 0.6, { seg: 7, bands: 2 });
  claws(turret, lh, [0, -0.2, 1], 2.6, 3, M.LIGHT, 1.8);
  turret.box([0, sh.neck[1] - 2.6, -2.2], [2.4, 1.2, 0.5], M.TEAM, { bevel: 0.12 });
  flare(m, turret, 'flare', [rh[0], rh[1] + 0.3, rh[2] + 3.4]);
  return m;
}

function helioSonnenspeer() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  const body = m.piece('body', base, [0, 0, 0]);
  const k = 1.08, hipY = 9.6 * k;
  helioLeg(m, body, 'leg1', [-2 * k, hipY, 0], k, -1);
  helioLeg(m, body, 'leg2', [2 * k, hipY, 0], k, 1);
  const turret = m.piece('turret', body, [0, hipY, 0]);
  const sh = helioTorso(turret, 0, k * 0.9);
  helioHead(turret, [0, sh.neck[1] + 0.2, 0.5], 1.55, { crest: 9 });
  // Sonnenkragen hinter dem Kopf
  turret.along([0, sh.neck[1] + 2.4, -2.6], [0, sh.neck[1] + 2.6, -3.2], null, (q) => q.ring([0, 0, 0], 3.2, 0.28, M.LIGHT, { seg: 14, axis: 'z' }));
  ring(8, 3.2, (x, y) => turret.sphere([x, sh.neck[1] + 2.4 + y, -2.8], 0.3, M.GLOW, { seg: 5, rings: 3 }));
  const lh = [sh.l[0] - 1.2, sh.l[1] - 3.2, 2.8];
  tentacle(turret, bez3(sh.l, [sh.l[0] - 2.4, sh.l[1] - 0.4, 0], [sh.l[0] - 2.4, sh.l[1] - 3, 1.2], lh, 6), 0.9, 0.55, { seg: 7, bands: 2 });
  claws(turret, lh, [0, -0.3, 1], 2.2, 3, M.LIGHT, 1.8);
  // Speerarm
  const sleeve = m.piece('sleeve', turret, [sh.r[0] + 1.6, sh.r[1] - 1.4, 1.6]);
  tentacle(sleeve, bez([-1.6, 1.4, -1.6], [0.4, 0.8, -1.6], [0, 0, 0], 5), 0.9, 0.6, { seg: 7, bands: 2 });
  claws(sleeve, [0, 0.2, 0.2], [-0.6, 0.6, 0.6], 1.6, 3, M.LIGHT, 2.2);
  sleeve.cyl([0, 0, -9], 0.35, 27, M.METAL, { axis: 'z', seg: 7 });
  for (let i = 0; i < 3; i++) sleeve.cyl([0, 0, 2 + i * 4], 0.5, 0.6, M.LIGHT, { axis: 'z', seg: 7 });
  sleeve.cyl([0, 0, 16], 0.9, 1.4, M.HULL2, { axis: 'z', seg: 8, r2: 0.6 });
  sleeve.cyl([0, 0, 17.4], 1.1, 5, M.CRYSTAL, { axis: 'z', seg: 6, r2: 0 });
  sleeve.ring([0, 0, 17.4], 1.3, 0.28, M.GLOW, { seg: 8, axis: 'z' });
  flare(m, sleeve, 'flare', [0, 0, 22.8]);
  return m;
}

// Gezeitenwart (Baueinheit): Tentakelwesen auf sechs gepanzerten Tentakeln, Schale mit Bronzeplatten
function helioBrutwart() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  const body = m.piece('body', base, [0, 0, 0]);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.5, c = Math.cos(a), s = Math.sin(a);
    const root = [c * 3, 8.5, s * 3];
    tentacle(body, bez3(root, [c * 6, 9, s * 6], [c * 8.5, 3, s * 8.5], [c * 9.5, 0.4, s * 9.5], 7), 1.5, 0.3, { seg: 7, bands: 2 });
  }
  body.sphere([0, 10, 0], 6.2, M.ORGANIC, { seg: 12, rings: 8, squash: 0.75 });
  // Panzerschale aus überlappenden Bronzeplatten auf dem Rücken
  body.sphere([0, 10.6, -0.6], 6.4, M.HULL2, { dome: true, seg: 14, rings: 8, squash: 0.72 });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU, c = Math.cos(a), s = Math.sin(a);
    const ay = norm([c * 0.9, 1, s * 0.9]), ax = [-s, 0, c];
    body.frame([c * 4.4, 13.4, -0.6 + s * 4.4], ax, ay, cross(ax, ay), (q) => q.box([0, 0, 0], [3.8, 0.8, 3.4], M.HULL, { bevel: 0.35, taper: 0.2 }));
  }
  body.ring([0, 10.7, -0.6], 6.5, 0.35, M.LIGHT, { seg: 14 });
  body.sphere([0, 15.2, -0.6], 1.6, M.ORGANIC2, { dome: true, seg: 8, rings: 5, squash: 0.8 });
  helioHead(body, [0, 13.4, 1.2], 2.6, { crest: 9, face: 4 });
  body.box([0, 13.6, -4.6], [3, 1.2, 0.6], M.TEAM, { bevel: 0.15 });
  const turret = m.piece('turret', body, [0, 11, 0]);
  tentacle(turret, bez([2.4, 0, 3.6], [4.6, 1, 5.6], [3, 0.2, 7.6], 5), 0.9, 0.6, { seg: 6, bands: 2 });
  turret.sphere([3, 0.2, 8.3], 1.1, M.GLOWW, { seg: 8, rings: 5 });
  claws(turret, [3, 0.2, 7.8], [0, 0, 1], 1.8, 3, M.LIGHT, 2.4);
  const sleeve = m.piece('sleeve', turret, [3, 0.2, 8.3]);
  m.piece('nano', sleeve, [0, 0, 1]).box([0, 0, 0], [0.4, 0.4, 0.4], M.GLOW);
  return m;
}

// Khorr-Exoläufer: schweres Vierbein-Exoskelett mit Tentakelarmen, Kopf vorn, Sonnenkanone auf dem Rücken
function helioExolaufer() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  const body = m.piece('body', base, [0, 17, 0]);
  // Segmentierter Panzerrumpf
  body.sphere([0, 0, -1], 9, M.ORGANIC, { seg: 14, rings: 8, squash: 0.62, stretch: 0.85 });
  for (let i = 0; i < 4; i++) {
    const z = -7 + i * 4.2;
    body.box([0, 3 - Math.abs(i - 1.5) * 0.7, z], [13 - Math.abs(i - 1.5) * 1.6, 3.4, 4.6], i % 2 ? M.HULL : M.HULL2, { bevel: 1.1, taper: 0.25 });
    body.box([0, 4.9 - Math.abs(i - 1.5) * 0.7, z], [4, 0.6, 3.4], M.LIGHT, { bevel: 0.2 });
  }
  for (const sx of [-1, 1]) body.box([sx * 6.8, 0.6, -1], [0.6, 1.2, 12], M.GLOWW);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz], i) => {
    const L = m.piece('leg' + (i + 1), body, [sx * 6, -1, sz * 5]);
    const knee = [sx * 5.5, 3.5, sz * 2], foot = [sx * 8, -15.2, sz * 3];
    L.sphere([0, 0, 0], 2.4, M.ORGANIC2, { seg: 8, rings: 5 });
    tentacle(L, bez([0, 0, 0], [sx * 2, 3.5, 0], knee, 4), 1.9, 1.5, { seg: 7 });
    L.beam([sx * 0.5, 1.4, 0], knee, 3.2, 2.6, M.HULL, { bevel: 0.6, extra: 1 });
    L.tube(bez([knee[0], knee[1] + 1, knee[2]], [knee[0] + sx * 1, knee[1] + 3.5, knee[2]], [knee[0] + sx * 0.4, knee[1] + 5.5, knee[2] - sz * 1], 3), lerpR(4, 0.6, 0.04), M.LIGHT, { seg: 5 });
    L.beam(knee, foot, 2.6, 2.4, M.HULL2, { bevel: 0.5, extra: 0.8 });
    L.beam([knee[0] + sx * 1.4, knee[1] - 1, knee[2]], [foot[0] + sx * 1.4, foot[1] + 3, foot[2]], 0.6, 1.8, M.LIGHT, { bevel: 0.15 });
    L.box([foot[0], -14.8, foot[2]], [3.4, 1.4, 3.4], M.HULL2, { bevel: 0.4, taper: 0.2 });
    claws(L, [foot[0], -14.4, foot[2] + 1.2], [0, -0.4, 1], 3.2, 3, M.LIGHT, 1.4);
    claws(L, [foot[0], -14.4, foot[2] - 1.2], [0, -0.5, -1], 2, 1, M.LIGHT);
  });
  // Tentakelarme vorne (schwingen beim Laufen mit)
  for (const [i, sx] of [[5, -1], [6, 1]]) {
    const L = m.piece('leg' + i, body, [sx * 4, 1, 8]);
    const hand = [sx * 3, -7, 8];
    tentacle(L, bez3([0, 0, 0], [sx * 4, 1, 2], [sx * 5, -3, 7], hand, 7), 1.4, 0.8, { seg: 7, bands: 2 });
    claws(L, hand, [0, -0.6, 1], 3.6, 3, M.LIGHT, 1.8);
  }
  helioHead(body, [0, 3.5, 10.5], 2.6, { crest: 9 });
  body.box([0, 5.2, -9.6], [4, 1.4, 0.6], M.TEAM, { bevel: 0.2 });
  // Sonnenkanone
  const turret = m.piece('turret', body, [0, 5.6, -2]);
  turret.cyl([0, 0, 0], 4.2, 1.2, M.HULL2, { seg: 12 });
  turret.sphere([0, 2.6, -0.5], 3.6, M.HULL, { seg: 12, rings: 8, squash: 0.8 });
  turret.ring([0, 2.4, -0.5], 3.7, 0.35, M.LIGHT, { seg: 12 });
  for (let i = 0; i < 5; i++) turret.tube(bez([-2.4 + i * 1.2, 4.6, -2.5], [-2.6 + i * 1.3, 6.6, -4], [-3 + i * 1.5, 7.6, -6.5], 3), lerpR(4, 0.35, 0.03), M.LIGHT, { seg: 5 });
  const sleeve = m.piece('sleeve', turret, [0, 2.8, 2.4]);
  sleeve.sphere([0, 0, 0], 2.4, M.HULL2, { seg: 10, rings: 6 });
  const barrel = m.piece('barrel1', sleeve, [0, 0, 1.4]);
  barrel.cyl([0, 0, 0], 1.6, 12, M.HULL, { axis: 'z', seg: 10, r2: 1.1 });
  for (let k = 0; k < 3; k++) barrel.ring([0, 0, 2.5 + k * 3], 1.55 - k * 0.15, 0.35, M.LIGHT, { seg: 10, axis: 'z' });
  barrel.cyl([0, 0, 11], 1.9, 2.4, M.GLOW, { axis: 'z', seg: 10, r2: 1.5 });
  flare(m, barrel, 'flare1', [0, 0, 13.8]);
  return m;
}

// ---------- Terraner-Gebäude ----------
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

// ---------- Heliopathen-Gebäude ----------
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
  base.sphere([0, 24, -12], 8, M.ORGANIC2, { seg: 14, rings: 9 });
  const spinner = m.piece('spinner', base, [0, 31, -12]);
  spinner.cyl([0, 0, 0], 2.4, 10, M.GLOWW, { seg: 8, r2: 0 });
  ring(3, 6, (x, z) => spinner.box([x, 2.5, z], [2, 5, 2], M.CRYSTAL, { taper: 0.7 }));
  spinner.ring([0, 1, 0], 6, 0.4, M.HULL, { seg: 12 });
  // Seitliche Brutkammern
  for (const sx of [-1, 1]) {
    base.sphere([sx * 36, 2.5, -30], 9.5, M.ORGANIC2, { dome: true, seg: 12, rings: 8, squash: 1.0 });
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
  base.sphere([0, 2.5, 0], 15, M.ORGANIC2, { dome: true, seg: 16, rings: 10, squash: 0.5 });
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
    base.sphere([sx * 18, 9, -14], 7.5, M.ORGANIC2, { seg: 12, rings: 8, squash: 1.15 });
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
      base.face(q.slice().reverse(), M.ORGANIC2);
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
    base.sphere([sx * 38, 2.5, 34], 8, M.ORGANIC2, { dome: true, seg: 12, rings: 8, squash: 1.2 });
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
