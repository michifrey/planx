// Kleiner Modellbaukasten: Teile (pieces) aus Grundkörpern zusammensetzen und als S3O schreiben.
// Koordinaten in Elmos, y nach oben, Einheiten schauen nach +z.
// Materialien sind Zellen eines Texturatlas (ATLAS_COLS × ATLAS_ROWS Zellen à CELL_PX Pixel).
// Flächen werden mit gleichbleibender Texeldichte abgebildet: CELL_ELMOS Elmos entsprechen einer Zelle,
// waagrecht bleibt waagrecht, damit Schmutz und Abnutzung im Atlas unten liegen.
'use strict';

const ATLAS_COLS = 4, ATLAS_ROWS = 4, CELL_PX = 128;
const ATLAS_CELLS = ATLAS_COLS * ATLAS_ROWS;
const CELL_ELMOS = 22;
const MARGIN = 5 / CELL_PX;

function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function scale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function norm(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
function normal(a, b, c) { return norm(cross(sub(b, a), sub(c, a))); }
function frac(x) { return x - Math.floor(x); }

// Zelle -> UV-Rechteck (v = 0 unten in der Zelle)
function cellRect(mat) {
  const cell = ((mat % ATLAS_CELLS) + ATLAS_CELLS) % ATLAS_CELLS;
  const cx = cell % ATLAS_COLS, cy = Math.floor(cell / ATLAS_COLS);
  return { u0: cx / ATLAS_COLS, v0: cy / ATLAS_ROWS, du: 1 / ATLAS_COLS, dv: 1 / ATLAS_ROWS };
}

class Piece {
  constructor(name, parent, offset) {
    this.name = name; this.parent = parent; this.offset = offset || [0, 0, 0];
    this.children = []; this.verts = []; this.tris = [];
    this.xf = null; // optionale Drehung + Verschiebung für alle folgenden Flächen
    if (parent) parent.children.push(this);
  }
  // Baut mit gedrehtem Koordinatensystem: Achsen ax, ay, az (Einheitsvektoren) und Ursprung o.
  // Verschachtelbar; die Funktion f(p) zeichnet in lokalen Koordinaten.
  frame(o, ax, ay, az, f) {
    const prev = this.xf;
    const T = (q) => add(o, add(add(scale(ax, q[0]), scale(ay, q[1])), scale(az, q[2])));
    const R = (n) => norm(add(add(scale(ax, n[0]), scale(ay, n[1])), scale(az, n[2])));
    this.xf = prev ? { p: (q) => prev.p(T(q)), n: (n) => prev.n(R(n)) } : { p: T, n: R };
    try { f(this); } finally { this.xf = prev; }
    return this;
  }
  // Rahmen, dessen z-Achse von a nach b zeigt (Länge |b−a|); up gibt die ungefähre y-Richtung vor.
  along(a, b, up, f) {
    const d = sub(b, a), len = Math.hypot(d[0], d[1], d[2]) || 1e-6;
    const az = scale(d, 1 / len);
    let u = up || [0, 1, 0];
    if (Math.abs(dot(norm(u), az)) > 0.97) u = Math.abs(az[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0];
    const ax = norm(cross(u, az)), ay = cross(az, ax);
    return this.frame(a, ax, ay, az, (p) => f(p, len));
  }
  // Quader zwischen zwei Punkten (Querschnitt w × h, oben nach 'up').
  beam(a, b, w, h, mat, opt) {
    return this.along(a, b, opt && opt.up, (p, len) => p.box([0, 0, len / 2], [w, h, len + ((opt && opt.extra) || 0)], mat, opt));
  }
  // Schlauch entlang eines Pfades: pts Punkte, rad Radien je Punkt, mats optional Material je Abschnitt.
  // Glatte Normalen, Rahmen mit paralleler Weiterführung (keine Verdrehung).
  tube(pts, rad, mat, opt) {
    opt = opt || {};
    const seg = opt.seg || 8, n = pts.length;
    const T = pts.map((p, i) => norm(sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)])));
    let ref = Math.abs(T[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let N = norm(cross(cross(T[0], ref), T[0]));
    const frames = [];
    for (let i = 0; i < n; i++) {
      if (i > 0) { const b = cross(T[i], N); N = norm(cross(b, T[i])); }
      frames.push([N, cross(T[i], N)]);
    }
    const P = (i, k) => { const a = (k / seg) * Math.PI * 2, [u, v] = frames[i]; return add(pts[i], add(scale(u, Math.cos(a) * rad[i]), scale(v, Math.sin(a) * rad[i]))); };
    const Nn = (i, k) => { const a = (k / seg) * Math.PI * 2, [u, v] = frames[i]; return norm(add(scale(u, Math.cos(a)), scale(v, Math.sin(a)))); };
    let acc = 0;
    for (let i = 0; i < n - 1; i++) {
      const L = Math.hypot(...sub(pts[i + 1], pts[i]));
      const v0 = acc / CELL_ELMOS, v1 = (acc + L) / CELL_ELMOS; acc += L;
      const m = Array.isArray(mat) ? mat[i % mat.length] : (opt.mats ? opt.mats(i) : mat);
      for (let k = 0; k < seg; k++) {
        const tri = (x) => 1 - Math.abs((x % 2) - 1);
        const u0 = tri((k / seg) * 2) * 0.9, u1 = tri(((k + 1) / seg) * 2) * 0.9;
        const vv0 = v0 % 1, vv1 = vv0 + (v1 - v0);
        const q = [P(i, k), P(i, k + 1), P(i + 1, k + 1), P(i + 1, k)];
        this.face(q, m, [[u0, vv0], [u1, vv0], [u1, Math.min(1, vv1)], [u0, Math.min(1, vv1)]], [Nn(i, k), Nn(i, k + 1), Nn(i + 1, k + 1), Nn(i + 1, k)]);
      }
    }
    if (opt.capEnd !== false && rad[n - 1] > 0.05) {
      for (let k = 0; k < seg; k++) this.face([P(n - 1, k), P(n - 1, k + 1), pts[n - 1]].reverse(), opt.capMat != null ? opt.capMat : (Array.isArray(mat) ? mat[0] : mat), [[0, 0], [1, 0], [0.5, 1]]);
    }
    return this;
  }
  origin() {
    const o = this.offset.slice();
    for (let p = this.parent; p; p = p.parent) { o[0] += p.offset[0]; o[1] += p.offset[1]; o[2] += p.offset[2]; }
    return o;
  }
  // Fläche (3 oder 4 Punkte, gegen den Uhrzeigersinn von aussen gesehen).
  // uvs: optionale Zell-Koordinaten (0–1); sonst planare Abbildung mit fester Texeldichte.
  // normals: optionale Normalen je Punkt (für glatte Rundungen), sonst flach.
  face(pts, mat, uvs, normals) {
    if (this.xf) { const xf = this.xf; pts = pts.map(xf.p); if (normals) normals = normals.map(xf.n); }
    const n = normal(pts[0], pts[1], pts[2]);
    const r = cellRect(mat);
    let local = uvs;
    if (!local) {
      // Achsen: u waagrecht in der Fläche, v möglichst nach oben
      const o = this.origin();
      const up = Math.abs(n[1]) > 0.92 ? [0, 0, 1] : [0, 1, 0];
      const ua = norm(cross(up, n)), va = cross(n, ua);
      const w = pts.map((p) => add(p, o));
      let us = w.map((p) => dot(p, ua) / CELL_ELMOS), vs = w.map((p) => dot(p, va) / CELL_ELMOS);
      const mnu = Math.min(...us), mnv = Math.min(...vs);
      let su = Math.max(...us) - mnu, sv = Math.max(...vs) - mnv;
      const k = 1 / Math.max(1, su, sv);
      su *= k; sv *= k;
      // Versatz aus der Weltposition, damit benachbarte Flächen ähnlich weiterlaufen
      let ou = frac(mnu), ov = frac(mnv);
      if (ou + su > 1) ou = 1 - su;
      if (ov + sv > 1) ov = 1 - sv;
      local = us.map((u, i) => [ou + (u - mnu) * k, ov + (vs[i] - mnv) * k]);
    }
    const base = this.verts.length;
    pts.forEach((p, i) => {
      const t = local[i];
      const tu = MARGIN + (1 - 2 * MARGIN) * Math.min(1, Math.max(0, t[0]));
      const tv = MARGIN + (1 - 2 * MARGIN) * Math.min(1, Math.max(0, t[1]));
      this.verts.push({ p, n: normals ? normals[i] : n, uv: [r.u0 + r.du * tu, r.v0 + r.dv * tv] });
    });
    this.tris.push([base, base + 1, base + 2]);
    if (pts.length === 4) this.tris.push([base, base + 2, base + 3]);
    return this;
  }
  // Quader um Mittelpunkt c mit Grösse s.
  // opt: bevel (Fase in Elmos), taper / taperZ (Verjüngung oben, 0–1), shiftTop [dx, dz],
  //      topMat, sideMat, frontMat, backMat, bottomMat, noBottom
  box(c, s, mat, opt) {
    opt = opt || {};
    const hx = s[0] / 2, hy = s[1] / 2, hz = s[2] / 2;
    const t = 1 - (opt.taper || 0), tz = 1 - (opt.taperZ != null ? opt.taperZ : (opt.taper || 0));
    const sh = opt.shiftTop || [0, 0];
    const b = Math.min(opt.bevel || 0, hx * 0.45, hy * 0.45, hz * 0.45);
    // Punkt im Einheitsraum (Elmos relativ zur Mitte) -> Modellraum mit Verjüngung
    const X = (p) => {
      const f = (p[1] + hy) / (2 * hy);
      return [c[0] + p[0] * (1 + (t - 1) * f) + sh[0] * f, c[1] + p[1], c[2] + p[2] * (1 + (tz - 1) * f) + sh[1] * f];
    };
    const mats = {
      top: opt.topMat != null ? opt.topMat : mat, bottom: opt.bottomMat != null ? opt.bottomMat : mat,
      front: opt.frontMat != null ? opt.frontMat : mat, back: opt.backMat != null ? opt.backMat : mat,
      side: opt.sideMat != null ? opt.sideMat : mat
    };
    const F = (pts, m) => this.face(pts.map(X), m);
    if (b <= 0.01) {
      const B = [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz]];
      const T = [[-hx, hy, -hz], [hx, hy, -hz], [hx, hy, hz], [-hx, hy, hz]];
      F([T[0], T[3], T[2], T[1]], mats.top);
      if (!opt.noBottom) F([B[0], B[1], B[2], B[3]], mats.bottom);
      F([B[0], T[0], T[1], B[1]], mats.back);
      F([B[2], T[2], T[3], B[3]], mats.front);
      F([B[1], T[1], T[2], B[2]], mats.side);
      F([B[3], T[3], T[0], B[0]], mats.side);
      return this;
    }
    // Gefaster Quader: 6 eingerückte Hauptflächen, 12 Kantenflächen, 8 Eckdreiecke
    const ix = hx - b, iy = hy - b, iz = hz - b;
    const P = (sx, sy, sz, ax) => [sx * (ax === 0 ? hx : ix), sy * (ax === 1 ? hy : iy), sz * (ax === 2 ? hz : iz)];
    // Hauptflächen
    F([P(-1, 1, -1, 1), P(-1, 1, 1, 1), P(1, 1, 1, 1), P(1, 1, -1, 1)], mats.top);
    if (!opt.noBottom) F([P(-1, -1, -1, 1), P(1, -1, -1, 1), P(1, -1, 1, 1), P(-1, -1, 1, 1)], mats.bottom);
    F([P(-1, -1, -1, 2), P(-1, 1, -1, 2), P(1, 1, -1, 2), P(1, -1, -1, 2)], mats.back);
    F([P(1, -1, 1, 2), P(1, 1, 1, 2), P(-1, 1, 1, 2), P(-1, -1, 1, 2)], mats.front);
    F([P(1, -1, -1, 0), P(1, 1, -1, 0), P(1, 1, 1, 0), P(1, -1, 1, 0)], mats.side);
    F([P(-1, -1, 1, 0), P(-1, 1, 1, 0), P(-1, 1, -1, 0), P(-1, -1, -1, 0)], mats.side);
    // Kanten parallel zu x (y/z-Ecken)
    for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      if (sy < 0 && opt.noBottom) continue;
      const a = [P(-1, sy, sz, 1), P(1, sy, sz, 1), P(1, sy, sz, 2), P(-1, sy, sz, 2)];
      F(sy * sz < 0 ? a : [a[0], a[3], a[2], a[1]], sy > 0 ? mats.top : mats.bottom);
    }
    // Kanten parallel zu z (x/y-Ecken)
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      if (sy < 0 && opt.noBottom) continue;
      const a = [P(sx, sy, -1, 1), P(sx, sy, 1, 1), P(sx, sy, 1, 0), P(sx, sy, -1, 0)];
      F(sx * sy > 0 ? a : [a[0], a[3], a[2], a[1]], mats.side);
    }
    // Kanten parallel zu y (x/z-Ecken)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const a = [P(sx, -1, sz, 0), P(sx, 1, sz, 0), P(sx, 1, sz, 2), P(sx, -1, sz, 2)];
      F(sx * sz > 0 ? a : [a[0], a[3], a[2], a[1]], sz > 0 ? mats.front : mats.back);
    }
    // Ecken
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      if (sy < 0 && opt.noBottom) continue;
      const a = [P(sx, sy, sz, 0), P(sx, sy, sz, 1), P(sx, sy, sz, 2)];
      F(sx * sy * sz > 0 ? a : [a[0], a[2], a[1]], sy > 0 ? mats.top : mats.side);
    }
    return this;
  }
  // Zylinder/Kegel entlang einer Achse. c = Mittelpunkt der Grundfläche, h Länge, r unten, r2 oben.
  // opt: seg, axis ('x'|'y'|'z'), capMat, noTop, noBottom, rot, smooth (Standard: ab 7 Segmenten)
  cyl(c, r, h, mat, opt) {
    opt = opt || {};
    const seg = opt.seg || 10, r2 = opt.r2 != null ? opt.r2 : r, axis = opt.axis || 'y';
    const capMat = opt.capMat != null ? opt.capMat : mat;
    const smooth = opt.smooth != null ? opt.smooth : seg >= 7;
    const L = (a, b, d) => {
      if (axis === 'y') return [a, d, b];
      if (axis === 'z') return [a, b, d];
      return [d, a, b];
    };
    const P = (ang, rad, d) => add(c, L(Math.cos(ang) * rad, Math.sin(ang) * rad, d));
    const N = (ang) => norm(L(Math.cos(ang) * h, Math.sin(ang) * h, r - r2));
    const flip = axis !== 'y';
    const circ = Math.PI * (r + r2);
    const uSpan = Math.min(1, circ / CELL_ELMOS / 2), vSpan = Math.min(1, h / CELL_ELMOS);
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2 + (opt.rot || 0), a1 = ((i + 1) / seg) * Math.PI * 2 + (opt.rot || 0);
      // u läuft hin und her (Spiegelung), damit die Abbildung ohne Naht im Atlas bleibt
      const tri = (x) => 1 - Math.abs((x % 2) - 1);
      const u0 = tri((i / seg) * 2) * uSpan, u1 = tri(((i + 1) / seg) * 2) * uSpan;
      const q = [P(a0, r, 0), P(a1, r, 0), P(a1, r2, h), P(a0, r2, h)];
      const uv = [[u0, 0], [u1, 0], [u1, vSpan], [u0, vSpan]];
      const nn = smooth ? [N(a0), N(a1), N(a1), N(a0)] : null;
      if (flip) this.face(q, mat, uv, nn);
      else this.face([q[0], q[3], q[2], q[1]], mat, [uv[0], uv[3], uv[2], uv[1]], nn && [nn[0], nn[3], nn[2], nn[1]]);
    }
    const capUV = (ang, rad, rmax) => [0.5 + Math.cos(ang) * rad / rmax * 0.48, 0.5 + Math.sin(ang) * rad / rmax * 0.48];
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2 + (opt.rot || 0), a1 = ((i + 1) / seg) * Math.PI * 2 + (opt.rot || 0);
      if (r2 > 0.01 && !opt.noTop) {
        const t = [P(a0, r2, h), P(a1, r2, h), P(0, 0, h)], uv = [capUV(a0, 1, 1), capUV(a1, 1, 1), [0.5, 0.5]];
        if (flip) this.face(t, capMat, uv); else this.face([t[0], t[2], t[1]], capMat, [uv[0], uv[2], uv[1]]);
      }
      if (!opt.noBottom && r > 0.01) {
        const t = [P(a0, r, 0), P(0, 0, 0), P(a1, r, 0)], uv = [capUV(a0, 1, 1), [0.5, 0.5], capUV(a1, 1, 1)];
        if (flip) this.face(t, capMat, uv); else this.face([t[0], t[2], t[1]], capMat, [uv[0], uv[2], uv[1]]);
      }
    }
    return this;
  }
  // Kugel/Kuppel mit glatten Normalen. squash staucht in y, dome: nur obere Hälfte
  sphere(c, r, mat, opt) {
    opt = opt || {};
    const seg = opt.seg || 10, rings = opt.rings || 6, sy = opt.squash || 1, sx = opt.stretch || 1;
    const D = (i, j) => {
      const th = (j / rings) * Math.PI, ph = (i / seg) * Math.PI * 2;
      return [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
    };
    const P = (i, j) => { const d = D(i, j); return [c[0] + d[0] * r * sx, c[1] + d[1] * r * sy, c[2] + d[2] * r]; };
    const N = (i, j) => { const d = D(i, j); return norm([d[0] / sx, d[1] / sy, d[2]]); };
    const uSpan = Math.min(1, (Math.PI * r) / CELL_ELMOS), vSpan = Math.min(1, (Math.PI * r * sy) / CELL_ELMOS);
    const tri = (x) => 1 - Math.abs((x % 2) - 1);
    const UV = (i, j) => [tri((i / seg) * 2) * uSpan, (1 - j / rings) * vSpan];
    const last = opt.dome ? rings / 2 : rings;
    for (let j = 0; j < last; j++) {
      for (let i = 0; i < seg; i++) {
        const idx = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
        let use;
        if (j === 0) use = [idx[0], idx[2], idx[3]];
        else if (j === rings - 1) use = [idx[0], idx[1], idx[3]];
        else use = idx;
        this.face(use.map(([a, b]) => P(a, b)), mat, use.map(([a, b]) => UV(a, b)), use.map(([a, b]) => N(a, b)));
      }
    }
    return this;
  }
  // Ring (Torus mit wenigen Segmenten) um c, Standard in der xz-Ebene; axis 'z' legt ihn in die xy-Ebene
  ring(c, R, r, mat, opt) {
    opt = opt || {};
    const seg = opt.seg || 12, side = opt.side || 6, onZ = opt.axis === 'z';
    // Für axis 'z' werden y und z vertauscht (Spiegelung, daher Umlaufsinn umkehren)
    const W = (q) => onZ ? [q[0], q[2], q[1]] : q;
    const P = (i, j) => {
      const a = (i / seg) * Math.PI * 2, b = (j / side) * Math.PI * 2;
      const rr = R + Math.cos(b) * r;
      return add(c, W([Math.cos(a) * rr, Math.sin(b) * r, Math.sin(a) * rr]));
    };
    const N = (i, j) => {
      const a = (i / seg) * Math.PI * 2, b = (j / side) * Math.PI * 2;
      return W([Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)]);
    };
    for (let i = 0; i < seg; i++) for (let j = 0; j < side; j++) {
      let idx = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]];
      if (onZ) idx = idx.reverse();
      this.face(idx.map(([a, b]) => P(a, b)), mat, idx.map(([a, b]) => [(a % 2) * 0.5, (b / side)]), idx.map(([a, b]) => N(a, b)));
    }
    return this;
  }
}

