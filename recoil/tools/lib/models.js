// Prozedurale Platzhaltermodelle für den Recoil-Versuch (eigene Entwürfe, keine fremden Assets).
// Jede Funktion baut ein Modell aus Grundkörpern. Teilenamen folgen der Konvention, die das
// Einheitenskript scripts/planx_unit.lua erwartet:
//   base (Wurzel), body, turret (dreht zur Zielrichtung), sleeve (neigt), barrel*/flare* (Mündungen),
//   leg1…leg6 (Laufanimation), nano* (Baustrahl), buildspot (Fabrikausgang), spinner (dreht dauernd)
'use strict';
const { Model, ATLAS_CELLS } = require('./s3o');

// Materialzellen im Atlas
const M = { HULL: 0, HULL2: 1, DARK: 2, TEAM: 3, TEAMPANEL: 4, GLOW: 5, GLASS: 6, LIGHT: 7, METAL: 8,
  PAD: 9, HAZARD: 10, ORGANIC: 11, GLOWW: 12, ORGANIC2: 13, CRYSTAL: 14, TRACK: 15 };

const PALETTES = {
  terraner: { HULL: '#8e99a5', HULL2: '#5d6876', DARK: '#2a2f37', LIGHT: '#cdd5dc', METAL: '#9aa3ab', GLOW: '#7fd6ff',
    GLASS: '#1d2b3a', PAD: '#4a4f55', ORGANIC: '#6c7480', ORGANIC2: '#89939e', CRYSTAL: '#9fe3ff', TRACK: '#24272b' },
  heliopathen: { HULL: '#b08458', HULL2: '#7a5034', DARK: '#3a2a22', LIGHT: '#e3c79c', METAL: '#c09a6a', GLOW: '#ffb347',
    GLASS: '#3b1e14', PAD: '#5a4636', ORGANIC: '#94596a', ORGANIC2: '#c48690', CRYSTAL: '#ffd47a', TRACK: '#2d211b' }
};

function hex(c) { return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; }

// Atlas: ATLAS_CELLS Zellen à 32×32 in einer Zeile. tex1: RGB Farbe, A Teamfarbanteil.
// tex2: R Selbstleuchten, G Glanz/Reflexion, B ungenutzt, A Deckkraft.
function atlas(faction, seed) {
  const pal = PALETTES[faction];
  const W = ATLAS_CELLS * 32, H = 32;
  const t1 = new Uint8Array(W * H * 4), t2 = new Uint8Array(W * H * 4);
  let s = seed || 1;
  const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  const cellColor = {
    [M.HULL]: pal.HULL, [M.HULL2]: pal.HULL2, [M.DARK]: pal.DARK, [M.TEAM]: '#ffffff', [M.TEAMPANEL]: '#ffffff',
    [M.GLOW]: pal.GLOW, [M.GLASS]: pal.GLASS, [M.LIGHT]: pal.LIGHT, [M.METAL]: pal.METAL, [M.PAD]: pal.PAD,
    [M.HAZARD]: '#d9b13b', [M.ORGANIC]: pal.ORGANIC, [M.GLOWW]: '#fff4dc', [M.ORGANIC2]: pal.ORGANIC2,
    [M.CRYSTAL]: pal.CRYSTAL, [M.TRACK]: pal.TRACK
  };
  for (let cell = 0; cell < ATLAS_CELLS; cell++) {
    const base = hex(cellColor[cell]);
    for (let y = 0; y < H; y++) for (let x = 0; x < 32; x++) {
      const o = (y * W + cell * 32 + x) * 4;
      const edge = x <= 1 || y <= 1 || x >= 30 || y >= 30;
      const line = x === 2 || y === 2 || x === 29 || y === 29;
      let k = 1 + (rnd() - 0.5) * 0.08;
      if (line) k *= 0.62; else if (edge) k *= 0.85;
      let c = base.slice();
      let team = 0, illum = 0, gloss = 50;
      switch (cell) {
        case M.TEAM: team = edge || line ? 0 : 255; c = line ? [40, 40, 40] : [200, 200, 200]; break;
        case M.TEAMPANEL: team = (y > 8 && y < 24 && !line) ? 255 : 0; c = team ? [200, 200, 200] : hex(pal.HULL2); break;
        case M.GLOW: illum = line ? 120 : 255; gloss = 0; break;
        case M.GLOWW: illum = 255; gloss = 0; break;
        case M.CRYSTAL: illum = 170; gloss = 200; break;
        case M.GLASS: gloss = 230; illum = (x > 12 && x < 20 && y > 12 && y < 20) ? 60 : 0; break;
        case M.METAL: gloss = 170; break;
        case M.LIGHT: gloss = 90; break;
        case M.HAZARD: if (((x + y) >> 2) % 2) c = [30, 30, 30]; break;
        case M.TRACK: if ((y >> 2) % 2) k *= 0.6; gloss = 20; break;
        case M.ORGANIC: case M.ORGANIC2: k *= 1 + Math.sin(x * 0.7 + Math.sin(y * 0.5) * 2) * 0.06; gloss = 120; break;
        case M.PAD: if ((x % 16 === 0) || (y % 16 === 0)) k *= 0.7; gloss = 20; break;
        default: break;
      }
      t1[o] = Math.max(0, Math.min(255, c[0] * k)); t1[o + 1] = Math.max(0, Math.min(255, c[1] * k));
      t1[o + 2] = Math.max(0, Math.min(255, c[2] * k)); t1[o + 3] = team;
      t2[o] = illum; t2[o + 1] = gloss; t2[o + 2] = 0; t2[o + 3] = 255;
    }
  }
  return { w: W, h: H, t1, t2 };
}

