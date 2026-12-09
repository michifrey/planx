// Kleiner Software-Renderer für Bauvorschaubilder (unitpics) und Kontaktbögen.
// Orthografische Schrägansicht, Z-Puffer, Texturatlas mit Teamfarbe, Glanz und Selbstleuchten.
'use strict';
const { norm } = require('./s3o');

function rotY(p, a) { const c = Math.cos(a), s = Math.sin(a); return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]; }
function rotX(p, a) { const c = Math.cos(a), s = Math.sin(a); return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c]; }

// model: Model aus s3o.js, tex: { w, h, t1, t2 } aus atlas.js
// opt: size (Pixel), team [r,g,b] 0–255, yaw, pitch (Bogenmass), bg: 'gradient' | null, ss (Überabtastung)
function renderModel(model, tex, opt) {
  opt = opt || {};
  const size = opt.size || 128, ss = opt.ss || 3, S = size * ss;
  const yaw = opt.yaw != null ? opt.yaw : -0.65, pitch = opt.pitch != null ? opt.pitch : 0.5;
  const team = opt.team || [80, 170, 255];
  const view = (p) => rotX(rotY(p, yaw), pitch);
  const tris = model.triangles().map((t) => t.map((v) => ({ p: view(v.p), n: norm(view(v.n)), uv: v.uv })));
  // Einpassen
  let mnx = 1e9, mny = 1e9, mxx = -1e9, mxy = -1e9;
  for (const t of tris) for (const v of t) { mnx = Math.min(mnx, v.p[0]); mxx = Math.max(mxx, v.p[0]); mny = Math.min(mny, v.p[1]); mxy = Math.max(mxy, v.p[1]); }
  const ext = Math.max(mxx - mnx, mxy - mny) * (opt.margin || 1.18);
  const k = S / ext, cx = (mnx + mxx) / 2, cy = (mny + mxy) / 2;
  const SX = (p) => (p[0] - cx) * k + S / 2, SY = (p) => S / 2 - (p[1] - cy) * k;
  const col = new Float32Array(S * S * 3), alpha = new Float32Array(S * S), depth = new Float32Array(S * S).fill(-1e9);
  const L = norm([-0.45, 0.75, 0.5]);
  const sample = (uv) => {
    const x = Math.min(tex.w - 1, Math.max(0, Math.floor(uv[0] * tex.w)));
    const y = Math.min(tex.h - 1, Math.max(0, Math.floor(uv[1] * tex.h)));
    const o = (y * tex.w + x) * 4;
    return [tex.t1[o], tex.t1[o + 1], tex.t1[o + 2], tex.t1[o + 3] / 255, tex.t2[o] / 255, tex.t2[o + 1] / 255];
  };
  for (const t of tris) {
    const a = t[0], b = t[1], c = t[2];
    const x0 = SX(a.p), y0 = SY(a.p), x1 = SX(b.p), y1 = SY(b.p), x2 = SX(c.p), y2 = SY(c.p);
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (Math.abs(area) < 1e-6) continue;
    // Rückseiten wie in der Engine verwerfen (Bildschirm-y zeigt nach unten: Vorderseite hat area < 0)
    if (opt.cull !== false && area > 0) continue;
    const bx0 = Math.max(0, Math.floor(Math.min(x0, x1, x2))), bx1 = Math.min(S - 1, Math.ceil(Math.max(x0, x1, x2)));
    const by0 = Math.max(0, Math.floor(Math.min(y0, y1, y2))), by1 = Math.min(S - 1, Math.ceil(Math.max(y0, y1, y2)));
    for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) {
      const px = x + 0.5, py = y + 0.5;
      const w0 = ((x1 - px) * (y2 - py) - (x2 - px) * (y1 - py)) / area;
      const w1 = ((x2 - px) * (y0 - py) - (x0 - px) * (y2 - py)) / area;
      const w2 = 1 - w0 - w1;
      if (w0 < 0 || w1 < 0 || w2 < 0) continue;
      const z = a.p[2] * w0 + b.p[2] * w1 + c.p[2] * w2;
      const i = y * S + x;
      if (z <= depth[i]) continue;
      depth[i] = z;
      let n = norm([a.n[0] * w0 + b.n[0] * w1 + c.n[0] * w2, a.n[1] * w0 + b.n[1] * w1 + c.n[1] * w2, a.n[2] * w0 + b.n[2] * w1 + c.n[2] * w2]);
      // Rückseiten (z. B. Innenflächen) zur Kamera drehen
      if (n[2] < 0) n = n.map((q) => -q);
      const uv = [a.uv[0] * w0 + b.uv[0] * w1 + c.uv[0] * w2, a.uv[1] * w0 + b.uv[1] * w1 + c.uv[1] * w2];
      const s = sample(uv);
      const base = [0, 1, 2].map((j) => s[j] * (1 - s[3]) + (s[j] / 255) * team[j] * s[3] * 1.05);
      const diff = Math.max(0, n[0] * L[0] + n[1] * L[1] + n[2] * L[2]);
      const amb = 0.42 + 0.18 * n[1];
      const h = norm([L[0], L[1], L[2] + 1]);
      const spec = Math.pow(Math.max(0, n[0] * h[0] + n[1] * h[1] + n[2] * h[2]), 24) * s[5] * 160;
      for (let j = 0; j < 3; j++) {
        const lit = base[j] * (amb + diff * 0.78) + spec;
        col[i * 3 + j] = lit * (1 - s[4]) + base[j] * 1.25 * s[4];
      }
      alpha[i] = 1;
    }
  }
  // Verkleinern, Hintergrund
  const out = new Uint8Array(size * size * 4);
  const bgA = opt.bgA || [18, 26, 36], bgB = opt.bgB || [44, 62, 82];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < ss; sy++) for (let sx = 0; sx < ss; sx++) {
      const i = (y * ss + sy) * S + x * ss + sx;
      if (alpha[i]) { r += col[i * 3]; g += col[i * 3 + 1]; b += col[i * 3 + 2]; a++; }
    }
    const o = (y * size + x) * 4, cov = a / (ss * ss);
    if (a) { r /= a; g /= a; b /= a; }
    if (opt.bg === null) {
      out[o] = Math.min(255, r); out[o + 1] = Math.min(255, g); out[o + 2] = Math.min(255, b); out[o + 3] = Math.round(cov * 255);
    } else {
      const d = Math.hypot(x / size - 0.5, y / size - 0.42) * 1.6;
      const t = Math.min(1, d);
      const bg = [0, 1, 2].map((j) => bgB[j] + (bgA[j] - bgB[j]) * t);
      out[o] = Math.min(255, r * cov + bg[0] * (1 - cov));
      out[o + 1] = Math.min(255, g * cov + bg[1] * (1 - cov));
      out[o + 2] = Math.min(255, b * cov + bg[2] * (1 - cov));
      out[o + 3] = 255;
    }
  }
  return out;
}

// Mehrere quadratische Bilder zu einem Bogen zusammensetzen
function sheet(images, size, cols) {
  const rows = Math.ceil(images.length / cols), W = cols * size, H = rows * size;
  const out = new Uint8Array(W * H * 4);
  images.forEach((img, n) => {
    const ox = (n % cols) * size, oy = Math.floor(n / cols) * size;
    for (let y = 0; y < size; y++) out.set(img.subarray(y * size * 4, (y + 1) * size * 4), ((oy + y) * W + ox) * 4);
  });
  return { w: W, h: H, data: out };
}

module.exports = { renderModel, sheet };