class Model {
  constructor() { this.root = null; this.pieces = []; }
  piece(name, parent, offset) {
    const p = new Piece(name, parent || null, offset);
    if (!parent) this.root = p;
    this.pieces.push(p);
    return p;
  }
  bounds() {
    const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (const p of this.pieces) {
      const o = p.origin();
      for (const v of p.verts) for (let k = 0; k < 3; k++) {
        mn[k] = Math.min(mn[k], v.p[k] + o[k]); mx[k] = Math.max(mx[k], v.p[k] + o[k]);
      }
    }
    return { mn, mx };
  }
  stats() { let v = 0, t = 0; for (const p of this.pieces) { v += p.verts.length; t += p.tris.length; } return { v, t }; }
  // Alle Dreiecke im Modellraum (für Vorschaubilder)
  triangles() {
    const out = [];
    for (const p of this.pieces) {
      const o = p.origin();
      for (const t of p.tris) out.push(t.map((i) => ({ p: add(p.verts[i].p, o), n: p.verts[i].n, uv: p.verts[i].uv })));
    }
    return out;
  }

  // S3O schreiben. Die Flächen wurden gegen den Uhrzeigersinn angelegt; S3O erwartet dieselbe Reihenfolge.
  toS3O(tex1, tex2) {
    const bufs = []; let size = 0;
    const alloc = (n) => { const b = Buffer.alloc(n); bufs.push(b); const off = size; size += n; return { b, off }; };
    const str = (s) => { const b = Buffer.from(s + '\0', 'latin1'); const off = size; bufs.push(b); size += b.length; return off; };
    const hdr = alloc(52);
    const { mn, mx } = this.bounds();
    const writePiece = (p) => {
      const rec = alloc(52);
      const nameOff = str(p.name);
      const vOff = size;
      const vb = alloc(p.verts.length * 32).b;
      p.verts.forEach((v, i) => {
        const o = i * 32;
        vb.writeFloatLE(v.p[0], o); vb.writeFloatLE(v.p[1], o + 4); vb.writeFloatLE(v.p[2], o + 8);
        vb.writeFloatLE(v.n[0], o + 12); vb.writeFloatLE(v.n[1], o + 16); vb.writeFloatLE(v.n[2], o + 20);
        // v = 0 ist die erste Bildzeile der PNG (Recoil dreht S3O-Texturen nicht um)
        vb.writeFloatLE(v.uv[0], o + 24); vb.writeFloatLE(v.uv[1], o + 28);
      });
      const iOff = size;
      const ib = alloc(p.tris.length * 12).b;
      p.tris.forEach((t, i) => { ib.writeInt32LE(t[0], i * 12); ib.writeInt32LE(t[1], i * 12 + 4); ib.writeInt32LE(t[2], i * 12 + 8); });
      const childOffs = p.children.map(writePiece);
      const cOff = size;
      const cb = alloc(childOffs.length * 4).b;
      childOffs.forEach((o, i) => cb.writeInt32LE(o, i * 4));
      const b = rec.b;
      b.writeInt32LE(nameOff, 0); b.writeInt32LE(p.children.length, 4); b.writeInt32LE(cOff, 8);
      b.writeInt32LE(p.verts.length, 12); b.writeInt32LE(vOff, 16); b.writeInt32LE(0, 20);
      b.writeInt32LE(0, 24); b.writeInt32LE(p.tris.length * 3, 28); b.writeInt32LE(iOff, 32); b.writeInt32LE(0, 36);
      b.writeFloatLE(p.offset[0], 40); b.writeFloatLE(p.offset[1], 44); b.writeFloatLE(p.offset[2], 48);
      return rec.off;
    };
    const rootOff = writePiece(this.root);
    const t1 = str(tex1), t2 = str(tex2);
    const h = hdr.b;
    h.write('Spring unit\0', 0, 'latin1');
    h.writeInt32LE(0, 12);
    const mid = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2];
    const radius = Math.max(4, Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) / 2);
    h.writeFloatLE(radius, 16); h.writeFloatLE(Math.max(1, mx[1]), 20);
    h.writeFloatLE(mid[0], 24); h.writeFloatLE(mid[1], 28); h.writeFloatLE(mid[2], 32);
    h.writeInt32LE(rootOff, 36); h.writeInt32LE(0, 40); h.writeInt32LE(t1, 44); h.writeInt32LE(t2, 48);
    return Buffer.concat(bufs);
  }
}

module.exports = { Model, ATLAS_CELLS, ATLAS_COLS, ATLAS_ROWS, CELL_PX, CELL_ELMOS, norm, cross, sub, add, scale, dot };
