// PLANX RTS-Prototyp — Simulation. Kein DOM-Zugriff, damit sie auch headless läuft.
var PX = window.PX = window.PX || {};

PX.Sim = (function () {
  var R = PX.RULES, D = PX.DATA, T = R.TERRAIN;
  var W = R.MAP_W, H = R.MAP_H;
  var SQRT2 = Math.SQRT2;

  // ---------- Definitionen ----------
  var unitDefs = {}, buildingDefs = {}, factionDefs = {};
  D.factions.forEach(function (f) { factionDefs[f.id] = f; });
  D.units.forEach(function (u) {
    var c = R.COMBAT[u.id];
    if (!c) return;
    var tierReq = 1, needsYard = false;
    u.requires.forEach(function (r) {
      var m = /^tech-(\d)$/.exec(r);
      if (m) tierReq = +m[1];
      if (r === 'raumwerft') needsYard = true;
    });
    unitDefs[u.id] = {
      id: u.id, faction: u.faction, name: u.name, category: u.category, tier: u.tier, role: u.role,
      description: u.description, abilities: u.abilities, strengths: u.strengths, weaknesses: u.weaknesses,
      hp: u.stats.structure, cost: u.stats.cost, supply: u.stats.supply,
      trainTime: Math.round(u.stats.production_seconds * R.PRODUCTION_TIME_SCALE),
      techReq: tierReq, needsYard: needsYard,
      armor: c.air ? 'luft' : (R.ARMOR[u.category] || 'leicht'),
      radius: c.air ? 0.4 : ({ Infanterie: 0.4, 'Unterstützung': 0.34, Fahrzeug: 0.5, Mech: 0.62 }[u.category] || 0.4),
      speed: c.speed, sight: c.sight, range: c.range, dps: c.dps, cooldown: c.cooldown || 1, hits: c.hits || 'boden',
      bonus: c.bonus || {}, air: !!c.air, splash: c.splash || 0, minRange: c.minRange || 0,
      build: c.build || 0, aura: c.aura || null, armorMul: c.armorMul || 1
    };
  });
  D.buildings.forEach(function (b) {
    var p = R.BUILDINGS[b.id];
    if (!p) return;
    var total = 0;
    for (var k in b.cost) total += b.cost[k];
    buildingDefs[b.id] = {
      id: b.id, name: b.name, tier: b.tier, requires: b.requires, cost: b.cost, energy: b.energy, role: b.role,
      size: p.size, hp: p.hp, supply: p.supply || 0, storage: p.storage || 0, sight: p.sight || 5,
      needs: p.needs || null, needsRadius: p.needsRadius || 0, extractRate: p.extractRate || 0,
      smeltRate: p.smeltRate || 0, partsRate: p.partsRate || 0, trains: p.trains || null, research: !!p.research,
      buildTime: Math.max(6, Math.round(total * R.BUILD_SECONDS_PER_COST)),
      armor: 'struktur', armorMul: 1
    };
  });

  var STATE_LABEL = { bauplatz: 'Geplant', fundament: 'Fundament', montage: 'Montage', anschluss: 'Anschluss', betrieb: 'Betriebsbereit' };

  // ---------- Hilfen ----------
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function idx(x, y) { return y * W + x; }
  function inMap(x, y) { return x >= 0 && y >= 0 && x < W && y < H; }
  function dist(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }
  function costText(cost) {
    var names = { legierungen: 'Legierungen', bauteile: 'Bauteile', resonanzkristalle: 'Kristalle', heliokeramik: 'Heliokeramik', erze: 'Erze' };
    return Object.keys(cost).map(function (k) { return cost[k] + ' ' + (names[k] || k); }).join(', ');
  }

  function bName(game, owner, id) {
    var f = game.players[owner].faction;
    return (R.FLAVOR[f] && R.FLAVOR[f].buildings[id]) || (buildingDefs[id] ? buildingDefs[id].name : id);
  }

  // ---------- Karte ----------
  function genMap(game) {
    var rng = game.rng;
    var terrain = game.terrain = new Uint8Array(W * H);
    var amount = game.amount = new Float32Array(W * H);
    var starts = game.starts = [{ x: 13, y: H - 13 }, { x: W - 14, y: 12 }];

    function mirror(x, y) { return { x: W - 1 - x, y: H - 1 - y }; }
    function blob(cx, cy, r, type, amt) {
      for (var y = Math.floor(cy - r - 1); y <= cy + r + 1; y++)
        for (var x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
          if (!inMap(x, y)) continue;
          var d = dist(x, y, cx, cy) + (rng() - 0.5) * 1.1;
          if (d <= r) { terrain[idx(x, y)] = type; amount[idx(x, y)] = amt; }
        }
    }
    function bothBlob(cx, cy, r, type, amt) {
      blob(cx, cy, r, type, amt);
      var m = mirror(cx, cy);
      blob(m.x, m.y, r, type, amt);
    }
    function nearStart(x, y, r) { return starts.some(function (s) { return dist(x, y, s.x, s.y) < r; }); }

    // Felsgruppen
    var placed = 0, guard = 0;
    while (placed < 26 && guard++ < 500) {
      var x = 4 + rng() * (W - 8), y = 4 + rng() * (H - 8);
      if (nearStart(x, y, 15)) continue;
      var m = mirror(x, y);
      if (nearStart(m.x, m.y, 15)) continue;
      bothBlob(x, y, 1.5 + rng() * 2.8, T.ROCK, 0);
      placed++;
    }
    // Ränder als Felsrand
    for (var i = 0; i < W; i++) { terrain[idx(i, 0)] = T.ROCK; terrain[idx(i, H - 1)] = T.ROCK; }
    for (var j = 0; j < H; j++) { terrain[idx(0, j)] = T.ROCK; terrain[idx(W - 1, j)] = T.ROCK; }

    // Lagerstätten nahe den Startpunkten (gespiegelt)
    var s = starts[0];
    bothBlob(s.x + 9, s.y - 2, 1.9, T.ORE, R.DEPOSIT.ore);
    bothBlob(s.x + 1, s.y - 10, 1.6, T.CRYSTAL, R.DEPOSIT.crystal);
    bothBlob(s.x - 6, s.y - 6, 1.7, T.ICE, R.DEPOSIT.ice);
    // Ausbaufelder Richtung Mitte
    bothBlob(s.x + 22, s.y - 6, 2.1, T.ORE, R.DEPOSIT.ore * 1.3);
    bothBlob(s.x + 4, s.y - 26, 2.1, T.ORE, R.DEPOSIT.ore * 1.3);
    bothBlob(s.x + 20, s.y - 18, 1.6, T.CRYSTAL, R.DEPOSIT.crystal * 1.4);
    bothBlob(W / 2 - 4, H / 2 + 1, 2.4, T.CRYSTAL, R.DEPOSIT.crystal * 2);
    bothBlob(s.x + 26, s.y - 2, 1.5, T.ICE, R.DEPOSIT.ice);

    // Startbereiche freiräumen
    starts.forEach(function (st) {
      for (var y = st.y - 4; y <= st.y + 4; y++)
        for (var x = st.x - 4; x <= st.x + 4; x++)
          if (inMap(x, y) && x > 0 && y > 0 && x < W - 1 && y < H - 1) { terrain[idx(x, y)] = T.GROUND; amount[idx(x, y)] = 0; }
    });

    // Verbindung sicherstellen: Felsen entfernen, bis beide Starts verbunden sind
    var tries = 0;
    while (!connected(terrain, starts[0], starts[1]) && tries++ < 400) {
      var cx = 2 + Math.floor(rng() * (W - 4)), cy = 2 + Math.floor(rng() * (H - 4));
      for (var yy = cy - 3; yy <= cy + 3; yy++)
        for (var xx = cx - 3; xx <= cx + 3; xx++) {
          if (xx <= 0 || yy <= 0 || xx >= W - 1 || yy >= H - 1) continue;
          if (terrain[idx(xx, yy)] === T.ROCK) terrain[idx(xx, yy)] = T.GROUND;
          var mm = mirror(xx, yy);
          if (terrain[idx(mm.x, mm.y)] === T.ROCK) terrain[idx(mm.x, mm.y)] = T.GROUND;
        }
    }
  }
  function connected(terrain, a, b) {
    var seen = new Uint8Array(W * H), stack = [idx(a.x, a.y)];
    seen[stack[0]] = 1;
    while (stack.length) {
      var c = stack.pop(), x = c % W, y = (c / W) | 0;
      if (x === b.x && y === b.y) return true;
      var n = [c - 1, c + 1, c - W, c + W];
      for (var i = 0; i < 4; i++) {
        var k = n[i];
        if (k < 0 || k >= W * H || seen[k] || terrain[k] === T.ROCK) continue;
        if ((i === 0 && x === 0) || (i === 1 && x === W - 1)) continue;
        seen[k] = 1; stack.push(k);
      }
    }
    return false;
  }

  function passable(game, x, y) {
    if (!inMap(x, y)) return false;
    var i = idx(x, y);
    return game.terrain[i] !== T.ROCK && game.occ[i] === 0;
  }

  // ---------- Flussfelder (Wegfindung) ----------
  function Heap() { this.a = []; }
  Heap.prototype.push = function (n, p) {
    var a = this.a; a.push([p, n]);
    var i = a.length - 1;
    while (i > 0) { var j = (i - 1) >> 1; if (a[j][0] <= a[i][0]) break; var t = a[i]; a[i] = a[j]; a[j] = t; i = j; }
  };
  Heap.prototype.pop = function () {
    var a = this.a, top = a[0], last = a.pop();
    if (a.length) {
      a[0] = last; var i = 0;
      for (;;) {
        var l = 2 * i + 1, r = l + 1, m = i;
        if (l < a.length && a[l][0] < a[m][0]) m = l;
        if (r < a.length && a[r][0] < a[m][0]) m = r;
        if (m === i) break;
        var t = a[i]; a[i] = a[m]; a[m] = t; i = m;
      }
    }
    return top;
  };

  var DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, SQRT2], [1, -1, SQRT2], [-1, 1, SQRT2], [-1, -1, SQRT2]];

  function buildField(game, seeds) {
    var field = new Float64Array(W * H).fill(Infinity), heap = new Heap();
    seeds.forEach(function (s) { field[s] = 0; heap.push(s, 0); });
    while (heap.a.length) {
      var top = heap.pop(), c = top[1], d = top[0];
      if (d > field[c]) continue;
      var x = c % W, y = (c / W) | 0;
      for (var k = 0; k < 8; k++) {
        var nx = x + DIRS[k][0], ny = y + DIRS[k][1];
        if (!passable(game, nx, ny)) continue;
        if (k >= 4 && (!passable(game, x + DIRS[k][0], y) || !passable(game, x, y + DIRS[k][1]))) continue;
        var ni = idx(nx, ny), nd = d + DIRS[k][2];
        if (nd < field[ni]) { field[ni] = nd; heap.push(ni, nd); }
      }
    }
    return field;
  }

  function nearestPassable(game, tx, ty) {
    tx = Math.max(0, Math.min(W - 1, tx)); ty = Math.max(0, Math.min(H - 1, ty));
    if (passable(game, tx, ty)) return idx(tx, ty);
    for (var r = 1; r < 20; r++)
      for (var y = ty - r; y <= ty + r; y++)
        for (var x = tx - r; x <= tx + r; x++)
          if ((Math.abs(x - tx) === r || Math.abs(y - ty) === r) && passable(game, x, y)) return idx(x, y);
    return idx(tx, ty);
  }

  function fieldToPoint(game, x, y) {
    var s = nearestPassable(game, Math.floor(x), Math.floor(y));
    return cachedField(game, 'p' + s, function () { return [s]; });
  }
  function fieldToBuilding(game, b) {
    return cachedField(game, 'b' + b.id, function () {
      var seeds = [];
      for (var y = b.ty - 1; y <= b.ty + b.size; y++)
        for (var x = b.tx - 1; x <= b.tx + b.size; x++)
          if ((x === b.tx - 1 || y === b.ty - 1 || x === b.tx + b.size || y === b.ty + b.size) && passable(game, x, y)) seeds.push(idx(x, y));
      return seeds.length ? seeds : [nearestPassable(game, b.tx, b.ty)];
    });
  }
  function cachedField(game, key, seedFn) {
    var c = game.fields.get(key);
    if (c && c.version === game.version) { c.used = game.t; return c.field; }
    var field = buildField(game, seedFn());
    game.fields.set(key, { field: field, version: game.version, used: game.t });
    if (game.fields.size > 90) {
      var oldestK = null, oldest = Infinity;
      game.fields.forEach(function (v, k) { if (v.used < oldest) { oldest = v.used; oldestK = k; } });
      game.fields.delete(oldestK);
    }
    return field;
  }

  // Richtung entlang eines Flussfelds
  function flowDir(game, field, x, y) {
    var tx = Math.floor(x), ty = Math.floor(y);
    if (!inMap(tx, ty)) return null;
    var here = field[idx(tx, ty)], best = here, bx = -1, by = -1;
    for (var k = 0; k < 8; k++) {
      var nx = tx + DIRS[k][0], ny = ty + DIRS[k][1];
      if (!inMap(nx, ny)) continue;
      if (k >= 4 && (!passable(game, tx + DIRS[k][0], ty) || !passable(game, tx, ty + DIRS[k][1]))) continue;
      var v = field[idx(nx, ny)];
      if (v < best) { best = v; bx = nx; by = ny; }
    }
    if (bx < 0) return here === 0 || here === Infinity ? null : null;
    return { x: bx + 0.5, y: by + 0.5 };
  }

  // ---------- Spiel anlegen ----------
  function createGame(opts) {
    opts = opts || {};
    var game = {
      t: 0, seed: opts.seed || 1, rng: mulberry32(opts.seed || 1),
      difficulty: R.DIFFICULTY[opts.difficulty || 'normal'], difficultyId: opts.difficulty || 'normal',
      entities: [], byId: new Map(), nextId: 1, version: 1, fields: new Map(),
      fx: [], messages: [], terrainDirty: [], winner: null, fogTimer: 0, alertTimer: {},
      grid: null
    };
    genMap(game);
    game.occ = new Int32Array(W * H);
    var factions = opts.factions || ['terraner', 'heliopathen'];
    game.players = factions.map(function (f, i) {
      var p = {
        id: i, faction: f, name: factionDefs[f].name, color: factionDefs[f].color,
        stock: {}, cap: 0, supplyUsed: 0, supplyCap: 0, energyProd: 0, energyDemand: 0, eff: 1,
        tech: 1, dropTimer: R.ORBITAL_DROP.every, income: 1,
        visible: new Uint8Array(W * H), explored: new Uint8Array(W * H),
        rate: {}, rateAcc: {}, rateTimer: 0, lost: 0, killed: 0, defeated: false
      };
      R.STOCK.forEach(function (k) { p.stock[k] = R.START.stock[k] || 0; p.rate[k] = 0; p.rateAcc[k] = 0; });
      return p;
    });
    if (opts.aiIncome) game.players[1].income = game.difficulty.aiIncome;

    game.players.forEach(function (p, i) {
      var s = game.starts[i];
      var core = placeBuilding(game, i, 'basiskern', s.x - 1, s.y - 1, true);
      var builder = R.BUILDER[p.faction];
      for (var k = 0; k < R.START.builders; k++) spawnUnit(game, i, builder, s.x + 2.5 + (k % 2), s.y - 1.5 + k);
      for (var e = 0; e < R.START.escortCount; e++) spawnUnit(game, i, R.START.escort[p.faction], s.x - 2.5 + (e % 2) * 0.8, s.y + 2.5 + (e >> 1) * 0.8);
      core.rally = null;
    });
    updateFog(game);
    return game;
  }

  function addEntity(game, e) {
    e.id = game.nextId++;
    game.entities.push(e);
    game.byId.set(e.id, e);
    return e;
  }

  function spawnUnit(game, owner, typeId, x, y) {
    var def = unitDefs[typeId];
    var u = addEntity(game, {
      kind: 'unit', type: typeId, def: def, owner: owner, x: x, y: y, hp: def.hp, maxHp: def.hp,
      order: { type: 'idle' }, target: 0, cd: 0, facing: owner === 0 ? -0.7 : 2.4, scan: 0, homeX: x, homeY: y,
      stuck: 0, lastX: x, lastY: y, hitFlash: 0
    });
    game.players[owner].supplyUsed += def.supply;
    return u;
  }

  function placeBuilding(game, owner, typeId, tx, ty, complete) {
    var def = buildingDefs[typeId];
    var b = addEntity(game, {
      kind: 'building', type: typeId, def: def, owner: owner, tx: tx, ty: ty, size: def.size,
      x: tx + def.size / 2, y: ty + def.size / 2,
      hp: complete ? def.hp : def.hp * 0.1, maxHp: def.hp,
      state: complete ? 'betrieb' : 'bauplatz', progress: complete ? 1 : 0, block: '', queue: [], research: null,
      rally: null, deposits: null, seenBy: {}, hitFlash: 0
    });
    b.seenBy[owner] = true;
    for (var y = ty; y < ty + def.size; y++)
      for (var x = tx; x < tx + def.size; x++) game.occ[idx(x, y)] = b.id;
    if (def.extractRate) {
      b.deposits = [];
      for (var yy = ty - def.needsRadius; yy < ty + def.size + def.needsRadius; yy++)
        for (var xx = tx - def.needsRadius; xx < tx + def.size + def.needsRadius; xx++) {
          if (!inMap(xx, yy)) continue;
          var t = game.terrain[idx(xx, yy)];
          if (t === T.ORE || t === T.CRYSTAL) b.deposits.push(idx(xx, yy));
        }
    }
    game.version++;
    // Eigene Bodeneinheiten aus dem Bauplatz schieben
    game.entities.forEach(function (u) {
      if (u.kind !== 'unit' || u.def.air) return;
      if (u.x >= tx - 0.2 && u.x <= tx + def.size + 0.2 && u.y >= ty - 0.2 && u.y <= ty + def.size + 0.2) {
        var n = nearestPassable(game, Math.floor(u.x), Math.floor(u.y));
        u.x = n % W + 0.5; u.y = ((n / W) | 0) + 0.5;
      }
    });
    return b;
  }

  // ---------- Abfragen ----------
  function buildingsOf(game, owner, type, operationalOnly) {
    return game.entities.filter(function (e) {
      return e.kind === 'building' && e.owner === owner && e.hp > 0 && (!type || e.type === type) && (!operationalOnly || e.state === 'betrieb');
    });
  }
  function hasOperational(game, owner, type) {
    for (var i = 0; i < game.entities.length; i++) {
      var e = game.entities[i];
      if (e.kind === 'building' && e.owner === owner && e.type === type && e.state === 'betrieb' && e.hp > 0) return true;
    }
    return false;
  }
  function missingRequirements(game, owner, typeId) {
    return buildingDefs[typeId].requires.filter(function (r) { return !hasOperational(game, owner, r); })
      .map(function (r) { return bName(game, owner, r); });
  }
  function canAfford(p, cost) {
    for (var k in cost) if ((p.stock[k] || 0) < cost[k]) return false;
    return true;
  }
  function missingCost(p, cost) {
    var out = {};
    for (var k in cost) if ((p.stock[k] || 0) < cost[k]) out[k] = Math.ceil(cost[k] - (p.stock[k] || 0));
    return out;
  }
  function pay(p, cost) { for (var k in cost) p.stock[k] -= cost[k]; }
  function refund(p, cost, f) { for (var k in cost) p.stock[k] = Math.min(p.cap, p.stock[k] + Math.floor(cost[k] * f)); }

  function inDistrict(game, owner, tx, ty, size) {
    var cx = tx + size / 2, cy = ty + size / 2;
    return game.entities.some(function (e) {
      if (e.kind !== 'building' || e.owner !== owner || e.hp <= 0) return false;
      if (e.type === 'basiskern') return dist(cx, cy, e.x, e.y) <= 16;
      if (e.type === 'depot') return dist(cx, cy, e.x, e.y) <= 10;
      return false;
    });
  }

  function canPlace(game, owner, typeId, tx, ty, ignoreCost) {
    var def = buildingDefs[typeId], p = game.players[owner];
    var miss = missingRequirements(game, owner, typeId);
    if (miss.length) return { ok: false, reason: 'Benötigt: ' + miss.join(', ') };
    if (!ignoreCost && !canAfford(p, def.cost)) return { ok: false, reason: 'Fehlt: ' + costText(missingCost(p, def.cost)) };
    if (tx < 1 || ty < 1 || tx + def.size > W - 1 || ty + def.size > H - 1) return { ok: false, reason: 'Ausserhalb der Karte' };
    for (var y = ty; y < ty + def.size; y++)
      for (var x = tx; x < tx + def.size; x++) {
        var i = idx(x, y);
        if (!p.explored[i]) return { ok: false, reason: 'Gelände nicht erkundet' };
        if (game.terrain[i] === T.ROCK) return { ok: false, reason: 'Fels blockiert den Bauplatz' };
        if (game.occ[i]) return { ok: false, reason: 'Bauplatz belegt' };
        if (game.terrain[i] !== T.GROUND && typeId !== 'bergwerk') return { ok: false, reason: 'Lagerstätte nicht überbauen' };
      }
    var blockers = game.entities.some(function (u) {
      return u.kind === 'unit' && u.owner !== owner && !u.def.air && u.x >= tx && u.x <= tx + def.size && u.y >= ty && u.y <= ty + def.size;
    });
    if (blockers) return { ok: false, reason: 'Fremde Einheiten auf dem Bauplatz' };
    if (!inDistrict(game, owner, tx, ty, def.size)) return { ok: false, reason: 'Ausserhalb des Bezirks (Basiskern oder Depot in der Nähe nötig)' };
    if (def.needs) {
      var found = false, r = def.needsRadius;
      for (var yy = ty - r; yy < ty + def.size + r && !found; yy++)
        for (var xx = tx - r; xx < tx + def.size + r && !found; xx++) {
          if (!inMap(xx, yy)) continue;
          var t = game.terrain[idx(xx, yy)];
          if (def.needs === 'ice' && t === T.ICE) found = true;
          if (def.needs === 'deposit' && (t === T.ORE || t === T.CRYSTAL) && game.amount[idx(xx, yy)] > 0) found = true;
        }
      if (!found) return { ok: false, reason: def.needs === 'ice' ? 'Kein Eis in Reichweite (5 Felder)' : 'Keine bestätigte Ader in Reichweite' };
    }
    return { ok: true, reason: '' };
  }

  // ---------- Befehle ----------
  function orderBuild(game, owner, typeId, tx, ty, builders) {
    var chk = canPlace(game, owner, typeId, tx, ty);
    if (!chk.ok) return chk;
    var p = game.players[owner];
    pay(p, buildingDefs[typeId].cost);
    var b = placeBuilding(game, owner, typeId, tx, ty, false);
    b.block = builders && builders.length ? 'Bautrupp unterwegs' : 'Kein Bautrupp zugewiesen';
    (builders || []).forEach(function (u) { u.order = { type: 'build', target: b.id }; });
    return { ok: true, building: b };
  }

  function orderMove(game, units, x, y, amove) {
    var n = units.length, r = 0.4 + 0.45 * Math.sqrt(n);
    units.forEach(function (u) {
      u.order = { type: amove ? 'amove' : 'move', x: x, y: y, r: u.def.air ? r * 0.7 : r };
      u.target = 0; u.stuck = 0;
    });
  }
  function orderAttack(game, units, target) {
    units.forEach(function (u) {
      if (u.def.build && !u.def.dps) return;
      if (!canHit(u, target)) { orderMove(game, [u], target.x, target.y, true); return; }
      u.order = { type: 'attack', target: target.id }; u.target = target.id;
    });
  }
  function orderAssist(game, units, building) {
    units.forEach(function (u) { if (u.def.build) u.order = { type: 'build', target: building.id }; });
  }
  function orderStop(game, units) { units.forEach(function (u) { u.order = { type: 'idle' }; u.target = 0; u.homeX = u.x; u.homeY = u.y; }); }
  function orderHold(game, units) { units.forEach(function (u) { u.order = { type: 'hold' }; u.target = 0; }); }

  function trainOptions(game, b) {
    if (b.state !== 'betrieb') return [];
    var p = game.players[b.owner];
    if (b.def.trains === 'army') return R.ARMY[p.faction].filter(function (id) { return unitDefs[id]; });
    if (Array.isArray(b.def.trains)) return [R.BUILDER[p.faction]];
    return [];
  }
  function trainBlock(game, b, unitId) {
    var def = unitDefs[unitId], p = game.players[b.owner];
    if (b.state !== 'betrieb') return 'Gebäude nicht betriebsbereit';
    if (def.techReq > p.tech) return 'Benötigt Technologiestufe ' + def.techReq + ' (Labor)';
    if (b.queue.length >= 5) return 'Warteschlange voll (5)';
    if (!canAfford(p, def.cost)) return 'Fehlt: ' + costText(missingCost(p, def.cost));
    return '';
  }
  function queueUnit(game, b, unitId) {
    var why = trainBlock(game, b, unitId);
    if (why) return { ok: false, reason: why };
    var def = unitDefs[unitId];
    pay(game.players[b.owner], def.cost);
    b.queue.push({ unit: unitId, t: 0, total: def.trainTime });
    return { ok: true };
  }
  function cancelQueue(game, b, i) {
    var q = b.queue[i];
    if (!q) return;
    refund(game.players[b.owner], unitDefs[q.unit].cost, 1);
    b.queue.splice(i, 1);
  }
  function researchBlock(game, b) {
    var p = game.players[b.owner], next = p.tech + 1, t = R.TECH[next];
    if (!t) return 'Höchste Stufe im Prototyp erreicht';
    if (b.state !== 'betrieb') return 'Labor nicht betriebsbereit';
    if (b.research) return 'Forschung läuft';
    if (game.entities.some(function (e) { return e.kind === 'building' && e.owner === b.owner && e.research; })) return 'Forschung läuft bereits in einem anderen Labor';
    if (!canAfford(p, t.cost)) return 'Fehlt: ' + costText(missingCost(p, t.cost));
    return '';
  }
  function startResearch(game, b) {
    var why = researchBlock(game, b);
    if (why) return { ok: false, reason: why };
    var p = game.players[b.owner], lvl = p.tech + 1;
    pay(p, R.TECH[lvl].cost);
    b.research = { level: lvl, t: 0, total: R.TECH[lvl].seconds };
    return { ok: true };
  }
  function cancelBuilding(game, b) {
    if (b.state === 'betrieb' || b.state === 'anschluss') return;
    refund(game.players[b.owner], b.def.cost, b.progress === 0 ? 1 : 0.5);
    removeEntity(game, b, true);
  }

  // ---------- Kampf ----------
  function canHit(u, t) {
    if (!u.def.dps) return false;
    var air = t.kind === 'unit' && t.def.air;
    if (u.def.hits === 'beide') return true;
    return air ? u.def.hits === 'luft' : u.def.hits === 'boden';
  }
  function edgeDist(u, t) {
    if (t.kind === 'building') {
      var cx = Math.max(t.tx, Math.min(u.x, t.tx + t.size)), cy = Math.max(t.ty, Math.min(u.y, t.ty + t.size));
      return dist(u.x, u.y, cx, cy);
    }
    return Math.max(0, dist(u.x, u.y, t.x, t.y) - t.def.radius);
  }
  function visibleTo(game, owner, e) {
    var vis = game.players[owner].visible;
    if (e.kind === 'unit') return !!vis[idx(Math.floor(e.x), Math.floor(e.y))];
    for (var y = e.ty; y < e.ty + e.size; y++) for (var x = e.tx; x < e.tx + e.size; x++) if (vis[idx(x, y)]) return true;
    return false;
  }

  function damage(game, src, t, amount) {
    if (t.hp <= 0) return;
    var mul = (src.def.bonus[t.def.armor] || 1) * (t.def.armorMul || 1);
    t.hp -= amount * mul;
    t.hitFlash = 0.15;
    t.lastHitBy = src.owner;
    if (t.kind === 'unit' && t.order.type === 'idle' && !t.target && canHit(t, src)) t.target = src.id;
    alert(game, t);
    if (t.hp <= 0) {
      game.players[src.owner].killed++;
      removeEntity(game, t, false);
    }
  }
  function alert(game, t) {
    var key = t.owner;
    if ((game.alertTimer[key] || 0) > game.t) return;
    game.alertTimer[key] = game.t + 12;
    msg(game, t.owner, t.kind === 'building' ? bName(game, t.owner, t.type) + ' wird angegriffen' : 'Einheiten unter Beschuss', 'danger', t.x, t.y);
  }
  function auraMul(game, u) {
    var mul = 1;
    nearby(game, u.x, u.y, 7, function (o) {
      if (o.owner === u.owner && o.kind === 'unit' && o.def.aura && o !== u && dist(o.x, o.y, u.x, u.y) <= o.def.aura.radius) mul = Math.max(mul, o.def.aura.damage);
    });
    return mul;
  }
  function fire(game, u, t) {
    var dmg = u.def.dps * u.def.cooldown * auraMul(game, u);
    u.cd = u.def.cooldown;
    u.facing = Math.atan2(t.y - u.y, t.x - u.x);
    game.fx.push({ type: u.def.splash ? 'shell' : 'shot', x1: u.x, y1: u.y, x2: t.x, y2: t.y, owner: u.owner, life: u.def.splash ? 0.35 : 0.12, max: u.def.splash ? 0.35 : 0.12, heavy: u.def.dps > 60 });
    if (u.def.splash) {
      var tx = t.x, ty = t.y, r = u.def.splash;
      damage(game, u, t, dmg);
      nearby(game, tx, ty, r + 1, function (o) {
        if (o === t || o.owner === u.owner || o.hp <= 0) return;
        if (o.kind === 'unit' && o.def.air) return;
        if ((o.kind === 'unit' ? dist(o.x, o.y, tx, ty) : edgeDist({ x: tx, y: ty }, o)) <= r) damage(game, u, o, dmg * 0.5);
      });
      game.fx.push({ type: 'boom', x1: tx, y1: ty, r: r, life: 0.4, max: 0.4, owner: u.owner });
    } else damage(game, u, t, dmg);
  }

  function removeEntity(game, e, silent) {
    e.hp = 0;
    var i = game.entities.indexOf(e);
    if (i >= 0) game.entities.splice(i, 1);
    game.byId.delete(e.id);
    var p = game.players[e.owner];
    if (e.kind === 'unit') {
      p.supplyUsed -= e.def.supply;
      if (!silent) { p.lost++; game.fx.push({ type: 'boom', x1: e.x, y1: e.y, r: e.def.radius * 2, life: 0.5, max: 0.5, owner: e.owner }); }
    } else {
      for (var y = e.ty; y < e.ty + e.size; y++) for (var x = e.tx; x < e.tx + e.size; x++) game.occ[idx(x, y)] = 0;
      game.version++;
      if (!silent) {
        game.fx.push({ type: 'boom', x1: e.x, y1: e.y, r: e.size, life: 0.9, max: 0.9, owner: e.owner });
        msg(game, e.owner, bName(game, e.owner, e.type) + ' zerstört', 'danger', e.x, e.y);
        if (e.owner !== 0) msg(game, 0, 'Feindliches Gebäude zerstört: ' + bName(game, e.owner, e.type), 'good', e.x, e.y);
      }
    }
  }

  function msg(game, owner, text, kind, x, y) {
    game.messages.push({ t: game.t, owner: owner, text: text, kind: kind || 'info', x: x, y: y });
    if (game.messages.length > 200) game.messages.splice(0, 50);
  }

  // ---------- Räumliches Raster ----------
  var CELL = 4;
  function rebuildGrid(game) {
    var gw = Math.ceil(W / CELL), gh = Math.ceil(H / CELL);
    var grid = game.grid = new Array(gw * gh);
    for (var i = 0; i < grid.length; i++) grid[i] = [];
    game.entities.forEach(function (e) {
      if (e.kind === 'unit') grid[Math.min(gh - 1, Math.max(0, (e.y / CELL) | 0)) * gw + Math.min(gw - 1, Math.max(0, (e.x / CELL) | 0))].push(e);
      else {
        for (var cy = (e.ty / CELL) | 0; cy <= ((e.ty + e.size - 1) / CELL | 0); cy++)
          for (var cx = (e.tx / CELL) | 0; cx <= ((e.tx + e.size - 1) / CELL | 0); cx++) grid[cy * gw + cx].push(e);
      }
    });
    game.gridW = gw; game.gridH = gh;
  }
  function nearby(game, x, y, r, fn) {
    var gw = game.gridW, gh = game.gridH, seen = null;
    var x0 = Math.max(0, ((x - r) / CELL) | 0), x1 = Math.min(gw - 1, ((x + r) / CELL) | 0);
    var y0 = Math.max(0, ((y - r) / CELL) | 0), y1 = Math.min(gh - 1, ((y + r) / CELL) | 0);
    for (var cy = y0; cy <= y1; cy++)
      for (var cx = x0; cx <= x1; cx++) {
        var cell = game.grid[cy * gw + cx];
        for (var i = 0; i < cell.length; i++) {
          var e = cell[i];
          if (e.kind === 'building') { seen = seen || new Set(); if (seen.has(e)) continue; seen.add(e); }
          if (e.hp > 0) fn(e);
        }
      }
  }

  function acquire(game, u, radius) {
    var best = null, bestD = Infinity, bestPri = -1;
    nearby(game, u.x, u.y, radius + 3, function (o) {
      if (o.owner === u.owner || !canHit(u, o)) return;
      if (!visibleTo(game, u.owner, o)) return;
      var d = edgeDist(u, o);
      if (d > radius) return;
      // Bewaffnete Einheiten zuerst, dann übrige Einheiten, dann Gebäude
      var pri = o.kind === 'unit' ? (o.def.dps ? 2 : 1) : 0;
      if (pri > bestPri || (pri === bestPri && d < bestD)) { best = o; bestD = d; bestPri = pri; }
    });
    return best;
  }

  // ---------- Bewegung ----------
  function moveToward(game, u, tx, ty, dt, field) {
    var sp = u.def.speed * dt, nx, ny;
    if (u.def.air) {
      var d = dist(u.x, u.y, tx, ty);
      if (d < 0.05) return;
      nx = (tx - u.x) / d; ny = (ty - u.y) / d;
      var step = Math.min(sp, d);
      u.x += nx * step; u.y += ny * step;
      u.facing = Math.atan2(ny, nx);
      return;
    }
    var goal = { x: tx, y: ty };
    var ftx = Math.floor(tx), fty = Math.floor(ty);
    if (Math.floor(u.x) !== ftx || Math.floor(u.y) !== fty) {
      var dir = flowDir(game, field, u.x, u.y);
      if (dir) {
        // Direkt zum übernächsten Feld, wenn frei: glattere Bewegung
        goal = dir;
        var dirDist = dist(u.x, u.y, tx, ty);
        if (dirDist < 1.6) goal = { x: tx, y: ty };
      }
    }
    var dx = goal.x - u.x, dy = goal.y - u.y, dd = Math.sqrt(dx * dx + dy * dy);
    if (dd < 0.01) return;
    var s = Math.min(sp, dd);
    u.x += dx / dd * s; u.y += dy / dd * s;
    var want = Math.atan2(dy, dx), diff = ((want - u.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    u.facing += diff * Math.min(1, dt * 10);
  }

  function collide(game) {
    var list = game.entities;
    for (var i = 0; i < list.length; i++) {
      var u = list[i];
      if (u.kind !== 'unit') continue;
      var r = u.def.radius;
      nearby(game, u.x, u.y, 1.5, function (o) {
        if (o === u || o.kind !== 'unit' || o.def.air !== u.def.air || o.id < u.id) return;
        var dx = o.x - u.x, dy = o.y - u.y, d = Math.sqrt(dx * dx + dy * dy), min = r + o.def.radius;
        if (d >= min) return;
        if (d < 0.001) { dx = (o.id % 7) - 3 + 0.1; dy = (o.id % 5) - 2 + 0.1; d = Math.sqrt(dx * dx + dy * dy); }
        var push = (min - d) * 0.5, px = dx / d * push, py = dy / d * push;
        var mu = u.order.type === 'hold' || u.order.type === 'build' ? 0.2 : 1, mo = o.order.type === 'hold' || o.order.type === 'build' ? 0.2 : 1;
        u.x -= px * mu; u.y -= py * mu; o.x += px * mo; o.y += py * mo;
      });
      if (!u.def.air) {
        var cx = Math.floor(u.x), cy = Math.floor(u.y);
        for (var yy = cy - 1; yy <= cy + 1; yy++)
          for (var xx = cx - 1; xx <= cx + 1; xx++) {
            if (passable(game, xx, yy)) continue;
            var qx = Math.max(xx, Math.min(u.x, xx + 1)), qy = Math.max(yy, Math.min(u.y, yy + 1));
            var ddx = u.x - qx, ddy = u.y - qy, d2 = Math.sqrt(ddx * ddx + ddy * ddy);
            if (d2 >= r) continue;
            if (d2 < 0.0001) { var n = nearestPassable(game, cx, cy); u.x = n % W + 0.5; u.y = ((n / W) | 0) + 0.5; continue; }
            u.x += ddx / d2 * (r - d2); u.y += ddy / d2 * (r - d2);
          }
      }
      u.x = Math.max(0.5, Math.min(W - 0.5, u.x)); u.y = Math.max(0.5, Math.min(H - 0.5, u.y));
    }
  }

  // ---------- Einheiten aktualisieren ----------
  function updateUnit(game, u, dt) {
    u.cd -= dt;
    if (u.hitFlash > 0) u.hitFlash -= dt;
    var o = u.order;

    // Bautrupps
    if (u.def.build) {
      if (o.type === 'build') {
        var b = game.byId.get(o.target);
        if (!b || b.hp <= 0 || (b.state === 'betrieb' && b.hp >= b.maxHp) || b.state === 'anschluss' && b.hp >= b.maxHp) { u.order = { type: 'idle' }; findWork(game, u); return; }
        if (edgeDist(u, b) <= 0.9) {
          u.facing = Math.atan2(b.y - u.y, b.x - u.x);
          u.working = true;
          if (b.state === 'betrieb' || b.state === 'anschluss') {
            b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.025 * dt);
          } else {
            b.builders = (b.builders || 0) + 1;
          }
          return;
        }
        u.working = false;
        moveToward(game, u, b.x, b.y, dt, fieldToBuilding(game, b));
        return;
      }
      u.working = false;
      if (o.type === 'move' || o.type === 'amove') {
        if (dist(u.x, u.y, o.x, o.y) <= o.r) { u.order = { type: 'idle' }; u.homeX = u.x; u.homeY = u.y; return; }
        moveToward(game, u, o.x, o.y, dt, fieldToPoint(game, o.x, o.y));
        checkStuck(game, u, dt);
      }
      return;
    }

    var target = u.target ? game.byId.get(u.target) : null;
    if (target && (target.hp <= 0 || !canHit(u, target))) target = null;
    if (o.type === 'attack') {
      target = game.byId.get(o.target);
      if (!target || target.hp <= 0) { u.order = { type: 'idle' }; u.target = 0; u.homeX = u.x; u.homeY = u.y; target = null; }
    }
    // Ziel suchen
    if (!target && o.type !== 'move') {
      u.scan -= dt;
      if (u.scan <= 0) {
        u.scan = 0.3 + (u.id % 5) * 0.03;
        target = acquire(game, u, o.type === 'hold' ? u.def.range : Math.max(u.def.range, u.def.sight));
      }
    }
    // Idle-Einheiten verfolgen nicht endlos
    if (target && o.type === 'idle' && dist(u.x, u.y, u.homeX, u.homeY) > 12) { target = null; }
    u.target = target ? target.id : 0;

    if (target) {
      var d = edgeDist(u, target);
      if (d <= u.def.range && d >= u.def.minRange) {
        u.facing = Math.atan2(target.y - u.y, target.x - u.x);
        if (u.cd <= 0) fire(game, u, target);
        return;
      }
      if (o.type === 'hold') return;
      if (d < u.def.minRange) { // zu nah: zurückweichen
        var ax = u.x - (target.x - u.x), ay = u.y - (target.y - u.y);
        moveToward(game, u, ax, ay, dt, fieldToPoint(game, ax, ay));
        return;
      }
      var field = target.kind === 'building' ? fieldToBuilding(game, target) : fieldToPoint(game, target.x, target.y);
      moveToward(game, u, target.x, target.y, dt, field);
      return;
    }

    if (o.type === 'move' || o.type === 'amove') {
      if (dist(u.x, u.y, o.x, o.y) <= o.r) { u.order = { type: 'idle' }; u.homeX = u.x; u.homeY = u.y; return; }
      moveToward(game, u, o.x, o.y, dt, fieldToPoint(game, o.x, o.y));
      checkStuck(game, u, dt);
    } else if (o.type === 'idle' && dist(u.x, u.y, u.homeX, u.homeY) > 2.5) {
      moveToward(game, u, u.homeX, u.homeY, dt, fieldToPoint(game, u.homeX, u.homeY));
    }
  }
  function checkStuck(game, u, dt) {
    var moved = dist(u.x, u.y, u.lastX, u.lastY);
    u.lastX = u.x; u.lastY = u.y;
    if (moved < u.def.speed * dt * 0.15) u.stuck += dt; else u.stuck = Math.max(0, u.stuck - dt);
    var o = u.order;
    if (u.stuck > 1.2 && dist(u.x, u.y, o.x, o.y) < o.r * 2.5 + 1) { u.order = { type: 'idle' }; u.homeX = u.x; u.homeY = u.y; u.stuck = 0; }
    if (u.stuck > 6) { u.order = { type: 'idle' }; u.homeX = u.x; u.homeY = u.y; u.stuck = 0; }
  }
  function findWork(game, u) {
    var best = null, bd = 10;
    game.entities.forEach(function (b) {
      if (b.kind !== 'building' || b.owner !== u.owner) return;
      if (b.state === 'betrieb' && b.hp >= b.maxHp) return;
      if (b.state === 'anschluss' && b.hp >= b.maxHp) return;
      var d = edgeDist(u, b);
      if (d < bd) { bd = d; best = b; }
    });
    if (best) u.order = { type: 'build', target: best.id };
    else { u.homeX = u.x; u.homeY = u.y; }
  }

  // ---------- Wirtschaft ----------
  function addStock(p, k, v) {
    var before = p.stock[k];
    p.stock[k] = Math.min(p.cap, p.stock[k] + v);
    p.rateAcc[k] += p.stock[k] - before;
    return p.stock[k] - before;
  }

  function updateEconomy(game, p, dt) {
    var prod = 0, demand = 0, cap = 0, supplyCap = 0, hasCore = false;
    game.entities.forEach(function (b) {
      if (b.kind !== 'building' || b.owner !== p.id || b.hp <= 0) return;
      if (b.type === 'basiskern') hasCore = true;
      if (b.state !== 'betrieb') return;
      if (b.def.energy < 0) prod += -b.def.energy; else demand += b.def.energy;
      cap += b.def.storage;
      supplyCap += b.def.supply;
    });
    if (hasCore) prod += 10; // Landereaktor
    p.energyProd = prod; p.energyDemand = demand;
    p.eff = demand > 0 ? Math.min(1, prod / demand) : 1;
    p.cap = Math.max(cap, 200);
    p.supplyCap = Math.min(80, supplyCap);
    p.hasCore = hasCore;

    if (hasCore) {
      p.dropTimer -= dt;
      if (p.dropTimer <= 0) {
        p.dropTimer = R.ORBITAL_DROP.every;
        var g = R.ORBITAL_DROP.gives;
        for (var k in g) addStock(p, k, g[k] * p.income);
        p.drops = (p.drops || 0) + 1;
        if (p.drops <= 2) msg(game, p.id, R.FLAVOR[p.faction].drop + ': +' + Math.round(g.bauteile * p.income) + ' Bauteile, +' + Math.round(g.legierungen * p.income) + ' Legierungen', 'info');
      }
    }

    p.rateTimer += dt;
    if (p.rateTimer >= 5) {
      R.STOCK.forEach(function (k) { p.rate[k] = p.rateAcc[k] / p.rateTimer * 60; p.rateAcc[k] = 0; });
      p.rateTimer = 0;
    }
  }

  function updateBuilding(game, b, dt) {
    var p = game.players[b.owner], def = b.def;
    if (b.hitFlash > 0) b.hitFlash -= dt;
    // Bau
    if (b.state === 'bauplatz' || b.state === 'fundament' || b.state === 'montage') {
      var n = b.builders || 0;
      b.builders = 0;
      if (n > 0) {
        var gain = dt * (1 + (n - 1) * 0.75) / def.buildTime;
        b.progress = Math.min(1, b.progress + gain);
        b.hp = Math.min(b.maxHp, b.hp + gain * b.maxHp * 0.9);
        b.block = '';
      } else {
        var coming = game.entities.some(function (u) { return u.kind === 'unit' && u.owner === b.owner && u.order.type === 'build' && u.order.target === b.id; });
        b.block = coming ? 'Bautrupp unterwegs' : b.progress === 0 ? 'Kein Bautrupp zugewiesen: Pioniere wählen, Rechtsklick auf den Bauplatz' : 'Bau ruht: kein Bautrupp vor Ort';
      }
      b.state = b.progress === 0 ? 'bauplatz' : b.progress < 0.25 ? 'fundament' : b.progress < 1 ? 'montage' : 'anschluss';
      if (b.state === 'anschluss') b.block = '';
    }
    if (b.state === 'anschluss') {
      var free = p.energyProd - p.energyDemand;
      if (def.energy <= 0 || def.energy <= free) {
        b.state = 'betrieb'; b.block = '';
        if (b.owner === 0) msg(game, 0, bName(game, 0, b.type) + ' betriebsbereit', 'good', b.x, b.y);
        p.energyDemand += Math.max(0, def.energy);
      } else {
        b.block = Math.ceil(def.energy - free) + ' Energie fehlen';
      }
      return;
    }
    if (b.state !== 'betrieb') return;

    var eff = def.energy > 0 ? p.eff : 1;
    b.block = eff < 1 ? 'Energiemangel: ' + Math.round(eff * 100) + ' % Leistung' : '';

    if (def.extractRate) {
      var want = def.extractRate * eff * dt * p.income, got = false, scaled = false;
      for (var i = 0; i < b.deposits.length && want > 0; i++) {
        var ti = b.deposits[i];
        if (game.amount[ti] <= 0) continue;
        var res = game.terrain[ti] === T.ORE ? 'erze' : 'resonanzkristalle';
        if (res === 'resonanzkristalle' && !scaled) { want *= R.CRYSTAL_RATE; scaled = true; }
        var take = Math.min(want, game.amount[ti]);
        var added = addStock(p, res, take);
        if (added < take * 0.5) { b.block = 'Lager voll: Depot bauen'; break; }
        game.amount[ti] -= take; want -= take; got = true;
        if (game.amount[ti] <= 0) { game.terrain[ti] = T.GROUND; game.amount[ti] = 0; game.terrainDirty.push(ti); }
      }
      if (!got && !b.block) b.block = 'Lagerstätte erschöpft';
    }
    if (def.smeltRate) {
      var amt = Math.min(def.smeltRate * eff * dt, p.stock.erze / 2, p.cap - p.stock.legierungen);
      if (amt > 0) {
        p.stock.erze -= amt * 2; p.rateAcc.erze -= amt * 2;
        addStock(p, 'legierungen', amt);
        if (p.faction === 'heliopathen') addStock(p, 'heliokeramik', amt * 0.2);
      } else if (!b.block) b.block = p.stock.erze < 2 ? 'Keine Erze: Förderstation an einer Erzader nötig' : 'Lager voll: Depot bauen';
    }
    if (def.partsRate && b.queue.length === 0) {
      var parts = Math.min(def.partsRate * eff * dt, p.stock.legierungen / 2, p.cap - p.stock.bauteile);
      if (parts > 0 && p.stock.legierungen > 150 && p.stock.bauteile < R.PARTS_BUFFER) {
        p.stock.legierungen -= parts * 2; p.rateAcc.legierungen -= parts * 2;
        addStock(p, 'bauteile', parts);
      }
    }
    // Produktion
    if (b.queue.length) {
      var q = b.queue[0], ud = unitDefs[q.unit];
      if (q.t >= q.total) {
        if (p.supplyUsed + ud.supply > p.supplyCap) { b.block = 'Versorgung erschöpft: ' + bName(game, b.owner, 'aufbereitung') + ' bauen'; return; }
        var spot = nearestPassable(game, b.tx + b.size, b.ty + b.size);
        var u = spawnUnit(game, b.owner, q.unit, spot % W + 0.5, ((spot / W) | 0) + 0.5);
        b.queue.shift();
        if (b.rally) {
          var rb = b.rally.target ? game.byId.get(b.rally.target) : null;
          if (rb && u.def.build) u.order = { type: 'build', target: rb.id };
          else orderMove(game, [u], b.rally.x, b.rally.y, !u.def.build);
        } else if (u.def.build) findWork(game, u);
        else { orderMove(game, [u], u.x + (u.id % 3) - 1, u.y + 1.5 + (u.id % 2), false); }
        if (b.owner === 0) msg(game, 0, ud.name + ' bereit', 'info', u.x, u.y);
      } else q.t += dt * eff;
    }
    if (b.research) {
      b.research.t += dt * eff;
      if (b.research.t >= b.research.total) {
        p.tech = Math.max(p.tech, b.research.level);
        if (b.owner === 0) msg(game, 0, R.TECH[b.research.level].name + ' erforscht', 'good', b.x, b.y);
        b.research = null;
      }
    }
  }

  // ---------- Sicht ----------
  var circles = {};
  function circle(r) {
    if (circles[r]) return circles[r];
    var out = [];
    for (var y = -r; y <= r; y++) for (var x = -r; x <= r; x++) if (x * x + y * y <= r * r + r) out.push([x, y]);
    return (circles[r] = out);
  }
  function updateFog(game) {
    game.players.forEach(function (p) {
      p.visible.fill(0);
      game.entities.forEach(function (e) {
        if (e.owner !== p.id) return;
        if (e.kind === 'building' && e.state === 'bauplatz') return;
        var r = Math.round(e.kind === 'unit' ? e.def.sight : e.def.sight + e.size / 2);
        var cx = Math.floor(e.x), cy = Math.floor(e.y), c = circle(r);
        for (var i = 0; i < c.length; i++) {
          var x = cx + c[i][0], y = cy + c[i][1];
          if (x >= 0 && y >= 0 && x < W && y < H) { var k = y * W + x; p.visible[k] = 1; p.explored[k] = 1; }
        }
      });
      game.entities.forEach(function (e) {
        if (e.kind === 'building' && e.owner !== p.id && !e.seenBy[p.id] && visibleTo(game, p.id, e)) e.seenBy[p.id] = true;
      });
    });
  }

  // ---------- Hauptschritt ----------
  function step(game, dt) {
    if (game.winner != null) return;
    game.t += dt;
    rebuildGrid(game);
    game.players.forEach(function (p) { updateEconomy(game, p, dt); });
    var list = game.entities.slice();
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (e.hp <= 0) continue;
      if (e.kind === 'unit') updateUnit(game, e, dt);
    }
    for (var j = 0; j < list.length; j++) {
      var b = list[j];
      if (b.hp > 0 && b.kind === 'building') updateBuilding(game, b, dt);
    }
    collide(game);
    for (var f = game.fx.length - 1; f >= 0; f--) { game.fx[f].life -= dt; if (game.fx[f].life <= 0) game.fx.splice(f, 1); }
    game.fogTimer -= dt;
    if (game.fogTimer <= 0) { game.fogTimer = 0.2; updateFog(game); }
    game.players.forEach(function (p) { if (p.ai) p.ai.update(game, dt); });
    // Niederlage: keine Gebäude mehr
    game.players.forEach(function (p) {
      if (p.defeated) return;
      var any = game.entities.some(function (e) { return e.kind === 'building' && e.owner === p.id; });
      if (!any) { p.defeated = true; }
    });
    var alive = game.players.filter(function (p) { return !p.defeated; });
    if (alive.length === 1) game.winner = alive[0].id;
    else if (!alive.length) game.winner = -1;
  }

  return {
    unitDefs: unitDefs, buildingDefs: buildingDefs, factionDefs: factionDefs, STATE_LABEL: STATE_LABEL,
    createGame: createGame, step: step, canPlace: canPlace, orderBuild: orderBuild, orderMove: orderMove,
    orderAttack: orderAttack, orderAssist: orderAssist, orderStop: orderStop, orderHold: orderHold,
    trainOptions: trainOptions, trainBlock: trainBlock, queueUnit: queueUnit, cancelQueue: cancelQueue,
    researchBlock: researchBlock, startResearch: startResearch, cancelBuilding: cancelBuilding,
    missingRequirements: missingRequirements, buildingsOf: buildingsOf, hasOperational: hasOperational,
    visibleTo: visibleTo, canHit: canHit, bName: bName, costText: costText, passable: passable,
    nearestPassable: nearestPassable, edgeDist: edgeDist, dist: dist, idx: idx, msg: msg, spawnUnit: spawnUnit
  };
})();
