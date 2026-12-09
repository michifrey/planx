#!/usr/bin/env node
// Erzeugt die generierten Teile des Recoil-Versuchs aus dem Kanon (data/*.json) und den
// Prototypregeln (prototyp/js/rules.js):
//   recoil/games/PlanX.sdd/units/*.lua        Einheiten- und Waffendefinitionen
//   recoil/games/PlanX.sdd/objects3d/*.s3o     Platzhaltermodelle
//   recoil/games/PlanX.sdd/unittextures/*.png  Texturatlanten je Volk
//   recoil/games/PlanX.sdd/unitpics/*.png      Bauvorschaubilder (Software-Renderer)
//   recoil/maps/PlanX-Landezone.sdd/           Karte aus dem Kartengenerator des Prototyps (mit --map)
// Aufruf: node recoil/tools/build.js [--map] [--seed N] [--sheet datei.png]
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { toLua } = require('./lib/lua');
const { BUILDERS, atlas } = require('./lib/models');
const { renderModel, sheet } = require('./lib/render');
const { encodePNG } = require('./lib/png');

const ROOT = path.resolve(__dirname, '../..');
const GAME = path.join(ROOT, 'recoil/games/PlanX.sdd');
const args = process.argv.slice(2);
const SEED = args.includes('--seed') ? +args[args.indexOf('--seed') + 1] : 7;
const SHEET = args.includes('--sheet') ? path.resolve(args[args.indexOf('--sheet') + 1]) : null;