// ---------- Hilfen ----------
function treads(p, x, len, h, w) {
  // Kettenlaufwerk links/rechts
  for (const sx of [-1, 1]) {
    p.box([sx * x, h / 2, 0], [w, h, len], M.TRACK, { taperZ: 0.12, topMat: M.DARK });
    p.box([sx * (x + w / 2 + 0.6), h * 0.55, 0], [1.2, h * 0.7, len * 0.8], M.HULL2);
  }
}
function legPair(m, parent, name, x, y, z, len, thick, mat, foot) {
  const leg = m.piece(name, parent, [x, y, z]);
  leg.box([0, -len * 0.25, 0], [thick, len * 0.5, thick * 1.2], mat, { noBottom: true });
  leg.box([0, -len * 0.72, thick * 0.2], [thick * 0.8, len * 0.5, thick], M.DARK);
  leg.box([0, -len + 0.8, thick * 0.4], [thick * 1.6, 1.6, thick * 2.2], foot != null ? foot : M.HULL2);
  return leg;
}

// ---------- Terraner ----------
function terranerPioniere() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  const body = m.piece('body', base, [0, 0, 0]);
  treads(body, 7, 24, 6, 4);
  body.box([0, 8, -1], [12, 5, 20], M.HULL, { taper: 0.1 });
  body.box([0, 11.5, 5], [9, 3, 7], M.GLASS, { taper: 0.25 });
  body.box([0, 10.7, -6], [10, 1.8, 8], M.TEAMPANEL);
  body.box([0, 6, 11], [11, 3, 1.5], M.HAZARD);
  const turret = m.piece('turret', body, [0, 10.5, -4]);
  turret.cyl([0, 0, 0], 2.8, 2, M.DARK, { seg: 8 });
  const arm = m.piece('sleeve', turret, [0, 2, 0]);
  arm.box([0, 2.5, 4], [2, 2, 11], M.HAZARD);
  arm.box([0, 4, 9], [2.4, 3, 2.4], M.METAL);
  const nano = m.piece('nano', arm, [0, 4, 11]);
  nano.cyl([0, 0, -1], 0.9, 2, M.GLOW, { axis: 'z', seg: 6 });
  return m;
}

function terranerInfanterie() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  const turret = m.piece('turret', base, [0, 0, 0]);
  const spots = [[0, 4], [-5, -3], [5, -3]];
  spots.forEach(([x, z], i) => {
    const t = turret;
    t.box([x - 0.9, 2.2, z], [1.3, 4.4, 1.6], M.DARK);
    t.box([x + 0.9, 2.2, z], [1.3, 4.4, 1.6], M.DARK);
    t.box([x, 6.2, z], [4, 4, 2.6], M.HULL, { taper: 0.1 });
    t.box([x, 6.6, z + 1.4], [2.6, 2.2, 0.4], M.TEAM);
    t.box([x, 9.1, z], [2.4, 2, 2.4], M.HULL2, { taper: 0.15 });
    t.box([x, 9.2, z + 1.2], [1.8, 0.8, 0.3], M.GLOW);
    t.box([x + 1.6, 6.5, z + 2.6], [0.9, 1.1, 4.5], M.DARK);
    void i;
  });
  const flare = m.piece('flare', turret, [1.6, 6.5, 9]);
  flare.box([0, 0, 0], [0.3, 0.3, 0.3], M.DARK);
  return m;
}

