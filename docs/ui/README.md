# UI-Plan — PLANX Command Interface

[Klickbarer UI-Entwurf](../../ui-konzept.html) · [Sternenkarte](../../sternenkarte.html)

**Stand:** Informationsarchitektur und interaktiver Wireframe, kein spielbares RTS. Die Oberflächen verwenden reale Lore-Daten des Repositorys; Aufträge im Wireframe sind lokale Demonstrationen ohne Simulation oder Server. Beispielbestände sind ausdrücklich Beispieldaten.

## Gestaltungsziel

Von einer galaktischen Entscheidung bis zum blockierten Wasseranschluss bleibt nachvollziehbar, wo sich der Spieler befindet, wem etwas gehört, was ein Auftrag kostet und wodurch er blockiert ist. Die Spielwelt bleibt im Mittelpunkt. Dauerhaft sichtbar sind nur Kontext, wichtige Bestände, Auswahl und dringende Meldungen. Dekorative fremde Schrift darf keine notwendigen Angaben verschleiern.

## Bildschirmaufbau

| Bereich | Inhalt | Verhalten |
| --- | --- | --- |
| Kopfzeile | Kampagnenzeit, Pause/Tempo, lokaler Kontext | Zeigt im Mehrspieler andere Geschwindigkeitsrechte |
| Ressourcenband | Vorrat, Änderungsrate, reservierte Menge, Mangel | Lokaler Bezirk, Planet oder Flotte ist explizit benannt |
| Linke Navigation | Sektor, System, Planet, Basis, Flotte, Handel, Helden, Archiv | Sichtbare Ebenen statt versteckter Zoom-Abhängigkeit |
| Hauptansicht | Welt beziehungsweise Karte der gewählten Ebene | Auswahl bleibt bei Ebenenwechsel erhalten |
| Rechter Inspektor | Objekt, Auftrag, Besitzer, Zugang, Fähigkeit, Kosten | Eine primäre Aktion, weitere Aktionen nachvollziehbar gruppiert |
| Untere Leiste | Aktive Aufträge, Produktion und Meldungen | Blockaden führen direkt zum verursachenden Objekt |

## 1. Sternenkarte

Zeigt bekannte Systeme, Zugehörigkeit und Torzustände. Die Filter unterscheiden politische Kenntnis, Ressourcen, Handelswege und Risiken. Ein Klick öffnet den Systeminspektor mit Bewohnern, Datenkonfidenz und Routen. Ein unbekannter Knoten zeigt Unbekannt statt unverdienter genauer Gegnerdaten. Reiseplanung zeigt vorbereitende Arbeiten, Durchsatz und eine Warteschlange.

## 2. Systemansicht

Planeten, Orbitale, Flotten und Tore erscheinen in schematisch lesbaren Abständen. Ein sichtbarer Hinweis trennt Darstellung von astronomischem Massstab. Die Auswahl bietet Andocken, Scannen, Orbit wechseln oder Landung planen. Ein physisch zu grosses Schiff erhält eine konkrete Erklärung statt eines grauen unbeschrifteten Knopfs.

## 3. Planetenansicht

Eine Karte zeigt bekannte Regionen, Wetter, vorhandene Siedlungen, Schutzgebiete, Ressourcen und Mandate. Besiedelte Welten sind nicht leer. Ein Landegebiet wird mit Baugrund, Transportlast, Wasserzugang und politischer Erlaubnis verglichen. Orbitkontrolle und politische Bodenherrschaft bleiben verschiedene Anzeigen.

## 4. Landungsplaner

Schritte: Lander wählen → Fracht zuordnen → Masse und Aufnahmen prüfen → Landeplatz wählen → Kosten und Rückkehr prüfen → Auftrag bestätigen. Offene Mech-Träger zeigen die Mechs aussen; die UI erklärt kompatible Haltepunkte. Eine ungültige Beladung markiert das konkrete Problem. Bei fehlender Zustimmung führt die primäre Aktion zur Verhandlung, nicht zur erfundenen Landegenehmigung.

## 5. Basisbau

Linke Palette nach Versorgung, Industrie, Wohnen, Forschung, Verteidigung und Orbit. Platzierung zeigt Terrain, Wege, Netzanschlüsse und vollständige Kosten. Das Ressourcenband unterscheidet gelagert und für andere Aufträge reserviert. Ein geplantes Gebäude bleibt als transparente Vorschau bestehen, bis Material und Arbeiter angekommen sind.

Ein Inspektor zeigt die Bauzustände aus dem Regelwerk und eine konkrete Blockade wie **5 Energie fehlen** oder **Wasserweg unterbrochen**. Vorschläge sind Handlungsoptionen mit Konsequenz, keine automatisch ausgeführten Umbauten. Netz-Overlays können gleichzeitig begrenzt verglichen werden. Entitäten und Bauplätze benötigen Tastaturauswahl und kontrastreiche Zustandsmarkierungen.

