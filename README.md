# PLANX — Scherben des Meridian

Ein Science-Fiction-Universum für ein Weltraum-Strategiespiel mit sechs Völkern, orbitaler Flottenführung, planetaren Landungen, Echtzeit-Basisbau, Kolonisation, Handel und Wurmlochreisen.

**Status:** Weltbibel und Game-Design-Grundlage v0.1, ein spielbarer RTS-Prototyp im Browser und ein lauffähiger Versuch auf der Recoil-Engine. Alle Welten, historischen Angaben, Sprachen und Spielwerte sind fiktiv. Zahlenwerte sind ein erster Designstand, kein getestetes Balancing.

![Sternenarmada](artwork/terraner/flagship-40km-command-rework.png)

## Jetzt spielen

Es gibt zwei spielbare Fassungen. In beiden führt man den Terranischen Konvent gegen eine Heliopathen-KI: Basis aufbauen, Rohstoffe fördern, Armee bauen, die gegnerische Basis zerstören.

### 1. Browser-Prototyp: sofort spielbar

```bash
git clone https://github.com/michifrey/planx.git
```

Danach `planx/prototyp/index.html` im Browser öffnen (Doppelklick genügt). Kein Server, keine Installation. Im Startfenster Kartennummer und KI-Stufe wählen und „Landung bestätigen“ klicken.

Erste Schritte: Pioniere wählen → `B` (Bauen) → `E` (Energieanlage) und platzieren, dann Förderstationen an Erz und Kristall. Linksklick wählt aus, Rechtsklick bewegt und greift an, `A` + Klick ist Angriffsbewegung, `F1` zeigt alle Tasten. Alle Tasten und Regeln stehen im [Prototyp-README](prototyp/README.md).

| Basis nach sieben Minuten | Angriff auf die Heliopathen |
| --- | --- |
| ![Terranische Basis im Browser-Prototyp](prototyp/docs/prototyp-basis.jpg) | ![Konvent-Marines greifen die Heliopathen-Basis an](prototyp/docs/prototyp-angriff.jpg) |

![Einheiten beider Völker im Browser-Prototyp: oben Terraner, unten Heliopathen](prototyp/docs/prototyp-einheiten.jpg)

### 2. Recoil-Version: echte RTS-Engine (Desktop)

