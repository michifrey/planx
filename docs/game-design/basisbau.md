# Basisbau — von der Landung zur Heimatwelt

## 1. Erkundung und Recht zu landen

Eine Sonde erfasst Gelände, Atmosphäre, Schwerkraft, Wasser und mögliche Adern. Ein Wert ist zunächst eine Messunsicherheit, keine Garantie. Auf einer bewohnten Welt braucht der Spieler ein örtliches Mandat oder eine verhandelte Konzession. Eine feindliche Besetzung ist ein eigener politischer Zustand mit Widerstand und Folgen, kein normaler Kolonieknopf. Gasriesen haben keine frei bebaubare Oberfläche.

## 2. Landungsplanung

Der Spieler wählt Lander, Personal, Basiskern, Vorräte und erste Fahrzeuge. Die UI prüft Platzbedarf, Bodenlast, freie Rampen beziehungsweise Aussenhalterungen, bekannte Gefahren und eine Rückkehroption. Ein Orbitträger kann Unterstützung bieten, ersetzt aber keine erfolgreiche Landung. Beim Anflug sind Transportmittel verwundbar. Eine abgebrochene Landung erhält noch nicht entladene Güter an Bord.

## 3. Gründung

Der Basiskern markiert einen bebaubaren Bezirk. Ein Bauauftrag reserviert Ressourcen und Arbeitskapazität, materialisiert aber noch kein Gebäude. Zustände: **geplant → Material angefordert → Material vor Ort → Fundament → Montage/Wachstum → Anschluss → betriebsbereit**. Ein blockierter Schritt zeigt einen konkreten Grund. Abbruch gibt unverbautes Material zurück; bereits verbauter Stoff wird nur teilweise geborgen.

Die erste sinnvolle Folge lautet Basiskern, Generator, Habitat-/Wasserversorgung und Depot. Eine Förderstation erschliesst eine tatsächlich bestätigte Ader; erst Hütte und Werkstatt schaffen einen selbsttragenden industriellen Kreislauf. Ein Labor ermöglicht bessere Messungen, Übersetzung und höhere Technologien.

## 4. Netz und Wege

Eine Basis besitzt getrennte Netze für Fracht, Energie, Habitatversorgung, Daten und gegebenenfalls Wärme/Kühlung. Kurze Gebäudeabstände können automatisch einfache Anschlüsse anbieten, aber der Spieler sieht Kapazität und Route. Strassen, Wurzelpfade oder Schienen transportieren reale Aufträge. Ein voller Knoten wird zum Engpass. Die Errichtung eines zweiten Generators löst keinen Wassermangel.

Bevölkerung ist nicht identisch mit Bauarbeitern. Ein Bezirk benötigt Wohnen, Nahrung oder ein fraktionsspezifisches Äquivalent, Sicherheit und politische Legitimität. Verschiedene Spezies können geeignete Habitate teilen; ihre Bedürfnisse bleiben kenntlich.

## 5. Ausbau zur planetaren Gesellschaft

Mehrere Bezirke werden durch Raumhafen und Verwaltung verbunden. Der Spieler legt Industrie-, Wohn-, Forschungs- und Schutzräume fest. Eine echte Zweitheimat hat dauerhafte Bevölkerung, lokale Institutionen und belastbare Versorgung. Sie darf eine eigene politische Priorität entwickeln. Terraforming und ökologische Wiederherstellung laufen langfristig, mit Messwerten, Materialbedarf und Risiken.

## Gebäude und Voraussetzungen

