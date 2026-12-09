#!/usr/bin/env node
// Headless-Test für den Recoil-Versuch: startet KI gegen KI mit spring-headless
// und prüft das Protokoll (keine Lua-Fehler, Wirtschaft läuft, Spiel endet).
//
// Benötigt eine gebaute Recoil-Engine und die Karte (node recoil/tools/build.js --map).
//   PLANX_RECOIL_ENGINE=/pfad/zu/spring-headless node tests/recoil_headless_test.js
// Optional: PLANX_RECOIL_DATA (Ordner mit base/, Standard: Ordner der Engine),
//           PLANX_RECOIL_MINUTES (Spielminuten, Standard 20).
// Ohne PLANX_RECOIL_ENGINE wird der Test übersprungen.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const engine = process.env.PLANX_RECOIL_ENGINE;
if (!engine) {
  console.log('SKIP: PLANX_RECOIL_ENGINE nicht gesetzt (Pfad zu spring-headless).');
  process.exit(0);
}
const root = path.resolve(__dirname, '..');
const recoilDir = path.join(root, 'recoil');
const mapDir = path.join(recoilDir, 'maps', 'PlanX-Landezone.sdd');
if (!fs.existsSync(path.join(mapDir, 'maps'))) {
  console.error('FEHLER: Karte fehlt. Zuerst: node recoil/tools/build.js --map');
  process.exit(1);
}
const dataDir = process.env.PLANX_RECOIL_DATA || path.dirname(path.resolve(engine));
const minutes = Number(process.env.PLANX_RECOIL_MINUTES || 20);

const writeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'planx-recoil-'));
const template = fs.readFileSync(path.join(recoilDir, 'scripts', 'ki-gegen-ki.txt'), 'utf8');
const script = template
  .replace(/planx_selftest=[^;]*;/, `planx_selftest=${minutes};`)
  .replace(/planx_speed=[^;]*;/, 'planx_speed=60;');
if (!/planx_selftest=/.test(script)) throw new Error('Startskript ohne planx_selftest');
const scriptPath = path.join(writeDir, 'script.txt');
fs.writeFileSync(scriptPath, script);

console.log(`Starte ${engine} (${minutes} Spielminuten) …`);
const res = spawnSync(engine, ['--write-dir', writeDir, scriptPath], {
  env: { ...process.env, SPRING_DATADIR: `${recoilDir}${path.delimiter}${dataDir}` },
  encoding: 'utf8',
  timeout: 15 * 60 * 1000,
  maxBuffer: 64 * 1024 * 1024,
});
const logPath = path.join(writeDir, 'infolog.txt');
const log = fs.existsSync(logPath) ? fs.readFileSync(logPath, 'utf8') : (res.stdout || '');

let failed = 0;
function check(ok, msg) {
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${msg}`);
  if (!ok) failed++;
}

check(!res.error, `Engine lief durch${res.error ? ' (' + res.error.message + ')' : ''}`);
const luaErrors = log.split('\n').filter((l) => /Lua(Rules|AI|UI)?.*(error|Error)|\[string ".*"\]:\d+:/.test(l)
  && !/groundFX/.test(l));
check(luaErrors.length === 0, `keine Lua-Fehler${luaErrors.length ? ':\n    ' + luaErrors.slice(0, 5).join('\n    ') : ''}`);
check(/\[PlanX KI\] \d+ Erzfelder gefunden/.test(log), 'KI findet Erzfelder');
check(/\[PlanX UI\] Oberfläche geladen \(\d+ Bausteine/.test(log), 'eigene Oberfläche (LuaUI) geladen');
const uiErrors = log.split('\n').filter((l) => l.includes('[PlanX UI] Fehler') || l.includes('[PlanX UI] Widget nicht geladen'));
check(uiErrors.length === 0, `keine Fehler in Oberflächen-Bausteinen${uiErrors.length ? ':\n    ' + uiErrors.slice(0, 5).join('\n    ') : ''}`);

const stand = log.split('\n').filter((l) => l.includes('PLANX_TEST STAND'));
check(stand.length > 0, `Zwischenstände protokolliert (${stand.length})`);
const num = (line, key) => Number((line.match(new RegExp(key + '=(\\d+)')) || [])[1] || 0);
const maxOf = (key) => Math.max(0, ...stand.map((l) => num(l, key)));
check(maxOf('bergwerke') >= 2, `Bergwerke gebaut (max ${maxOf('bergwerke')} pro Team)`);
check(maxOf('werkstaetten') >= 1, `Werkstatt gebaut (max ${maxOf('werkstaetten')} pro Team)`);
check(/PLANX_TEST (SIEG|ZEITLIMIT)/.test(log), 'Spiel endet mit Sieg oder Zeitlimit');
const end = log.match(/PLANX_TEST (SIEG|ZEITLIMIT)[^\n]*/);
if (end) console.log('     ' + end[0]);

if (failed) {
  console.log(`\n${failed} Prüfung(en) fehlgeschlagen. Protokoll: ${logPath}`);
  process.exit(1);
}
fs.rmSync(writeDir, { recursive: true, force: true });
console.log('\nRecoil-Headless-Test bestanden.');
