# Ressourcen, Wirtschaft und Handel

## Grundprinzip

PLANX trennt **physische Lagerbestände**, **lokale Energieflüsse** und **politische beziehungsweise wissenschaftliche Leistungen**. Ein entfernter Planet kann nicht direkt auf das Lager einer Heimatwelt zugreifen. Erz muss gefördert, verladen, transportiert und verarbeitet werden. Die sechs Völker verwenden dieselbe materielle Welt, aber verschiedene Verfahren und Spezialgüter.

| Gut | Kategorie | Gewinnung | Kette / Nutzung | Grenze |
| --- | --- | --- | --- | --- |
| Erze | Rohstoff | Bergbau auf Planeten und Asteroiden | Hütte → Legierungen | Bergwerke verändern Gelände und erschöpfen Adern. |
| Wasser und Eis | Rohstoff | Eisfelder, Polarkappen, Kometen | Wasseraufbereitung → Versorgung und Treibstoff | Wasser ist Fracht; trockene Welten importieren es. |
| Leichtgase | Rohstoff | Gasriesen-Orbit und bestimmte Atmosphären | Gasseparation → Fusionsbrennstoff | Sammler brauchen sichere Betriebszonen und Logistik. |
| Biomasse | Rohstoff | Gewächshäuser, Algenfarmen, kontrollierte Biome | Nahrung, Medizin, Lebensharz | Überernte schädigt die langfristige Ausbeute. |
| Resonanzkristalle | Rohstoff | Seltene mineralische Adern | Sensoren, Forschung und Toranker | Ein fiktives Material; nicht jede Welt besitzt Vorkommen. |
| Legierungen | Verarbeitung | Erz + Hüttenenergie | Gebäude, Rümpfe und Reparaturen | Masseproduktion erzeugt Wärme und Bedarf an Transportraum. |
| Fusionsbrennstoff | Verarbeitung | Leichtgase + Raffinerieenergie | Schiffe, schwere Reaktoren und Transit | Abstrakte Spielressource; keine reale Reaktorbauanleitung. |
| Präzisionsbauteile | Verarbeitung | Legierungen + Resonanzkristalle | Mechs, Sensoren, Heldenausrüstung | Nicht durch Energie allein ersetzbar. |
| Versorgungsgüter | Verarbeitung | Biomasse + Wasser + Verpackung | Bevölkerung und Expeditionsunterhalt | Völker benötigen unterschiedliche Rezepte; Handelsware bleibt umwandelbar. |
| Energie | Lokaler Fluss | Generatoren, Reaktoren, Solar- oder Resonanznetze | Betrieb von Gebäuden und Netzen | Nur vor Ort verfügbar; Batterien und Brennstoff sind transportierte Güter. |
| Heliokeramik | Fraktionsgut | Heliopathische Brennerei: Erze + Gas + Energie | Exoskelette, Kühlung und Koronarümpfe | Wärmezyklen begrenzen den Durchsatz. |
| Phasenkristalle | Fraktionsgut | Velar-Resonator: Kristalle + Bauteile + Energie | Kohärenzgitter und Schattenrümpfe | Ein materieller Träger für Phasenleben. |
| Photonenglas | Fraktionsgut | Aural-Lichtofen: Kristalle + Legierungen + Energie | Lichtkörper, Prismen und Schilde | Die Produktion benötigt ruhige Resonanzfenster. |
| Lebensharz | Fraktionsgut | Aelyr-Gärtnerei: Biomasse + Wasser + Zeit | Lebende Schiffe und Siedlungen | Nur in stabilen, artenreichen Biomen nachhaltig. |
| Tiefenerz-Konzentrat | Fraktionsgut | Durnakai-Tiefenraffinerie: reiche Erze + Energie | Schwerpanzer und industrielle Grossmodule | Andere Völker können es kaufen, aber nicht ohne Verfahren veredeln. |
| Wissen | Institutioneller Fluss | Labore, Expeditionen und freiwilliger Austausch | Technologien und Übersetzung | Kann nicht wie Erz geplündert werden; Archive können beschädigt werden. |
| Einfluss | Politischer Wert | Vertrauen, Mandate und erfüllte Verträge | Diplomatie und Grossprojekte | Keine universelle Zauberwährung; lokales Mandat bleibt nötig. |