function terranerScout() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  const pelvis = m.piece('body', base, [0, 12, 0]);
  pelvis.box([0, 0, 0], [8, 3, 5], M.DARK);
  legPair(m, pelvis, 'leg1', -4.5, 0, 0, 12, 2.6, M.HULL);
  legPair(m, pelvis, 'leg2', 4.5, 0, 0, 12, 2.6, M.HULL);
  const turret = m.piece('turret', pelvis, [0, 1.5, 0]);
  turret.box([0, 3.5, 0], [11, 6, 10], M.HULL, { taper: 0.18, frontMat: M.HULL2 });
  turret.box([0, 4.5, 4.9], [6, 2.2, 0.6], M.GLASS);
  turret.box([0, 6.8, -1], [7, 0.8, 6], M.TEAMPANEL);
  turret.box([0, 7.4, -4], [1, 3, 1], M.DARK);
  const sleeve = m.piece('sleeve', turret, [0, 3, 2]);
  for (const sx of [-1, 1]) {
    sleeve.box([sx * 6.6, 0, 1], [2.4, 2.4, 6], M.HULL2);
    sleeve.cyl([sx * 6.6, 0, 4], 0.7, 6, M.DARK, { axis: 'z', seg: 6 });
  }
  m.piece('flare1', sleeve, [-6.6, 0, 10.5]).box([0, 0, 0], [0.2, 0.2, 0.2], M.DARK);
  m.piece('flare2', sleeve, [6.6, 0, 10.5]).box([0, 0, 0], [0.2, 0.2, 0.2], M.DARK);
  return m;
}

function terranerAngriffspanzer() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  const body = m.piece('body', base, [0, 0, 0]);
  treads(body, 10, 34, 7, 5.5);
  body.box([0, 9.5, -1], [17, 5, 30], M.HULL, { taper: 0.12, taperZ: 0.06 });
  body.box([0, 8.5, 15], [15, 3, 3], M.HULL2, { taper: 0.3 });
  body.box([0, 12.3, -11], [14, 1.4, 6], M.TEAMPANEL);
  body.box([-5.5, 12.4, 10], [2.2, 0.8, 2.2], M.GLOW);
  body.box([5.5, 12.4, 10], [2.2, 0.8, 2.2], M.GLOW);
  const turret = m.piece('turret', body, [0, 12, -1]);
  turret.cyl([0, 0, 0], 7.5, 2, M.HULL2, { seg: 8, r2: 7 });
  turret.box([0, 4, -1], [13, 5, 15], M.HULL, { taper: 0.2, topMat: M.LIGHT });
  turret.box([0, 6.8, -4], [8, 0.8, 6], M.TEAM);
  turret.box([5.5, 7.4, -6], [1.4, 3, 1.4], M.METAL);
  const sleeve = m.piece('sleeve', turret, [0, 4, 6]);
  sleeve.box([0, 0, 0], [8, 4, 4], M.DARK);
  const b1 = m.piece('barrel1', sleeve, [-2.2, 0, 2]);
  b1.cyl([0, 0, 0], 1.0, 17, M.METAL, { axis: 'z', seg: 8 });
  b1.cyl([0, 0, 15], 1.5, 3, M.DARK, { axis: 'z', seg: 8 });
  const b2 = m.piece('barrel2', sleeve, [2.2, 0, 2]);
  b2.cyl([0, 0, 0], 1.0, 17, M.METAL, { axis: 'z', seg: 8 });
  b2.cyl([0, 0, 15], 1.5, 3, M.DARK, { axis: 'z', seg: 8 });
  m.piece('flare1', b1, [0, 0, 18.5]).box([0, 0, 0], [0.2, 0.2, 0.2], M.DARK);
  m.piece('flare2', b2, [0, 0, 18.5]).box([0, 0, 0], [0.2, 0.2, 0.2], M.DARK);
  return m;
}

