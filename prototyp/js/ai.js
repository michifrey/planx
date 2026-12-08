// PLANX RTS-Prototyp — einfache Gegner-KI. Nutzt dieselben Befehle wie der Spieler.
var PX = window.PX = window.PX || {};

PX.AI = (function () {
  var S = PX.Sim, R = PX.RULES, T = R.TERRAIN;

  var PLAN = ['generator', 'bergwerk:ore', 'depot', 'aufbereitung', 'bergwerk:crystal', 'huette', 'generator',
    'werkstatt', 'bergwerk:ore', 'huette', 'labor', 'aufbereitung', 'generator', 'aufbereitung',
    'werkstatt', 'generator', 'aufbereitung', 'depot', 'generator', 'aufbereitung', 'bergwerk:crystal', 'generator'];

  var MIX = {
    heliopathen: [['heliopathen-krieger', 4], ['heliopathen-sonnenspeer', 4], ['heliopathen-sondenqualle', 1], ['heliopathen-exolaufer', 3]],
    terraner: [['terraner-infanterie', 3], ['terraner-angriffspanzer', 2], ['terraner-assault', 2], ['terraner-flugabwehr', 1], ['terraner-siege', 1], ['terraner-angriffsdrohne', 1], ['terraner-kommandofahrzeug', 0.4]]
  };

  function create(game, pid, opts) {
    opts = opts || {};
    var diff = game.difficulty;
    var ai = {
      pid: pid, timer: 0, placeTimer: 0, waveAt: opts.firstWave != null ? opts.firstWave : diff.firstWave,
      waveSize: diff.waveStart, attackers: new Set(), lastTarget: null, rng: game.rng
    };
    var PLAN_ = PLAN.slice();
    var me = game.players[pid];
    var foe = game.players.find(function (p) { return p.id !== pid; });
    var core0 = S.buildingsOf(game, pid, 'basiskern')[0];
    ai.home = { x: core0.x, y: core0.y };
    var enemyCore = S.buildingsOf(game, foe.id, 'basiskern')[0];
    var dx = enemyCore.x - core0.x, dy = enemyCore.y - core0.y, dl = Math.sqrt(dx * dx + dy * dy);
    ai.rally = { x: core0.x + dx / dl * 7, y: core0.y + dy / dl * 7 };

    function builders() { return game.entities.filter(function (e) { return e.kind === 'unit' && e.owner === pid && e.def.build; }); }
    function army() { return game.entities.filter(function (e) { return e.kind === 'unit' && e.owner === pid && !e.def.build; }); }

    function countKind(step) {
      var parts = step.split(':'), type = parts[0], kind = parts[1];
      return S.buildingsOf(game, pid, type).filter(function (b) { return !kind || b.aiKind === kind; }).length;
    }
    function nextStep() {
      var counts = {};
      for (var i = 0; i < PLAN_.length; i++) {
        counts[PLAN_[i]] = (counts[PLAN_[i]] || 0) + 1;
        if (countKind(PLAN_[i]) < counts[PLAN_[i]]) return PLAN_[i];
      }
      return null;
    }

    function findSpot(type, kind) {
      var def = S.buildingDefs[type], best = null, bestScore = Infinity;
      var cores = S.buildingsOf(game, pid).filter(function (b) { return b.type === 'basiskern' || b.type === 'depot'; });
      var deposits = [];
      if (kind) {
        var tt = kind === 'ore' ? T.ORE : T.CRYSTAL;
        for (var i = 0; i < game.terrain.length; i++) if (game.terrain[i] === tt && game.amount[i] > 0) deposits.push(i);
      }
      cores.forEach(function (c) {
        var rad = c.type === 'basiskern' ? 15 : 9;
        for (var ty = Math.floor(c.y - rad); ty <= c.y + rad; ty++)
          for (var tx = Math.floor(c.x - rad); tx <= c.x + rad; tx++) {
            var cx = tx + def.size / 2, cy = ty + def.size / 2;
            var score;
            if (kind) {
              var md = Infinity;
              for (var d = 0; d < deposits.length; d++) {
                var px = deposits[d] % R.MAP_W + 0.5, py = (deposits[d] / R.MAP_W | 0) + 0.5;
                var dd = Math.abs(px - cx) + Math.abs(py - cy);
                if (dd < md) md = dd;
              }
              if (md > def.size + 1) continue;
              score = md * 3 + S.dist(cx, cy, ai.home.x, ai.home.y) * 0.2;
            } else {
              var dc = S.dist(cx, cy, ai.home.x, ai.home.y);
              if (dc < 3.5) continue;
              score = dc + ai.rng() * 2;
            }
            if (score >= bestScore) continue;
            if (!geometryOk(tx, ty, def.size, !!kind)) continue;
            var chk = S.canPlace(game, pid, type, tx, ty, true);
            if (!chk.ok) continue;
            best = { tx: tx, ty: ty }; bestScore = score;
          }
      });
      return best;
    }
    // Einen Feldrand frei lassen, damit die Basis begehbar bleibt
    function geometryOk(tx, ty, size, isMine) {
      for (var y = ty - 1; y <= ty + size; y++)
        for (var x = tx - 1; x <= tx + size; x++) {
          if (x < 0 || y < 0 || x >= R.MAP_W || y >= R.MAP_H) return false;
          var i = S.idx(x, y);
          if (game.occ[i]) return false;
          if (!isMine && game.terrain[i] !== T.GROUND && (x >= tx && x < tx + size && y >= ty && y < ty + size)) return false;
        }
      return true;
    }

    function tryBuild() {
      var step = nextStep();
      if (!step) return null;
      var parts = step.split(':'), type = parts[0], kind = parts[1];
      var def = S.buildingDefs[type];
      // Energie vorausplanen
      if (def.energy > 0 && type !== 'generator') {
        var pending = S.buildingsOf(game, pid).filter(function (b) { return b.state !== 'betrieb'; })
          .reduce(function (s, b) { return s + b.def.energy; }, 0);
        if (me.energyProd - me.energyDemand - pending < def.energy && S.missingRequirements(game, pid, 'generator').length === 0 && countKind('generator') <= S.buildingsOf(game, pid, 'generator', true).length) {
          type = 'generator'; kind = undefined; def = S.buildingDefs.generator;
        }
      }
      if (S.missingRequirements(game, pid, type).length) return type;
      if (!canAffordCost(def.cost)) return type;
      var unfinished = S.buildingsOf(game, pid).filter(function (b) { return b.state === 'bauplatz' || b.state === 'fundament' || b.state === 'montage'; });
      if (unfinished.length >= 2) return type;
      var spot = findSpot(type, kind);
      if (!spot) {
        if (kind === 'ore' || kind === 'crystal') {
          // Keine Ader im Bezirk: stattdessen ein Depot Richtung Ausbaufeld
          var alt = findExpansion(kind);
          if (alt) { var rd = S.orderBuild(game, pid, 'depot', alt.tx, alt.ty, pickBuilders(alt, 1)); if (rd.ok) return null; }
        }
        PLAN_.splice(PLAN_.indexOf(step), 1);
        return null;
      }
      var res = S.orderBuild(game, pid, type, spot.tx, spot.ty, pickBuilders(spot, type === 'werkstatt' || type === 'huette' ? 2 : 1));
      if (res.ok && kind) res.building.aiKind = kind;
      return null;
    }
    function findExpansion(kind) {
      var tt = kind === 'ore' ? T.ORE : T.CRYSTAL, best = null, bd = Infinity;
      for (var i = 0; i < game.terrain.length; i++) {
        if (game.terrain[i] !== tt || game.amount[i] <= 0) continue;
        var x = i % R.MAP_W, y = i / R.MAP_W | 0, d = S.dist(x, y, ai.home.x, ai.home.y);
        if (d < bd && d < 40) { bd = d; best = { x: x, y: y }; }
      }
      if (!best) return null;
      // Depot zwischen Basis und Ader
      for (var t = 0.35; t <= 0.9; t += 0.05) {
        var cx = Math.round(ai.home.x + (best.x - ai.home.x) * t), cy = Math.round(ai.home.y + (best.y - ai.home.y) * t);
        for (var oy = -2; oy <= 2; oy++) for (var ox = -2; ox <= 2; ox++)
          if (geometryOk(cx + ox, cy + oy, 2, false) && S.canPlace(game, pid, 'depot', cx + ox, cy + oy).ok) return { tx: cx + ox, ty: cy + oy };
      }
      return null;
    }
    function canAffordCost(cost) { for (var k in cost) if ((me.stock[k] || 0) < cost[k]) return false; return true; }
    function pickBuilders(spot, n) {
      var bs = builders().sort(function (a, b) {
        var ia = a.order.type === 'build' ? 1 : 0, ib = b.order.type === 'build' ? 1 : 0;
        if (ia !== ib) return ia - ib;
        return S.dist(a.x, a.y, spot.tx, spot.ty) - S.dist(b.x, b.y, spot.tx, spot.ty);
      });
      return bs.slice(0, n);
    }

    function train(pendingType) {
      var bs = builders().length;
      var cores = S.buildingsOf(game, pid, 'basiskern', true);
      var wantBuilders = S.hasOperational(game, pid, 'werkstatt') ? 6 : 5;
      if (bs < wantBuilders && cores.length && cores[0].queue.length === 0) S.queueUnit(game, cores[0], R.BUILDER[me.faction]);
      // Forschung zuerst, dann Rücklage für Forschung und nächstes Gebäude
      var reserve = {};
      function addReserve(c) { for (var k in c) reserve[k] = (reserve[k] || 0) + c[k]; }
      S.buildingsOf(game, pid, 'labor', true).forEach(function (l) {
        if (!S.researchBlock(game, l)) S.startResearch(game, l);
        else if (!l.research && R.TECH[me.tech + 1] && !game.entities.some(function (e) { return e.research && e.owner === pid; })) addReserve(R.TECH[me.tech + 1].cost);
      });
      // Armee hat Vorrang, solange sie unter dem Soll liegt; sonst wird für das nächste Gebäude gespart
      var armySupply = army().reduce(function (s, u) { return s + u.def.supply; }, 0);
      var wantArmy = 3 + game.t / 35;
      if (pendingType && armySupply >= wantArmy) addReserve(S.buildingDefs[pendingType].cost);
      if (armySupply < wantArmy * 0.5) reserve = {};
      S.buildingsOf(game, pid, 'werkstatt', true).forEach(function (w) {
        if (w.queue.length >= 2) return;
        var options = MIX[me.faction].filter(function (m) {
          var d = S.unitDefs[m[0]];
          return d && d.techReq <= me.tech && !S.trainBlock(game, w, m[0]);
        });
        options = options.filter(function (m) {
          var c = S.unitDefs[m[0]].cost;
          for (var k in c) if (me.stock[k] - c[k] < (reserve[k] || 0) * 0.8) return false;
          return true;
        });
        if (!options.length) return;
        var total = options.reduce(function (s, m) { return s + m[1]; }, 0), r = ai.rng() * total;
        for (var i = 0; i < options.length; i++) { r -= options[i][1]; if (r <= 0) { S.queueUnit(game, w, options[i][0]); w.rally = { x: ai.rally.x, y: ai.rally.y }; break; } }
      });
    }

    function enemyBuildings() {
      return game.entities.filter(function (e) { return e.kind === 'building' && e.owner !== pid; });
    }

    function command() {
      var units = army();
      // Verteidigung
      var threat = null;
      game.entities.forEach(function (e) {
        if (threat || e.kind !== 'unit' || e.owner === pid) return;
        var near = S.buildingsOf(game, pid).some(function (b) { return S.dist(e.x, e.y, b.x, b.y) < 13; });
        if (near) threat = e;
      });
      var defenders = units.filter(function (u) { return !ai.attackers.has(u.id); });
      if (threat) {
        S.orderMove(game, defenders.filter(function (u) { return u.order.type !== 'attack' && !u.target; }), threat.x, threat.y, true);
      }
      // Angriffswellen
      ai.attackers.forEach(function (id) { if (!game.byId.has(id)) ai.attackers.delete(id); });
      var armySupply = defenders.reduce(function (s, u) { return s + u.def.supply; }, 0);
      if (game.t >= ai.waveAt && armySupply >= ai.waveSize && !threat) {
        defenders.forEach(function (u) { ai.attackers.add(u.id); });
        ai.waveAt = game.t + diff.waveEvery;
        ai.waveSize += diff.waveGrow;
        if (pid === 1) S.msg(game, 0, 'Feindlicher Verband in Bewegung', 'danger');
        ai.lastTarget = null;
      }
      if (ai.attackers.size) {
        var targets = enemyBuildings();
        if (!targets.length) return;
        var att = units.filter(function (u) { return ai.attackers.has(u.id); });
        var cx = att.reduce(function (s, u) { return s + u.x; }, 0) / att.length, cy = att.reduce(function (s, u) { return s + u.y; }, 0) / att.length;
        var tgt = ai.lastTarget && game.byId.get(ai.lastTarget);
        if (!tgt) {
          targets.sort(function (a, b) { return S.dist(a.x, a.y, cx, cy) - S.dist(b.x, b.y, cx, cy); });
          tgt = targets[0]; ai.lastTarget = tgt.id;
        }
        att.forEach(function (u) {
          if (u.target) return;
          if (u.order.type === 'idle' || (u.order.type === 'amove' && (Math.abs(u.order.x - tgt.x) > 0.1 || Math.abs(u.order.y - tgt.y) > 0.1))) {
            S.orderMove(game, [u], tgt.x, tgt.y, true);
          }
        });
        if (att.length && att.every(function (u) { return u.order.type === 'idle' && !u.target; })) {
          att.forEach(function (u) { if (S.canHit(u, tgt)) S.orderAttack(game, [u], tgt); });
        }
      }
    }

    ai.update = function (game, dt) {
      ai.timer -= dt;
      if (ai.timer > 0) return;
      ai.timer = 0.5;
      ai.placeTimer -= 0.5;
      if (ai.placeTimer <= 0) { ai.placeTimer = 1.5; ai.pending = tryBuild(); }
      train(ai.pending);
      // Untätige Bautrupps helfen bei Baustellen
      builders().forEach(function (b) {
        if (b.order.type !== 'idle') return;
        var site = S.buildingsOf(game, pid).find(function (x) { return x.state !== 'betrieb' && x.state !== 'anschluss' || x.hp < x.maxHp * 0.7; });
        if (site) S.orderAssist(game, [b], site);
      });
      command();
    };
    return ai;
  }

  return { create: create };
})();
