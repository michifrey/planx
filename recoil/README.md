# PLANX auf der Recoil-Engine (Versuch)

Dieser Ordner prüft, ob sich PLANX auf [Recoil](https://github.com/beyond-all-reason/RecoilEngine) aufbauen lässt. Recoil ist die Engine, auf der Beyond All Reason läuft. Der Versuch ist ein kleines, vollständig eigenes Spiel: Terraner gegen Heliopathen auf einer Karte, die aus dem Gelände des Browser-Prototyps erzeugt wird, mit eigener KI.

Von Beyond All Reason werden **keine** Inhalte übernommen: keine Modelle, Texturen, Skripte oder Einheitenwerte. Genutzt werden nur die Engine und ihre mitgelieferten Basisdateien (`springcontent`, Gadget-Rahmen, `unit_script`).

![Eigene Oberfläche, Terraner: Pioniere ausgewählt, Basiskern mit Hinweisfenster](docs/oberflaeche-terraner.jpg)

![Eigene Oberfläche, Heliopathen: Exoschmiede produziert einen Exoläufer](docs/oberflaeche-heliopathen.jpg)

![Alle 17 Modelle als Bauvorschaubilder des Software-Renderers](docs/modelle.jpg)

## Inhalt

| Pfad | Inhalt |
| --- | --- |
| `tools/build.js` | Generator: Einheiten-Definitionen, S3O-Modelle, Texturen und optional die Karte |
| `tools/lib/` | Kleine Bausteine ohne Abhängigkeiten: PNG, DXT1, S3O-Modellbaukasten, Texturatlas, Software-Renderer für Vorschaubilder, SMF/SMT-Karte, Lua-Ausgabe; dazu die Modelle (`models.js`) |
| `games/PlanX.sdd/` | Das Spiel (Recoil-„Game“ als Ordner). Unter `units/`, `objects3d/`, `unittextures/` und `unitpics/` liegen erzeugte Dateien |
| `games/PlanX.sdd/luaui.lua`, `LuaUI/planx/` | Eigene Oberfläche: kleiner Widget-Rahmen (`core.lua`) und acht Bausteine in `widgets/` |
| `games/PlanX.sdd/LuaRules/Gadgets/` | Startaufstellung, KI, Selbsttest und Screenshot-Kamera |
| `games/PlanX.sdd/scripts/planx_unit.lua` | Ein gemeinsames Animationsskript für alle Einheiten (Laufen, Zielen, Rückstoss, Bauen, Werkstatt-Tor) |
| `maps/PlanX-Landezone.sdd/` | Erzeugte Karte (etwa 26 MB, nicht im Repository) |
| `scripts/*.txt` | Startskripte: `ki-gegen-ki.txt` (zuschauen), `gegen-ki.txt` (selbst als Terraner spielen) und `ui-demo.txt` (Terraner mit Autopilot, für Bilder der Oberfläche) |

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
- **Eigene Modelle.**
  - Prozedurale S3O-Modelle aus gefasten Quadern, glatten Zylindern, Kugeln, Ringen und gebogenen Schläuchen, mit beweglichen Teilen: Türme, Läufe, Beine, Kranarme, Baudüsen, Radar und Bohrer. Teile lassen sich in gedrehten Rahmen bauen, so entstehen schräge Glieder, Tentakel und Klauen.
  - Aussehen nach den Konzeptbildern in `artwork/`:
    - Terraner in dunklem Geschützmetall mit gelben Kennzeichen und blauen Lichtleisten: Marines mit menschlichen Proportionen, Scout-Walker mit rückwärts geknickten Beinen und Lichtaugen, vierbeiniger Belagerungswalker mit schweren Beinen und Zwillingsgeschütz, Kettenpanzer mit Schürzen und Laufrollen.
    - Heliopathen als Tentakelwesen in geschwärzten Bronze-Exoskeletten mit Goldkanten und Glut: Tintenfischkopf mit Stachelkamm und Gesichtstentakeln, Tentakelarme mit Panzerbändern und Klauen, Klauenfüsse. Der Khorr-Exoläufer läuft auf vier Panzerbeinen und trägt eine Sonnenkanone.
  - Je Volk ein Texturatlas mit 16 Materialien à 128 px: Paneele mit Fugen, Nieten, Kennzeichen und Lichtpunkten, Kantenabrieb und Schmutz, gebürstetes Metall, Lüftungsgitter, Glas mit Reflexen, Beton, Warnstreifen, Ketten, Tentakelgewebe mit Saugnäpfen, Panzerschuppen mit Goldkanten, Kristall. Teamfarbe, Glanz und Selbstleuchten stecken in den Alphakanälen und der zweiten Textur.
  - Texturen werden mit gleicher Texeldichte aufgebracht; Gebäude passen genau in ihre Grundfläche, die Durchfahrt der Werkstätten bleibt frei.
  - Etwa 42 000 Dreiecke für alle 17 Modelle.
  - Ein kleiner Software-Renderer (`tools/lib/render.js`) erzeugt daraus die Bauvorschaubilder (`unitpics/`). Mit `--sheet datei.png` schreibt der Generator zusätzlich einen Kontaktbogen aller Modelle.
- **Eigene Oberfläche** (LuaUI, `games/PlanX.sdd/LuaUI/planx/`). Sie ersetzt Ressourcenleiste, Befehlsleiste, Tooltip, Konsole und Auswahlinfo der Engine. Das Farbthema richtet sich nach dem Volk (Terraner Stahlblau, Heliopathen Bernstein).
  - Obere Leiste: Legierung und Energie mit Lagerbalken, Ertrag und Verbrauch; Einheitenzahl, Spielzeit, Tempo.
  - Auswahlfeld: bei einer Einheit Bild, Name, Rolle, Zustand, Bau- und Produktionsfortschritt, Waffenwerte und Wirtschaft; bei Gruppen Typen mit Anzahl und Zustand (Klick wählt einen Typ, Umschalt+Klick wählt ihn ab).
  - Befehle und Bauen: deutsche Befehlsknöpfe mit Tasten, Zustände (Feuer, Verhalten, Schleife), Baumenü mit Vorschaubildern, Kosten und Warteschlange.
  - Minimap im Rahmen, Meldungen (fertig, verloren, Angriff auf die Basis, untätige Bautrupps), Zustandsbalken in der Welt, Hinweisfenster und Spielende-Banner.
  - Fehler in einem Baustein schalten nur diesen ab und landen im Protokoll als `[PlanX UI] Fehler …`.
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
  - `planx_autopilot=0` lässt die KI zusätzlich Team 0 steuern (Recoil startet nicht, wenn ein Spieler und eine KI im selben Team stehen).
  - `planx_shots="Minute:x:z:Abstand:Neigung[:Auswahl]|…"` macht Bildschirmfotos; die Auswahl (`hq`, `bau`, `werk`, `armee`) zeigt die Oberfläche mit gewählten Einheiten. Mit `x` = `z` = 0 folgt die Kamera der dichtesten Gruppe der Auswahl.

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

Die Oberfläche mit Autopilot vorführen (das Spielerteam baut selbst, Bildschirmfotos landen im Schreibordner):

```bash
SPRING_DATADIR="$PWD/recoil:/pfad/zu/RecoilEngine/build" /pfad/zu/RecoilEngine/build/spring --write-dir ~/.planx-recoil recoil/scripts/ui-demo.txt
```

## Test

```bash
PLANX_RECOIL_ENGINE=/pfad/zu/RecoilEngine/build/spring-headless npm run recoil:test
```

Der Test lässt die KI mit `spring-headless` bis zu 20 Spielminuten lang gegen sich selbst spielen; das dauert höchstens etwa 20 Sekunden. Er prüft:

- dass keine Lua-Fehler auftreten,
- dass die eigene Oberfläche lädt und keiner ihrer Bausteine einen Fehler meldet,
- dass Erzfelder gefunden und Bergwerke sowie Werkstätten gebaut werden,
- dass das Spiel mit einem Sieg oder dem Zeitlimit endet.

Ohne `PLANX_RECOIL_ENGINE` wird der Test übersprungen.

Mit dem Startwert `FixedRNGSeed=1` gewannen im letzten Lauf die Terraner in Spielminute 10. Das Balancing ist nicht abgestimmt.

## Grenzen des Versuchs

- Nur Bodeneinheiten. Luft, Forschung, Erzadern, die sich erschöpfen, und die Bauteil-Kette des Prototyps fehlen. Recoil kennt nur Metall und Energie.
- Modelle ohne Normal-Maps und eigene Shader, keine eigenen Effekte (CEGs) und Klänge. Die Oberfläche hat noch keine Einstellungen, kein Hauptmenü und keine Kontrollgruppen-Leiste.
- Die Engine läuft nur auf Desktop-Rechnern (Windows, Linux). Ein Browserspiel ist damit nicht möglich.

## Lizenzen

Die Recoil-Engine steht unter GPL-2.0-or-later. Spiele, die nur als Daten geladen werden, gelten üblicherweise nicht als abgeleitete Werke. Wer die Engine mit dem Spiel verteilt, muss aber die GPL-Pflichten für die Engine erfüllen. Alle Dateien in diesem Ordner sind eigene Arbeit des PLANX-Projekts. Die Gadgets `unit_script` und `game_end` laden lediglich die Basisdateien der Engine.
