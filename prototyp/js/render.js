// PLANX RTS-Prototyp — Darstellung auf Canvas.
var PX = window.PX = window.PX || {};

PX.Render = (function () {
  var R = PX.RULES, S = PX.Sim, T = R.TERRAIN, TS = R.TILE, W = R.MAP_W, H = R.MAP_H;

  function hash(x, y) { var h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

  function Renderer(canvas, minimap, game) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.mini = minimap; this.mctx = minimap.getContext('2d');
    this.game = game;
    this.cam = { x: 0, y: 0, zoom: 1 };
    this.terrain = document.createElement('canvas');
    this.terrain.width = W * TS; this.terrain.height = H * TS;
    this.fog = document.createElement('canvas');
    this.fog.width = W; this.fog.height = H;
    this.fogData = this.fog.getContext('2d').createImageData(W, H);
    this.miniTerrain = document.createElement('canvas');
    this.miniTerrain.width = W; this.miniTerrain.height = H;
    this.drawTerrain();
  }

  var GROUND = ['#2b3640', '#2e3944', '#29333d', '#303b45'];
  Renderer.prototype.drawTile = function (ctx, x, y) {
    var g = this.game, t = g.terrain[S.idx(x, y)], px = x * TS, py = y * TS, r = hash(x, y);
    ctx.fillStyle = GROUND[(r * 4) | 0];
    ctx.fillRect(px, py, TS, TS);
    // Frostkörnung
    ctx.fillStyle = 'rgba(190,215,235,0.05)';
    for (var k = 0; k < 3; k++) { var a = hash(x * 3 + k, y * 7 - k); ctx.fillRect(px + a * TS, py + hash(y + k, x) * TS, 2, 2); }
    if (t === T.ROCK) {
      ctx.fillStyle = '#4a4f55'; ctx.fillRect(px, py, TS, TS);
      ctx.fillStyle = '#5b6168'; ctx.beginPath();
      ctx.moveTo(px + 3, py + TS - 3); ctx.lineTo(px + TS * (0.3 + r * 0.4), py + 3); ctx.lineTo(px + TS - 3, py + TS - 5); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(px, py + TS - 4, TS, 4);
    } else if (t === T.ORE) {
      ctx.fillStyle = '#5a3c2a'; ctx.fillRect(px + 1, py + 1, TS - 2, TS - 2);
      ctx.fillStyle = '#c8743c';
      for (var i = 0; i < 4; i++) { var ox = hash(x + i, y * 3) * (TS - 6), oy = hash(y + i * 5, x) * (TS - 6); ctx.fillRect(px + 2 + ox, py + 2 + oy, 4, 3); }
    } else if (t === T.CRYSTAL) {
      ctx.fillStyle = '#1f3a48'; ctx.fillRect(px + 1, py + 1, TS - 2, TS - 2);
      ctx.fillStyle = '#7fe3ff';
      for (var j = 0; j < 3; j++) {
        var cx = px + 4 + hash(x * 5 + j, y) * (TS - 8), cy = py + 6 + hash(y * 5 + j, x) * (TS - 10);
        ctx.beginPath(); ctx.moveTo(cx, cy - 6); ctx.lineTo(cx + 3, cy + 2); ctx.lineTo(cx - 3, cy + 2); ctx.fill();
      }
    } else if (t === T.ICE) {
      ctx.fillStyle = '#9fc4dc'; ctx.fillRect(px, py, TS, TS);
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(px + 3 + r * 8, py + 4, 8, 2);
      ctx.fillStyle = 'rgba(40,80,110,0.25)'; ctx.fillRect(px, py + TS - 3, TS, 3);
    }
  };
  var MINI_COL = ['#33404b', '#5c6168', '#c8743c', '#7fe3ff', '#bfdcee'];
  Renderer.prototype.drawTerrain = function () {
    var ctx = this.terrain.getContext('2d'), m = this.miniTerrain.getContext('2d');
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      this.drawTile(ctx, x, y);
      m.fillStyle = MINI_COL[this.game.terrain[S.idx(x, y)]]; m.fillRect(x, y, 1, 1);
    }
  };
  Renderer.prototype.updateTerrain = function () {
    var g = this.game;
    if (!g.terrainDirty.length) return;
    var ctx = this.terrain.getContext('2d'), m = this.miniTerrain.getContext('2d');
    g.terrainDirty.forEach(function (i) {
      var x = i % W, y = (i / W) | 0;
      this.drawTile(ctx, x, y);
      m.fillStyle = MINI_COL[g.terrain[i]]; m.fillRect(x, y, 1, 1);
    }, this);
    g.terrainDirty.length = 0;
  };

  Renderer.prototype.updateFog = function (pid) {
    var p = this.game.players[pid], d = this.fogData.data;
    for (var i = 0; i < W * H; i++) {
      var a = p.visible[i] ? 0 : p.explored[i] ? 120 : 245;
      d[i * 4] = 6; d[i * 4 + 1] = 10; d[i * 4 + 2] = 16; d[i * 4 + 3] = a;
    }
    this.fog.getContext('2d').putImageData(this.fogData, 0, 0);
  };

  Renderer.prototype.screenToWorld = function (sx, sy) {
    var c = this.cam;
    return { x: (sx / c.zoom + c.x) / TS, y: (sy / c.zoom + c.y) / TS };
  };
  Renderer.prototype.worldToScreen = function (wx, wy) {
    var c = this.cam;
    return { x: (wx * TS - c.x) * c.zoom, y: (wy * TS - c.y) * c.zoom };
  };
  Renderer.prototype.clampCam = function () {
    var c = this.cam, vw = this.canvas.width / c.zoom, vh = this.canvas.height / c.zoom;
    c.x = Math.max(-TS * 2, Math.min(W * TS - vw + TS * 2, c.x));
    c.y = Math.max(-TS * 2, Math.min(H * TS - vh + TS * 2, c.y));
  };
  Renderer.prototype.centerOn = function (wx, wy) {
    var c = this.cam;
    c.x = wx * TS - this.canvas.width / c.zoom / 2;
    c.y = wy * TS - this.canvas.height / c.zoom / 2;
    this.clampCam();
  };

  // ---------- Zeichnen ----------
  function shade(hex, f) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = n >> 8 & 255, b = n & 255;
    if (f < 0) { r *= 1 + f; g *= 1 + f; b *= 1 + f; } else { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; }
    return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
  }

  function drawUnit(ctx, u, color, t) {
    var d = u.def, r = d.radius * TS, helio = d.faction === 'heliopathen';
    ctx.save();
    ctx.translate(u.x * TS, u.y * TS);
    if (d.air) {
      // Schatten
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath(); ctx.ellipse(4, 10, r * 0.9, r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
      ctx.translate(0, -6 + Math.sin(t * 3 + u.id) * 1.5);
    }
    ctx.rotate(u.facing);
    var body = u.hitFlash > 0 ? '#ffffff' : color, dark = shade(color, -0.45), light = shade(color, 0.35);
    ctx.lineWidth = 1.5; ctx.strokeStyle = dark; ctx.fillStyle = body;
    switch (d.category) {
      case 'Infanterie':
        for (var i = 0; i < 3; i++) {
          var ox = [3, -3, -3][i], oy = [0, -4, 4][i];
          ctx.beginPath(); ctx.arc(ox, oy, helio ? 3.6 : 3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = light; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox + (helio ? 4 : 6), oy); ctx.stroke(); ctx.strokeStyle = dark;
        }
        break;
      case 'Unterstützung':
        ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#f3d35a';
        ctx.fillRect(-r * 0.5, -2, r, 4);
        if (u.working) { ctx.strokeStyle = '#ffe9a0'; ctx.beginPath(); ctx.moveTo(r, 0); ctx.lineTo(r + 6 + Math.random() * 3, (Math.random() - 0.5) * 6); ctx.stroke(); }
        break;
      case 'Fahrzeug':
        ctx.fillStyle = dark; ctx.fillRect(-r, -r * 0.75, r * 2, r * 0.3); ctx.fillRect(-r, r * 0.45, r * 2, r * 0.3);
        ctx.fillStyle = body; roundRect(ctx, -r * 0.9, -r * 0.55, r * 1.8, r * 1.1, 3); ctx.fill(); ctx.stroke();
        ctx.fillStyle = light; ctx.beginPath(); ctx.arc(0, 0, r * 0.4, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = light; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, -2); ctx.lineTo(r * 1.3, -2); ctx.moveTo(0, 2); ctx.lineTo(r * 1.3, 2); ctx.stroke();
        if (d.id === 'terraner-kommandofahrzeug') { ctx.strokeStyle = '#d9f4ff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, r * 0.25 + (t * 6 % 6), 0, Math.PI * 2); ctx.stroke(); }
        break;
      case 'Mech':
        var step = Math.sin(t * 8 + u.id) * 3;
        ctx.fillStyle = dark; ctx.fillRect(-r * 0.4 + step, -r * 0.9, r * 0.8, r * 0.35); ctx.fillRect(-r * 0.4 - step, r * 0.55, r * 0.8, r * 0.35);
        ctx.fillStyle = body;
        if (helio) { ctx.beginPath(); ctx.ellipse(0, 0, r * 0.8, r * 0.7, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
        else { roundRect(ctx, -r * 0.65, -r * 0.6, r * 1.3, r * 1.2, 2); ctx.fill(); ctx.stroke(); }
        ctx.fillStyle = light; ctx.fillRect(-r * 0.2, -r * 0.25, r * 0.5, r * 0.5);
        ctx.strokeStyle = light; ctx.lineWidth = d.id === 'terraner-siege' ? 5 : 3;
        ctx.beginPath(); ctx.moveTo(0, -r * 0.45); ctx.lineTo(r * 1.15, -r * 0.45); ctx.moveTo(0, r * 0.45); ctx.lineTo(r * 1.15, r * 0.45); ctx.stroke();
        break;
      case 'Luft':
        if (helio) {
          ctx.globalAlpha = 0.85;
          ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = light; ctx.lineWidth = 1.2;
          for (var k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(-r * 0.6, k * 2.5); ctx.quadraticCurveTo(-r * 1.4, k * 3 + Math.sin(t * 5 + k) * 3, -r * 2, k * 3.5); ctx.stroke(); }
          ctx.globalAlpha = 1;
        } else {
          ctx.beginPath(); ctx.moveTo(r * 1.3, 0); ctx.lineTo(-r, -r); ctx.lineTo(-r * 0.5, 0); ctx.lineTo(-r, r); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = light; ctx.beginPath(); ctx.arc(r * 0.2, 0, 2.5, 0, Math.PI * 2); ctx.fill();
        }
        break;
      default:
        ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  function drawBuilding(ctx, b, color, t, ghost) {
    var x = b.tx * TS, y = b.ty * TS, s = b.size * TS, helio = PX.Sim.unitDefs && b.faction === 'heliopathen';
    var building = b.state && b.state !== 'betrieb' && b.state !== 'anschluss';
    var dark = shade(color, -0.55), mid = shade(color, -0.25), light = shade(color, 0.4);
    ctx.save();
    if (ghost) ctx.globalAlpha = 0.55;
    else if (building) ctx.globalAlpha = 0.45 + 0.5 * b.progress;
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x + 4, y + 5, s - 2, s - 2);
    ctx.fillStyle = b.hitFlash > 0 ? '#d8e4ee' : dark; ctx.strokeStyle = color; ctx.lineWidth = 2;
    if (helio) { roundRect(ctx, x + 2, y + 2, s - 4, s - 4, s * 0.3); } else { roundRect(ctx, x + 2, y + 2, s - 4, s - 4, 4); }
    ctx.fill(); ctx.stroke();
    if (building && !ghost) {
      // Gerüst
      ctx.strokeStyle = 'rgba(243,211,90,0.8)'; ctx.lineWidth = 1;
      for (var k = 6; k < s; k += 8) { ctx.beginPath(); ctx.moveTo(x + k, y + 2); ctx.lineTo(x + 2, y + k); ctx.stroke(); }
      ctx.restore();
      return;
    }
    var cx = x + s / 2, cy = y + s / 2;
    ctx.fillStyle = mid; ctx.strokeStyle = light; ctx.lineWidth = 2;
    switch (b.type) {
      case 'basiskern':
        ctx.beginPath();
        for (var i = 0; i < 6; i++) { var a = i * Math.PI / 3 + Math.PI / 6; ctx.lineTo(cx + Math.cos(a) * s * 0.36, cy + Math.sin(a) * s * 0.36); }
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(cx, cy, s * 0.14, 0, Math.PI * 2); ctx.fillStyle = light; ctx.fill();
        ctx.strokeStyle = color; ctx.beginPath(); ctx.arc(cx, cy, s * 0.22, t % (Math.PI * 2), t % (Math.PI * 2) + 2); ctx.stroke();
        break;
      case 'generator':
        ctx.beginPath(); ctx.arc(cx, cy, s * 0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = b.state === 'betrieb' ? '#fff3a0' : '#777';
        ctx.beginPath(); ctx.moveTo(cx + 2, cy - 9); ctx.lineTo(cx - 5, cy + 1); ctx.lineTo(cx, cy + 1); ctx.lineTo(cx - 2, cy + 9); ctx.lineTo(cx + 5, cy - 1); ctx.lineTo(cx, cy - 1); ctx.closePath(); ctx.fill();
        break;
      case 'aufbereitung':
        ctx.beginPath(); ctx.arc(cx, cy, s * 0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#9fd8ff'; ctx.beginPath(); ctx.moveTo(cx, cy - 9); ctx.quadraticCurveTo(cx + 8, cy + 2, cx, cy + 7); ctx.quadraticCurveTo(cx - 8, cy + 2, cx, cy - 9); ctx.fill();
        break;
      case 'bergwerk':
        ctx.fillRect(x + 6, y + 6, s - 12, s - 12); ctx.strokeRect(x + 6, y + 6, s - 12, s - 12);
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(b.state === 'betrieb' && !b.block ? t * 3 : 0);
        ctx.strokeStyle = '#e9b27c'; ctx.lineWidth = 3;
        for (var q = 0; q < 3; q++) { ctx.rotate(Math.PI * 2 / 3); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(9, 0); ctx.stroke(); }
        ctx.restore();
        break;
      case 'depot':
        for (var dy = 0; dy < 2; dy++) for (var dx = 0; dx < 2; dx++) { ctx.fillRect(x + 7 + dx * (s / 2 - 5), y + 7 + dy * (s / 2 - 5), s / 2 - 9, s / 2 - 9); ctx.strokeRect(x + 7 + dx * (s / 2 - 5), y + 7 + dy * (s / 2 - 5), s / 2 - 9, s / 2 - 9); }
        break;
      case 'huette':
        ctx.fillRect(x + 8, y + 10, s - 16, s - 18); ctx.strokeRect(x + 8, y + 10, s - 16, s - 18);
        ctx.fillStyle = mid; ctx.fillRect(x + s - 22, y + 4, 9, 14); ctx.strokeRect(x + s - 22, y + 4, 9, 14);
        if (b.state === 'betrieb' && !b.block) { ctx.fillStyle = 'rgba(255,150,60,' + (0.5 + 0.3 * Math.sin(t * 6)) + ')'; ctx.fillRect(x + 14, y + s / 2 - 2, s - 28, 8); }
        break;
      case 'werkstatt':
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(b.queue && b.queue.length ? t : 0);
        ctx.beginPath();
        for (var g = 0; g < 16; g++) { var rr = g % 2 ? s * 0.22 : s * 0.3, aa = g * Math.PI / 8; ctx.lineTo(Math.cos(aa) * rr, Math.sin(aa) * rr); }
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, s * 0.09, 0, Math.PI * 2); ctx.fillStyle = dark; ctx.fill();
        ctx.restore();
        break;
      case 'labor':
        ctx.beginPath(); ctx.arc(cx, cy + 3, s * 0.26, Math.PI, 0); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx, cy + 3); ctx.lineTo(cx + 8, cy - 10); ctx.stroke();
        ctx.fillStyle = b.research ? '#9ff0ff' : light; ctx.beginPath(); ctx.arc(cx + 8, cy - 10, 3, 0, Math.PI * 2); ctx.fill();
        break;
    }
    ctx.restore();
  }

  Renderer.prototype.render = function (ui) {
    var g = this.game, ctx = this.ctx, c = this.cam, cw = this.canvas.width, ch = this.canvas.height, pid = ui.pid, t = performance.now() / 1000;
    var me = g.players[pid];
    this.updateTerrain();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#05080d'; ctx.fillRect(0, 0, cw, ch);
    ctx.setTransform(c.zoom, 0, 0, c.zoom, -c.x * c.zoom, -c.y * c.zoom);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.terrain, 0, 0);

    var x0 = c.x / TS - 3, y0 = c.y / TS - 3, x1 = (c.x + cw / c.zoom) / TS + 3, y1 = (c.y + ch / c.zoom) / TS + 3;
    function inView(e) { return e.x > x0 && e.x < x1 && e.y > y0 && e.y < y1; }

    // Bezirke beim Platzieren
    if (ui.placing) {
      ctx.strokeStyle = 'rgba(120,220,255,0.35)'; ctx.setLineDash([8, 8]); ctx.lineWidth = 2;
      g.entities.forEach(function (e) {
        if (e.kind !== 'building' || e.owner !== pid) return;
        var rr = e.type === 'basiskern' ? 16 : e.type === 'depot' ? 10 : 0;
        if (rr) { ctx.beginPath(); ctx.arc(e.x * TS, e.y * TS, rr * TS, 0, Math.PI * 2); ctx.stroke(); }
      });
      ctx.setLineDash([]);
    }

    // Sammelpunkte
    ui.selection.forEach(function (e) {
      if (e.kind === 'building' && e.rally && e.owner === pid) {
        ctx.strokeStyle = 'rgba(140,255,170,0.6)'; ctx.setLineDash([4, 6]); ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(e.x * TS, e.y * TS); ctx.lineTo(e.rally.x * TS, e.rally.y * TS); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = '#8cffaa'; ctx.fillRect(e.rally.x * TS - 1, e.rally.y * TS - 14, 2, 14);
        ctx.beginPath(); ctx.moveTo(e.rally.x * TS + 1, e.rally.y * TS - 14); ctx.lineTo(e.rally.x * TS + 10, e.rally.y * TS - 10); ctx.lineTo(e.rally.x * TS + 1, e.rally.y * TS - 6); ctx.fill();
      }
    });

    var sel = new Set(ui.selection.map(function (e) { return e.id; }));
    // Gebäude
    g.entities.forEach(function (e) {
      if (e.kind !== 'building' || !inView(e)) return;
      if (e.owner !== pid && !e.seenBy[pid]) return;
      var col = g.players[e.owner].color;
      e.faction = g.players[e.owner].faction;
      if (sel.has(e.id)) {
        ctx.strokeStyle = e.owner === pid ? '#7dff9a' : '#ff6b6b'; ctx.lineWidth = 2;
        ctx.strokeRect(e.tx * TS - 2, e.ty * TS - 2, e.size * TS + 4, e.size * TS + 4);
      }
      drawBuilding(ctx, e, col, t, false);
      if (e.owner === pid && (e.block && e.state !== 'betrieb' || e.state === 'anschluss' || (e.block && e.block.indexOf('Energiemangel') === 0))) {
        ctx.fillStyle = e.state === 'bauplatz' ? '#f3d35a' : '#ff6b6b';
        ctx.font = 'bold 14px system-ui'; ctx.textAlign = 'center';
        ctx.fillText('!', e.x * TS, e.ty * TS + 14);
      }
    });
    // Bodeneinheiten, dann Luft
    var units = g.entities.filter(function (e) { return e.kind === 'unit' && inView(e) && (e.owner === pid || S.visibleTo(g, pid, e)); });
    units.sort(function (a, b) { return (a.def.air ? 1 : 0) - (b.def.air ? 1 : 0); });
    units.forEach(function (u) {
      if (sel.has(u.id)) {
        ctx.strokeStyle = u.owner === pid ? '#7dff9a' : '#ff6b6b'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(u.x * TS, u.y * TS + (u.def.air ? 4 : 2), u.def.radius * TS + 4, (u.def.radius * TS + 4) * 0.7, 0, 0, Math.PI * 2); ctx.stroke();
      }
      drawUnit(ctx, u, g.players[u.owner].color, t);
    });

    // Effekte
    g.fx.forEach(function (f) {
      var col = g.players[f.owner] ? g.players[f.owner].color : '#fff', k = f.life / f.max;
      if (f.type === 'shot') {
        ctx.strokeStyle = shade(col, 0.5); ctx.globalAlpha = k; ctx.lineWidth = f.heavy ? 3 : 1.5;
        ctx.beginPath(); ctx.moveTo(f.x1 * TS, f.y1 * TS); ctx.lineTo(f.x2 * TS, f.y2 * TS); ctx.stroke();
      } else if (f.type === 'shell') {
        var p = 1 - k, sx = f.x1 + (f.x2 - f.x1) * p, sy = f.y1 + (f.y2 - f.y1) * p - Math.sin(p * Math.PI) * 1.5;
        ctx.fillStyle = '#ffd27a'; ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(sx * TS, sy * TS, 3, 0, Math.PI * 2); ctx.fill();
      } else if (f.type === 'boom') {
        ctx.globalAlpha = k * 0.8; ctx.fillStyle = '#ffb45a';
        ctx.beginPath(); ctx.arc(f.x1 * TS, f.y1 * TS, (1.2 - k) * f.r * TS, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    });

    // Lebensbalken
    g.entities.forEach(function (e) {
      if (!inView(e)) return;
      if (e.kind === 'unit' && e.owner !== pid && !S.visibleTo(g, pid, e)) return;
      if (e.kind === 'building' && e.owner !== pid && !e.seenBy[pid]) return;
      var show = sel.has(e.id) || e.hp < e.maxHp * 0.999 || (e.kind === 'building' && e.state !== 'betrieb');
      if (!show) return;
      var w = e.kind === 'unit' ? Math.max(18, e.def.radius * TS * 2.4) : e.size * TS - 8;
      var bx = e.x * TS - w / 2, by = e.kind === 'unit' ? e.y * TS - e.def.radius * TS - (e.def.air ? 16 : 9) : e.ty * TS - 7;
      var f = Math.max(0, e.hp / e.maxHp);
      ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(bx - 1, by - 1, w + 2, 5);
      ctx.fillStyle = f > 0.6 ? '#62e07e' : f > 0.3 ? '#f3d35a' : '#ff5d5d'; ctx.fillRect(bx, by, w * f, 3);
      if (e.kind === 'building' && e.state !== 'betrieb' && e.state !== 'anschluss') {
        ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(bx - 1, by + 4, w + 2, 4);
        ctx.fillStyle = '#f3d35a'; ctx.fillRect(bx, by + 5, w * e.progress, 2);
      }
      if (e.kind === 'building' && (e.queue.length || e.research)) {
        var q = e.research || e.queue[0];
        ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(bx - 1, by + 4, w + 2, 4);
        ctx.fillStyle = '#7fd8ff'; ctx.fillRect(bx, by + 5, w * Math.min(1, q.t / q.total), 2);
      }
    });

    // Nebel
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.fog, 0, 0, W * TS, H * TS);

    // Platzierungsvorschau
    if (ui.placing && ui.hover) {
      var def = S.buildingDefs[ui.placing], tx = Math.round(ui.hover.x - def.size / 2), ty = Math.round(ui.hover.y - def.size / 2);
      var chk = S.canPlace(g, pid, ui.placing, tx, ty);
      ui.placeCheck = { tx: tx, ty: ty, ok: chk.ok, reason: chk.reason };
      if (def.needs) {
        ctx.fillStyle = 'rgba(127,227,255,0.12)';
        ctx.fillRect((tx - def.needsRadius) * TS, (ty - def.needsRadius) * TS, (def.size + 2 * def.needsRadius) * TS, (def.size + 2 * def.needsRadius) * TS);
      }
      drawBuilding(ctx, { tx: tx, ty: ty, size: def.size, type: ui.placing, faction: me.faction, state: 'betrieb', queue: [] }, me.color, t, true);
      ctx.fillStyle = chk.ok ? 'rgba(90,255,140,0.25)' : 'rgba(255,80,80,0.35)';
      ctx.fillRect(tx * TS, ty * TS, def.size * TS, def.size * TS);
    }

    // Auswahlrahmen
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (ui.drag && ui.drag.active) {
      ctx.strokeStyle = '#7dff9a'; ctx.lineWidth = 1; ctx.fillStyle = 'rgba(125,255,154,0.08)';
      var d = ui.drag, rx = Math.min(d.x0, d.x1), ry = Math.min(d.y0, d.y1);
      ctx.fillRect(rx, ry, Math.abs(d.x1 - d.x0), Math.abs(d.y1 - d.y0));
      ctx.strokeRect(rx + 0.5, ry + 0.5, Math.abs(d.x1 - d.x0), Math.abs(d.y1 - d.y0));
    }
    if (ui.placing && ui.placeCheck && !ui.placeCheck.ok && ui.mouse) {
      ctx.font = '13px system-ui'; ctx.textAlign = 'left';
      var txt = ui.placeCheck.reason, tw = ctx.measureText(txt).width;
      ctx.fillStyle = 'rgba(10,16,26,0.9)'; ctx.fillRect(ui.mouse.x + 16, ui.mouse.y + 14, tw + 14, 22);
      ctx.fillStyle = '#ff9b9b'; ctx.fillText(txt, ui.mouse.x + 23, ui.mouse.y + 30);
    }
    // Ping-Markierungen
    ui.pings.forEach(function (p) {
      var s = this.worldToScreen(p.x, p.y), k = p.life / p.max;
      ctx.strokeStyle = p.color; ctx.globalAlpha = k; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(s.x, s.y, (1 - k) * 22 + 4, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
    }, this);
    if (ui.attackArmed && ui.mouse) {
      ctx.strokeStyle = '#ff6b6b'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(ui.mouse.x, ui.mouse.y, 10, 0, Math.PI * 2); ctx.moveTo(ui.mouse.x - 14, ui.mouse.y); ctx.lineTo(ui.mouse.x + 14, ui.mouse.y); ctx.moveTo(ui.mouse.x, ui.mouse.y - 14); ctx.lineTo(ui.mouse.x, ui.mouse.y + 14); ctx.stroke();
    }
  };

  Renderer.prototype.renderMinimap = function (pid, alerts) {
    var g = this.game, m = this.mctx, mw = this.mini.width, mh = this.mini.height, sx = mw / W, sy = mh / H;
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
    var c = this.cam;
    m.strokeStyle = '#ffffff'; m.lineWidth = 1;
    m.strokeRect(c.x / TS * sx, c.y / TS * sy, this.canvas.width / c.zoom / TS * sx, this.canvas.height / c.zoom / TS * sy);
    alerts.forEach(function (p) {
      m.strokeStyle = p.color; m.globalAlpha = p.life / p.max;
      m.beginPath(); m.arc(p.x * sx, p.y * sy, (1 - p.life / p.max) * 12 + 3, 0, Math.PI * 2); m.stroke();
      m.globalAlpha = 1;
    });
  };

  return { Renderer: Renderer, drawUnitIcon: function (ctx, def, color, size) {
    ctx.save(); ctx.scale(size / (def.radius * TS * 3.2), size / (def.radius * TS * 3.2));
    ctx.translate(def.radius * TS * 1.6, def.radius * TS * 1.6);
    drawUnit(ctx, { x: 0, y: 0, def: def, facing: -Math.PI / 2, id: 1, hitFlash: 0 }, color, 0);
    ctx.restore();
  } };
})();