// Prototyp laden (ohne Browser)
const ctx = { console, Math, Map, Set, Float32Array, Uint8Array, Int32Array };
ctx.window = ctx;
vm.createContext(ctx);
for (const f of ['data.js', 'rules.js', 'sim.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'prototyp/js', f), 'utf8'), ctx, { filename: f });
}
const PX = ctx.PX, R = PX.RULES;
const canonUnits = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/units.json'), 'utf8'));
const canonBuildings = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/buildings.json'), 'utf8'));
const factions = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/factions.json'), 'utf8'));

// ---------- Umrechnung Prototyp -> Recoil ----------
// Ein Feld des Prototyps entspricht 64 Elmos (8 Kartenquadrate). Tempo und Reichweiten werden etwas
// gestaucht, weil Recoil-Einheiten mit Beschleunigung, Drehrate und echter Ballistik ohnehin träger wirken.
const TILE = 64;
const SPEED = TILE * 0.55;    // Feld/s -> Elmo/s
const RANGE = TILE * 0.7;     // Feld -> Elmo
const WORK = 100;             // Arbeitsleistung von Fabriken und Bautrupps (Bauzeit in Sekunden × WORK)

const ROSTER = {
  terraner: {
    builder: 'pioniere',
    army: ['infanterie', 'scout', 'angriffspanzer', 'siege'],
    looks: {
      infanterie: { weapon: 'laser', color: [0.45, 0.8, 1] },
      scout: { weapon: 'laser', color: [0.5, 0.9, 1], burst: 2 },
      angriffspanzer: { weapon: 'cannon', color: [0.6, 0.85, 1] },
      siege: { weapon: 'artillery', color: [0.7, 0.9, 1] }
    }
  },
  heliopathen: {
    builder: 'brutwart',
    army: ['krieger', 'sonnenspeer', 'exolaufer'],
    looks: {
      krieger: { weapon: 'beam', color: [1, 0.6, 0.2], minRange: 90 },
      sonnenspeer: { weapon: 'beam', color: [1, 0.85, 0.3], thick: 2.6 },
      exolaufer: { weapon: 'cannon', color: [1, 0.55, 0.15] }
    }
  }
};
const MOVE = { Infanterie: 'planx_inf', 'Unterstützung': 'planx_inf', Fahrzeug: 'planx_tank', Mech: 'planx_mech' };
const BIG_MECH = new Set(['terraner-siege', 'heliopathen-exolaufer']);
const ARMOR_CLASS = { Infanterie: 'leicht', 'Unterstützung': 'leicht', Fahrzeug: 'fahrzeug', Mech: 'mech', Luft: 'luft' };

function unitName(faction, short) { return faction + '_' + short; }
function luaFile(name, def) {
  return '-- Generiert von recoil/tools/build.js — nicht von Hand ändern.\n' +
    'return lowerkeys(' + toLua({ [name]: def }) + ')\n';
}

function metalOf(cost) { return Math.round((cost.legierungen || 0) + (cost.bauteile || 0) + (cost.heliokeramik || 0)); }
function energyOf(cost) { return Math.round((cost.resonanzkristalle || 0) * 10 + (cost.bauteile || 0) * 4); }

function weaponDef(faction, short, combat, look, armorOf) {
  const dmg = combat.dps * combat.cooldown;
  const damage = { default: Math.round(dmg) };
  for (const cls of ['leicht', 'fahrzeug', 'mech', 'luft', 'struktur']) {
    const b = combat.bonus && combat.bonus[cls] != null ? combat.bonus[cls] : 1;
    if (b !== 1) damage[cls] = Math.round(dmg * b);
  }
  void armorOf;
  const range = Math.round(Math.max(look.minRange || 0, combat.range * RANGE));
  const rgb = look.color;
  const common = {
    name: 'PlanX-Waffe ' + short, range, reloadTime: combat.cooldown, damage, turret: true, tolerance: 6000,
    rgbColor: rgb, impulseFactor: 0.1, craterMult: 0.15, soundHitVolume: 0, soundStartVolume: 0
  };
  switch (look.weapon) {
    case 'laser':
      return Object.assign(common, { weaponType: 'LaserCannon', weaponVelocity: 880, thickness: 1.6, coreThickness: 0.35,
        laserFlareSize: 5, size: 2.2, areaOfEffect: 8, burst: look.burst || 1, burstRate: 0.12, duration: 0.03 });
    case 'beam':
      return Object.assign(common, { weaponType: 'BeamLaser', beamTime: 0.12, thickness: look.thick || 2, coreThickness: 0.4,
        laserFlareSize: 6, largeBeamLaser: false, areaOfEffect: 8 });
    case 'artillery':
      return Object.assign(common, { weaponType: 'Cannon', weaponVelocity: 420, highTrajectory: 1, accuracy: 300,
        areaOfEffect: Math.round((combat.splash || 1) * RANGE * 0.8), size: 3.2, edgeEffectiveness: 0.6, heightBoostFactor: 1.4 });
    default:
      return Object.assign(common, { weaponType: 'Cannon', weaponVelocity: 520, areaOfEffect: 28, size: 2.6, edgeEffectiveness: 0.4, heightBoostFactor: 1.2 });
  }
}

function buildUnits() {
  const out = {};
  for (const faction of Object.keys(ROSTER)) {
    const ro = ROSTER[faction];
    const fname = factions.find((f) => f.id === faction).name;
    const flavor = R.FLAVOR[faction].buildings;
    const n = (s) => unitName(faction, s);
    const shorts = [ro.builder].concat(ro.army);

    // Mobile Einheiten
    for (const short of shorts) {
      const id = faction + '-' + short;
      const c = canonUnits.find((u) => u.id === id);
      const combat = R.COMBAT[id];
      if (!c || !combat) throw new Error('Unbekannte Einheit ' + id);
      const cls = ARMOR_CLASS[c.category] || 'leicht';
      const move = BIG_MECH.has(id) ? 'planx_heavy' : MOVE[c.category] || 'planx_inf';
      const fp = { planx_inf: 2, planx_tank: 3, planx_mech: 3, planx_heavy: 4 }[move];
      const def = {
        name: c.name,
        description: c.role + ' — ' + fname,
        objectName: n(short) + '.s3o',
        script: 'planx_unit.lua',
        buildPic: n(short) + '.png',
        health: c.stats.structure,
        metalCost: metalOf(c.stats.cost),
        energyCost: energyOf(c.stats.cost),
        buildTime: Math.round(c.stats.production_seconds * R.PRODUCTION_TIME_SCALE * WORK),
        speed: Math.round(combat.speed * SPEED),
        maxAcc: 0.12, maxDec: 0.3, turnRate: move === 'planx_heavy' ? 420 : 700, turnInPlace: true,
        movementClass: move, footprintX: fp, footprintZ: fp, upright: move !== 'planx_tank',
        sightDistance: Math.round(combat.sight * RANGE + 60),
        category: 'MOBILE NOTVTOL ' + (move === 'planx_tank' ? 'TANK' : 'WALKER'),
        canMove: true, canPatrol: true, canGuard: true, idleTime: 600, idleAutoHeal: 2,
        explodeAs: 'planx_unit_death', selfDestructAs: 'planx_unit_death',
        customParams: { faction, armor: cls, canon_id: id, tier: c.tier }
      };
      if (combat.build) {
        Object.assign(def, {
          builder: true, workerTime: WORK, buildDistance: 140, canAssist: true, canRepair: true, canReclaim: true,
          showNanoSpray: true, terraformSpeed: 400, canAttack: false,
          buildOptions: [n('generator'), n('bergwerk'), n('werkstatt')]
        });
      } else {
        const look = ro.looks[short];
        def.weapons = [{ def: 'MAIN', onlyTargetCategory: combat.hits === 'luft' ? 'VTOL' : (combat.hits === 'boden' ? 'NOTVTOL' : undefined) }];
        def.weaponDefs = { MAIN: weaponDef(faction, short, combat, look) };
        def.canAttack = true;
      }
      out[n(short)] = def;
    }

    // Gebäude
    const bdef = (key, extra) => {
      const b = canonBuildings.find((x) => x.id === key);
      const proto = R.BUILDINGS[key];
      const fpSize = proto.size * 4;
      const cost = b.cost;
      return Object.assign({
        name: flavor[key] || b.name,
        description: b.role + ' — ' + fname,
        objectName: n(key) + '.s3o',
        script: 'planx_unit.lua',
        buildPic: n(key) + '.png',
        health: proto.hp,
        metalCost: metalOf(cost),
        energyCost: energyOf(cost),
        buildTime: Math.round(R.BUILD_SECONDS_PER_COST * ((cost.legierungen || 0) + (cost.bauteile || 0)) * WORK * 1.4),
        footprintX: fpSize, footprintZ: fpSize, maxSlope: 14, levelGround: true,
        // Ohne yardMap behandelt Recoil das Objekt nicht als Gebäude (z. B. keine Förderung)
        yardMap: ('o'.repeat(fpSize) + ' ').repeat(fpSize).trim(),
        sightDistance: Math.round(proto.sight * RANGE + 80),
        category: 'BUILDING NOTVTOL',
        idleAutoHeal: 0, upright: true,
        explodeAs: 'planx_building_death', selfDestructAs: 'planx_building_death',
        customParams: { faction, armor: 'struktur', canon_id: key }
      }, extra || {});
    };
    // Fabrik-Durchfahrt im Bauraster: mittlere Spalten ab startRow bis zum Südrand ("c" = befahrbar, solange offen)
    const yard = (size, startRow) => {
      const rows = [];
      for (let r = 0; r < size; r++) {
        let s = '';
        for (let col = 0; col < size; col++) s += (r >= startRow && col >= 3 && col < size - 3) ? 'c' : 'o';
        rows.push(s);
      }
      return rows.join(' ');
    };
    out[n('basiskern')] = bdef('basiskern', {
      builder: true, workerTime: WORK, buildOptions: [n(ro.builder)], yardMap: yard(12, 8),
      metalMake: 2, energyMake: 15, metalStorage: R.BUILDINGS.basiskern.storage, energyStorage: 2000,
      activateWhenBuilt: true, canBeAssisted: true, showNanoSpray: true, customParams: { faction, armor: 'struktur', canon_id: 'basiskern', role: 'hq' }
    });
    out[n('generator')] = bdef('generator', { energyMake: 22, energyStorage: 200, activateWhenBuilt: true });
    out[n('bergwerk')] = bdef('bergwerk', { extractsMetal: 0.005, activateWhenBuilt: true, onOffable: true, metalStorage: 100,
      customParams: { faction, armor: 'struktur', canon_id: 'bergwerk', role: 'extractor' } });
    out[n('werkstatt')] = bdef('werkstatt', {
      builder: true, workerTime: WORK, buildOptions: ro.army.map(n).concat([n(ro.builder)]), yardMap: yard(12, 2),
      activateWhenBuilt: true, canBeAssisted: true, showNanoSpray: true,
      customParams: { faction, armor: 'struktur', canon_id: 'werkstatt', role: 'factory' }
    });
  }
  return out;
}

function writeUnits(defs) {
  const dir = path.join(GAME, 'units');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, def] of Object.entries(defs)) fs.writeFileSync(path.join(dir, name + '.lua'), luaFile(name, def));
  return Object.keys(defs).length;
}

