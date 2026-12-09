# Änderungen

## 0.4 — 3D mit Babylon.js, Geländehöhen und Rampen

Der Prototyp rendert jetzt in 3D mit Babylon.js (`prototyp/src/render3d.js`, mit esbuild zu `prototyp/js/render3d.js` gebündelt, öffnet weiterhin ohne Server). Isometrische Orthokamera, Echtzeitschatten, Bloom, Tonemapping, prozedurale 3D-Modelle je Fraktion als Thin Instances, Höhengelände mit Klippen und Rampen, Nebel als Lichtkarte. Die Simulation kennt drei Höhenstufen: Klippen sind nur über Rampen passierbar, Sicht reicht nicht auf höhere Stufen, erhöhte Bodeneinheiten schiessen weiter, Mündungsfeuer deckt kurz auf. Die 2D-Darstellung bleibt als Rückfall (`?renderer=2d`). Der Test prüft zusätzlich Rampenverbindung und Klippensprünge.

## 0.3 — Isometrische Ansicht

Der Prototyp hat jetzt eine isometrische 2.5D-Darstellung (`prototyp/js/render-iso.js`) statt der Draufsicht. Gebäude, Einheiten, Felsen und Kristalle werden als beleuchtete Körper tiefensortiert gezeichnet, mit eigenen Formen je Fraktion, Animationen, Effekten, weichem Nebel und Schneefall. Auswahl, Rahmenauswahl und Zoom arbeiten im Bildschirmraum. Spielregeln, KI und Simulation sind unverändert.

## 0.2 — Prototyp Landung auf Boreas

Erster spielbarer RTS-Prototyp unter `prototyp/`. Er läuft im Browser ohne Server. Terraner kämpfen gegen eine Heliopathen-KI auf Boreas. Enthalten sind die Gebäudekette aus `data/buildings.json` mit Bauzuständen, Energiefluss und konkreten Blockadegründen sowie die Wirtschaft aus Erzen, Legierungen, Bauteilen und Kristallen mit erschöpfbaren Adern. Dazu kommen 15 Einheitentypen aus `data/units.json`, zwei Forschungsstufen, Nebel des Krieges, Flussfeld-Wegfindung und drei KI-Stufen. Neu sind auch `scripts/build_prototype_data.py` und der Headless-Test `tests/prototype_sim_test.js`. Kampfwerte und Raten sind Prototypannahmen in `prototyp/js/rules.js`.

## 0.1 — 2026-12-08

Erste PLANX-Welt- und Designbibel: sechs Hauptvölker, Raider und Gunevay, 101 Einheitentypen, 32 Gegenwartshelden, 18 Systeme mit 54 Welten, 21 Wurmlochverbindungen und 38 Konzeptbilder. Sieben Wolohoblee-Kapitel und ein Vorläuferbeitrag wurden gelesen und als Quellen für einen historischen Prolog eingeordnet. Enthalten sind Wirtschafts- und Basisbauregeln, Sprachentwürfe, exakte Sternenkarte und ein UI-Plan mit klickbarem Wireframe. Noch kein spielbarer RTS-Kern und kein getestetes Balancing.
