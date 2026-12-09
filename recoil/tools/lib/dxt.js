// Einfacher DXT1-Kodierer (BC1, 4-Farben-Modus) für Kartentexturen.
'use strict';

function to565(r, g, b) { return ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3); }
function from565(c) {
  const r = (c >> 11) & 31, g = (c >> 5) & 63, b = c & 31;
  return [(r << 3) | (r >> 2), (g << 2) | (g >> 4), (b << 3) | (b >> 2)];
}

// Kodiert einen 4×4-Block. px: Array von 16×[r,g,b]. Schreibt 8 Bytes nach out[o].
function encodeBlock(px, out, o) {
  // Endpunkte entlang der Hauptachse (Näherung: Achse zwischen hellstem und dunkelstem Pixel nach Luminanz,
  // danach um 1/16 nach innen gezogen, damit Ausreisser nicht dominieren)
  let lo = 0, hi = 0, lmin = 1e9, lmax = -1;
  for (let i = 0; i < 16; i++) {
    const p = px[i], l = p[0] * 0.3 + p[1] * 0.59 + p[2] * 0.11;
    if (l < lmin) { lmin = l; lo = i; }
    if (l > lmax) { lmax = l; hi = i; }
  }
  const a = px[hi], b = px[lo];
  const inset = (x, y) => Math.round(x + (y - x) / 16);
  let c0 = to565(inset(a[0], b[0]), inset(a[1], b[1]), inset(a[2], b[2]));
  let c1 = to565(inset(b[0], a[0]), inset(b[1], a[1]), inset(b[2], a[2]));
  if (c0 < c1) { const t = c0; c0 = c1; c1 = t; }
  let idx = 0;
  if (c0 === c1) {
    // einfarbiger Block: Indizes alle 0
    if (c0 === 0) { c0 = 1; }
    else { c1 = c0 - 1; }
    idx = 0;
  } else {
    const p0 = from565(c0), p1 = from565(c1);
    const pal = [p0, p1,
      [(2 * p0[0] + p1[0]) / 3, (2 * p0[1] + p1[1]) / 3, (2 * p0[2] + p1[2]) / 3],
      [(p0[0] + 2 * p1[0]) / 3, (p0[1] + 2 * p1[1]) / 3, (p0[2] + 2 * p1[2]) / 3]];
    for (let i = 15; i >= 0; i--) {
      const p = px[i];
      let best = 0, bd = 1e12;
      for (let k = 0; k < 4; k++) {
        const dr = p[0] - pal[k][0], dg = p[1] - pal[k][1], db = p[2] - pal[k][2];
        const d = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
        if (d < bd) { bd = d; best = k; }
      }
      idx = (idx << 2) | best;
    }
  }
  out[o] = c0 & 255; out[o + 1] = c0 >> 8; out[o + 2] = c1 & 255; out[o + 3] = c1 >> 8;
  out[o + 4] = idx & 255; out[o + 5] = (idx >>> 8) & 255; out[o + 6] = (idx >>> 16) & 255; out[o + 7] = (idx >>> 24) & 255;
}

// Kodiert ein RGB-Bild (Uint8Array w*h*3, w und h Vielfache von 4) zu DXT1.
function encodeImage(w, h, rgb) {
  const out = Buffer.alloc((w / 4) * (h / 4) * 8);
  const px = []; for (let i = 0; i < 16; i++) px.push([0, 0, 0]);
  let o = 0;
  for (let by = 0; by < h; by += 4) {
    for (let bx = 0; bx < w; bx += 4) {
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
        const s = ((by + y) * w + bx + x) * 3, p = px[y * 4 + x];
        p[0] = rgb[s]; p[1] = rgb[s + 1]; p[2] = rgb[s + 2];
      }
      encodeBlock(px, out, o); o += 8;
    }
  }
  return out;
}

// Halbiert ein RGB-Bild (Boxfilter)
function halve(w, h, rgb) {
  const nw = w >> 1, nh = h >> 1, out = new Uint8Array(nw * nh * 3);
  for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) for (let c = 0; c < 3; c++) {
    const s = (2 * y * w + 2 * x) * 3 + c;
    out[(y * nw + x) * 3 + c] = (rgb[s] + rgb[s + 3] + rgb[s + w * 3] + rgb[s + w * 3 + 3] + 2) >> 2;
  }
  return out;
}

// DXT1 mit Mipmaps bis zur Kantenlänge 4
function encodeMips(w, h, rgb, levels) {
  const parts = [];
  for (let i = 0; i < levels; i++) {
    parts.push(encodeImage(w, h, rgb));
    if (i < levels - 1) { rgb = halve(w, h, rgb); w >>= 1; h >>= 1; }
  }
  return Buffer.concat(parts);
}

module.exports = { encodeImage, encodeMips, halve };