function terranerSiege() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  const body = m.piece('body', base, [0, 16, 0]);
  body.box([0, 0, 0], [18, 5, 22], M.DARK, { taper: 0.1 });
  const legPos = [[-10, -8], [10, -8], [-10, 8], [10, 8]];
  legPos.forEach(([x, z], i) => {
    const leg = m.piece('leg' + (i + 1), body, [x, 0, z]);
    leg.box([x > 0 ? 3 : -3, 1, 0], [7, 3, 3], M.HULL);
    leg.box([x > 0 ? 6.5 : -6.5, -6.5, 0], [3, 14, 3], M.HULL2);
    leg.box([x > 0 ? 6.5 : -6.5, -15, 0], [5, 2, 5], M.DARK);
  });
  const turret = m.piece('turret', body, [0, 2.5, 0]);
  turret.box([0, 4, -2], [16, 8, 18], M.HULL, { taper: 0.15, topMat: M.LIGHT });
  turret.box([0, 8.4, -6], [10, 0.8, 7], M.TEAM);
  turret.box([-5, 8.6, 4], [3, 1, 3], M.GLASS);
  turret.box([6, 9, -8], [1, 6, 1], M.METAL);
  const sleeve = m.piece('sleeve', turret, [0, 5, 6]);
  sleeve.box([0, 0, 0], [7, 7, 6], M.HULL2);
  const barrel = m.piece('barrel1', sleeve, [0, 0.5, 3]);
  barrel.cyl([0, 0, 0], 2.0, 26, M.METAL, { axis: 'z', seg: 10, r2: 1.6 });
  barrel.cyl([0, 0, 8], 2.8, 3, M.DARK, { axis: 'z', seg: 10 });
  barrel.cyl([0, 0, 24], 2.6, 4, M.DARK, { axis: 'z', seg: 10 });
  m.piece('flare1', barrel, [0, 0, 28.5]).box([0, 0, 0], [0.2, 0.2, 0.2], M.DARK);
  return m;
}

function pad(p, sx, sz, h) {
  p.box([0, h / 2, 0], [sx, h, sz], M.PAD, { taper: 0.03, sideMat: M.DARK, frontMat: M.DARK, backMat: M.DARK });
}

function terranerBasiskern() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  pad(base, 176, 176, 4);
  // Zentrale Halle (achteckig), Kuppel, Seitenflügel
  base.cyl([0, 4, -12], 44, 26, M.HULL, { seg: 8, r2: 38, rot: Math.PI / 8, capMat: M.LIGHT });
  base.cyl([0, 30, -12], 30, 10, M.HULL2, { seg: 8, r2: 20, rot: Math.PI / 8 });
  base.sphere([0, 40, -12], 18, M.GLASS, { dome: true, seg: 12, rings: 8, squash: 0.6 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    base.box([Math.cos(a) * 41, 16, -12 + Math.sin(a) * 41], [6, 6, 6], i % 2 ? M.GLOW : M.TEAM);
  }
  for (const sx of [-1, 1]) {
    base.box([sx * 58, 13, -20], [34, 18, 60], M.HULL, { taper: 0.1, topMat: M.LIGHT });
    base.box([sx * 58, 22.6, -30], [26, 1.2, 22], M.TEAMPANEL);
    base.box([sx * 58, 10, 11], [30, 8, 2], M.GLASS);
    base.cyl([sx * 60, 22, -42], 5, 16, M.METAL, { seg: 8, r2: 3 });
  }
  // Antennenmast
  base.cyl([28, 30, -48], 1.4, 40, M.METAL, { seg: 6, r2: 0.6 });
  const spinner = m.piece('spinner', base, [28, 68, -48]);
  spinner.box([0, 0, 0], [16, 1.2, 2], M.LIGHT);
  spinner.box([0, 1.2, 0], [2, 1.2, 2], M.GLOW);
  // Landefeld vorne mit Ausgang
  base.box([0, 4.4, 56], [52, 0.8, 52], M.HAZARD);
  base.box([0, 4.9, 56], [44, 0.6, 44], M.PAD);
  m.piece('buildspot', base, [0, 5, 56]);
  const n1 = m.piece('nano1', base, [-24, 30, 24]); n1.box([0, 0, 0], [3, 3, 3], M.GLOW);
  const n2 = m.piece('nano2', base, [24, 30, 24]); n2.box([0, 0, 0], [3, 3, 3], M.GLOW);
  base.box([-24, 17, 24], [4, 26, 4], M.HULL2);
  base.box([24, 17, 24], [4, 26, 4], M.HULL2);
  return m;
}