## 6. Flotten- und Verbandsführung

Eine Baumansicht gruppiert Armada → Verband → Schiff → eingeschiffte Einheiten. Referenzverbände sind Vorlagen, kein Zwang. Der Spieler sieht Einsatzfähigkeit, Nachschub, beladene Mechs, Dockkapazität, aktive Wartung und Transportfähigkeit. Ein 40-km-Flaggschiff hat eine andere Rolle als ein Lander. Bewegung, Eskorte, Wartung und Rückzug erscheinen als überprüfbare Aufträge mit Vorschau.

## 7. Handel und Diplomatie

Ein Vertrag zeigt Ware, Menge, Zahlenbasis, Preis, Lieferort, Frist, Transport, Haftung, Zugang und Übersetzungsstatus. Ein Vergleich zeigt lokale Alternativen. Gunevay-Konvois bieten einen zeitlich begrenzten Markt mit Ankunft und Abfahrt; ihre Space-Wale besitzen Erholung und Zustimmung. Raiderkontakte zeigen den konkreten Verband und sein Verhalten, nicht nur die Spezies eines Mitglieds.

## 8. Helden und Archiv

Heldenprofile verbinden Biografie, Rolle, Fähigkeiten, Fokus, Verwundung und Beziehungen. Ein Tooltip nennt Zielbedingungen und Gegenmöglichkeiten. Das Archiv trennt Originalgeschichte, neue Adaption, Bildentwürfe und unsichere In-World-Deutungen. Ein Kapitelbeleg ist keine automatisch bewiesene Fraktionsschuld.

## Meldungspriorität

1. Unmittelbare Gefahr für Bewohner, Transport oder Versorgung.
2. Blockierte zentrale Bau-/Transitaufträge und Vertragsfristen.
3. Neue Kontakte, fertige Forschung und politische Entscheidungen.
4. Chronik und unverbindliche Informationen.

Mehrere gleiche Engpässe werden zusammengefasst. Meldungen nennen Ort, Ursache, Auswirkung und mögliche nächste Schritte. Farbe allein trägt nie die Bedeutung; Symbol und Text bleiben vorhanden.

## Fraktionsoberflächen

Die Grundpositionen bleiben für alle Völker gleich. Terraner verwenden klare Module, Heliopathen radiale Kühlanzeigen, Velar Kohärenzbögen, Aural prismatische Resonanz, Aelyr Wachstums- und Biomindikatoren, Durnakai Last- und Materialanzeigen. Diese Themen verändern die Darstellung der jeweiligen Mechanik, ohne andere Spieler zu zwingen, jede Navigation neu zu lernen. Originalglyphen sind optional.

## Eingabe und Zugänglichkeit

Ziel: Desktop zuerst, Maus und Tastatur; flexible Skalierung und vorbereitete Controller-Navigation. Wichtig sind Schriftgrössenskalierung, Untertitel, reduzierte Animation, Farbsehschwäche-Paletten und getrennte Lautstärke wichtiger Warnungen. Touch ist keine behauptete fertige Zielplattform. Kritische Befehle benötigen eine klare Bestätigung mit Vorschau; einfache reversible Auswahl bleibt schnell.

## UI-Zustände und technische Schnittstelle

Jede Ansicht kennt Laden, keine Daten, eingeschränkte Kenntnis, Fehler und Erfolg. UI-Befehle werden als Command mit Objekt-ID, Spieler, Zeitpunkt, Voraussetzungen und erwarteten Kosten an die Simulation übergeben. Der Simulationskern entscheidet verbindlich. Ein UI-Klick darf weder Material erzeugen noch Netzwerkregeln umgehen. Datenblätter und Lokalisierung bleiben von Darstellung getrennt.

## Erste spielbare UI-Scheibe

Ein System mit einem Landungsauftrag, einem Basiskern, Wasser, Energie, Depot und Werkstatt. Prüfaufgaben: ein gültiger Aufbau, ein absichtlich ausgelöster Engpass, nachvollziehbare Reparatur, Abbruch eines Auftrags und sichere Evakuierung. Erst danach werden Mehrsystemhandel, diplomatische Sonderfälle und Grossverbände erweitert.

## Prüfung dieses Entwurfs

JavaScript-Syntax, lokale Dokumentverweise und die zugrunde liegenden Welt-Daten sind geprüft. Ein visueller Browserlauf war in der Erstellungsumgebung nicht möglich: Der vorhandene Chromium-Starter hatte keine Browserdatei, und der Browserdownload wurde vom Netzwerk abgelehnt. Eine Abnahme des Layouts und der Interaktionen auf echten Zielgeräten bleibt offen.