| Bau | Stufe | Voraussetzungen | Energiefluss (+ Bedarf / − Produktion) | Rolle |
| --- | --- | --- | --- | --- |
| Basiskern | 1 | Lander und gültiger Bauplatz | 5 | Verwaltung, erstes Depot und Bauaufträge |
| Energieanlage | 1 | basiskern | -35 | Erzeugt lokalen Energiefluss mit fraktionsspezifischem Betriebsmittel |
| Wasser- und Habitatversorgung | 1 | basiskern, generator | 6 | Versorgt Bevölkerung und verarbeitet zugängliches Wasser |
| Förderstation | 1 | basiskern, generator | 7 | Fördert eine tatsächlich vorhandene Lagerstätte |
| Depot und Umschlag | 1 | basiskern | 2 | Lagert physische Güter und ordnet Transporte |
| Hütte / Primärverarbeitung | 2 | bergwerk, generator, depot | 15 | Erze zu Legierungen; erzeugt Wärme |
| Basiswerkstatt | 2 | huette, aufbereitung | 12 | Baut leichte Einheiten und repariert Materialschäden |
| Labor und Sprachinstitut | 2 | werkstatt | 10 | Forschung, Prospektion, Archiv- und Übersetzungsarbeit |
| Raumhafen | 3 | werkstatt, depot, labor | 20 | Regelmässige Orbit-Boden-Logistik und schwere Landung |
| Orbitale Werft | 3 | raumhafen | 30 | Schiffbau und Dockreparatur im Orbit |
| Orbitale Festung | 4 | raumwerft, labor | 45 | Sensorik, Schutz, Lager und Verkehrskontrolle im Orbit |
| Toranker | 4 | raumwerft, labor | 50 | Betreibt bekannte Wurmloch-Endpunkte |
| Planetarverwaltung | 3 | raumhafen, aufbereitung | 12 | Verbindet Bezirke, Mandate und eine wachsende Zweitheimat |

Technologiestufen sind zusätzlich zu Gebäudeketten zu erforschen. `data/buildings.json` enthält den konkreten Kostenentwurf. Gebäudebezeichnungen in Einheitendaten werden auf die IDs der Baukette aufgelöst; `basiswerkstatt` ist die Anzeige-/Rollenbezeichnung für `werkstatt`.

## Sechs Bauweisen

| Volk | Gründung | Netz | Vorteil | Grenze |
| --- | --- | --- | --- | --- |
| Terraner | Modulare angelieferte Bauteile | Energie, Fracht und Leitdaten | Schnelle Umbauten | Ersatzteile und externe Logistik |
| Heliopathen | Druckkern und Brut-/Pflegebecken | Kühl- und Wärmekreisläufe | Hohe Spitzenleistung | Überhitzung und Wasserbedarf |
| Schattenwesen | Materieller Resonanzanker | Kohärenzgitter | Flexible kleine Aussenposten | Instabile Netze gefährden Personen |
| Lightbringer | Kristallfundament und Lichtofen | Resonanz und lokale Energie | Geteilte Schilde | Störung und hoher Kristallbedarf |
| Aelyr | Saatkern, Bodenpflege und Wasser | Gewachsene Wurzeln und Frachtpfade | Regeneration und mobile Orbs | Zeit, Artenvielfalt und geeignete Habitate |
| Durnakai | Tragfähiges Schwerfundament | Schienen, Energie und Lastverteilung | Robuste Industrie | Breite Wege, Wärme und Energiebedarf |

## Orbitale Festungen

Im Orbit gelten dieselben Auftragszustände. Eine Werft liefert Module; Schlepper montieren sie zu einem Kern mit Energie, Lebenserhaltung, Lager, Sensoren und Verteidigung. Module besitzen Masse und Andockplätze. Die Festung kann Handel schützen oder durch Zölle Konflikte erzeugen. Sie kontrolliert nicht automatisch jeden Planetenbewohner. Ihre Zerstörung beseitigt keine bereits gegründete Bodenverwaltung.

## Konkretes RTS-Beispiel

Ein Spieler landet auf Boreas mit beschränktem Vorrat. Der Generator steht, aber die Hütte bleibt im Anschlusszustand: Die lokale Leitung trägt nur 20 Einheiten, die neue Werkstatt verlangt bereits 12 und Aufbereitung plus Förderung 13. Die UI zeigt **5 Energie fehlen**, nicht bloss einen roten Warnton. Der Spieler kann eine neue Leitung legen, die Werkstatt pausieren oder die Förderung senken. Erst danach ist es sinnvoll, weitere Gebäude zu bestellen.

## Verlust und Wiederaufbau

Ein zerstörter Basiskern löscht weder alle Bewohner noch jeden Frachtcontainer. Lokale Netze arbeiten soweit autonom weiter. Neue Verwaltung braucht Rettung, Material und Mandat. Verbrannte Erde bringt keine folgenlose Beute; sie beeinflusst Klima, Vertrauen und spätere Kolonisation.
