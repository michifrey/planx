# PLANX auf der Recoil-Engine (Versuch)

Dieser Ordner prüft, ob sich PLANX auf [Recoil](https://github.com/beyond-all-reason/RecoilEngine) aufbauen lässt. Recoil ist die Engine, auf der Beyond All Reason läuft. Der Versuch ist ein kleines, vollständig eigenes Spiel: Terraner gegen Heliopathen auf einer Karte, die aus dem Gelände des Browser-Prototyps erzeugt wird, mit eigener KI.

Von Beyond All Reason werden **keine** Inhalte übernommen: keine Modelle, Texturen, Skripte oder Einheitenwerte. Genutzt werden nur die Engine und ihre mitgelieferten Basisdateien (`springcontent`, Gadget-Rahmen, `unit_script`).

## Inhalt

| Pfad | Inhalt |
| --- | --- |
| `tools/build.js` | Generator: Einheiten-Definitionen, S3O-Modelle, Texturen und optional die Karte |
| `tools/lib/` | Kleine Encoder ohne Abhängigkeiten: PNG, DXT1, S3O, SMF/SMT-Karte, Lua-Ausgabe; dazu die Platzhaltermodelle |
| `games/PlanX.sdd/` | Das Spiel (Recoil-„Game“ als Ordner). Unter `units/`, `objects3d/` und `unittextures/` liegen erzeugte Dateien |
| `games/PlanX.sdd/LuaRules/Gadgets/` | Startaufstellung, KI, Selbsttest und Screenshot-Kamera |
| `games/PlanX.sdd/scripts/planx_unit.lua` | Ein gemeinsames Animationsskript für alle Einheiten (Laufen, Zielen, Rückstoss, Bauen, Werkstatt-Tor) |
| `maps/PlanX-Landezone.sdd/` | Erzeugte Karte (etwa 26 MB, nicht im Repository) |
| `scripts/*.txt` | Startskripte: `ki-gegen-ki.txt` (zuschauen) und `gegen-ki.txt` (selbst als Terraner spielen) |

## Was enthalten ist

- **Zwei Fraktionen mit 17 Einheiten und Gebäuden.**
  - Terraner: Pioniere, Infanterie, Späher, Angriffspanzer, Belagerung.
  - Heliopathen: Brutwart, Krieger, Sonnenspeer, Exoläufer.
  - Je Fraktion vier Gebäude: Basiskern, Generator, Bergwerk, Werkstatt.
  - Werte kommen aus `data/units.json`, `data/buildings.json` und den Prototypregeln.
- **Umrechnung vom Prototyp.**
  - Ein Prototyp-Feld entspricht 64 Elmos.
  - Metall: Legierungen + Bauteile + Heliokeramik.
  - Energie: Kristalle × 10 + Bauteile × 4.
  - Schaden je Panzerklasse (leicht, Fahrzeug, Mech, Luft, Struktur).
- **Eigene Platzhaltermodelle.**
  - Prozedurale Low-Poly-S3O-Modelle mit Teamfarbe, Leuchtflächen und beweglichen Teilen: Türme, Läufe, Beine, Baudüsen.
  - Insgesamt etwa 7300 Dreiecke.
- **Karte „PlanX-Landezone“.**
  - 112 × 80 Felder (7168 × 5120 Elmos), aus `prototyp/js/sim.js` erzeugt.
  - Drei Höhenstufen. Die Klippen sind über 51° steil und für alle Bewegungsklassen unpassierbar; die Rampen haben höchstens 32°.
  - Erz liegt als Metallkarte vor; dazu Eis-, Kristall- und Felsflächen.
  - Der Generator prüft, dass beide Startpunkte für Panzer verbunden sind.
- **KI „PlanX KI“** (Lua-KI, `LuaRules/Gadgets/planx_ai.lua`).
  - Sucht Erzfelder auf der Metallkarte und baut Bergwerke, Generatoren und Werkstätten. Die Bauplätze hält sie von Werkstatt-Ausgängen fern.
  - Stellt eine gemischte Armee auf, greift in wachsenden Wellen an und verteidigt die Basis.
- **Selbsttest.**
  - Mit der Spieloption `planx_selftest=<Minuten>` protokolliert das Spiel jede Minute eine Zeile `PLANX_TEST STAND …` und beendet sich am Ende von selbst.
  - `planx_speed` beschleunigt den Lauf.

## Engine besorgen

Fertige Engine-Pakete gibt es unter [RecoilEngine Releases](https://github.com/beyond-all-reason/RecoilEngine/releases). Der Versuch wurde mit einer selbst gebauten Engine (Tag `2026.11.08`, Linux) entwickelt:

```bash
git clone --recursive https://github.com/beyond-all-reason/RecoilEngine.git
```

```bash
cd RecoilEngine && cmake -S . -B build -G Ninja -DCMAKE_BUILD_TYPE=Release && cmake --build build --target spring spring-headless
```

Der Build-Ordner enthält danach `spring`, `spring-headless` und `base/` mit den Basisdateien.

## Bauen und starten

Spieldaten und Karte erzeugen (der Generator braucht nur Node.js):

```bash
npm run recoil:build
```

Starten, mit dem Repository-Ordner `recoil/` und dem Engine-Ordner als Datenpfade:

```bash
SPRING_DATADIR="$PWD/recoil:/pfad/zu/RecoilEngine/build" /pfad/zu/RecoilEngine/build/spring --write-dir ~/.planx-recoil recoil/scripts/gegen-ki.txt
```

Für das Spiel mit Grafik braucht der Datenpfad zusätzlich `fonts/`, `LuaUI/`, `luaui.lua`, `cmdcolors.txt` und `ctrlpanel.txt` aus `RecoilEngine/cont/`. Fenstergrösse und Ähnliches stehen in einer `springsettings.cfg`, die mit `--config` übergeben wird.

## Test

```bash
PLANX_RECOIL_ENGINE=/pfad/zu/RecoilEngine/build/spring-headless npm run recoil:test
```

Der Test lässt die KI mit `spring-headless` bis zu 20 Spielminuten lang gegen sich selbst spielen; das dauert höchstens etwa 20 Sekunden. Er prüft:

- dass keine Lua-Fehler auftreten,
- dass Erzfelder gefunden und Bergwerke sowie Werkstätten gebaut werden,
- dass das Spiel mit einem Sieg oder dem Zeitlimit endet.

Ohne `PLANX_RECOIL_ENGINE` wird der Test übersprungen.

Mit dem Startwert `FixedRNGSeed=1` gewannen im letzten Lauf die Terraner in Spielminute 10. Das Balancing ist nicht abgestimmt.

## Grenzen des Versuchs

- Nur Bodeneinheiten. Luft, Forschung, Erzadern, die sich erschöpfen, und die Bauteil-Kette des Prototyps fehlen. Recoil kennt nur Metall und Energie.
- Platzhaltermodelle ohne Normal-Maps, keine Bauvorschaubilder, keine eigenen Effekte (CEGs) und keine eigene Benutzeroberfläche: Es läuft die schlichte Standard-Oberfläche der Engine.
- Die Engine läuft nur auf Desktop-Rechnern (Windows, Linux). Ein Browserspiel ist damit nicht möglich.

## Lizenzen

Die Recoil-Engine steht unter GPL-2.0-or-later. Spiele, die nur als Daten geladen werden, gelten üblicherweise nicht als abgeleitete Werke. Wer die Engine mit dem Spiel verteilt, muss aber die GPL-Pflichten für die Engine erfüllen. Alle Dateien in diesem Ordner sind eigene Arbeit des PLANX-Projekts. Die Gadgets `unit_script` und `game_end` laden lediglich die Basisdateien der Engine.
