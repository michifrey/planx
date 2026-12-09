// PLANX RTS-Prototyp — isometrische 2.5D-Darstellung.
// Die Simulation rechnet in Kartenfeldern (x nach Osten, y nach Süden); hier wird jedes
// Objekt als Körper mit Höhe in eine Isometrie projiziert und nach Tiefe sortiert gezeichnet.
var PX = window.PX = window.PX || {};

PX.Render = (function () {
  var R = PX.RULES, S = PX.Sim, T = R.TERRAIN, W = R.MAP_W, H = R.MAP_H;
  var HW = 32, HH = 16;          // halbe Feldbreite/-höhe in Pixeln bei Zoom 1
  var TEX = 24;                  // Pixel pro Feld in der Bodentextur

  // ---------- Hilfen ----------
  function hash(x, y) { var h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function smooth(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    var a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }
  var shadeCache = {};
  function shade(hex, f) {
    var key = hex + f;
    if (shadeCache[key]) return shadeCache[key];
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = n >> 8 & 255, b = n & 255;
    if (f < 1) { r *= f; g *= f; b *= f; } else { var k = f - 1; r += (255 - r) * k; g += (255 - g) * k; b += (255 - b) * k; }
    var hx = '#' + ((1 << 24) | (Math.min(255, r) << 16) | (Math.min(255, g) << 8) | Math.min(255, b)).toString(16).slice(1);
    return (shadeCache[key] = hx);
  }
  function circ(cx, cy, r, n) {
    var out = []; n = n || 12;
    for (var i = 0; i < n; i++) { var a = i / n * Math.PI * 2; out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    return out;
  }
  function rect(x0, y0, x1, y1) { return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; }
  function octa(x0, y0, x1, y1) {
    var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0) / 2, ry = (y1 - y0) / 2, out = [];
    for (var i = 0; i < 10; i++) { var a = i / 10 * Math.PI * 2 + 0.31; out.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); }
    return out;
  }
  // lokale Koordinaten einer Einheit (lx nach vorn, ly nach rechts) in Kartenkoordinaten
  function loc(u, lx, ly, ang) {
    ang = ang == null ? u.facing : ang;
    var c = Math.cos(ang), s = Math.sin(ang);
    return [u.x + lx * c - ly * s, u.y + lx * s + ly * c];
  }
  function rrect(u, lx, ly, l, w, ang) {
    return [loc(u, lx - l / 2, ly - w / 2, ang), loc(u, lx + l / 2, ly - w / 2, ang), loc(u, lx + l / 2, ly + w / 2, ang), loc(u, lx - l / 2, ly + w / 2, ang)];
  }

  // ---------- Renderer ----------
  function Renderer(canvas, minimap, game) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.mini = minimap; this.mctx = minimap.getContext('2d');
    this.game = game;
    this.cam = { x: 0, y: 0, zoom: 1 };
    this.ground = document.createElement('canvas');
    this.ground.width = W * TEX; this.ground.height = H * TEX;
    this.fog = document.createElement('canvas');
    this.fog.width = W; this.fog.height = H;
    this.fogData = this.fog.getContext('2d').createImageData(W, H);
    this.miniTerrain = document.createElement('canvas');
    this.miniTerrain.width = W; this.miniTerrain.height = H;
    this.rockH = new Float32Array(W * H);
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) this.rockH[y * W + x] = 14 + smooth(x / 3.2, y / 3.2) * 22 + hash(x, y) * 6;
    this.flakes = [];
    for (var i = 0; i < 90; i++) this.flakes.push({ x: Math.random(), y: Math.random(), s: 0.5 + Math.random() * 1.6, v: 0.3 + Math.random() * 0.7 });
    this.drawGround();
  }

  // ---------- Projektion ----------
  Renderer.prototype.P = function (x, y, z) {
    var c = this.cam;
    return [((x - y) * HW - c.x) * c.zoom, ((x + y) * HH - (z || 0) - c.y) * c.zoom];
  };
  Renderer.prototype.worldToScreen = function (x, y, z) { var p = this.P(x, y, z); return { x: p[0], y: p[1] }; };
  Renderer.prototype.screenToWorld = function (sx, sy) {
    var c = this.cam, ix = sx / c.zoom + c.x, iy = sy / c.zoom + c.y;
    return { x: (ix / HW + iy / HH) / 2, y: (iy / HH - ix / HW) / 2 };
  };
  Renderer.prototype.setIso = function (ctx, z) {
    var c = this.cam, zm = c.zoom;
    ctx.setTransform(HW * zm, HH * zm, -HW * zm, HH * zm, -c.x * zm, (-c.y - (z || 0)) * zm);
  };
  Renderer.prototype.centerOn = function (wx, wy) {
    var c = this.cam;
    c.x = (wx - wy) * HW - this.canvas.width / c.zoom / 2;
    c.y = (wx + wy) * HH - this.canvas.height / c.zoom / 2;
  };
  Renderer.prototype.clampCam = function () {
    var m = this.screenToWorld(this.canvas.width / 2, this.canvas.height / 2);
    var x = Math.max(2, Math.min(W - 2, m.x)), y = Math.max(2, Math.min(H - 2, m.y));
    if (x !== m.x || y !== m.y) this.centerOn(x, y);
  };
  // Kamera um Bildschirmpixel verschieben
  Renderer.prototype.panBy = function (dx, dy) {
    this.cam.x += dx / this.cam.zoom; this.cam.y += dy / this.cam.zoom;
    this.clampCam();
  };
  Renderer.prototype.zoomAt = function (sx, sy, f) {
    var c = this.cam, w = this.screenToWorld(sx, sy);
    c.zoom = Math.max(0.45, Math.min(2.2, c.zoom * f));
    c.x = (w.x - w.y) * HW - sx / c.zoom;
    c.y = (w.x + w.y) * HH - sy / c.zoom;
    this.clampCam();
  };
  Renderer.prototype.screenPos = function (e) {
    var z = e.kind === 'unit' ? (e.def.air ? 34 : 10) : 14;
    return this.worldToScreen(e.x, e.y, z);
  };
  Renderer.prototype.viewRange = function () {
    var cw = this.canvas.width, ch = this.canvas.height;
    var pts = [this.screenToWorld(0, 0), this.screenToWorld(cw, 0), this.screenToWorld(0, ch + 140 * this.cam.zoom), this.screenToWorld(cw, ch + 140 * this.cam.zoom)];
    var xs = pts.map(function (p) { return p.x; }), ys = pts.map(function (p) { return p.y; });
    return {
      x0: Math.max(0, Math.floor(Math.min.apply(null, xs)) - 1), x1: Math.min(W - 1, Math.ceil(Math.max.apply(null, xs)) + 1),
      y0: Math.max(0, Math.floor(Math.min.apply(null, ys)) - 1), y1: Math.min(H - 1, Math.ceil(Math.max.apply(null, ys)) + 1)
    };
  };
  function inScreen(r, e, pad) {
    var p = r.P(e.x, e.y, 0), m = pad || 120;
    return p[0] > -m && p[0] < r.canvas.width + m && p[1] > -m && p[1] < r.canvas.height + m * 1.5;
  }

  // ---------- Grundkörper ----------
  // Prisma über einem konvexen Polygon (Kartenkoordinaten) zwischen den Höhen z0 und z1
  Renderer.prototype.prism = function (ctx, pts, z0, z1, color, alpha, topColor) {
    var n = pts.length, cx = 0, cy = 0, i;
    for (i = 0; i < n; i++) { cx += pts[i][0]; cy += pts[i][1]; }
    cx /= n; cy /= n;
    var bot = [], top = [];
    for (i = 0; i < n; i++) { bot.push(this.P(pts[i][0], pts[i][1], z0)); top.push(this.P(pts[i][0], pts[i][1], z1)); }
    if (alpha != null) ctx.globalAlpha = alpha;
    if (z1 - z0 > 0.5) {
      for (i = 0; i < n; i++) {
        var j = (i + 1) % n, ex = pts[j][0] - pts[i][0], ey = pts[j][1] - pts[i][1];
        var nx = ey, ny = -ex, mx = (pts[i][0] + pts[j][0]) / 2 - cx, my = (pts[i][1] + pts[j][1]) / 2 - cy;
        if (nx * mx + ny * my < 0) { nx = -nx; ny = -ny; }
        if (nx + ny <= 0.0001) continue;
        var len = Math.abs(nx) + Math.abs(ny) || 1, t = (nx - ny) / len; // -1: Süd-West (dunkel), +1: Süd-Ost
        ctx.fillStyle = shade(color, Math.round((0.74 + 0.16 * t) * 20) / 20);
        ctx.beginPath(); ctx.moveTo(bot[i][0], bot[i][1]); ctx.lineTo(bot[j][0], bot[j][1]); ctx.lineTo(top[j][0], top[j][1]); ctx.lineTo(top[i][0], top[i][1]); ctx.closePath(); ctx.fill();
      }
    }
    ctx.fillStyle = topColor || color;
    ctx.beginPath(); ctx.moveTo(top[0][0], top[0][1]);
    for (i = 1; i < n; i++) ctx.lineTo(top[i][0], top[i][1]);
    ctx.closePath(); ctx.fill();
    if (alpha != null) ctx.globalAlpha = 1;
  };
  Renderer.prototype.line = function (ctx, a, za, b, zb, color, w) {
    var p = this.P(a[0], a[1], za), q = this.P(b[0], b[1], zb);
    ctx.strokeStyle = color; ctx.lineWidth = Math.max(1, w * this.cam.zoom);
    ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke();
  };
  var glowCache = {};
  function glowSprite(color) {
    if (glowCache[color]) return glowCache[color];
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return (glowCache[color] = c);
  }
  Renderer.prototype.glow = function (ctx, x, y, z, r, color, a) {
    var p = this.P(x, y, z), rr = r * this.cam.zoom;
    if (a != null && a <= 0.01) return;
    ctx.globalAlpha = a == null ? 1 : Math.min(1, a);
    ctx.drawImage(glowSprite(color), p[0] - rr, p[1] - rr, rr * 2, rr * 2);
    ctx.globalAlpha = 1;
  };
  Renderer.prototype.groundEllipse = function (ctx, x, y, r, fill, stroke, lw) {
    this.setIso(ctx, 0);
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = (lw || 2) / (HW * this.cam.zoom) * 1.4; ctx.stroke(); }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  };

  // ---------- Boden ----------
  var GROUND_BASE = [52, 64, 76];
  Renderer.prototype.drawGroundTile = function (ctx, x, y) {
    var g = this.game, t = g.terrain[S.idx(x, y)], px = x * TEX, py = y * TEX;
    var n = smooth(x / 6, y / 6) * 0.6 + smooth(x / 2, y / 2) * 0.25 + hash(x, y) * 0.15;
    var lv = g.level ? g.level[S.idx(x, y)] : 0;
    var k = 0.74 + n * 0.3 + lv * 0.14;   // höhere Stufen heller
    ctx.fillStyle = 'rgb(' + (GROUND_BASE[0] * k | 0) + ',' + (GROUND_BASE[1] * k | 0) + ',' + (GROUND_BASE[2] * k | 0) + ')';
    ctx.fillRect(px, py, TEX, TEX);
    // Schneeflecken
    if (smooth(x / 4 + 9, y / 4 + 3) > 0.62) { ctx.fillStyle = 'rgba(220,235,245,0.18)'; ctx.fillRect(px, py, TEX, TEX); }
    ctx.fillStyle = 'rgba(200,225,240,0.07)';
    for (var i = 0; i < 4; i++) ctx.fillRect(px + hash(x * 3 + i, y) * TEX, py + hash(y * 5 + i, x) * TEX, 2, 1);
    if (g.ramp && g.ramp[S.idx(x, y)]) { ctx.fillStyle = 'rgba(20,28,38,0.35)'; for (var r = 2; r < TEX; r += 6) { if (g.rampDir[S.idx(x, y)] < 2) ctx.fillRect(px + r, py, 2, TEX); else ctx.fillRect(px, py + r, TEX, 2); } }
    // Klippenkanten: dunkle Linie zum tieferen Nachbarn
    if (g.level) [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(function (d, q) {
      var nx = x + d[0], ny = y + d[1];
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) return;
      var ni = S.idx(nx, ny);
      if (g.level[ni] >= lv || (g.ramp[ni] && g.level[ni] === lv - 1)) return;
      ctx.fillStyle = 'rgba(5,8,12,0.75)';
      if (q === 0) ctx.fillRect(px + TEX - 3, py, 3, TEX); else if (q === 1) ctx.fillRect(px, py + TEX - 3, TEX, 3); else if (q === 2) ctx.fillRect(px, py, 3, TEX); else ctx.fillRect(px, py, TEX, 3);
    });
    if (t === T.ROCK) { ctx.fillStyle = '#2a2f36'; ctx.fillRect(px, py, TEX, TEX); }
    else if (t === T.ORE) {
      ctx.fillStyle = '#5c3a26'; ctx.fillRect(px, py, TEX, TEX);
      ctx.fillStyle = '#b8652f';
      for (var j = 0; j < 6; j++) ctx.fillRect(px + hash(x + j, y * 3) * (TEX - 4), py + hash(y + j * 7, x) * (TEX - 3), 3 + hash(j, x) * 3, 2);
      ctx.fillStyle = '#e39a62'; ctx.fillRect(px + hash(x, y + 9) * (TEX - 3), py + hash(y, x + 9) * (TEX - 3), 2, 2);
    } else if (t === T.CRYSTAL) {
      ctx.fillStyle = '#183847'; ctx.fillRect(px, py, TEX, TEX);
      ctx.fillStyle = 'rgba(127,227,255,0.25)'; ctx.fillRect(px + 3, py + 3, TEX - 6, TEX - 6);
    } else if (t === T.ICE) {
      ctx.fillStyle = '#a9cde3'; ctx.fillRect(px, py, TEX, TEX);
      ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fillRect(px + hash(x, y) * 10, py + 4 + hash(y, x) * 12, 9, 1);
      ctx.fillStyle = 'rgba(60,110,140,0.25)'; ctx.fillRect(px + hash(y, x + 3) * 14, py + hash(x, y + 3) * 18, 6, 1);
    }
  };
  var MINI_COL = ['#3a4855', '#62676e', '#c8743c', '#7fe3ff', '#bfdcee'];
  Renderer.prototype.drawGround = function () {
    var ctx = this.ground.getContext('2d'), m = this.miniTerrain.getContext('2d');
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      this.drawGroundTile(ctx, x, y);
      m.fillStyle = MINI_COL[this.game.terrain[S.idx(x, y)]]; m.fillRect(x, y, 1, 1);
    }
  };
  Renderer.prototype.updateTerrain = function () {
    var g = this.game;
    if (!g.terrainDirty.length) return;
    var ctx = this.ground.getContext('2d'), m = this.miniTerrain.getContext('2d');
    g.terrainDirty.forEach(function (i) {
      var x = i % W, y = (i / W) | 0;
      this.drawGroundTile(ctx, x, y);
      ctx.fillStyle = 'rgba(90,70,55,0.55)'; ctx.fillRect(x * TEX + 2, y * TEX + 2, TEX - 4, TEX - 4);
      m.fillStyle = MINI_COL[g.terrain[i]]; m.fillRect(x, y, 1, 1);
    }, this);
    g.terrainDirty.length = 0;
  };
  Renderer.prototype.updateFog = function (pid) {
    var p = this.game.players[pid], d = this.fogData.data;
    for (var i = 0; i < W * H; i++) {
      var a = p.visible[i] ? 0 : p.explored[i] ? 125 : 250;
      d[i * 4] = 5; d[i * 4 + 1] = 9; d[i * 4 + 2] = 16; d[i * 4 + 3] = a;
    }
    this.fog.getContext('2d').putImageData(this.fogData, 0, 0);
  };

  // ---------- Gelände-Objekte ----------
  Renderer.prototype.drawRock = function (ctx, x, y) {
    var h = this.rockH[y * W + x];
    this.prism(ctx, rect(x, y, x + 1, y + 1), 0, h, '#6a7079', null, hash(x, y) > 0.55 ? '#d7e4ee' : '#8b929b');
  };
  Renderer.prototype.drawCrystal = function (ctx, x, y, amount, t) {
    var k = Math.max(0.35, Math.min(1, amount / R.DEPOSIT.crystal));
    for (var i = 0; i < 3; i++) {
      var cx = x + 0.2 + hash(x * 7 + i, y) * 0.6, cy = y + 0.2 + hash(y * 7 + i, x) * 0.6, h = (10 + hash(x + i, y + i) * 20) * k;
      this.prism(ctx, circ(cx, cy, 0.07 + hash(i, x) * 0.05, 5), 0, h, '#4fb9dc', null, '#c9f6ff');
    }
    this.glow(ctx, x + 0.5, y + 0.5, 10 * k, 26, 'rgba(127,227,255,0.35)', 0.5 + 0.2 * Math.sin(t * 2 + x + y));
  };

  // ---------- Einheiten ----------
  Renderer.prototype.drawUnit = function (ctx, u, color, t) {
    var d = u.def, helio = d.faction === 'heliopathen', z0 = 0, self = this;
    var flash = u.hitFlash > 0, body = flash ? '#ffffff' : color, light = shade(color, 1.35), dark = shade(color, 0.45);
    var moving = u.order && (u.order.type === 'move' || u.order.type === 'amove' || u.order.type === 'build') && !u.working;
    if (d.air) {
      z0 = 30 + Math.sin(t * 2.5 + u.id) * 2.5;
      this.groundEllipse(ctx, u.x + 0.15, u.y + 0.15, d.radius * 0.8, 'rgba(0,0,0,0.28)');
    } else this.groundEllipse(ctx, u.x, u.y, d.radius * 0.95, 'rgba(0,0,0,0.3)');
    var aim = u.facing;
    switch (d.category) {
      case 'Infanterie': {
        var spots = [[0.13, 0], [-0.1, -0.15], [-0.1, 0.15]];
        spots.forEach(function (s, i) {
          var p = loc(u, s[0], s[1]), bob = moving ? Math.abs(Math.sin(t * 9 + i * 2 + u.id)) * 1.5 : 0;
          if (helio) {
            self.prism(ctx, circ(p[0], p[1], 0.085, 8), bob, 11 + bob, body, null, light);
            for (var k = 0; k < 3; k++) {
              var a = u.facing + Math.PI + (k - 1) * 0.7, q = [p[0] + Math.cos(a) * 0.16, p[1] + Math.sin(a) * 0.16];
              self.line(ctx, p, 4 + bob, q, 0, dark, 1.6);
            }
            self.prism(ctx, circ(p[0], p[1], 0.05, 6), 11 + bob, 15 + bob, light);
            if (d.id === 'heliopathen-sonnenspeer') {
              var tip = loc(u, s[0] + 0.2, s[1]);
              self.line(ctx, p, 10 + bob, tip, 15 + bob, '#ffe39a', 1.5);
              self.glow(ctx, tip[0], tip[1], 15 + bob, 7, 'rgba(255,220,120,0.9)');
            }
          } else {
            self.prism(ctx, circ(p[0], p[1], 0.045, 6), 0, 6 + bob, dark);
            self.prism(ctx, circ(p[0], p[1], 0.065, 6), 6 + bob, 12 + bob, body);
            self.prism(ctx, circ(p[0], p[1], 0.04, 6), 12 + bob, 15 + bob, light);
            self.line(ctx, p, 10 + bob, loc(u, s[0] + 0.17, s[1]), 10 + bob, '#1a2430', 2);
          }
        });
        break;
      }
      case 'Unterstützung': {
        if (helio) {
          this.prism(ctx, circ(u.x, u.y, 0.2, 10), 0, 7, body, null, light);
          this.prism(ctx, circ(u.x, u.y, 0.12, 8), 7, 12, light);
          for (var k2 = 0; k2 < 4; k2++) { var a2 = k2 * Math.PI / 2 + t * (u.working ? 3 : 0.5); self.line(ctx, [u.x, u.y], 5, [u.x + Math.cos(a2) * 0.32, u.y + Math.sin(a2) * 0.32], 0, dark, 1.5); }
        } else {
          this.prism(ctx, rrect(u, 0, -0.14, 0.5, 0.08), 0, 4, '#1b232c');
          this.prism(ctx, rrect(u, 0, 0.14, 0.5, 0.08), 0, 4, '#1b232c');
          this.prism(ctx, rrect(u, 0, 0, 0.46, 0.26), 3, 8, body, null, light);
          this.prism(ctx, rrect(u, -0.08, 0, 0.18, 0.2), 8, 12, '#e8c84a');
          var arm = loc(u, 0.34, 0);
          this.line(ctx, loc(u, -0.05, 0), 12, arm, u.working ? 8 + Math.sin(t * 10) * 3 : 14, '#e8c84a', 2);
        }
        if (u.working && Math.sin(t * 23 + u.id) > 0.2) {
          var sp = loc(u, 0.38, 0);
          this.glow(ctx, sp[0], sp[1], 6, 9, 'rgba(255,240,170,1)');
        }
        break;
      }
      case 'Fahrzeug': {
        var cmd = d.id === 'terraner-kommandofahrzeug', aa = d.id === 'terraner-flugabwehr';
        if (cmd) {
          for (var w = 0; w < 4; w++) { var wp = loc(u, w < 2 ? 0.24 : -0.24, w % 2 ? 0.2 : -0.2); this.prism(ctx, circ(wp[0], wp[1], 0.08, 8), 0, 5, '#171d24'); }
        } else {
          this.prism(ctx, rrect(u, 0, -0.23, 0.78, 0.13), 0, 6, '#1b232c');
          this.prism(ctx, rrect(u, 0, 0.23, 0.78, 0.13), 0, 6, '#1b232c');
        }
        this.prism(ctx, rrect(u, 0, 0, cmd ? 0.74 : 0.7, 0.36), 4, 11, body, null, light);
        if (cmd) {
          this.prism(ctx, rrect(u, -0.1, 0, 0.3, 0.26), 11, 16, light);
          var mast = loc(u, -0.1, 0);
          this.line(ctx, mast, 16, mast, 30, '#cfe6ff', 1.5);
          var da = t * 1.5, dp = [mast[0] + Math.cos(da) * 0.12, mast[1] + Math.sin(da) * 0.12];
          this.line(ctx, [mast[0] - (dp[0] - mast[0]), mast[1] - (dp[1] - mast[1])], 27, dp, 27, '#e8f6ff', 3);
          this.glow(ctx, mast[0], mast[1], 31, 6, 'rgba(160,230,255,1)', 0.5 + 0.5 * Math.sin(t * 6));
        } else {
          var tur = loc(u, -0.04, 0);
          this.prism(ctx, circ(tur[0], tur[1], 0.17, 6), 11, 17, shade(color, 0.85), null, light);
          if (aa) {
            [-0.06, 0.06].forEach(function (o) { self.line(ctx, loc(u, -0.04, o, aim), 15, loc(u, 0.22, o, aim), 27, '#cfd8e2', 2); });
          } else {
            [-0.05, 0.05].forEach(function (o) { self.line(ctx, loc(u, 0, o, aim), 14, loc(u, 0.5, o, aim), 14, '#cfd8e2', 2.5); });
          }
        }
        break;
      }
      case 'Mech': {
        var k = d.radius / 0.62, step = moving ? Math.sin(t * 7 + u.id) * 0.1 : 0;
        var leg1 = rrect(u, step * k, -0.16 * k, 0.2 * k, 0.12 * k), leg2 = rrect(u, -step * k, 0.16 * k, 0.2 * k, 0.12 * k);
        this.prism(ctx, leg1, 0, 13 * k, '#232c36');
        this.prism(ctx, leg2, 0, 13 * k, '#232c36');
        var torso = helio ? circ(u.x, u.y, 0.27 * k, 10) : rrect(u, 0, 0, 0.42 * k, 0.46 * k);
        this.prism(ctx, torso, 12 * k, 26 * k, body, null, light);
        if (helio) {
          this.prism(ctx, circ(loc(u, 0.08, 0)[0], loc(u, 0.08, 0)[1], 0.13 * k, 8), 26 * k, 31 * k, light);
          for (var tt = 0; tt < 4; tt++) { var ta = u.facing + Math.PI + (tt - 1.5) * 0.5; self.line(ctx, [u.x, u.y], 16 * k, [u.x + Math.cos(ta) * 0.4 * k, u.y + Math.sin(ta) * 0.4 * k], 2, dark, 2); }
          this.glow(ctx, loc(u, 0.2, 0)[0], loc(u, 0.2, 0)[1], 22 * k, 9 * k, 'rgba(255,190,90,0.9)');
        } else {
          this.prism(ctx, rrect(u, 0.1 * k, 0, 0.16 * k, 0.22 * k), 26 * k, 30 * k, '#9ee8ff');
        }
        if (d.id === 'terraner-siege') {
          this.prism(ctx, rrect(u, -0.12, 0, 0.3, 0.3), 26, 34, dark);
          this.line(ctx, loc(u, 0, 0, aim), 31, loc(u, 0.85, 0, aim), 35, '#d6dde6', 6);
        } else {
          [-0.27, 0.27].forEach(function (o) { self.line(ctx, loc(u, 0, o * k, aim), 21 * k, loc(u, 0.45 * k, o * k, aim), 21 * k, '#d6dde6', 3.5 * k); });
        }
        break;
      }
      case 'Luft': {
        if (helio) {
          this.prism(ctx, circ(u.x, u.y, 0.22, 12), z0, z0 + 6, body, 0.85, light);
          this.prism(ctx, circ(u.x, u.y, 0.15, 10), z0 + 6, z0 + 10, light, 0.85);
          for (var j = 0; j < 6; j++) {
            var ja = j / 6 * Math.PI * 2, jp = [u.x + Math.cos(ja) * 0.15, u.y + Math.sin(ja) * 0.15];
            this.line(ctx, jp, z0, [jp[0] + Math.sin(t * 3 + j) * 0.06, jp[1] + Math.cos(t * 3 + j) * 0.06], z0 - 12, 'rgba(255,200,140,0.7)', 1.2);
          }
          this.glow(ctx, u.x, u.y, z0 + 4, 14, 'rgba(255,190,100,0.6)');
        } else {
          var big = d.id === 'terraner-bomberdrohne' ? 1.35 : 1;
          var wing = [loc(u, 0.34 * big, 0), loc(u, -0.25 * big, -0.3 * big), loc(u, -0.12 * big, 0), loc(u, -0.25 * big, 0.3 * big)];
          this.prism(ctx, wing, z0, z0 + 3, body, null, light);
          this.prism(ctx, rrect(u, 0.02, 0, 0.3 * big, 0.1), z0 + 3, z0 + 6, dark);
          var eng = loc(u, -0.18 * big, 0);
          this.glow(ctx, eng[0], eng[1], z0 + 3, 8, 'rgba(120,220,255,0.9)');
        }
        break;
      }
      default:
        this.prism(ctx, circ(u.x, u.y, d.radius * 0.6, 8), 0, 10, body);
    }
  };

  // ---------- Gebäude ----------
  var BUILD_H = { basiskern: 50, generator: 32, aufbereitung: 28, bergwerk: 44, depot: 18, huette: 52, werkstatt: 30, labor: 40 };

  Renderer.prototype.drawBuilding = function (ctx, b, color, t, ghost) {
    var s = b.size, m = 0.1, x0 = b.tx + m, y0 = b.ty + m, x1 = b.tx + s - m, y1 = b.ty + s - m;
    var cx = b.tx + s / 2, cy = b.ty + s / 2, helio = b.faction === 'heliopathen', self = this;
    var alpha = ghost ? 0.55 : null;
    var dark = shade(color, 0.42), mid = shade(color, 0.7), light = shade(color, 1.3);
    var hall = helio ? octa : rect;
    var active = b.state === 'betrieb' && !(b.block && b.block.indexOf('Energiemangel') === 0);
    var building = !ghost && b.state && b.state !== 'betrieb' && b.state !== 'anschluss';
    var flash = b.hitFlash > 0;
    // Fundament
    this.prism(ctx, hall(b.tx + 0.04, b.ty + 0.04, b.tx + s - 0.04, b.ty + s - 0.04), 0, 4, helio ? '#5a4a3a' : '#4a5562', alpha, helio ? '#6e5a45' : '#5e6b7a');
    if (building) {
      var hb = BUILD_H[b.type] || 30, ph = Math.max(2, hb * b.progress);
      this.prism(ctx, hall(x0 + 0.15, y0 + 0.15, x1 - 0.15, y1 - 0.15), 4, 4 + ph, mid, 0.85, shade(color, 0.9));
      // Gerüst
      var corners = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
      ctx.globalAlpha = 0.85;
      corners.forEach(function (c) { self.line(ctx, c, 4, c, 4 + hb, '#e8c84a', 1.2); });
      for (var lv = 4 + 10; lv < 4 + hb; lv += 10) for (var ci = 0; ci < 4; ci++) self.line(ctx, corners[ci], lv, corners[(ci + 1) % 4], lv, 'rgba(232,200,74,0.7)', 1);
      ctx.globalAlpha = 1;
      return;
    }
    var c = flash ? '#e8f0f6' : color;
    switch (b.type) {
      case 'basiskern':
        if (helio) {
          this.prism(ctx, circ(cx, cy, 1.2, 14), 4, 16, mid, alpha, shade(color, 0.85));
          this.prism(ctx, circ(cx, cy, 0.9, 12), 16, 30, c, alpha, light);
          this.prism(ctx, circ(cx, cy, 0.5, 10), 30, 42, light, alpha);
        } else {
          this.prism(ctx, rect(x0 + 0.2, y0 + 0.2, x1 - 0.2, y1 - 0.2), 4, 14, mid, alpha, shade(color, 0.9));
          this.prism(ctx, circ(cx, cy, 0.62, 6), 14, 44, c, alpha, light);
          this.prism(ctx, circ(cx, cy, 0.35, 6), 44, 50, light, alpha);
          [[x0 + 0.35, y0 + 0.35], [x1 - 0.35, y1 - 0.35]].forEach(function (p) { self.prism(ctx, rect(p[0] - 0.18, p[1] - 0.18, p[0] + 0.18, p[1] + 0.18), 14, 22, dark, alpha, mid); });
        }
        if (!ghost) this.glow(ctx, cx, cy, helio ? 44 : 53, 16, helio ? 'rgba(255,190,90,1)' : 'rgba(140,220,255,1)', 0.5 + 0.5 * Math.sin(t * 3));
        break;
      case 'generator':
        this.prism(ctx, circ(cx, cy, 0.62, helio ? 7 : 12), 4, 26, c, alpha, light);
        this.prism(ctx, circ(cx, cy, 0.42, helio ? 7 : 12), 26, 32, mid, alpha, light);
        if (!ghost && active) {
          this.glow(ctx, cx, cy, 30, 24, helio ? 'rgba(255,200,100,0.9)' : 'rgba(255,245,160,0.9)', 0.55 + 0.35 * Math.sin(t * 5 + b.id));
          if (helio) for (var r3 = 0; r3 < 3; r3++) { var ra = t * 0.8 + r3 * 2.1; self.line(ctx, [cx, cy], 30, [cx + Math.cos(ra) * 0.75, cy + Math.sin(ra) * 0.75], 18, 'rgba(255,200,120,0.8)', 1.5); }
        }
        break;
      case 'aufbereitung':
        [[cx - 0.35, cy - 0.35], [cx + 0.35, cy + 0.35]].forEach(function (p, i) {
          self.prism(ctx, circ(p[0], p[1], 0.36, 12), 4, 20 + i * 4, helio ? c : mid, alpha, light);
          self.prism(ctx, circ(p[0], p[1], 0.26, 10), 20 + i * 4, 24 + i * 4, '#7ec6ef', alpha, '#bfe8ff');
        });
        this.line(ctx, [cx - 0.35, cy - 0.35], 14, [cx + 0.35, cy + 0.35], 14, dark, 3);
        break;
      case 'bergwerk':
        this.prism(ctx, hall(x0 + 0.1, y0 + 0.1, x1 - 0.1, y1 - 0.1), 4, 12, mid, alpha, shade(color, 0.9));
        var tw = [[cx - 0.22, cy - 0.22], [cx + 0.22, cy - 0.22], [cx + 0.22, cy + 0.22], [cx - 0.22, cy + 0.22]];
        tw.forEach(function (p, i) { self.line(ctx, p, 12, [cx, cy], 44, i % 2 ? light : mid, 2.2); });
        for (var lz = 20; lz < 44; lz += 8) { var f = (44 - lz) / 32; for (var ti = 0; ti < 4; ti++) self.line(ctx, [cx + (tw[ti][0] - cx) * f, cy + (tw[ti][1] - cy) * f], lz, [cx + (tw[(ti + 1) % 4][0] - cx) * f, cy + (tw[(ti + 1) % 4][1] - cy) * f], lz, dark, 1); }
        var ang = active && !ghost ? t * 2.5 : 0.6;
        this.line(ctx, [cx - Math.cos(ang) * 0.6, cy - Math.sin(ang) * 0.6], 36, [cx + Math.cos(ang) * 0.6, cy + Math.sin(ang) * 0.6], 36, light, 3);
        if (active && !ghost) for (var pd = 0; pd < 4; pd++) {
          var ph2 = (t * 0.7 + pd / 4 + b.id * 0.13) % 1;
          this.glow(ctx, cx + Math.sin(pd * 2.4) * 0.8, cy + Math.cos(pd * 1.7) * 0.8, ph2 * 18, 10 + ph2 * 10, 'rgba(170,120,90,0.7)', 1 - ph2);
        }
        break;
      case 'depot':
        var crates = [[0.2, 0.2, 14, '#8592a0'], [1.0, 0.2, 10, '#c9a24a'], [0.2, 1.0, 9, mid], [1.0, 1.0, 16, '#7b8794']];
        crates.forEach(function (k) { self.prism(ctx, hall(b.tx + k[0], b.ty + k[1], b.tx + k[0] + 0.7, b.ty + k[1] + 0.7), 4, 4 + k[2], k[3], alpha, shade(k[3], 1.25)); });
        break;
      case 'huette':
        this.prism(ctx, hall(x0 + 0.1, y0 + 0.4, x1 - 0.9, y1 - 0.1), 4, 24, c, alpha, light);
        this.prism(ctx, circ(x1 - 0.45, y0 + 0.5, 0.28, 10), 4, 52, '#59626d', alpha, '#2a3038');
        if (active && !ghost) {
          var win = this.P(x0 + 0.5, y1 - 0.1, 12), win2 = this.P(x1 - 1.0, y1 - 0.1, 12);
          ctx.strokeStyle = 'rgba(255,150,60,' + (0.6 + 0.3 * Math.sin(t * 7)) + ')'; ctx.lineWidth = 4 * this.cam.zoom;
          ctx.beginPath(); ctx.moveTo(win[0], win[1]); ctx.lineTo(win2[0], win2[1]); ctx.stroke();
          for (var sm = 0; sm < 5; sm++) {
            var q = (t * 0.35 + sm / 5 + b.id * 0.07) % 1;
            this.glow(ctx, x1 - 0.45 + q * 0.6, y0 + 0.5 - q * 0.3, 54 + q * 46, 10 + q * 22, 'rgba(180,190,200,0.8)', (1 - q) * 0.8);
          }
          this.glow(ctx, x1 - 0.45, y0 + 0.5, 53, 10, 'rgba(255,140,60,0.9)', 0.6);
        }
        break;
      case 'werkstatt':
        this.prism(ctx, hall(x0 + 0.1, y0 + 0.1, x1 - 0.1, y1 - 0.1), 4, 22, c, alpha, light);
        if (!helio) for (var sw = 0; sw < 3; sw++) {
          var sx0 = x0 + 0.15 + sw * 0.85;
          this.prism(ctx, [[sx0, y0 + 0.15], [sx0 + 0.7, y0 + 0.15], [sx0 + 0.7, y1 - 0.15], [sx0, y1 - 0.15]], 22, 22 + 8, mid, alpha, sw % 2 ? '#9ee8ff' : light);
        } else this.prism(ctx, circ(cx, cy, 0.8, 10), 22, 32, mid, alpha, light);
        var door = [this.P(cx - 0.5, y1 - 0.1, 4), this.P(cx + 0.5, y1 - 0.1, 4), this.P(cx + 0.5, y1 - 0.1, 17), this.P(cx - 0.5, y1 - 0.1, 17)];
        ctx.fillStyle = b.queue && b.queue.length && active ? 'rgba(255,220,140,' + (0.65 + 0.25 * Math.sin(t * 4)) + ')' : '#1a222b';
        ctx.beginPath(); door.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.closePath(); ctx.fill();
        break;
      case 'labor':
        this.prism(ctx, hall(x0 + 0.1, y0 + 0.1, x1 - 0.1, y1 - 0.1), 4, 16, c, alpha, light);
        this.prism(ctx, circ(cx, cy, 0.08, 6), 16, 34, '#b8c4d0', alpha);
        var da2 = t * (b.research ? 1.2 : 0.2);
        ctx.save();
        var dc = this.P(cx, cy, 38);
        ctx.translate(dc[0], dc[1]); ctx.rotate(Math.sin(da2) * 0.4);
        ctx.fillStyle = '#d9e6f2'; ctx.strokeStyle = '#8b98a5'; ctx.lineWidth = 1.5 * this.cam.zoom;
        ctx.beginPath(); ctx.ellipse(0, 0, 20 * this.cam.zoom, 9 * this.cam.zoom, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.restore();
        if (!ghost) this.glow(ctx, cx, cy, 44, 8, b.research ? 'rgba(150,240,255,1)' : 'rgba(255,90,90,1)', 0.5 + 0.5 * Math.sin(t * 4));
        break;
    }
  };

  // ---------- Hauptbild ----------
  Renderer.prototype.render = function (ui) {
    var g = this.game, ctx = this.ctx, c = this.cam, cw = this.canvas.width, ch = this.canvas.height, pid = ui.pid, t = performance.now() / 1000;
    var self = this, me = g.players[pid];
    this.updateTerrain();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    var bg = ctx.createLinearGradient(0, 0, 0, ch);
    bg.addColorStop(0, '#04070c'); bg.addColorStop(1, '#0a1220');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, cw, ch);

    // Boden
    this.setIso(ctx, 0);
    ctx.imageSmoothingEnabled = c.zoom < 1.4;
    ctx.drawImage(this.ground, 0, 0, W, H);
    ctx.imageSmoothingEnabled = true;

    // Bezirke beim Platzieren
    if (ui.placing) {
      this.setIso(ctx, 0);
      ctx.strokeStyle = 'rgba(120,220,255,0.45)'; ctx.lineWidth = 0.08; ctx.setLineDash([0.4, 0.4]);
      g.entities.forEach(function (e) {
        if (e.kind !== 'building' || e.owner !== pid) return;
        var rr = e.type === 'basiskern' ? 16 : e.type === 'depot' ? 10 : 0;
        if (rr) { ctx.beginPath(); ctx.arc(e.x, e.y, rr, 0, Math.PI * 2); ctx.stroke(); }
      });
      ctx.setLineDash([]);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }

    var sel = new Set(ui.selection.map(function (e) { return e.id; }));
    // Auswahlmarkierungen am Boden
    ui.selection.forEach(function (e) {
      var col = e.owner === pid ? 'rgba(125,255,154,0.9)' : 'rgba(255,107,107,0.9)';
      if (e.kind === 'unit') self.groundEllipse(ctx, e.x + (e.def.air ? 0.15 : 0), e.y + (e.def.air ? 0.15 : 0), e.def.radius + 0.16, null, col, 2);
      else {
        self.setIso(ctx, 0); ctx.strokeStyle = col; ctx.lineWidth = 0.06;
        ctx.strokeRect(e.tx - 0.05, e.ty - 0.05, e.size + 0.1, e.size + 0.1);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      }
      if (e.kind === 'building' && e.rally && e.owner === pid) {
        self.setIso(ctx, 0); ctx.strokeStyle = 'rgba(140,255,170,0.7)'; ctx.lineWidth = 0.06; ctx.setLineDash([0.2, 0.25]);
        ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.rally.x, e.rally.y); ctx.stroke(); ctx.setLineDash([]);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        self.line(ctx, [e.rally.x, e.rally.y], 0, [e.rally.x, e.rally.y], 22, '#8cffaa', 2);
        var fl = self.P(e.rally.x, e.rally.y, 22), zz = c.zoom;
        ctx.fillStyle = '#8cffaa'; ctx.beginPath(); ctx.moveTo(fl[0], fl[1]); ctx.lineTo(fl[0] + 12 * zz, fl[1] + 4 * zz); ctx.lineTo(fl[0], fl[1] + 8 * zz); ctx.fill();
      }
    });

    // Platzierungsfläche
    if (ui.placing && ui.hover) {
      var def = S.buildingDefs[ui.placing], ptx = Math.round(ui.hover.x - def.size / 2), pty = Math.round(ui.hover.y - def.size / 2);
      var chk = S.canPlace(g, pid, ui.placing, ptx, pty);
      ui.placeCheck = { tx: ptx, ty: pty, ok: chk.ok, reason: chk.reason };
      this.setIso(ctx, 0);
      if (def.needs) { ctx.fillStyle = 'rgba(127,227,255,0.13)'; ctx.fillRect(ptx - def.needsRadius, pty - def.needsRadius, def.size + 2 * def.needsRadius, def.size + 2 * def.needsRadius); }
      ctx.fillStyle = chk.ok ? 'rgba(90,255,140,0.35)' : 'rgba(255,80,80,0.45)';
      ctx.fillRect(ptx, pty, def.size, def.size);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }

    // Tiefensortierte Objekte
    var vr = this.viewRange(), items = [];
    for (var y = vr.y0; y <= vr.y1; y++) for (var x = vr.x0; x <= vr.x1; x++) {
      var ii = y * W + x, tt = g.terrain[ii];
      if (tt !== T.ROCK && tt !== T.CRYSTAL) continue;
      if (!me.explored[ii]) continue;
      var sp = this.P(x + 0.5, y + 0.5, 0);
      if (sp[0] < -80 || sp[0] > cw + 80 || sp[1] < -60 || sp[1] > ch + 140 * c.zoom) continue;
      items.push({ k: x + y + 1, rock: tt === T.ROCK, x: x, y: y, a: g.amount[ii] });
    }
    var air = [];
    g.entities.forEach(function (e) {
      if (!inScreen(self, e, 160)) return;
      if (e.kind === 'building') {
        if (e.owner !== pid && !e.seenBy[pid]) return;
        e.faction = g.players[e.owner].faction;
        items.push({ k: e.x + e.y, e: e });
      } else {
        if (e.owner !== pid && !S.visibleTo(g, pid, e)) return;
        if (e.def.air) air.push(e); else items.push({ k: e.x + e.y, e: e });
      }
    });
    items.sort(function (a, b) { return a.k - b.k; });
    items.forEach(function (it) {
      if (!it.e) { if (it.rock) self.drawRock(ctx, it.x, it.y); else self.drawCrystal(ctx, it.x, it.y, it.a, t); return; }
      var e = it.e, col = g.players[e.owner].color;
      if (e.kind === 'building') self.drawBuilding(ctx, e, col, t, false);
      else self.drawUnit(ctx, e, col, t);
    });

    // Nebel über Boden und Objekten
    this.setIso(ctx, 0);
    ctx.drawImage(this.fog, 0, 0, W, H);
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // Luft über dem Nebel der eigenen Sicht
    air.sort(function (a, b) { return (a.x + a.y) - (b.x + b.y); });
    air.forEach(function (u) { self.drawUnit(ctx, u, g.players[u.owner].color, t); });

    // Effekte
    g.fx.forEach(function (f) {
      var col = g.players[f.owner] ? g.players[f.owner].color : '#ffffff', k = f.life / f.max;
      if (f.type === 'shot') {
        var a = self.P(f.x1, f.y1, 12), b = self.P(f.x2, f.y2, 10);
        ctx.globalAlpha = k; ctx.strokeStyle = shade(col, 1.55); ctx.lineWidth = (f.heavy ? 3 : 1.6) * c.zoom;
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
        ctx.globalAlpha = 1;
        if (k > 0.5) self.glow(ctx, f.x1, f.y1, 12, f.heavy ? 14 : 8, 'rgba(255,230,160,1)', k);
      } else if (f.type === 'shell') {
        var p = 1 - k, sx = f.x1 + (f.x2 - f.x1) * p, sy = f.y1 + (f.y2 - f.y1) * p;
        self.glow(ctx, sx, sy, 20 + Math.sin(p * Math.PI) * 60, 9, 'rgba(255,210,120,1)');
      } else if (f.type === 'boom') {
        self.groundEllipse(ctx, f.x1, f.y1, (1.25 - k) * f.r, 'rgba(255,170,80,' + (k * 0.45) + ')');
        self.glow(ctx, f.x1, f.y1, 10 + (1 - k) * 20, 18 + f.r * 26 * (1 - k * 0.5), 'rgba(255,200,120,1)', k);
        for (var dpi = 0; dpi < 5; dpi++) {
          var da = dpi * 1.256 + f.x1, dr = (1 - k) * f.r * 0.9;
          self.glow(ctx, f.x1 + Math.cos(da) * dr, f.y1 + Math.sin(da) * dr, 8 + (1 - k) * 30, 6, 'rgba(90,90,100,0.9)', k);
        }
      }
    });

    // Geisterbild beim Platzieren
    if (ui.placing && ui.placeCheck) {
      this.drawBuilding(ctx, { tx: ui.placeCheck.tx, ty: ui.placeCheck.ty, size: S.buildingDefs[ui.placing].size, x: 0, y: 0, type: ui.placing, faction: me.faction, state: 'betrieb', queue: [] }, me.color, t, true);
    }

    // Balken und Warnzeichen
    g.entities.forEach(function (e) {
      if (!inScreen(self, e, 60)) return;
      if (e.kind === 'unit' && e.owner !== pid && !S.visibleTo(g, pid, e)) return;
      if (e.kind === 'building' && e.owner !== pid && !e.seenBy[pid]) return;
      var isB = e.kind === 'building';
      var show = sel.has(e.id) || e.hp < e.maxHp * 0.999 || (isB && e.state !== 'betrieb') || (isB && (e.queue.length || e.research));
      var warn = isB && e.owner === pid && ((e.block && e.state !== 'betrieb') || e.state === 'anschluss' || (e.block && e.block.indexOf('Energiemangel') === 0));
      if (!show && !warn) return;
      var top = isB ? (BUILD_H[e.type] || 30) + 14 : (e.def.air ? 54 : e.def.category === 'Mech' ? 40 * e.def.radius / 0.62 + 6 : 24);
      var p = self.P(e.x, e.y, top), zm = Math.max(0.7, c.zoom);
      var w = (isB ? e.size * 26 : Math.max(22, e.def.radius * 60)) * zm, bx = p[0] - w / 2, by = p[1];
      if (show) {
        var fr = Math.max(0, e.hp / e.maxHp);
        ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(bx - 1, by - 1, w + 2, 5);
        ctx.fillStyle = fr > 0.6 ? '#62e07e' : fr > 0.3 ? '#f3d35a' : '#ff5d5d'; ctx.fillRect(bx, by, w * fr, 3);
        var sub = null;
        if (isB && e.state !== 'betrieb' && e.state !== 'anschluss') sub = ['#f3d35a', e.progress];
        else if (isB && (e.queue.length || e.research)) { var q = e.research || e.queue[0]; sub = ['#7fd8ff', Math.min(1, q.t / q.total)]; }
        if (sub) { ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(bx - 1, by + 4, w + 2, 4); ctx.fillStyle = sub[0]; ctx.fillRect(bx, by + 5, w * sub[1], 2); }
      }
      if (warn) {
        var wy = by - 16 * zm, pulse = 0.6 + 0.4 * Math.sin(t * 5);
        ctx.globalAlpha = pulse;
        ctx.fillStyle = e.state === 'bauplatz' ? '#f3d35a' : '#ff6b6b';
        ctx.beginPath(); ctx.moveTo(p[0], wy - 9 * zm); ctx.lineTo(p[0] + 8 * zm, wy + 5 * zm); ctx.lineTo(p[0] - 8 * zm, wy + 5 * zm); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#10161e'; ctx.font = 'bold ' + Math.round(11 * zm) + 'px system-ui'; ctx.textAlign = 'center'; ctx.fillText('!', p[0], wy + 4 * zm);
        ctx.globalAlpha = 1;
      }
    });

    // Schneefall
    ctx.fillStyle = 'rgba(230,240,250,0.55)';
    this.flakes.forEach(function (f) {
      var fx = ((f.x * cw + t * 18 * f.v + Math.sin(t * f.v + f.s * 9) * 12) % cw + cw) % cw;
      var fy = ((f.y * ch + t * 34 * f.v) % ch + ch) % ch;
      ctx.fillRect(fx, fy, f.s, f.s);
    });
    // Vignette
    var vg = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.45, cw / 2, ch / 2, Math.max(cw, ch) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, cw, ch);

    // Oberflächenhinweise
    if (ui.drag && ui.drag.active) {
      ctx.strokeStyle = '#7dff9a'; ctx.lineWidth = 1; ctx.fillStyle = 'rgba(125,255,154,0.08)';
      var d = ui.drag, rx = Math.min(d.x0, d.x1), ry = Math.min(d.y0, d.y1);
      ctx.fillRect(rx, ry, Math.abs(d.x1 - d.x0), Math.abs(d.y1 - d.y0));
      ctx.strokeRect(rx + 0.5, ry + 0.5, Math.abs(d.x1 - d.x0), Math.abs(d.y1 - d.y0));
    }
    if (ui.placing && ui.placeCheck && !ui.placeCheck.ok && ui.mouse) {
      ctx.font = '13px system-ui'; ctx.textAlign = 'left';
      var txt = ui.placeCheck.reason, tw2 = ctx.measureText(txt).width;
      ctx.fillStyle = 'rgba(10,16,26,0.92)'; ctx.fillRect(ui.mouse.x + 16, ui.mouse.y + 14, tw2 + 14, 22);
      ctx.fillStyle = '#ff9b9b'; ctx.fillText(txt, ui.mouse.x + 23, ui.mouse.y + 30);
    }
    ui.pings.forEach(function (p) {
      var k = p.life / p.max;
      ctx.globalAlpha = k;
      self.groundEllipse(ctx, p.x, p.y, (1 - k) * 0.9 + 0.15, null, p.color, 2.5);
      ctx.globalAlpha = 1;
    });
    if (ui.attackArmed && ui.mouse) {
      ctx.strokeStyle = '#ff6b6b'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(ui.mouse.x, ui.mouse.y, 10, 0, Math.PI * 2); ctx.moveTo(ui.mouse.x - 14, ui.mouse.y); ctx.lineTo(ui.mouse.x + 14, ui.mouse.y); ctx.moveTo(ui.mouse.x, ui.mouse.y - 14); ctx.lineTo(ui.mouse.x, ui.mouse.y + 14); ctx.stroke();
    }
  };

  // Auswahl unter dem Mauszeiger (Bildschirmkoordinaten)
  Renderer.prototype.pick = function (sx, sy, pid) {
    var g = this.game, best = null, bd = Infinity, self = this;
    g.entities.forEach(function (e) {
      if (e.kind === 'unit') {
        if (e.owner !== pid && !S.visibleTo(g, pid, e)) return;
        var p = self.screenPos(e), r = (e.def.radius * 40 + 10) * self.cam.zoom;
        var d = Math.hypot(sx - p.x, sy - p.y);
        if (d < r && d < bd) { bd = d; best = e; }
      }
    });
    if (best) return best;
    var w = this.screenToWorld(sx, sy), hit = null, hk = -Infinity;
    g.entities.forEach(function (e) {
      if (e.kind !== 'building') return;
      if (e.owner !== pid && !e.seenBy[pid]) return;
      // Grundfläche oder der hohe Körper darüber
      var onFoot = w.x >= e.tx && w.x <= e.tx + e.size && w.y >= e.ty && w.y <= e.ty + e.size;
      var top = self.P(e.x, e.y, BUILD_H[e.type] || 30), base = self.P(e.x, e.y, 0), half = e.size * HW * self.cam.zoom * 0.7;
      var onBody = sx > base[0] - half && sx < base[0] + half && sy > top[1] && sy < base[1];
      if ((onFoot || onBody) && e.x + e.y > hk) { hk = e.x + e.y; hit = e; }
    });
    return hit;
  };

  Renderer.prototype.renderMinimap = function (pid, alerts) {
    var g = this.game, m = this.mctx, mw = this.mini.width, mh = this.mini.height, sx = mw / W, sy = mh / H, self = this;
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.imageSmoothingEnabled = false;
    m.drawImage(this.miniTerrain, 0, 0, mw, mh);
    g.entities.forEach(function (e) {
      if (e.owner !== pid) {
        if (e.kind === 'unit' && !S.visibleTo(g, pid, e)) return;
        if (e.kind === 'building' && !e.seenBy[pid]) return;
      }
      m.fillStyle = e.owner === pid ? '#7dff9a' : g.players[e.owner].color;
      if (e.kind === 'building') m.fillRect(e.tx * sx, e.ty * sy, e.size * sx, e.size * sy);
      else m.fillRect(e.x * sx - 1.5, e.y * sy - 1.5, 3, 3);
    });
    m.imageSmoothingEnabled = true;
    m.drawImage(this.fog, 0, 0, mw, mh);
    var cw = this.canvas.width, ch = this.canvas.height;
    var corners = [this.screenToWorld(0, 0), this.screenToWorld(cw, 0), this.screenToWorld(cw, ch), this.screenToWorld(0, ch)];
    m.strokeStyle = '#ffffff'; m.lineWidth = 1;
    m.beginPath(); corners.forEach(function (p, i) { if (i) m.lineTo(p.x * sx, p.y * sy); else m.moveTo(p.x * sx, p.y * sy); }); m.closePath(); m.stroke();
    alerts.forEach(function (p) {
      m.strokeStyle = p.color; m.globalAlpha = p.life / p.max;
      m.beginPath(); m.arc(p.x * sx, p.y * sy, (1 - p.life / p.max) * 12 + 3, 0, Math.PI * 2); m.stroke();
      m.globalAlpha = 1;
    });
    void self;
  };

  return { Renderer: Renderer };
})();
