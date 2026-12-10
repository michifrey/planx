# Änderungen

## 0.7 — Einheiten nach den Konzeptbildern

Die Einheiten in der Recoil-Version und im Browser-Prototyp folgen jetzt den Konzeptbildern in `artwork/`. Die Terraner tragen dunkles Geschützmetall mit gelben Kennzeichen und blauen Lichtleisten. Die Konvent-Marines haben menschliche Proportionen, der Scout-Walker rückwärts geknickte Beine, der Belagerungswalker vier schwere Beine und ein Zwillingsgeschütz, der Kettenpanzer Schürzen und Laufrollen. Die Heliopathen sind Tentakelwesen in geschwärzten Bronze-Exoskeletten: Tintenfischkopf mit Stachelkamm, Tentakelarme mit Klauen, Klauenfüsse, Glut im Brustpanzer. Der Modellbaukasten (`recoil/tools/lib/s3o.js`) kann dafür in gedrehten Rahmen bauen und gebogene Schläuche erzeugen. Der Texturatlas hat neue Farben, Kennzeichen, Lichtpunkte, Saugnäpfe und Goldkanten. Im Prototyp ist die Teamfarbe nur noch ein schmaler Kennstreifen. Bildschirmfotos (`planx_shots`) können der Armee folgen.

## 0.6 — Recoil: eigene Oberfläche und bessere Modelle

Der Recoil-Versuch hat jetzt eine eigene LuaUI-Oberfläche (`recoil/games/PlanX.sdd/LuaUI/planx/`). Sie ersetzt Ressourcenleiste, Befehlsleiste, Tooltip, Konsole und Auswahlinfo der Engine. Dazu gehören eine Leiste mit Legierung, Energie, Einheitenzahl und Zeit, ein Auswahlfeld für Einzelne und Gruppen, Befehle und Baumenü mit Vorschaubildern und Warteschlange, die Minimap im Rahmen, Meldungen, Zustandsbalken in der Welt, Hinweisfenster und ein Spielende-Banner. Das Farbthema richtet sich nach dem Volk. Die 17 Modelle sind neu gebaut: gefaste Kanten, glatte Rundungen, mehr Teile und ein Texturatlas mit 16 Materialien, zum Beispiel Paneele mit Nieten und Schmutz, Glas, Ketten, Gewebe mit Adern und Chitin. Die Gebäude passen jetzt in ihre Grundfläche. Ein Software-Renderer erzeugt daraus die Bauvorschaubilder. Neue Spieloptionen: `planx_autopilot` lässt die KI das eigene Team steuern, `planx_shots` macht Bildschirmfotos mit gewählten Einheiten. Der Headless-Test prüft zusätzlich, dass die Oberfläche fehlerfrei lädt.

## 0.5 — Versuch auf der Recoil-Engine

Neuer Ordner `recoil/` mit einem kleinen eigenen Spiel für die Recoil-Engine. Recoil ist die Engine von Beyond All Reason. Inhalte von BAR werden keine übernommen. Terraner und Heliopathen haben je fünf Einheiten und vier Gebäude. Ihre Werte stammen aus den Prototypdaten. Die prozeduralen S3O-Platzhaltermodelle haben Teamfarben und bewegliche Teile, und ein gemeinsames Lua-Animationsskript steuert sie. Die Karte „PlanX-Landezone“ (SMF/SMT) wird aus dem Gelände des Prototyps erzeugt: drei Höhenstufen, steile Klippen, befahrbare Rampen, Erz als Metallkarte. Eine Lua-KI sucht Erzfelder, baut eine Wirtschaft auf und greift in Wellen an. `node recoil/tools/build.js --map` erzeugt alles ohne zusätzliche Abhängigkeiten. `tests/recoil_headless_test.js` lässt KI gegen KI mit `spring-headless` laufen. Dazu braucht der Test eine lokal gebaute Engine; ohne sie wird er übersprungen.

## 0.4 — 3D mit Babylon.js, Geländehöhen und Rampen

Der Prototyp rendert jetzt in 3D mit Babylon.js (`prototyp/src/render3d.js`, mit esbuild zu `prototyp/js/render3d.js` gebündelt, öffnet weiterhin ohne Server). Isometrische Orthokamera, Echtzeitschatten, Bloom, Tonemapping, prozedurale 3D-Modelle je Fraktion als Thin Instances, Höhengelände mit Klippen und Rampen, Nebel als Lichtkarte. Die Simulation kennt drei Höhenstufen: Klippen sind nur über Rampen passierbar, Sicht reicht nicht auf höhere Stufen, erhöhte Bodeneinheiten schiessen weiter, Mündungsfeuer deckt kurz auf. Die 2D-Darstellung bleibt als Rückfall (`?renderer=2d`). Der Test prüft zusätzlich Rampenverbindung und Klippensprünge.

## 0.3 — Isometrische Ansicht

Der Prototyp hat jetzt eine isometrische 2.5D-Darstellung (`prototyp/js/render-iso.js`) statt der Draufsicht. Gebäude, Einheiten, Felsen und Kristalle werden als beleuchtete Körper tiefensortiert gezeichnet, mit eigenen Formen je Fraktion, Animationen, Effekten, weichem Nebel und Schneefall. Auswahl, Rahmenauswahl und Zoom arbeiten im Bildschirmraum. Spielregeln, KI und Simulation sind unverändert.

## 0.2 — Prototyp Landung auf Boreas

Erster spielbarer RTS-Prototyp unter `prototyp/`. Er läuft im Browser ohne Server. Terraner kämpfen gegen eine Heliopathen-KI auf Boreas. Enthalten sind die Gebäudekette aus `data/buildings.json` mit Bauzuständen, Energiefluss und konkreten Blockadegründen sowie die Wirtschaft aus Erzen, Legierungen, Bauteilen und Kristallen mit erschöpfbaren Adern. Dazu kommen 15 Einheitentypen aus `data/units.json`, zwei Forschungsstufen, Nebel des Krieges, Flussfeld-Wegfindung und drei KI-Stufen. Neu sind auch `scripts/build_prototype_data.py` und der Headless-Test `tests/prototype_sim_test.js`. Kampfwerte und Raten sind Prototypannahmen in `prototyp/js/rules.js`.

## 0.1 — 2026-12-08

Erste PLANX-Welt- und Designbibel: sechs Hauptvölker, Raider und Gunevay, 101 Einheitentypen, 32 Gegenwartshelden, 18 Systeme mit 54 Welten, 21 Wurmlochverbindungen und 38 Konzeptbilder. Sieben Wolohoblee-Kapitel und ein Vorläuferbeitrag wurden gelesen und als Quellen für einen historischen Prolog eingeordnet. Enthalten sind Wirtschafts- und Basisbauregeln, Sprachentwürfe, exakte Sternenkarte und ein UI-Plan mit klickbarem Wireframe. Noch kein spielbarer RTS-Kern und kein getestetes Balancing.