function terranerGenerator() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  pad(base, 116, 116, 3);
  base.cyl([0, 3, 0], 34, 10, M.HULL2, { seg: 10, r2: 30 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    base.box([Math.cos(a) * 40, 12, Math.sin(a) * 40], [8, 18, 8], M.HULL, { taper: 0.25, topMat: M.LIGHT });
    base.box([Math.cos(a) * 40, 21.5, Math.sin(a) * 40], [5, 1, 5], i % 2 ? M.TEAM : M.GLOW);
  }
  base.cyl([0, 13, 0], 14, 30, M.DARK, { seg: 10, r2: 10 });
  const spinner = m.piece('spinner', base, [0, 30, 0]);
  spinner.cyl([0, -2, 0], 22, 4, M.METAL, { seg: 14, r2: 22, noTop: false });
  spinner.box([0, 0, 0], [46, 2, 4], M.HULL);
  spinner.box([0, 0, 0], [4, 2, 46], M.HULL);
  base.sphere([0, 44, 0], 9, M.GLOWW, { seg: 10, rings: 6 });
  base.cyl([0, 28, 0], 11, 12, M.GLOW, { seg: 10, r2: 8, noBottom: true });
  return m;
}

function terranerBergwerk() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  pad(base, 116, 116, 3);
  base.box([-30, 14, -30], [30, 22, 30], M.HULL, { taper: 0.1, topMat: M.LIGHT });
  base.box([-30, 25.5, -30], [20, 1, 20], M.TEAMPANEL);
  base.box([28, 9, -28], [22, 12, 34], M.HULL2, { topMat: M.HAZARD });
  // Bohrturm
  for (const [x, z] of [[-12, -12], [12, -12], [-12, 12], [12, 12]]) base.box([x, 26, z], [3, 46, 3], M.METAL, { shiftTop: [-x * 0.6, -z * 0.6] });
  base.box([0, 50, 0], [12, 4, 12], M.DARK);
  base.box([0, 4, 0], [30, 2, 30], M.HAZARD);
  const spinner = m.piece('spinner', base, [0, 4, 0]);
  spinner.cyl([0, 0, 0], 8, 44, M.DARK, { seg: 8, r2: 4 });
  spinner.box([0, 12, 0], [20, 3, 3], M.METAL);
  spinner.box([0, 30, 0], [3, 3, 16], M.METAL);
  base.box([30, 6, 30], [26, 6, 18], M.TRACK);
  base.box([30, 11, 30], [20, 4, 12], M.GLOW);
  return m;
}

function terranerWerkstatt() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  pad(base, 176, 176, 4);
  // Hangar: zwei Seitenblöcke, Dachträger, Kran
  for (const sx of [-1, 1]) {
    base.box([sx * 60, 22, -10], [44, 36, 120], M.HULL, { taper: 0.06, topMat: M.LIGHT });
    base.box([sx * 60, 40.6, -30], [30, 1.2, 40], M.TEAMPANEL);
    base.box([sx * 38.5, 14, 30], [1.2, 18, 30], M.HAZARD);
    for (let k = 0; k < 4; k++) base.box([sx * 82.5, 26, -50 + k * 26], [1.2, 6, 14], M.GLASS);
  }
  base.box([0, 48, -40], [80, 6, 40], M.HULL2, { topMat: M.TEAM });
  base.box([0, 46, 30], [80, 3, 6], M.METAL);
  base.box([0, 46, -10], [80, 3, 6], M.METAL);
  base.box([0, 4.6, 20], [72, 1.2, 120], M.PAD);
  base.box([0, 5.3, 70], [72, 0.4, 8], M.HAZARD);
  m.piece('buildspot', base, [0, 5, 20]);
  const crane = m.piece('spinner', base, [0, 44, 10]);
  crane.box([0, 0, 0], [6, 4, 10], M.HAZARD);
  const n1 = m.piece('nano1', base, [-36, 34, 0]); n1.box([0, 0, 0], [4, 4, 4], M.GLOW);
  const n2 = m.piece('nano2', base, [36, 34, 0]); n2.box([0, 0, 0], [4, 4, 4], M.GLOW);
  const n3 = m.piece('nano3', base, [-36, 34, 40]); n3.box([0, 0, 0], [4, 4, 4], M.GLOW);
  const n4 = m.piece('nano4', base, [36, 34, 40]); n4.box([0, 0, 0], [4, 4, 4], M.GLOW);
  return m;
}

