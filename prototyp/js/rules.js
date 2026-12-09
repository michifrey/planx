// PLANX RTS-Prototyp — Prototypregeln.
// Kanonische Werte (Namen, Struktur, Kosten, Versorgung, Bauzeit, Voraussetzungen,
// Energiefluss) kommen aus PX.DATA (data/*.json). Alles in dieser Datei ist eine
// spielbare Ergänzung für den Prototyp und ausdrücklich nicht balanciert.
var PX = window.PX = window.PX || {};

PX.RULES = (function () {
  var R = {};

  R.MAP_W = 112;
  R.MAP_H = 80;
  R.TILE = 24;

  // Bau- und Produktionszeiten aus den Daten werden für eine kurze Partie gestaucht.
  R.PRODUCTION_TIME_SCALE = 0.35;
  R.BUILD_SECONDS_PER_COST = 0.07; // Sekunden Bauzeit pro Kostenpunkt bei einem Bautrupp

  // Lagerstätten
  R.TERRAIN = { GROUND: 0, ROCK: 1, ORE: 2, CRYSTAL: 3, ICE: 4 };
  R.DEPOSIT = { ore: 1400, crystal: 900, ice: 99999 };
  // Geländehöhen: Schwellen für das Höhenrauschen, Radius der Startplateaus, zusätzliche Rampen.
  // Höhenvorteil: +rangeBonus Reichweite gegen tiefer stehende Ziele; Sicht reicht nicht auf höhere Stufen.
  R.HEIGHT = { mid: 0.5, high: 0.62, plateau: 12, extraRamps: 6, rangeBonus: 1, revealOnFire: 2 };

  // Ressourcen, die im Prototyp geführt werden (IDs aus data/resources.json)
  R.STOCK = ['erze', 'legierungen', 'bauteile', 'resonanzkristalle', 'heliokeramik'];

  // Gebäude: Grösse und Prototypfunktionen. Kosten, Energie und Voraussetzungen aus den Daten.
  R.BUILDINGS = {
    basiskern:   { size: 3, hp: 2600, supply: 15, storage: 1500, sight: 9, trains: ['pioniere'] },
    generator:   { size: 2, hp: 900,  sight: 5 },
    aufbereitung:{ size: 2, hp: 800,  supply: 15, sight: 5, needs: 'ice', needsRadius: 5 },
    bergwerk:    { size: 2, hp: 900,  sight: 5, needs: 'deposit', needsRadius: 2, extractRate: 8 },
    depot:       { size: 2, hp: 1000, supply: 5, storage: 2000, sight: 5 },
    huette:      { size: 3, hp: 1400, sight: 5, smeltRate: 4 },
    werkstatt:   { size: 3, hp: 1800, sight: 6, trains: 'army', partsRate: 1.0 },
    labor:       { size: 2, hp: 1000, sight: 6, research: true }
  };
  // In diesem Prototyp baubar (Stufe 1–2 der Kette); Raumhafen und Orbit folgen später.
  // Kristalle werden langsamer gewonnen als Erze; die Werkstatt fertigt Bauteile nur bis zu einem Puffer.
  R.CRYSTAL_RATE = 0.3;
  R.PARTS_BUFFER = 250;

  R.BUILD_MENU = ['generator', 'bergwerk', 'depot', 'aufbereitung', 'huette', 'werkstatt', 'labor'];
  R.BUILD_HOTKEYS = { generator: 'E', bergwerk: 'F', depot: 'D', aufbereitung: 'W', huette: 'H', werkstatt: 'B', labor: 'L' };

  // Forschung im Labor (Technologiestufen aus den Einheitenvoraussetzungen tech-1 … tech-5)
  R.TECH = {
    2: { name: 'Technologiestufe 2', cost: { legierungen: 300, bauteile: 150, resonanzkristalle: 100 }, seconds: 55 },
    3: { name: 'Technologiestufe 3', cost: { legierungen: 600, bauteile: 300, resonanzkristalle: 250 }, seconds: 80 }
  };

  // Nachschub aus dem Orbit: die Landeflotte liefert in Abständen Präzisionsbauteile.
  R.ORBITAL_DROP = { every: 45, gives: { bauteile: 70, legierungen: 40 } };

  // Rüstungsklassen je Kategorie
  R.ARMOR = { Infanterie: 'leicht', 'Unterstützung': 'leicht', Fahrzeug: 'fahrzeug', Transport: 'fahrzeug', Mech: 'mech', Luft: 'luft' };

  // Kampfprofile. speed in Feldern/s, range/sight in Feldern, dps Schaden pro Sekunde.
  // hits: 'boden' | 'luft' | 'beide'. bonus: Multiplikator je Rüstungsklasse.
  R.COMBAT = {
    'terraner-pioniere':        { speed: 1.9, sight: 6, range: 0, dps: 0, build: 1 },
    'terraner-infanterie':      { speed: 1.7, sight: 7, range: 4.5, dps: 14, cooldown: 0.8, hits: 'beide', bonus: { leicht: 1.25 } },
    'terraner-scout':           { speed: 2.4, sight: 10, range: 6, dps: 38, cooldown: 1.0, hits: 'boden', bonus: { leicht: 1.3 } },
    'terraner-angriffspanzer':  { speed: 1.6, sight: 7, range: 6.5, dps: 62, cooldown: 1.6, hits: 'boden', bonus: { fahrzeug: 1.4, mech: 1.4, struktur: 1.2, leicht: 0.6 } },
    'terraner-kommandofahrzeug':{ speed: 2.1, sight: 12, range: 4, dps: 10, cooldown: 1.0, hits: 'boden', aura: { radius: 6, damage: 1.15 } },
    'terraner-flugabwehr':      { speed: 1.9, sight: 9, range: 8, dps: 70, cooldown: 0.6, hits: 'beide', bonus: { luft: 2.2, leicht: 0.4, fahrzeug: 0.4, mech: 0.4, struktur: 0.3 } },
    'terraner-assault':         { speed: 1.9, sight: 8, range: 6, dps: 78, cooldown: 1.2, hits: 'beide', bonus: { luft: 0.7 } },
    'terraner-angriffsdrohne':  { speed: 3.6, sight: 9, range: 5, dps: 44, cooldown: 0.7, hits: 'boden', air: true },
    'terraner-siege':           { speed: 1.2, sight: 9, range: 11, dps: 95, cooldown: 3.0, hits: 'boden', splash: 1.6, minRange: 3, bonus: { struktur: 1.5 } },
    'terraner-bomberdrohne':    { speed: 3.0, sight: 8, range: 2, dps: 120, cooldown: 2.4, hits: 'boden', air: true, splash: 1.8, bonus: { struktur: 1.6 } },

    'heliopathen-brutwart':     { speed: 1.9, sight: 6, range: 0, dps: 0, build: 1 },
    'heliopathen-krieger':      { speed: 1.8, sight: 7, range: 1.6, dps: 17, cooldown: 0.9, hits: 'boden', bonus: { leicht: 1.15 }, armorMul: 0.85 },
    'heliopathen-sonnenspeer':  { speed: 1.6, sight: 8, range: 7, dps: 26, cooldown: 1.6, hits: 'beide', bonus: { fahrzeug: 1.5, mech: 1.5 } },
    'heliopathen-sondenqualle': { speed: 3.0, sight: 12, range: 3.5, dps: 14, cooldown: 1.0, hits: 'beide', air: true },
    'heliopathen-exolaufer':    { speed: 1.7, sight: 8, range: 5, dps: 92, cooldown: 1.3, hits: 'boden', bonus: { struktur: 1.3 } }
  };

  // Welche Einheiten die Werkstatt jeder Fraktion im Prototyp ausbilden kann.
  R.ARMY = {
    terraner: ['terraner-infanterie', 'terraner-scout', 'terraner-angriffspanzer', 'terraner-kommandofahrzeug',
               'terraner-flugabwehr', 'terraner-assault', 'terraner-angriffsdrohne', 'terraner-siege', 'terraner-bomberdrohne', 'terraner-pioniere'],
    heliopathen: ['heliopathen-krieger', 'heliopathen-sonnenspeer', 'heliopathen-sondenqualle', 'heliopathen-exolaufer', 'heliopathen-brutwart']
  };
  R.BUILDER = { terraner: 'terraner-pioniere', heliopathen: 'heliopathen-brutwart' };
  R.UNIT_HOTKEYS = 'QWERTZUIOL';

  // Startausstattung nach der Landung
  R.START = {
    stock: { erze: 0, legierungen: 900, bauteile: 260, resonanzkristalle: 150, heliokeramik: 0 },
    builders: 4,
    escort: { terraner: 'terraner-infanterie', heliopathen: 'heliopathen-krieger' },
    escortCount: 4
  };

  // Fraktionsbezeichnungen für dieselben Funktionen
  R.FLAVOR = {
    terraner: {
      buildings: { basiskern: 'Basiskern', generator: 'Fusionsmodul', aufbereitung: 'Habitatmodul', bergwerk: 'Förderstation', depot: 'Umschlagdepot', huette: 'Hütte', werkstatt: 'Basiswerkstatt', labor: 'Labor und Sprachinstitut' },
      drop: 'Orbitaler Nachschub gelandet'
    },
    heliopathen: {
      buildings: { basiskern: 'Druckkern', generator: 'Koronasammler', aufbereitung: 'Pflegebecken', bergwerk: 'Schöpfstelle', depot: 'Brutlager', huette: 'Glutofen', werkstatt: 'Exoschmiede', labor: 'Spektralhalle' },
      drop: 'Konvoi aus dem Orbit'
    }
  };

  R.DIFFICULTY = {
    leicht: { label: 'Leicht', aiIncome: 0.75, firstWave: 480, waveEvery: 150, waveStart: 6, waveGrow: 3 },
    normal: { label: 'Normal', aiIncome: 1.0, firstWave: 390, waveEvery: 120, waveStart: 8, waveGrow: 4 },
    schwer: { label: 'Schwer', aiIncome: 1.35, firstWave: 300, waveEvery: 100, waveStart: 10, waveGrow: 5 }
  };

  return R;
})();