// Teamfarben wie in den Startskripten (für Vorschaubilder)
const TEAM_RGB = { terraner: [82, 184, 255], heliopathen: [245, 163, 64] };
const PIC_BG = { terraner: [[14, 22, 32], [40, 64, 88]], heliopathen: [[30, 18, 12], [88, 56, 34]] };

function writeModels() {
  const odir = path.join(GAME, 'objects3d'), tdir = path.join(GAME, 'unittextures'), pdir = path.join(GAME, 'unitpics');
  for (const d of [odir, tdir, pdir]) { fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true }); }
  const tex = {};
  for (const faction of Object.keys(ROSTER)) {
    const a = atlas(faction, faction.length * 97);
    tex[faction] = a;
    fs.writeFileSync(path.join(tdir, 'planx_' + faction + '_1.png'), encodePNG(a.w, a.h, a.t1));
    fs.writeFileSync(path.join(tdir, 'planx_' + faction + '_2.png'), encodePNG(a.w, a.h, a.t2));
  }
  let tris = 0;
  const big = [];
  for (const [name, make] of Object.entries(BUILDERS)) {
    const faction = name.split('_')[0];
    const m = make();
    tris += m.stats().t;
    fs.writeFileSync(path.join(odir, name + '.s3o'), m.toS3O('planx_' + faction + '_1.png', 'planx_' + faction + '_2.png'));
    const opt = { team: TEAM_RGB[faction], bgA: PIC_BG[faction][0], bgB: PIC_BG[faction][1] };
    fs.writeFileSync(path.join(pdir, name + '.png'), encodePNG(128, 128, renderModel(m, tex[faction], Object.assign({ size: 128 }, opt))));
    if (SHEET) big.push(renderModel(m, tex[faction], Object.assign({ size: 256, ss: 3 }, opt)));
  }
  if (SHEET) {
    const sh = sheet(big, 256, 6);
    fs.writeFileSync(SHEET, encodePNG(sh.w, sh.h, sh.data));
    console.log('Kontaktbogen:', SHEET);
  }
  return { models: Object.keys(BUILDERS).length, tris };
}

const defs = buildUnits();
for (const name of Object.keys(defs)) if (!BUILDERS[name]) throw new Error('Kein Modell für ' + name);
console.log('Einheiten:', writeUnits(defs));
const ms = writeModels();
console.log('Modelle:', ms.models, '(' + ms.tris + ' Dreiecke)');
if (args.includes('--map')) {
  const { buildMap } = require('./lib/map');
  buildMap({ PX, seed: SEED, out: path.join(ROOT, 'recoil/maps/PlanX-Landezone.sdd'), tile: TILE });
}
module.exports = { buildUnits };