// ---------- Heliopathen ----------
function tentacles(p, n, r, y, len, mat, thick) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.3;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    p.cyl([x, y - len, z], thick * 0.45, len, mat, { seg: 6, r2: thick });
    p.sphere([x * 1.15, y - len, z * 1.15], thick * 0.7, M.ORGANIC2, { seg: 6, rings: 4 });
  }
}

function helioBrutwart() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  const body = m.piece('body', base, [0, 0, 0]);
  tentacles(body, 5, 6, 9, 8, M.ORGANIC, 1.8);
  body.sphere([0, 13, 0], 8, M.ORGANIC, { seg: 10, rings: 7, squash: 0.8 });
  body.sphere([0, 16, 0], 6, M.HULL, { dome: true, seg: 10, rings: 6, squash: 0.7 });
  body.box([0, 19.5, -1], [5, 1, 5], M.TEAM);
  const turret = m.piece('turret', body, [0, 13, 0]);
  turret.sphere([0, 0, 6.5], 2.6, M.GLOW, { seg: 8, rings: 5 });
  const sleeve = m.piece('sleeve', turret, [0, 0, 6]);
  const nano = m.piece('nano', sleeve, [0, 0, 3]);
  nano.box([0, 0, 0], [0.4, 0.4, 0.4], M.GLOW);
  return m;
}

function helioKrieger() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  const body = m.piece('body', base, [0, 0, 0]);
  legPair(m, body, 'leg1', -3, 7, 0, 7, 2.2, M.HULL);
  legPair(m, body, 'leg2', 3, 7, 0, 7, 2.2, M.HULL);
  const turret = m.piece('turret', body, [0, 7, 0]);
  turret.sphere([0, 4, -1], 5, M.ORGANIC, { seg: 8, rings: 6, squash: 1.1 });
  turret.box([0, 5, 2.5], [7, 6, 3], M.HULL, { taper: 0.2 });
  turret.box([0, 6, 4.1], [4, 2, 0.5], M.TEAM);
  turret.sphere([0, 10, 0], 2.6, M.HULL2, { seg: 8, rings: 5 });
  turret.box([0, 10.3, 2.2], [2.5, 0.8, 0.5], M.GLOW);
  for (const sx of [-1, 1]) {
    turret.cyl([sx * 4.5, 7, 0], 1.3, 9, M.ORGANIC2, { axis: 'z', seg: 6, r2: 0.4 });
    turret.cyl([sx * 5.5, 3, -2], 1, 7, M.ORGANIC, { seg: 6, r2: 0.3 });
  }
  m.piece('flare', turret, [0, 7, 9]).box([0, 0, 0], [0.2, 0.2, 0.2], M.GLOW);
  return m;
}

function helioSonnenspeer() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  const body = m.piece('body', base, [0, 0, 0]);
  legPair(m, body, 'leg1', -2.4, 10, 0, 10, 1.8, M.HULL2);
  legPair(m, body, 'leg2', 2.4, 10, 0, 10, 1.8, M.HULL2);
  const turret = m.piece('turret', body, [0, 10, 0]);
  turret.cyl([0, 0, 0], 3.2, 9, M.ORGANIC, { seg: 8, r2: 2.2 });
  turret.box([0, 6, 1.5], [5.5, 5, 2], M.HULL, { taper: 0.25 });
  turret.box([0, 7, 2.6], [3, 1.6, 0.4], M.TEAM);
  turret.sphere([0, 12, 0], 2.4, M.HULL, { seg: 8, rings: 5, squash: 1.3 });
  turret.cyl([0, 14.5, 0], 1.6, 3, M.GLOW, { seg: 6, r2: 0 });
  const sleeve = m.piece('sleeve', turret, [3.5, 7, 0]);
  sleeve.cyl([0, 0, -8], 0.6, 26, M.METAL, { axis: 'z', seg: 6 });
  sleeve.cyl([0, 0, 18], 1.4, 5, M.GLOW, { axis: 'z', seg: 6, r2: 0 });
  m.piece('flare', sleeve, [0, 0, 23]).box([0, 0, 0], [0.2, 0.2, 0.2], M.GLOW);
  return m;
}