Dieselbe Spielidee auf der [Recoil-Engine](https://github.com/beyond-all-reason/RecoilEngine), mit eigener Oberfläche, 3D-Modellen und KI. Sie braucht etwas Einrichtung:

1. Recoil-Engine besorgen ([Releases](https://github.com/beyond-all-reason/RecoilEngine/releases) oder selbst bauen).
2. Spieldaten und Karte erzeugen (braucht Node.js): `npm run recoil:build`
3. Starten:

```bash
SPRING_DATADIR="$PWD/recoil:/pfad/zu/RecoilEngine/build" /pfad/zu/RecoilEngine/build/spring --write-dir ~/.planx-recoil recoil/scripts/gegen-ki.txt
```

Statt `gegen-ki.txt` zeigt `ki-gegen-ki.txt` zwei KIs gegeneinander, `ui-demo.txt` spielt mit Autopilot. Einzelheiten zu Engine, Datenpfaden und Einstellungen stehen im [Recoil-README](recoil/README.md).

| Terraner | Heliopathen |
| --- | --- |
| ![Recoil-Version: Oberfläche der Terraner](recoil/docs/oberflaeche-terraner.jpg) | ![Recoil-Version: Oberfläche der Heliopathen](recoil/docs/oberflaeche-heliopathen.jpg) |

![Die 17 Einheiten- und Gebäudemodelle der Recoil-Version](recoil/docs/modelle.jpg)

## Einstieg

- [**Spielbarer Prototyp: Landung auf Boreas**](prototyp/README.md) — `prototyp/index.html` im Browser öffnen
- [**Recoil-Version**](recoil/README.md) — dasselbe Spiel auf einer echten RTS-Engine
- [UI-Plan und klickbarer Entwurf](docs/ui/README.md)
- [Zoombare Sternenkarte](sternenkarte.html)
- [Weltbibel und Kanon](docs/lore/weltbibel.md)
- [Geschichte und Zeitleiste](docs/lore/geschichte.md)
- [Diplomatie und Beziehungen](docs/lore/diplomatie.md)
- [Sternenatlas und System-Artworks](docs/atlas/README.md)
- [Ressourcen und Wirtschaft](docs/game-design/ressourcen.md)
- [Basisbau: von der Landung zur Metropole](docs/game-design/basisbau.md)
- [Spielkonzept und Wurmlochreisen](docs/game-design/spielkonzept.md)
- [Sprache, Schrift und Übersetzung](docs/lore/sprachen-und-schriften.md)
- [Artwork-Galerie und Entwurfsstände](artwork/README.md)

## Die sechs Völker

| Volk | Identität | Dossier |
| --- | --- | --- |
| Terranischer Konvent | Industrie, Mechs und modulare Flotten | [Terraner](voelker/terraner/README.md) |
| Heliopathen | Tentakelwesen, Exoskelette und Sternenenergie | [Heliopathen](voelker/heliopathen/README.md) |
| Schattenwesen | Phasenkörper, Tarnung und Raumresonanz | [Schattenwesen](voelker/schattenwesen/README.md) |
| Lightbringer | Photonische Lebensformen und Lichtarchitektur | [Lightbringer](voelker/lightbringer/README.md) |
| Space-Elfen / Aelyr | Symbiose, Wald-Orbs und lebende Schiffe | [Space-Elfen](voelker/space-elfen/README.md) |
| Space-Zwerge / Durnakai | Bergbau, Gilden und schwerste Raumindustrie | [Space-Zwerge](voelker/space-zwerge/README.md) |

Jeder Volksordner enthält Herkunft und Kultur, Einheiten-Datenblätter, Helden, Sprache und Schrift sowie Verweise auf seine Planetensysteme und Artworks. Maschinenlesbare Referenzdaten liegen unter `data/`.

## Leitidee

Jede Fraktion kann kolonisieren, handeln und kämpfen. Ihre Wirtschaft, Architektur und politischen Interessen unterscheiden sich grundlegend. Niemand ist von Natur aus gut oder böse. Die Wiederöffnung des beschädigten Meridian-Netzes bringt sechs Gesellschaften zusammen, die dieselbe Katastrophe unterschiedlich erinnern.

Ein Flaggschiff ist eine Machtbasis, kein automatischer Sieg. Die menschliche Armada von **120 Trägern, 200 Kreuzern und einem 40-km-Flaggschiff** ist ein erzählerischer Grossverband; sie ist keine Startarmee jedes Matches.

## Unabhängige Gruppen

- [Raider-Bruchverbände](voelker/raiders/README.md): verschiedene Spezies, Bergung, graue Märkte und umkämpfte Häfen.
- [Gunevay](voelker/gunevay/README.md): nomadischer Handel in Partnerschaft mit riesigen Space-Walen.

Sie sind zunächst eigenständige Weltakteure, keine bereits implementierten spielbaren Hauptfraktionen.

## Umfang dieser Fassung

- 6 Hauptvölker und 2 unabhängige Gruppen
- 101 Einheitentypen mit Datenblättern; 32 Gegenwartshelden und 3 historische Prologfiguren
- 18 Systeme mit 54 Welten, eigenen System-Artworks und 21 Wurmlochverbindungen
- 38 Original-Konzeptbilder sowie exakte Sternenkarte als SVG und HTML
- Wirtschaft, Basisbau, 13 Bautypen, 6 Wunderprojekte, Diplomatie und Sprache
- UI-Plan und klickbarer Entwurf mit acht Ansichten
- Spielbarer RTS-Prototyp im Browser, in 3D mit Babylon.js: Geländehöhen mit Rampen, Basisbau, Wirtschaft, Forschung und Gefecht gegen eine Heliopathen-KI
- Versuch auf der Recoil-Engine (`recoil/`): Terraner gegen Heliopathen mit eigenen Modellen, eigener Oberfläche, einer aus dem Prototyp erzeugten Karte und Lua-KI

## Prüfen und öffnen

`python3 scripts/validate_world.py` prüft Daten, Beziehungen, Bild-Hashes und lokale Markdown-Verweise. `node tests/prototype_sim_test.js` lässt den Prototyp KI gegen KI laufen und prüft seine Invarianten. `npm run recoil:test` lässt den Recoil-Versuch mit einer lokal gebauten Engine headless KI gegen KI spielen (siehe `recoil/README.md`). `prototyp/index.html`, `sternenkarte.html` und `ui-konzept.html` lassen sich nach einem Clone lokal im Browser öffnen. GitHub zeigt HTML-Dateien in der Repositoryansicht als Quelltext; es ist noch keine Website gehostet.

## Entwicklungsstand

Das ist eine umfassende Welt- und Designgrundlage mit Beispieloberflächen und einem ersten spielbaren Ausschnitt der RTS-Ebene. Die übrigen Spielebenen (Sektor, System, Planet), ein getestetes Balancing, Mehrspielerbetrieb, professionelle Fonts und produktionsfertige 3D-Assets sind noch zu entwickeln. Die Datenstruktur trennt ursprüngliche Erzählung, neue Adaption und Prototypwerte.