## Produktionsketten

1. **Rumpfbau:** Erz → Hütte → Legierungen → Bauteile → Werft. Alle Schritte brauchen lokale Energie und freie Arbeitskapazität.
2. **Versorgung:** Wasser + Biomasse → Aufbereitung → Versorgungsgüter → Depot → Konvoi. Ein Träger speichert Vorräte und verbraucht sie auch auf Reisen.
3. **Schwere Mobilität:** Leichtgase → Raffination → Brennstoff → Flottenlager. Ein Tor benötigt zusätzlich Kristalle und Wartung.
4. **Spezialproduktion:** Grundstoffe → fraktionsspezifisches Werk → Spezialgut. Hohe Technologiestufen brauchen diese Güter zusätzlich zu allgemein handelbaren Ressourcen.

## Vorräte, Mengen und Kartenwerte

Das Ressourcenpotenzial im Atlas (0–100) vergleicht Standorte. Es ist kein Lagerbestand und keine Förderrate. Eine Lagerstätte besitzt im späteren Spiel `remaining`, `extraction_per_tick`, `quality` und `environment_cost`. Der erste Prototyp verwendet abstrakte Mengeneinheiten; Massen, Volumen und Sekunden werden vor einer physikalischen Simulation nicht vorgetäuscht.

Ein Start-Beispiel für eine unbesiedelte Kolonie umfasst 600 Legierungen, 200 Bauteile, 300 Versorgung, 250 Wasser/Eis und 100 Brennstoff. Diese Zahlen sind ein Balancevorschlag. Der Spieler muss wählen, ob der erste Frachtraum für Ausbau, Vorrat oder Schutz genutzt wird.

## Handel als System

Ein Angebot enthält Verkäufer, Käufer, Güter, Menge, Preis, Lieferort, Frist, Zugangsrechte und Haftung. Preise entstehen aus Grundwert, örtlichem Bestand, Nachfrage, Reiseaufwand und Risiko. Es gibt keine einzige galaxisweite Preistafel mit sofortiger Lieferung. Kredite sind ein Verrechnungsmittel; sie werden als Kontostand und Forderung geführt, nicht als Bergbauressource.

Eine Route reserviert echte Schiffe und Tor-Durchsatz. Bleibt ein Frachter aus, sieht die Oberfläche zuerst einen verzögerten Auftrag und später einen Mangel. Der Spieler kann alternative Wege, Ersatzlieferungen oder einen neuen Vertrag wählen. Vertragsbruch verändert Vertrauen, bevor er automatisch zum Krieg führt. Embargos unterscheiden zivile Versorgung, militärische Güter und Personentransport.

## Umwelt und Bevölkerung

Übernutzung senkt die Erholung von Biomasse und Wasser. Abraum, Hitze und zerstörter Lebensraum erzeugen echte Folgekosten. Jede Fraktion besitzt Reparaturverfahren, aber keine darf einen irreversiblen Schaden ohne Zeit und Material wegklicken. Arbeitskräfte besitzen Bedürfnisse und politische Zustimmung. Zwangsumsiedlung ist keine neutrale Standardproduktion.

## Gunevay und Raider

Gunevay-Konvois bündeln kleine Handelsmengen, bieten Übersetzung und machen entlegene Märkte erreichbar. Sie besitzen endlichen Laderaum und einen eigenen Fahrplan. Raider können Frachten bedrohen und Waren auf grauen Märkten verkaufen. Nicht jeder Raider ist ein gebürtiges Mitglied derselben Spezies; ihre politische Zugehörigkeit und Verträge sind getrennt von ihrer Herkunft zu führen.