function helioExolaufer() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  const body = m.piece('body', base, [0, 18, 0]);
  body.sphere([0, 0, 0], 14, M.ORGANIC, { seg: 12, rings: 8, squash: 0.55 });
  for (let i = 0; i < 6; i++) {
    const side = i % 2 ? 1 : -1, row = Math.floor(i / 2) - 1;
    const leg = m.piece('leg' + (i + 1), body, [side * 10, 0, row * 9]);
    leg.box([side * 6, 2, 0], [12, 2.6, 2.6], M.HULL, { taper: 0.2 });
    leg.box([side * 12, -8, 0], [2.4, 18, 2.4], M.HULL2, { taper: 0.4 });
    leg.sphere([side * 12, 1.5, 0], 2.2, M.ORGANIC2, { seg: 6, rings: 4 });
  }
  const turret = m.piece('turret', body, [0, 5, 0]);
  turret.sphere([0, 0, -2], 12, M.HULL, { dome: true, seg: 12, rings: 8, squash: 0.8 });
  turret.box([0, 8.8, -4], [9, 1, 9], M.TEAM);
  for (let i = 0; i < 5; i++) turret.box([-8 + i * 4, 6, -13], [2, 3, 2], M.GLOW);
  const sleeve = m.piece('sleeve', turret, [0, 3, 8]);
  sleeve.sphere([0, 0, 0], 4.5, M.HULL2, { seg: 8, rings: 5 });
  const barrel = m.piece('barrel1', sleeve, [0, 0, 2]);
  barrel.cyl([0, 0, 0], 2.4, 16, M.ORGANIC2, { axis: 'z', seg: 8, r2: 1.6 });
  barrel.cyl([0, 0, 14], 2.6, 3, M.GLOW, { axis: 'z', seg: 8, r2: 2.0 });
  m.piece('flare1', barrel, [0, 0, 17.5]).box([0, 0, 0], [0.2, 0.2, 0.2], M.GLOW);
  return m;
}

function helioDruckkern() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  pad(base, 176, 176, 3);
  base.sphere([0, 3, -14], 52, M.HULL, { dome: true, seg: 16, rings: 10, squash: 0.62 });
  base.cyl([0, 3, -14], 56, 6, M.HULL2, { seg: 16, r2: 54 });
  for (let k = 0; k < 3; k++) base.cyl([0, 10 + k * 8, -14], 50 - k * 7, 2, k === 1 ? M.TEAM : M.GLOW, { seg: 16, r2: 48 - k * 7, noBottom: true });
  base.sphere([0, 34, -14], 12, M.ORGANIC, { seg: 10, rings: 7 });
  const spinner = m.piece('spinner', base, [0, 48, -14]);
  spinner.cyl([0, 0, 0], 3, 14, M.GLOWW, { seg: 6, r2: 0 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    spinner.box([Math.cos(a) * 9, 3, Math.sin(a) * 9], [3, 6, 3], M.CRYSTAL, { taper: 0.6 });
  }
  for (const sx of [-1, 1]) {
    base.sphere([sx * 62, 3, -40], 16, M.ORGANIC, { dome: true, seg: 10, rings: 6, squash: 0.9 });
    base.cyl([sx * 62, 16, -40], 4, 10, M.GLOW, { seg: 8, r2: 0 });
  }
  base.box([0, 3.6, 58], [56, 0.8, 50], M.PAD);
  base.cyl([0, 3, 58], 26, 1.4, M.GLOW, { seg: 14, r2: 24, noBottom: true });
  m.piece('buildspot', base, [0, 4, 58]);
  m.piece('nano1', base, [-20, 26, 20]).sphere([0, 0, 0], 2.6, M.GLOW, { seg: 6, rings: 4 });
  m.piece('nano2', base, [20, 26, 20]).sphere([0, 0, 0], 2.6, M.GLOW, { seg: 6, rings: 4 });
  return m;
}

