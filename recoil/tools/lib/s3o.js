// Kleiner Modellbaukasten: Teile (pieces) aus Grundkörpern zusammensetzen und als S3O schreiben.
// Koordinaten in Elmos, y nach oben, Einheiten schauen nach +z.
// Materialien sind Felder eines Texturatlas mit ATLAS_CELLS Zellen in einer Zeile.
'use strict';

const ATLAS_CELLS = 16;

class Piece {
  constructor(name, parent, offset) {
    this.name = name; this.parent = parent; this.offset = offset || [0, 0, 0];
    this.children = []; this.verts = []; this.tris = [];
    if (parent) parent.children.push(this);
  }
  // Absoluter Ursprung im Modell
  origin() {
    const o = this.offset.slice();
    for (let p = this.parent; p; p = p.parent) { o[0] += p.offset[0]; o[1] += p.offset[1]; o[2] += p.offset[2]; }
    return o;
  }
  // Fläche (3 oder 4 Punkte, gegen den Uhrzeigersinn von aussen gesehen), flach schattiert
  face(pts, mat, uvs) {
    const n = normal(pts[0], pts[1], pts[2]);
    const cell = (mat % ATLAS_CELLS);
    const u0 = (cell + 0.12) / ATLAS_CELLS, u1 = (cell + 0.88) / ATLAS_CELLS;
    const def = pts.length === 4 ? [[0, 0], [1, 0], [1, 1], [0, 1]] : [[0, 0], [1, 0], [0.5, 1]];
    const base = this.verts.length;
    pts.forEach((p, i) => {
      const t = (uvs || def)[i];
      this.verts.push({ p, n, uv: [u0 + (u1 - u0) * t[0], 0.12 + 0.76 * t[1]] });
    });
    this.tris.push([base, base + 1, base + 2]);
    if (pts.length === 4) this.tris.push([base, base + 2, base + 3]);
    return this;
  }
  // Quader um Mittelpunkt c mit Grösse s. bevel: Abschrägung der oberen Kanten (Elmos). taper: Verjüngung oben (0–1)
  box(c, s, mat, opt) {
    opt = opt || {};
    const [cx, cy, cz] = c, hx = s[0] / 2, hy = s[1] / 2, hz = s[2] / 2;
    const t = 1 - (opt.taper || 0), tz = 1 - (opt.taperZ != null ? opt.taperZ : (opt.taper || 0));
    const sh = opt.shiftTop || [0, 0];
    const B = [[cx - hx, cy - hy, cz - hz], [cx + hx, cy - hy, cz - hz], [cx + hx, cy - hy, cz + hz], [cx - hx, cy - hy, cz + hz]];
    const T = [[cx - hx * t + sh[0], cy + hy, cz - hz * tz + sh[1]], [cx + hx * t + sh[0], cy + hy, cz - hz * tz + sh[1]],
               [cx + hx * t + sh[0], cy + hy, cz + hz * tz + sh[1]], [cx - hx * t + sh[0], cy + hy, cz + hz * tz + sh[1]]];
    const top = opt.topMat != null ? opt.topMat : mat;
    this.face([T[0], T[3], T[2], T[1]], top);
    if (!opt.noBottom) this.face([B[0], B[1], B[2], B[3]], mat);
    this.face([B[0], T[0], T[1], B[1]], opt.backMat != null ? opt.backMat : mat); // -z
    this.face([B[2], T[2], T[3], B[3]], opt.frontMat != null ? opt.frontMat : mat); // +z
    this.face([B[1], T[1], T[2], B[2]], opt.sideMat != null ? opt.sideMat : mat); // +x
    this.face([B[3], T[3], T[0], B[0]], opt.sideMat != null ? opt.sideMat : mat); // -x
    return this;
  }
  // Zylinder/Kegel entlang einer Achse. c = Mittelpunkt der Grundfläche, h Länge, r unten, r2 oben
  cyl(c, r, h, mat, opt) {
    opt = opt || {};
    const seg = opt.seg || 10, r2 = opt.r2 != null ? opt.r2 : r, axis = opt.axis || 'y';
    const capMat = opt.capMat != null ? opt.capMat : mat;
    const P = (ang, rad, d) => {
      const a = Math.cos(ang) * rad, b = Math.sin(ang) * rad;
      if (axis === 'y') return [c[0] + a, c[1] + d, c[2] + b];
      if (axis === 'z') return [c[0] + a, c[1] + b, c[2] + d];
      return [c[0] + d, c[1] + a, c[2] + b];
    };
    // Für y-Zylinder ist die Seitenreihenfolge umgekehrt (Normalen zeigen sonst nach innen)
    const flip = axis !== 'y';
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2 + (opt.rot || 0), a1 = ((i + 1) / seg) * Math.PI * 2 + (opt.rot || 0);
      const q = [P(a0, r, 0), P(a1, r, 0), P(a1, r2, h), P(a0, r2, h)];
      this.face(flip ? q : [q[0], q[3], q[2], q[1]], mat, [[0, 0], [0, 1], [1, 1], [1, 0]].map(([u, v]) => [(i % 2 ? 1 - u : u) * 0.5 + 0.25, v]));
      if (r2 > 0.01 && !opt.noTop) {
        const tri = [P(a0, r2, h), P(a1, r2, h), P(0, 0, h)];
        this.face(flip ? tri : [tri[0], tri[2], tri[1]], capMat);
      }
      if (!opt.noBottom && r > 0.01) {
        const tri = [P(a0, r, 0), P(0, 0, 0), P(a1, r, 0)];
        this.face(flip ? tri : [tri[0], tri[2], tri[1]], capMat);
      }
    }
    // Spitze für Kegel (r2 = 0) ist über die Seitenflächen bereits geschlossen
    return this;
  }
  // Niedrig aufgelöste Kugel/Kuppel. squash staucht in y, dome: nur obere Hälfte
  sphere(c, r, mat, opt) {
    opt = opt || {};
    const seg = opt.seg || 10, rings = opt.rings || 6, sy = opt.squash || 1;
    const r0 = opt.dome ? rings / 2 : 0;
    const P = (i, j) => {
      const th = (j / rings) * Math.PI, ph = (i / seg) * Math.PI * 2;
      return [c[0] + Math.sin(th) * Math.cos(ph) * r, c[1] + Math.cos(th) * r * sy, c[2] + Math.sin(th) * Math.sin(ph) * r];
    };
    for (let j = 0; j < (opt.dome ? rings / 2 : rings); j++) {
      for (let i = 0; i < seg; i++) {
        const a = P(i, j), b = P(i + 1, j), cc = P(i + 1, j + 1), d = P(i, j + 1);
        if (j === 0) this.face([a, cc, d], mat);
        else if (j === rings - 1) this.face([a, b, d], mat);
        else this.face([a, b, cc, d], mat);
      }
    }
    void r0;
    return this;
  }
}

function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function normal(a, b, c) {
  const n = cross(sub(b, a), sub(c, a));
  const l = Math.hypot(n[0], n[1], n[2]) || 1;
  return [n[0] / l, n[1] / l, n[2] / l];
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

  // S3O schreiben. Die Flächen wurden gegen den Uhrzeigersinn angelegt; S3O erwartet dieselbe Reihenfolge.
  toS3O(tex1, tex2) {
    const bufs = []; let size = 0;
    const alloc = (n) => { const b = Buffer.alloc(n); bufs.push(b); const off = size; size += n; return { b, off }; };
    const str = (s) => { const { off } = alloc(0); const b = Buffer.from(s + '\0', 'latin1'); bufs.push(b); size += b.length; return off; };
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

module.exports = { Model, ATLAS_CELLS };
