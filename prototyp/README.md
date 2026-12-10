# Spielbarer Prototyp 0.3: Landung auf Boreas

[Prototyp öffnen](index.html) · [Basisbau-Regeln](../docs/game-design/basisbau.md) · [Spielkonzept](../docs/game-design/spielkonzept.md)

Ein erster spielbarer Ausschnitt der Ebene **RTS-Gebiet** aus dem [Spielkonzept](../docs/game-design/spielkonzept.md), in 3D mit der Web-Engine [Babylon.js](https://www.babylonjs.com/) und isometrischer Kamera. Er läuft direkt im Browser: `prototyp/index.html` lokal öffnen, ohne Server und ohne Installation. Die Engine liegt fertig gebündelt in `js/render3d.js`; gebaut wird nur, wer den Renderer ändert.

Der Terranische Konvent ist auf der Eiswelt Boreas im Haven-System gelandet. Gegner ist eine Heliopathen-Expedition, die von einer KI gesteuert wird. Man baut aus einem Basiskern eine funktionierende Bergbaukolonie auf und gewinnt, wenn die letzte gegnerische Einrichtung zerstört ist.

## Was spielbar ist

- **3D-Ansicht (Babylon.js):**
  - Orthografische Kamera im isometrischen Blickwinkel, Sonnenlicht mit Echtzeitschatten, Bloom für Leuchtteile, ACES-Tonemapping, Kantenglättung und Vignette.
  - Gebäude und Einheiten sind prozedurale 3D-Modelle aus wenigen Grundkörpern, je Fraktion eigene Formen nach den Konzeptbildern: Terraner in dunklem Geschützmetall mit gelben Kennzeichen und blauen Lichtern (Marines, Walker mit rückwärts geknickten Beinen, vierbeiniger Belagerungswalker, Kettenpanzer mit Schürzen, Drohnen mit Mantelpropellern), Heliopathen als Tentakelwesen in Bronze-Exoskeletten mit Goldkamm und Glut. Die Teamfarbe ist nur ein schmaler Kennstreifen.
  - Gezeichnet wird mit Thin Instances: ein Draw-Call je Grundkörper und Material, unabhängig von der Zahl der Einheiten.
  - Gelände als Höhenmodell mit Klippenwänden, abgeschrägten Klippenecken, Rampen, Felsnadeln und Schneeverwehungen; Nebel des Krieges liegt als weiche Lichtkarte darüber.
  - Animationen: Bohrtürme, Rauch, Werkstatttore, Radarschüsseln, laufende Mechs und Exoläufer, schwebende Drohnen und Quallen, Mündungsfeuer, Granaten im Bogen und Explosionen.
  - Lebensbalken, Warnzeichen, Auswahlrahmen und Schneefall liegen auf einer 2D-Ebene darüber.
  - Ohne WebGL, oder mit `?renderer=2d`, läuft die frühere isometrische 2D-Darstellung.
- **Geländehöhen und Rampen:**
  - Drei Höhenstufen aus symmetrischem Rauschen; jeder Start liegt auf einem eigenen Plateau.
  - Zwischen Stufen liegen Klippen. Bodeneinheiten wechseln die Stufe nur über drei Felder breite Rampen; der Kartengenerator legt so lange Rampen an, bis alle Gebiete erreichbar sind, und ergänzt weitere Zugänge.
  - Wegfindung, Kollision und Ausweichen beachten die Klippen.
  - Sicht reicht nicht auf höhere Stufen: Wer unten steht, sieht das Plateau erst von der Rampe aus. Luftbeobachter sehen alles.
  - Höhenvorteil: Bodeneinheiten auf höherer Stufe schiessen 1 Feld weiter.
  - Mündungsfeuer verrät die Stellung für 2 Sekunden, auch auf der Höhe.
  - Gebäude brauchen ebenen Grund und dürfen Rampen nicht versperren.
- **Basisbau nach der Kette in `data/buildings.json`:** Energieanlage, Förderstation, Depot, Habitatversorgung, Hütte, Basiswerkstatt und Labor. Voraussetzungen, Kosten und Energiefluss kommen aus den Daten.
- **Bauzustände aus dem Regelwerk:** Geplant → Fundament → Montage → Anschluss → Betriebsbereit. Gebäude nennen eine konkrete Blockade, zum Beispiel *„5 Energie fehlen“*, *„Kein Eis in Reichweite“*, *„Lager voll: Depot bauen“* oder *„Versorgung erschöpft“*.
- **Wirtschaftskreislauf:**
  - Förderstationen fördern Erze oder Resonanzkristalle aus Adern, die sich erschöpfen.
  - Die Hütte macht aus 2 Erzen 1 Legierung.
  - Bauteile kommen als orbitaler Nachschub. Im Leerlauf fertigt die Werkstatt zusätzlich welche.
  - Habitatversorgung muss neben Eis stehen und erhöht die Versorgungsgrenze.
  - Depots vergrössern Lager und Baubezirk.
  - Fehlt Energie, wird ein neues Gebäude nicht angeschlossen, und die bestehenden arbeiten anteilig langsamer.
- **Einheiten aus `data/units.json`:**
  - Terraner: Landungspioniere, Konvent-Marines, Scout-Walker, Bastion-Zwillingspanzer, Nexus-Kommandofahrzeug, Aegis-Flugabwehrfahrzeug, Assault-Walker, Lancer-Angriffsdrohne, Siege-Walker und Manta-Bomberdrohne.
  - Heliopathen: Gezeitenwart, Tentakel-Exokrieger, Sonnenspeer, Sonnenqualle und Khorr-Exoläufer.
  - Name, Struktur, Kosten, Versorgung, Bauzeit, Stufe, Stärken, Schwächen und Fähigkeitstexte kommen aus den Daten.
- **Forschung:** Das Labor schaltet die Technologiestufen 2 und 3 frei.
- **Kampf:**
  - Boden- und Luftziele mit Rüstungsklassen.
  - Flächenschaden bei Siege-Walker und Bomberdrohne.
  - Der Siege-Walker hat eine Mindestreichweite.
  - Das Kommandofahrzeug gibt Einheiten im Umkreis einen Schadensbonus.
- **Sicht:** Nebel des Krieges mit erkundeten und aktuell sichtbaren Feldern, begrenzt durch Geländehöhen.
- **Bedienung:**
  - Auswahlrahmen und Gruppen.
  - Angriffsbewegung, Position halten und Sammelpunkte.
  - Minimap mit Warnmarkierungen.
  - Meldungen, die per Klick zum Ort springen.
  - Pause und Spieltempo. Pause ist erlaubt, weil der Prototyp ein Einzelspielermodus ist.
- **Gegner-KI** in drei Stufen. Sie baut dieselbe Kette mit denselben Regeln, forscht, verteidigt ihre Basis und greift in wachsenden Wellen an.

## Steuerung

| Eingabe | Wirkung |
| --- | --- |
| Linksklick / Ziehen | Auswählen; Umschalt fügt hinzu, Doppelklick wählt alle dieser Art im Bild |
| Rechtsklick | Bewegen, angreifen, beim Bau helfen, reparieren; bei Produktionsgebäuden Sammelpunkt |
| `A` + Klick | Angriffsbewegung |
| `S` / `H` | Stopp / Position halten |
| `B` | Baumenü der Pioniere; Umschalt + Klick platziert mehrere Gebäude |
| `Q W E R …` | Befehlskarte unten rechts (Tasten stehen auf den Knöpfen) |
| `Strg` + `1–9` / `1–9` | Gruppe speichern / wählen; zweimal drücken zentriert die Kamera |
| Pfeiltasten, Bildrand, mittlere Maustaste | Kamera |
| Mausrad | Zoom zum Mauszeiger |
| Leertaste / `Pos1` | Zur letzten Warnung / zum Basiskern |
| `F2` / `F3` | Alle Kampfeinheiten / untätiger Bautrupp |
| `P`, `+`, `−` | Pause, Tempo |
| `F1` | Hilfe |

Über URL-Parameter lässt sich eine Partie direkt starten, zum Beispiel `index.html?autostart=1&seed=7&difficulty=schwer`. Gleiche Kartennummer bedeutet gleiche Karte. `renderer=2d` erzwingt die 2D-Darstellung.

## Was aus dem Kanon kommt und was Prototypannahme ist

| Herkunft | Inhalt |
| --- | --- |
| `data/*.json`, eingebettet in `js/data.js` | Namen, Beschreibungen, Struktur, Kosten, Versorgung, Produktionszeit, Stufen und Voraussetzungen der Einheiten; Gebäudekette, Kosten und Energiefluss; Fraktionsfarben |
| `js/rules.js`, Prototypannahmen | Kampfwerte (Schaden, Reichweite, Tempo, Sicht), Förder- und Verhüttungsraten, Lagergrenzen, Versorgung je Gebäude, Gebäudegrösse und -struktur, Forschungskosten, orbitaler Nachschub, Zeitstauchung (Produktion × 0,35), KI-Schwierigkeit |

Nichts davon ist balanciert. Alle Annahmen stehen gesammelt in [`js/rules.js`](js/rules.js), damit sie später in die Daten wandern oder ersetzt werden können.

Bewusste Abweichungen von den Daten:

- Der Basiskern bildet Pioniere aus, damit eine Partie nach Verlusten nicht festläuft. In den Daten verlangen Pioniere eine Basiswerkstatt.
- Der gelandete Lander liefert 10 Energie, solange der Basiskern steht. Sonst hätte die Basis vor der ersten Energieanlage keinen Strom.
- Die Heliopathen bauen dieselbe Gebäudekette unter eigenen Namen: Druckkern, Koronasammler, Pflegebecken, Glutofen und so weiter. Eigene Bauweisen nach der Tabelle in der Basisbau-Doku fehlen noch.

## Noch nicht enthalten

Aktive Fähigkeiten (sie werden nur angezeigt), Helden, Landungsplanung, Transporter und Lander, Raumhafen, Orbit und Werft, Stufen 4–5, Diplomatie und Handel, die übrigen vier Völker, Netze für Fracht und Wasser, Mehrspieler, Ton und Speichern.

## Beim Bau aufgefallen

In `data/units.json` sind die Legierungskosten der terranischen Einheiten ab Stufe 3 auffällig niedrig. Beispiele:

- Siege-Walker 150, Titan 200, Colossus 250 Legierungen
- Scout-Walker der Stufe 1 dagegen 400 Legierungen
- Heliopathen-Exoläufer der Stufe 3: 680 Legierungen

Das sieht nach einem Fehler beim Erzeugen der Werte aus. Der Prototyp übernimmt die Daten unverändert. Siege-Walker und Bomberdrohne sind deshalb in Legierungen zu billig.

## Engine-Wahl

Verglichen wurden Babylon.js, PlayCanvas, Three.js und ein Godot-Webexport. Babylon.js wurde gewählt:

- Es ist eine vollständige Engine mit Licht, Schatten, Post-Processing, Partikeln, Physik und GUI, unter Apache-2.0-Lizenz ([Vergleich](https://app.cinevva.com/guides/web-game-engines-comparison), [Übersicht 2026](https://nilo.io/articles/best-browser-game-engines-2026)).
- Three.js ist nur ein Renderer. PlayCanvas ist stark, setzt aber auf seinen Cloud-Editor.
- Ein Godot-Webexport braucht einen HTTP-Server ([Godot-Doku](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html)). Ausserdem müsste die Simulation in GDScript neu geschrieben werden.
- Babylon.js lässt sich mit esbuild zu einer Datei bündeln. Simulation, KI und Test bleiben unverändertes JavaScript.

Für echte Modelle eignen sich später CC0-Pakete wie das [Kenney Space Kit](https://kenney-assets.itch.io/space-kit) oder das [Modular Sci-Fi MegaKit](https://opengameart.org/content/modular-sci-fi-megakit) von Quaternius (glTF). Bis dahin baut der Renderer alle Modelle prozedural.

## Aufbau und Prüfung

| Datei | Aufgabe |
| --- | --- |
| `index.html`, `style.css` | Seite, Startbildschirm, Hilfe |
| `js/data.js` | Generiert von `scripts/build_prototype_data.py`; nicht von Hand ändern |
| `js/rules.js` | Prototypregeln und -annahmen, auch Geländehöhen (`R.HEIGHT`) |
| `js/sim.js` | Simulation ohne DOM: Karte mit Höhenstufen und Rampen, Wegfindung mit Flussfeldern, Wirtschaft, Bau, Produktion, Kampf, Sicht |
| `js/ai.js` | Gegner-KI; nutzt dieselben Befehle wie der Spieler |
| `src/render3d.js` | Quelltext der 3D-Darstellung mit Babylon.js |
| `js/render3d.js` | Generiert: gebündelte 3D-Darstellung samt Babylon.js (`npm run build`); nicht von Hand ändern |
| `js/render-iso.js` | Isometrische 2D-Darstellung als Rückfall ohne WebGL |
| `js/ui.js`, `js/main.js` | Eingabe, Oberfläche, Spielschleife |

```bash
python3 scripts/build_prototype_data.py   # nach Änderungen an data/*.json
npm install && npm run build               # nach Änderungen an prototyp/src/render3d.js
node tests/prototype_sim_test.js           # KI gegen KI auf drei Karten, prüft Invarianten
```

Der Test lässt zwei KIs auf mehreren Karten gegeneinander spielen. Er prüft:

- Positionen, Bestände und Versorgung bleiben gültig.
- Keine Einheit steckt in einem blockierten Feld.
- Die Karte hat Höhenstufen und Rampen; beide Startpunkte sind über Rampen verbunden.
- Keine Bodeneinheit wechselt die Höhe ohne Rampe.
- Die Gebäudekette wird fertig.
- Es wird geforscht.
- Es kommt zum Gefecht.
- `js/data.js` passt zu `data/*.json`.
