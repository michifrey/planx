#!/usr/bin/env node
// Headless-Test des RTS-Prototyps: lässt zwei KIs gegeneinander spielen und prüft Invarianten.
// Aufruf: node tests/prototype_sim_test.js [seed] [Minuten]
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const ctx = { console, Math, Map, Set, Float32Array, Uint8Array, Int32Array };
ctx.window = ctx;
vm.createContext(ctx);
for (const f of ['data.js', 'rules.js', 'sim.js', 'ai.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'prototyp/js', f), 'utf8'), ctx, { filename: f });
}
const { Sim, AI } = ctx.PX;

// data.js muss zum Kanon in data/*.json passen (sonst: python3 scripts/build_prototype_data.py)
const canonUnits = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/units.json'), 'utf8'));
const canonBuildings = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/buildings.json'), 'utf8'));
for (const u of ctx.PX.DATA.units) {
  const c = canonUnits.find((x) => x.id === u.id);
  if (!c || JSON.stringify(c.stats) !== JSON.stringify(u.stats) || c.name !== u.name) {
    console.error('FEHLER prototyp/js/data.js ist veraltet: ' + u.id + ' — python3 scripts/build_prototype_data.py ausführen');
    process.exit(1);
  }
}
if (JSON.stringify(canonBuildings) !== JSON.stringify(ctx.PX.DATA.buildings)) {
  console.error('FEHLER prototyp/js/data.js ist veraltet: Gebäude — python3 scripts/build_prototype_data.py ausführen');
  process.exit(1);
}

const seeds = process.argv[2] ? [+process.argv[2]] : [1, 7, 42];
const minutes = +(process.argv[3] || 25);
let failed = false;
function fail(m) { console.error('FEHLER', m); failed = true; }

for (const seed of seeds) {
  const game = Sim.createGame({ seed, difficulty: 'normal' });
  game.players[0].ai = AI.create(game, 0);
  game.players[1].ai = AI.create(game, 1);
  const dt = 1 / 20;
  const seen = { buildings: new Set(), units: new Set(), tech: 1, maxUnits: 0, combat: false };
  let steps = 0;
  // Gelände: Höhenstufen vorhanden, Rampen angelegt, beide Starts über Rampen verbunden
  const W = ctx.PX.RULES.MAP_W;
  const levels = new Set(game.level);
  if (levels.size < 2) fail(`seed ${seed}: keine Höhenstufen erzeugt`);
  if (!game.ramp.some((r) => r)) fail(`seed ${seed}: keine Rampen erzeugt`);
  {
    const unitTile = (o) => { const u = game.entities.find((e) => e.kind === 'unit' && e.owner === o); return { x: Math.floor(u.x), y: Math.floor(u.y) }; };
    const a = unitTile(0), b = unitTile(1);
    const seen2 = new Uint8Array(game.level.length), stack = [a.y * W + a.x];
    seen2[stack[0]] = 1;
    let ok = false;
    while (stack.length) {
      const c = stack.pop(), x = c % W, y = (c / W) | 0;
      if (x === b.x && y === b.y) { ok = true; break; }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, k = ny * W + nx;
        if (seen2[k] || !Sim.canStep(game, x, y, nx, ny, true)) continue;
        seen2[k] = 1; stack.push(k);
      }
    }
    if (!ok) fail(`seed ${seed}: Startpunkte nicht über Rampen verbunden`);
  }
  const lastTile = new Map();
  const t0 = Date.now();
  while (game.t < minutes * 60 && game.winner == null) {
    Sim.step(game, dt);
    steps++;
    if (game.fx.some((f) => f.type === 'shot' || f.type === 'shell')) seen.combat = true;
    // Höhenwechsel nur über Rampen (keine Sprünge über Klippen)
    for (const e of game.entities) {
      if (e.kind !== 'unit' || e.def.air) continue;
      const k = Math.floor(e.y) * W + Math.floor(e.x), prev = lastTile.get(e.id);
      lastTile.set(e.id, k);
      if (prev === undefined || prev === k) continue;
      const la = game.level[prev], lb = game.level[k];
      if (la === lb) continue;
      const low = la < lb ? prev : k;
      if (Math.abs(la - lb) !== 1 || !game.ramp[low]) {
        seen.cliffJumps = (seen.cliffJumps || 0) + 1;
        if (seen.cliffJumps <= 3) fail(`seed ${seed}: ${e.type} wechselt ohne Rampe die Höhe (${prev % W},${(prev / W) | 0} -> ${k % W},${(k / W) | 0})`);
      }
    }
    if (steps % 200 === 0) {
      for (const e of game.entities) {
        if (!Number.isFinite(e.x) || !Number.isFinite(e.y) || !Number.isFinite(e.hp)) fail(`seed ${seed}: ungültige Position/Struktur bei ${e.type}`);
        if (e.kind === 'building' && e.state === 'betrieb') seen.buildings.add(e.type);
        if (e.kind === 'unit') {
          seen.units.add(e.type);
          if (!e.def.air && !Sim.passable(game, Math.floor(e.x), Math.floor(e.y))) {
            e._blockedCount = (e._blockedCount || 0) + 1;
            if (e._blockedCount > 3) fail(`seed ${seed}: ${e.type} steckt in blockiertem Feld (${e.x.toFixed(1)}, ${e.y.toFixed(1)})`);
          } else e._blockedCount = 0;
        }
      }
      for (const p of game.players) {
        for (const k in p.stock) if (!(p.stock[k] >= -0.01)) fail(`seed ${seed}: Bestand ${k} negativ/ungültig: ${p.stock[k]}`);
        seen.tech = Math.max(seen.tech, p.tech);
        const supply = game.entities.filter((e) => e.kind === 'unit' && e.owner === p.id).reduce((s, u) => s + u.def.supply, 0);
        if (supply !== p.supplyUsed) fail(`seed ${seed}: Versorgung inkonsistent ${supply} != ${p.supplyUsed}`);
      }
      seen.maxUnits = Math.max(seen.maxUnits, game.entities.filter((e) => e.kind === 'unit').length);
    }
  }
  const ms = Date.now() - t0;
  const summary = game.players.map((p) => {
    const b = game.entities.filter((e) => e.kind === 'building' && e.owner === p.id).length;
    const u = game.entities.filter((e) => e.kind === 'unit' && e.owner === p.id).length;
    return `${p.faction}: ${b} Gebäude, ${u} Einheiten, Stufe ${p.tech}, verloren ${p.lost}, Abschüsse ${p.killed}`;
  });
  console.log(`seed ${seed}: ${(game.t / 60).toFixed(1)} min in ${ms} ms, Sieger: ${game.winner == null ? '—' : game.players[game.winner] ? game.players[game.winner].faction : 'keiner'}`);
  summary.forEach((s) => console.log('  ' + s));
  console.log('  Gebäude in Betrieb gesehen: ' + [...seen.buildings].sort().join(', '));
  console.log('  Einheitentypen gesehen: ' + [...seen.units].sort().join(', '));
  for (const need of ['generator', 'bergwerk', 'depot', 'aufbereitung', 'huette', 'werkstatt']) {
    if (!seen.buildings.has(need)) fail(`seed ${seed}: ${need} wurde nie fertig`);
  }
  if (seen.tech < 2 && game.t > 12 * 60) fail(`seed ${seed}: nach 12 Minuten keine Forschung abgeschlossen`);
  if (!seen.combat) fail(`seed ${seed}: kein Gefecht`);
}
if (failed) process.exit(1);
console.log('Prototyp-Simulation OK.');