function helioKoronasammler() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  pad(base, 116, 116, 3);
  base.sphere([0, 3, 0], 26, M.ORGANIC, { dome: true, seg: 12, rings: 8, squash: 0.5 });
  base.cyl([0, 10, 0], 6, 36, M.HULL2, { seg: 8, r2: 3.5 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    base.cyl([Math.cos(a) * 34, 3, Math.sin(a) * 34], 4, 22, M.HULL, { seg: 6, r2: 1 });
    base.sphere([Math.cos(a) * 34, 26, Math.sin(a) * 34], 2.5, M.GLOW, { seg: 6, rings: 4 });
  }
  const spinner = m.piece('spinner', base, [0, 46, 0]);
  spinner.cyl([0, 0, 0], 8, 4, M.HULL, { seg: 12, r2: 26, noBottom: false });
  spinner.cyl([0, 4, 0], 24, 1, M.CRYSTAL, { seg: 12, r2: 24, noBottom: true });
  base.sphere([0, 56, 0], 7, M.GLOWW, { seg: 10, rings: 6 });
  base.box([0, 26, 26], [8, 1, 8], M.TEAM);
  return m;
}

function helioSchoepfstelle() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  pad(base, 116, 116, 3);
  base.cyl([0, 3, 0], 24, 6, M.HULL2, { seg: 12, r2: 20 });
  for (const sx of [-1, 1]) {
    base.sphere([sx * 30, 14, -18], 12, M.ORGANIC, { seg: 10, rings: 7, squash: 1.1 });
    base.box([sx * 30, 27, -18], [6, 2, 6], M.TEAM);
  }
  const spinner = m.piece('spinner', base, [0, 9, 0]);
  spinner.cyl([0, 0, 0], 14, 18, M.HULL, { seg: 10, r2: 10 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    spinner.box([Math.cos(a) * 13, 10, Math.sin(a) * 13], [4, 16, 4], M.METAL, { taper: 0.4 });
  }
  base.sphere([0, 32, 0], 6, M.GLOW, { seg: 8, rings: 6 });
  base.box([26, 6, 30], [22, 6, 22], M.ORGANIC2);
  return m;
}

function helioExoschmiede() {
  const m = new Model();
  const base = m.piece('base', null, [0, 0, 0]);
  pad(base, 176, 176, 3);
  // Bogenschale über dem Bauplatz
  const seg = 9;
  for (let i = 0; i < seg; i++) {
    const a0 = Math.PI * (i / seg), a1 = Math.PI * ((i + 1) / seg);
    const p0 = [Math.cos(a0) * 70, Math.sin(a0) * 56], p1 = [Math.cos(a1) * 70, Math.sin(a1) * 56];
    for (const [z0, z1] of [[-70, -20], [-20, 30]]) {
      const q = [[p0[0], p0[1] + 3, z0], [p1[0], p1[1] + 3, z0], [p1[0], p1[1] + 3, z1], [p0[0], p0[1] + 3, z1]];
      base.face(q, i === 4 ? M.TEAM : M.HULL); // aussen
      base.face(q.slice().reverse(), M.DARK); // innen
    }
    base.box([(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2 + 3, 30], [Math.abs(p1[0] - p0[0]) + 3, Math.abs(p1[1] - p0[1]) + 3, 6], M.HULL2);
  }
  base.box([0, 4, -10], [100, 2, 110], M.PAD);
  for (const sx of [-1, 1]) {
    base.sphere([sx * 74, 3, 52], 14, M.ORGANIC, { dome: true, seg: 10, rings: 6, squash: 1.2 });
    base.cyl([sx * 74, 18, 52], 3, 10, M.GLOW, { seg: 6, r2: 0 });
  }
  base.cyl([0, 4, -62], 14, 18, M.DARK, { seg: 10, r2: 10 });
  base.sphere([0, 26, -62], 8, M.GLOWW, { seg: 8, rings: 6 });
  m.piece('buildspot', base, [0, 5, 0]);
  const sp = m.piece('spinner', base, [0, 54, -20]);
  sp.sphere([0, 0, 0], 4, M.CRYSTAL, { seg: 6, rings: 4 });
  m.piece('nano1', base, [-46, 40, -20]).sphere([0, 0, 0], 3, M.GLOW, { seg: 6, rings: 4 });
  m.piece('nano2', base, [46, 40, -20]).sphere([0, 0, 0], 3, M.GLOW, { seg: 6, rings: 4 });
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
