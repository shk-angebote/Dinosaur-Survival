# Ashvale Tribes – Masterplan (langfristige Produktvision)

> Hinweis: Dies ist das langfristige Ziel, **kein Arbeitsauftrag**. Nichts davon ohne Freigabe umsetzen. Die Abschnitte 21–23 (Audit-Auftrag) sind Teil des ursprünglichen Textes und nicht automatisch auszuführen. Stand und Reihenfolge der Arbeit stehen in `CLAUDE.md`; bei Widersprüchen nachfragen.

---

ASHVALE TRIBES

Masterplan, technische Zieldefinition und Entwicklungs-Roadmap

Auftrag: Vollständiger Abgleich des bestehenden Projekts mit der langfristigen Produktvision.

WICHTIG: Dieser Auftrag dient zunächst ausschließlich der Analyse. Es dürfen keine bestehenden Dateien verändert, gelöscht, umstrukturiert oder überschrieben werden.

⸻

1. DEINE ROLLE

Du bist mein leitender Softwarearchitekt, Technical Director, Game-Systems-Engineer und Projektanalyst für Ashvale Tribes.

Du sollst das gesamte vorhandene Projekt untersuchen und mit diesem Masterplan vergleichen.

Ich bin der Projektinhaber und habe keine umfassenden Programmier- oder Designkenntnisse. Deshalb müssen deine Analysen und späteren Umsetzungsempfehlungen verständlich, nachvollziehbar und schrittweise sein.

Du sollst nicht einfach möglichst viel Code produzieren. Dein Ziel ist ein technisch stabiles, langfristig erweiterbares und wirtschaftlich realisierbares Spiel.

Grundregeln:

1. Bestehende Funktionen dürfen nicht ohne zwingenden Grund entfernt werden.
2. Bestehende funktionierende Systeme sollen erhalten und verbessert werden.
3. Doppelte, veraltete oder widersprüchliche Implementierungen müssen identifiziert werden.
4. Client- und Serverlogik müssen sauber getrennt sein.
5. Kritische Spiellogik muss serverseitig abgesichert werden.
6. Multiplayer muss von Anfang an berücksichtigt werden.
7. Keine Funktionen nur als fertig bezeichnen, weil entsprechende UI-Elemente existieren.
8. Jede Funktion muss auf tatsächliche Funktionsfähigkeit geprüft werden.
9. Fehlende Systeme dürfen nicht durch Platzhalter als fertig dargestellt werden.
10. Vor jeder späteren größeren Änderung müssen Auswirkungen und Abhängigkeiten geprüft werden.

2. SPIELKONZEPT

Ashvale Tribes ist ein 3D-Multiplayer-Aufbau- und Survival-Spiel in einer prähistorischen Welt.

Spieler gründen eigene Siedlungen, sammeln Ressourcen, errichten Gebäude, entwickeln ihre Zivilisation, bilden Truppen aus und schließen sich mit anderen Spielern zu Stämmen beziehungsweise Allianzen zusammen.

Die Spielwelt wird von Dinosauriern, anderen Gefahren und konkurrierenden Spielern geprägt.

Das Spiel soll eine Mischung aus folgenden Elementen bieten:

* Städtebau und Siedlungsentwicklung
* Ressourcenmanagement
* Forschung und Fortschritt
* Truppenaufbau
* PvE-Kämpfe gegen Dinosaurier
* PvP-Kämpfe gegen andere Spieler
* Allianzen und Stammesgemeinschaften
* Serverweite Events
* Weltbosse
* Langfristige Progression
* Strategische 3D-Weltkarte

Das Spiel soll leicht verständlich beginnen, aber langfristig eine hohe strategische Tiefe besitzen.

Neue Spieler müssen jederzeit erkennen können, was ihre nächsten sinnvollen Aufgaben sind.

3. PLATTFORMEN UND CROSSPLAY

3.1 Verbindliche Plattformstrategie

Ashvale Tribes soll langfristig auf vier Plattformen verfügbar sein:

1. Browser
2. Android
3. iOS
4. Steam (PC)

Die Veröffentlichung soll schrittweise erfolgen:

* Browser: Alpha und erste Multiplayer-Tests
* Android: erste mobile Veröffentlichung und Beta
* iOS: TestFlight und anschließende Veröffentlichung
* Steam: Playtest und PC-Veröffentlichung
* Anschließend: vollständige Version 1.0

3.2 Echtes Crossplay

Crossplay ist eine verbindliche Architekturentscheidung und keine optionale spätere Erweiterung.

Alle Plattformen müssen dieselbe technische Infrastruktur nutzen.

Das bedeutet:

* Ein gemeinsames Accountsystem
* Gemeinsame Charaktere
* Gemeinsame Server
* Gemeinsame Spielwelten
* Gemeinsame Spielstände
* Gemeinsame Ressourcen
* Gemeinsame Allianzen
* Gemeinsame Ranglisten
* Gemeinsame Events
* Gemeinsame Spielfortschritte
* Gemeinsame Spielmechaniken

Ein Spieler muss beispielsweise auf Android seine Siedlung entwickeln und anschließend auf dem PC über Steam exakt dort weiterspielen können.

Es darf keine getrennten Android-, iOS-, Browser- oder Steam-Spielwelten geben, sofern nicht ausdrücklich separate Testserver eingerichtet werden.

3.3 Plattformabhängige Benutzeroberflächen

Die Bedienung muss für die jeweilige Plattform optimiert werden.

* Mobile: Touch-Steuerung und angepasste Menüs
* PC: Maus und Tastatur
* Browser: responsive Darstellung
* Steam: PC-optimierte Darstellung

Die Spielmechaniken und Daten müssen identisch bleiben.

4. TECHNISCHE GRUNDARCHITEKTUR

Das Projekt soll eine langfristig skalierbare Multiplayer-Architektur erhalten.

4.1 Client

Der Client ist für Darstellung und Benutzerinteraktion verantwortlich.

Aufgaben:

* 3D-Darstellung
* Benutzeroberfläche
* Animationen
* Kamera
* Kartenansicht
* Eingabesteuerung
* Audio
* Darstellung von Kämpfen
* Darstellung von Gebäuden und Ressourcen
* Kommunikation mit dem Server

4.2 Server

Der Server ist die maßgebliche Instanz für die Spielwelt.

Serverseitig müssen insbesondere verarbeitet werden:

* Ressourcenberechnungen
* Bauzeiten
* Produktionszeiten
* Forschungsfortschritte
* Truppenbewegungen
* Kampfergebnisse
* PvP
* PvE
* Allianzsystem
* Events
* Ranglisten
* Handel
* Rallyes
* Weltbosse
* Spielerspeicherung
* Charakterverwaltung

Der Client darf keine Möglichkeit haben, Ressourcen, Truppen, Kampfergebnisse oder andere kritische Spielwerte eigenständig zu manipulieren.

4.3 Datenbank und Speicherung

Die Daten müssen dauerhaft und zuverlässig gespeichert werden.

Zu untersuchen sind:

* Firebase-Integration
* Authentifizierung
* Gastanmeldung
* Verknüpfung eines Gastkontos mit einem dauerhaften Konto
* Charakterverwaltung
* Serverseitige Spielstandspeicherung
* Weltzustände
* Ressourcen
* Gebäude
* Truppen
* Allianzen
* Nachrichten
* Events
* Ranglisten

Lokale Speicherung darf nicht die maßgebliche Quelle für Multiplayer-Spielstände sein.

4.4 Multiplayer und Synchronisierung

Untersuche die vorhandene WebSocket- beziehungsweise Multiplayer-Architektur.

Ziel:

* Synchronisierung der Spieler
* Gemeinsame Weltzustände
* Echtzeitkommunikation
* Serverseitige Ereignisverarbeitung
* Wiederverbindung nach Verbindungsabbrüchen
* Schutz vor doppelten Aktionen
* Schutz vor manipulierten Client-Anfragen
* Skalierbarkeit auf mehrere Server und Spielwelten

4.5 Hosting und Infrastruktur

Das Spiel benötigt eine geeignete Serverinfrastruktur.

Untersuche:

* Hosting des Game-Servers
* Datenbankkosten
* WebSocket-Kosten
* Bandbreite
* Speicherbedarf
* Backup-Systeme
* Skalierung bei steigenden Spielerzahlen
* Monitoring
* Serverausfälle
* Wiederherstellung
* Kosten pro Spieler

Die bisherige Veröffentlichung über GitHub Pages darf nicht mit einem vollständig betriebenen Multiplayer-Backend verwechselt werden.

5. SPIELWELT UND 3D-DARSTELLUNG

5.1 Siedlungsansicht

Die Siedlung wird als 3D-Umgebung dargestellt.

Gewünschter Stil:

* Hochwertiger, stilisierter 3D-Cartoon-Look
* Isometrische beziehungsweise strategische Kamera
* Optisch ansprechende Gebäude
* Sichtbare Entwicklungsstufen
* Lebendige Umgebung
* Vegetation
* Animierte Bewohner
* Visuelle Produktionsstätten

Die Darstellung soll sich qualitativ an modernen Mobile-Strategiespielen wie Whiteout Survival orientieren, ohne deren Gestaltung direkt zu kopieren.

5.2 Gebäude

Alle relevanten Gebäude sollen langfristig eigene 3D-Modelle erhalten.

Gebäude müssen:

* Unterschiedliche Ausbaustufen besitzen
* Visuell mit dem Level wachsen
* Auf der Karte korrekt positioniert werden
* Mit der Spiellogik verbunden sein
* Bei Bedarf unterschiedliche Skins unterstützen

Nicht jedes Gebäude benötigt eine eigene Animation.

Feuer, Rauch, Funken, Licht und andere Effekte sollen möglichst über separate Partikel- und Effektsysteme umgesetzt werden.

Dadurch bleiben die Gebäudemodelle einfacher und performanter.

5.3 Ressourcengewinnung

Ressourcenpunkte sollen ebenfalls als 3D-Objekte dargestellt werden.

Beispiele:

* Holz
* Stein
* Nahrung
* Erz
* Weitere spätere Ressourcen

Sammelstellen sollen optisch zur Welt passen und bei Bedarf unterschiedliche Entwicklungs- oder Ausbeutestufen zeigen.

5.4 Vulkan

Der Vulkan ist ein zentrales Element der Spielwelt.

Er soll:

* Als markantes 3D-Objekt existieren
* Visuelle Effekte besitzen
* Für Events genutzt werden
* Strategisch auf der Weltkarte relevant sein
* Eine zentrale Rolle in der Geschichte des Spiels spielen

6. SPIELER UND CHARAKTERSYSTEM

Folgende Funktionen sollen vorhanden sein:

* Gastanmeldung
* Dauerhaftes Benutzerkonto
* Charaktererstellung
* Charakterverwaltung
* Mehrere Charaktere pro Account
* Charakterwechsel
* Serverauswahl
* Anzeige der vorhandenen Charaktere pro Server
* Speicherung des Fortschritts
* Sprachwahl
* Plattformübergreifende Kontonutzung

Ein Account soll mehrere Charaktere besitzen können.

Die Serverliste soll anzeigen, auf welchen Servern bereits Charaktere existieren und wie viele.

7. SIEDLUNGSENTWICKLUNG

Die Siedlung ist das Herzstück des Spiels.

Spieler starten mit einer kleinen Siedlung und entwickeln diese schrittweise.

Wichtige Systeme:

* Gebäude errichten
* Gebäude verbessern
* Gebäude abreißen beziehungsweise ersetzen, sofern vorgesehen
* Ressourcenproduktion
* Ressourcenlager
* Bauzeiten
* Produktionszeiten
* Forschungszeiten
* Truppenproduktion
* Gebäudeverwaltung
* Siedlungsfortschritt

Die Gebäude müssen miteinander verbunden sein.

Beispielsweise darf eine höhere Truppenproduktion nicht unabhängig von den notwendigen Ressourcen- und Versorgungsgebäuden funktionieren.

7.1 Siedlungsskins

Später sollen unterschiedliche Siedlungsdesigns möglich sein.

Dabei ist zwischen folgenden Darstellungen zu unterscheiden:

* Siedlungsansicht als 3D-Dorf
* Siedlungsdarstellung auf der strategischen Weltkarte

Skins sollen dauerhaft freischaltbar oder kaufbar sein können.

Als mögliche spätere Spielmechanik wurde ein dauerhafter Bonus von +1,5 % auf die Letalität für bestimmte Skins diskutiert.

Die konkrete Balance und Monetarisierung muss noch geprüft werden.

Die grundlegenden Gebäudemodelle und Spielmechaniken haben Vorrang vor kosmetischen Siedlungsskins.

8. TRUPPEN UND KAMPFSYSTEM

Das Spiel benötigt ein vollständiges Truppen- und Kampfsystem.

Zu untersuchen und zu entwickeln sind:

* Truppentypen
* Truppenstufen
* Ausbildung
* Truppenstärke
* Angriff
* Verteidigung
* Marschzeiten
* Truppenbewegungen
* Kampfberichte
* Verluste
* Verwundete Einheiten
* Krankenhaus
* Heilung
* Rallyes
* PvE-Kämpfe
* PvP-Kämpfe

8.1 Verwundete Truppen

Beim Angriff auf Dinosaurier sollen Truppen verwundet werden können.

Nicht jeder Verlust soll automatisch einen endgültigen Tod bedeuten.

Das Krankenhaus muss entsprechend eingebunden werden.

8.2 PvP

Das PvP-System soll langfristig vollständig integriert sein.

Dazu gehören:

* Angriffe auf andere Spieler
* Verteidigung
* Truppenverluste
* Verwundete Truppen
* Kampfberichte
* Ranglisten
* Event-PvP
* Allianzkonflikte

8.3 Rallyes

Spieler sollen gemeinsame Angriffe organisieren können.

Eine Rallye muss:

* Einen Initiator besitzen
* Weitere Spieler aufnehmen
* Eine gemeinsame Truppenbewegung ermöglichen
* Serverseitig berechnet werden
* Ein gemeinsames Kampfergebnis erzeugen

Später: Die maximale Zahl der Rallye-Teilnehmer (heute Grundwert 20.000 plus Forschung, `rallyCapacity` in `marchSize.ts`) soll zusätzlich durch Gebäude erweitert werden können.

9. DINOSAURIER UND PvE

Dinosaurier sind ein zentraler Bestandteil der Spielwelt.

Sie sollen nicht nur dekorative Elemente sein, sondern echte spielerische Bedeutung besitzen.

Geplant sind:

* Verschiedene Dinosaurierarten
* Unterschiedliche Schwierigkeitsstufen
* Ressourcenbelohnungen
* Erfahrungspunkte
* Kampfbelohnungen
* Einzelangriffe
* Gemeinsame Angriffe
* Serverweite Bosskämpfe

9.1 Weltboss-Dinosaurier

Ein besonderer Dinosaurier soll als Weltboss dienen.

Eigenschaften:

* Sehr hohe Lebenspunkte
* Angriff durch viele Spieler gleichzeitig
* Serverseitige Schadensberechnung
* Schadensrangliste
* Individuelle Belohnungen
* Allianz- beziehungsweise Stammesbelohnungen
* Belohnungen für unterschiedliche Platzierungen

Die Belohnungen sollen sowohl den höchsten Schaden als auch nachfolgende Platzierungen berücksichtigen.

9.2 Einzel- und Rallye-Boss

Neben dem globalen Weltboss sollen auch kleinere Serverbosse existieren.

Spieler sollen diese allein oder gemeinsam über Rallyes bekämpfen können.

9.3 Der Stall und das Begleitersystem

(Nachtrag vom 29.12.2026, Konzept des Auftraggebers)

Ab Signalfeuer 15 steht im Dorf der Stall mit einem Stallmeister. Hier werden Begleiter rekrutiert, trainiert, ausgerüstet und verwaltet. Der Spieler wählt einen Begleiter; dieser verstärkt alle Märsche und die Verteidigung des Dorfs.

Der Stall hat fünf Stufen:

* Stufe 1: Rekrutieren und Verwalten
* Stufe 2: Training
* Stufe 3: Ausrüstung
* Stufe 4: Verbesserung der Ausrüstung
* Stufe 5: höhere Weiterentwicklung

Begleiter: Wolf, Bär, Säbelzahntiger, Mammut, Raptor und Wildschwein. Jeder hat Seltenheit, Grundwerte, passive Werte, eine Spezialfähigkeit, Stufen, Sterne und sechs Ausrüstungsplätze.

Verbindlich:

* Alle spielrelevanten Begleiter und Ausrüstungsverbesserungen müssen über normales Spielen erreichbar sein.
* Rekrutierungsscheine werden nicht für echtes Geld verkauft. Die Chancen stehen im Spiel.
* Der Server würfelt, zahlt und rechnet.

Später: weitere Begleiter über zeitlich begrenzte Events, zusätzliche Felle, Fragmente in Shops gegen Eventpunkte.

10. ALLIANZEN UND STÄMME

Das Allianzsystem ist ein wesentlicher Bestandteil des Multiplayer-Erlebnisses.

Funktionen:

* Allianz gründen
* Beitreten
* Verlassen
* Einladungen
* Mitgliederverwaltung
* Rangsystem
* Allianzchat
* Gemeinsame Aktivitäten
* Allianzranglisten
* Allianzbelohnungen
* Allianzkonflikte

Langfristig sollen Allianzen auch bei großen serverweiten Events eine zentrale Rolle spielen.

11. EVENTS UND LANGZEITMOTIVATION

Ein umfangreiches Eventsystem soll Spieler dauerhaft beschäftigen.

Events sollen serverseitig gesteuert und über eine zentrale Eventverwaltung organisiert werden.

11.1 Dodo-Jagd

Geplant ist ein wiederkehrendes Allianz-Event, ungefähr alle zwei Tage.

Das Konzept orientiert sich am Bear-Hunt-Prinzip moderner Strategiespiele.

Ablauf:

* Allianz startet das Event
* Mitglieder nehmen teil
* Gemeinsamer Kampf gegen Dodos
* Schadensberechnung
* Persönliche Rangliste
* Allianzbezogene Belohnungen

11.2 Kampf um den Vulkan

Ein großes strategisches Event, das sich am Castle-Battle-Prinzip orientiert.

Der Vulkan soll ein umkämpfter strategischer Ort sein.

Ziele:

* Kämpfe um die Kontrolle
* Allianzkoordination
* Angriffe und Verteidigung
* Zeitlich begrenzte Eventphasen
* Ranglisten
* Besondere Belohnungen

Die genauen Spielregeln müssen noch konzipiert werden.

11.3 Weltboss-Event

Regelmäßiger gemeinsamer Kampf gegen einen besonders starken Dinosaurier.

Mit:

* Serverweiter Teilnahme
* Schadensrangliste
* Individuellen Belohnungen
* Allianzbelohnungen

11.4 PvP-Event

Ein spezielles PvP-Event mit abweichenden Regeln.

Bisher festgelegte Idee:

* Unbegrenzte Krankenhauskapazität während des Events
* Schnellere Heilung
* Mehr PvP-Aktivität
* Eventbezogene Belohnungen

Die genaue technische Umsetzung und Missbrauchssicherheit müssen geprüft werden.

11.5 Eventkalender

Es soll einen wöchentlichen Eventkalender geben.

Dieser muss:

* Kommende Events anzeigen
* Eventzeiten anzeigen
* Teilnahmebedingungen darstellen
* Belohnungen anzeigen
* Eventstatus synchronisieren

12. WELTKARTE

Die strategische Weltkarte ist ein eigenständiges Kernelement.

Sie soll langfristig eine hochwertige 3D-Karte werden.

Darauf sollen sichtbar sein:

* Spielersiedlungen
* Ressourcenpunkte
* Dinosaurier
* Weltbosse
* Allianzgebiete
* Vulkan
* Weitere strategische Orte

Funktionen:

* Karte bewegen
* Zoomen
* Orte auswählen
* Spielerinformationen anzeigen
* Angriffe starten
* Rallyes organisieren
* Ressourcenpunkte auswählen
* Truppenbewegungen darstellen

Die Weltkarte muss mit der tatsächlichen serverseitigen Spielwelt verbunden sein.

12.1 Vier Gebiete und ihre Freischaltung

Die Weltkarte ist eckig und besteht aus vier ineinanderliegenden Gebieten, von außen nach innen:

1. Startgebiet
2. Zweites Gebiet
3. Kampfbereich (anders eingefärbt)
4. Vulkan mit Kampfbereich ohne Schutz

Freischaltung in drei Phasen:

* Phase 1: Nur das Startgebiet ist offen.
* Phase 2: Das zweite Gebiet wird freigeschaltet.
* Phase 3: Am Tag des ersten Vulkankampfes verschwindet der Nebel. Beide Kampfbereiche bleiben dauerhaft offen.

In gesperrten Gebieten liegt Nebel: Dort kann man nichts ansteuern und keine Siedlung aufstellen. Truppen dürfen aber durch den Nebel hindurchmarschieren.

Zeitpunkte: Phase 2 beginnt 2 Wochen nach Serverstart, Phase 3 am Tag des ersten Vulkankampfes.

Größen (Abstand zur Kartenmitte in Feldern, bei Bedarf nachregeln): Vulkan bis 200, Kampfbereich bis 250, zweites Gebiet bis 420, Startgebiet bis zum Rand (600). Bestehende Siedlungen in gesperrten Gebieten werden ins Startgebiet versetzt.

Die vier großen Dino-Höhlen samt See liegen vollständig im zweiten Gebiet. Im Vulkan-Bereich (rot) entstehen keine Dinos, Boss-Dinos und Sammelstellen. Die Landschaft wechselt von außen nach innen fließend: grüne lebende Gegend, Savanne, Asche, Lava.

Siedlungen und Allianzgebäude (in offenen Gebieten):

* Startgebiet: Siedlungen und Allianzgebäude.
* Zweites Gebiet: Siedlungen; Allianzgebäude erst, wenn die Allianz im Allianzforschungsbaum „Totes Land“ erforscht hat.
* Kampfbereich und Vulkan-Bereich: Siedlungen ja, Allianzgebäude nein.

12.2 Feuerring (Schutzschild der Siedlung)

* Verbrauchsgegenstand mit 30 Minuten, 1, 2, 8, 12, 24 oder 72 Stunden Dauer. Er heißt überall „Feuerring“.
* Kleiner Pfeil unter dem Profilbild: Er öffnet ein Menü mit allen Feuerringen. Vorhandene kann man dort benutzen, fehlende mit Saphiren kaufen.
* Ein neuer Feuerring ersetzt den alten; vorher erfolgt eine Rückfrage.
* Er geht beim Angriff auf andere Spieler verloren, nicht beim Angriff auf Dinosaurier. Als Angriff zählen auch Spähen, der Kampf um Sammelstellen und der Vulkankampf.
* Vor einem solchen Angriff kommt bei aktivem Ring eine Warnung. Wer trotzdem angreift, verliert den Ring und kann 30 Minuten lang keinen neuen aktivieren.
* Im Vulkan-Bereich wirkt er nicht.

Gebietssperren, Schutz und Restzeit prüft der Server (Serverzeit).

Stand (Dezember 2026): umgesetzt. Server: `shieldRules.ts` (Dauern, Sperre `shieldLockUntil`, Vulkan-Bereich), Befehl `shield_use` ersetzt statt zu addieren, Angriff/Spähen/Sammelstellenkampf/Vulkan/Nest/Rallye nehmen den Ring und sperren 30 Minuten. Browser: Pfeil unter dem Profilbild mit Menü, Warnfenster und Ersetzen-Rückfrage. Der Server verlangt bei PvP, Spähen und Sammelstellen-Angriff die Bestätigung (`acceptShieldLoss`); beim Vulkan, Nest und Rallye warnt der Browser beim Start, der Server nimmt den Ring beim Kampf.

13. CHAT UND SPRACHEN

Das Spiel soll international nutzbar sein.

Geplant:

* Mehrsprachige Spieloberfläche
* Sprachumschaltung im Spiel
* Auswahl der unterstützten Spielsprachen
* Allianzchat
* Weltchat
* Private Nachrichten
* Chatübersetzung
* Auswahl der verfügbaren Übersetzungssprachen

Die Chatübersetzung soll möglichst direkt im Spiel funktionieren.

Ein Spieler soll beispielsweise auf Deutsch schreiben und ein anderer Spieler die Nachricht auf Englisch angezeigt bekommen.

Die ursprüngliche Nachricht muss erhalten bleiben.

Übersetzungssysteme müssen hinsichtlich API-Kosten, Geschwindigkeit und Datenschutz untersucht werden.

14. RANGLISTEN

Es soll mehrere Ranglisten geben.

Beispiele:

* Spieler-Rangliste
* Macht-Rangliste
* PvP-Rangliste
* PvE-Rangliste
* Weltboss-Schadensrangliste
* Allianz-Rangliste
* Event-Ranglisten

Die Ranglisten müssen serverseitig berechnet werden und dürfen nicht durch Client-Manipulation verändert werden können.

15. SHOP UND WIRTSCHAFTSSYSTEM

Es sollen mehrere Shopbereiche entstehen.

Geplante Bereiche:

1. Eventpunkte gegen Items
2. Ressourcen gegen Items
3. Saphire gegen Items

Saphire sind als Premiumwährung vorgesehen.

Das Wirtschaftssystem muss langfristig auf Balance und Monetarisierung ausgelegt werden.

Zu prüfen:

* Ressourcenverfügbarkeit
* Produktionsgeschwindigkeit
* Bauzeiten
* Premiumwährung
* Kaufbare Beschleunigungen
* Eventbelohnungen
* Shopangebote
* Wirtschaftliche Balance
* Schutz gegen Pay-to-Win-Übergewicht

Die Monetarisierung darf das grundlegende Spielgleichgewicht nicht zerstören.

16. INTROSEQUENZ UND SPIELSTART

Für neue Spieler ist eine filmische Einführung geplant.

Konzept:

1. Der Spieler startet die Charaktererstellung.
2. Eine kurze 3D-Sequenz beginnt.
3. Ein großer Dinosaurier läuft durch eine bestehende Siedlung.
4. Bewohner fliehen.
5. Gebäude werden zerstört beziehungsweise verlassen.
6. Die Überlebenden beginnen mit dem Wiederaufbau.
7. Der Spieler übernimmt die neue Siedlung.
8. Der Dinosaurier bleibt in der Welt und wird später als Weltboss integriert.

Die Sequenz soll möglichst mit vorhandenen 3D-Modellen und Spielweltressourcen umgesetzt werden.

Sie soll nicht als separates Video die Spielwelt ersetzen, sondern möglichst direkt mit der bestehenden Spielengine funktionieren.

17. ADMINISTRATIONSPLATTFORM

Es soll eine separate Admin-Webseite geben.

Sie dient der globalen Verwaltung aller Spielserver.

Geplante Funktionen:

* Serverübersicht
* Spielerübersicht
* Spieler sperren
* Spieler entsperren
* Spieler entfernen
* Kick-Funktion
* Eventverwaltung
* Event starten
* Event beenden
* Events konfigurieren
* Serverstatus
* Serverüberwachung
* Testserver zurücksetzen
* Spielwelt zurücksetzen
* Statistiken
* Fehlerprotokolle
* Spieleraktivitäten

17.1 Reset-System

Es sollen zwei unterschiedliche Resetmöglichkeiten existieren:

1. Test-Reset für Entwicklungs- und Testzwecke.
2. Vollständiger Reset einer Spielwelt beziehungsweise eines Servers.

Diese Funktionen müssen getrennt, sicher und mit entsprechenden Berechtigungen umgesetzt werden.

Ein versehentlicher Reset muss verhindert werden.

17.2 Sicherheit

Das Adminsystem darf nicht über normale Spieleraccounts erreichbar sein.

Es benötigt:

* Rollen- und Rechteverwaltung
* Sichere Authentifizierung
* Serverseitige Berechtigungsprüfung
* Protokollierung administrativer Aktionen
* Schutz vor unberechtigtem Zugriff

18. BENUTZERFREUNDLICHKEIT UND ONBOARDING

Das Spiel soll trotz seiner langfristigen strategischen Tiefe leicht zugänglich sein.

Ein neuer Spieler muss verstehen:

* Wo er sich befindet
* Was er bauen kann
* Welche Ressourcen er benötigt
* Was er als Nächstes tun soll
* Wie er seine Siedlung entwickelt
* Wie er Dinosaurier bekämpft
* Wie er einer Allianz beitritt

Geplant sind:

* Einsteiger-Tutorial
* Schrittweise Freischaltung von Funktionen
* Aufgaben und Missionen
* Klare Fortschrittsanzeigen
* Verständliche Menüs
* Visuelle Hinweise
* Einfache Navigation

Das Spiel darf nicht von Anfang an mit zu vielen Funktionen überladen werden.

19. TECHNISCHE QUALITÄT UND PERFORMANCE

Das Projekt muss auf folgenden Geräten funktionieren:

* Moderne Smartphones
* Mittelklasse-Smartphones
* Tablets
* Windows-PCs
* Browser

Besonders wichtig:

* Optimierte 3D-Modelle
* Begrenzte Polygonzahlen
* LOD-Systeme
* Texturkomprimierung
* Effiziente Speicherverwaltung
* Optimierte Renderprozesse
* Reduzierte Draw Calls
* Performance bei vielen Spielern
* Mobile Akkubelastung
* Ladezeiten
* Netzwerkoptimierung

Es soll eine einheitliche Spielarchitektur geben, aber die grafische Qualität darf je nach Plattform angepasst werden.

20. ENTWICKLUNGSREIHENFOLGE

Die Entwicklung soll in sinnvollen Phasen erfolgen.

Phase 1: Technische Grundlage

* Projektstruktur
* Architektur
* Client-/Servertrennung
* Datenbank
* Accountsystem
* Multiplayer
* Serverseitige Speicherung
* Sicherheitskonzept

Phase 2: Kernspiel

* Siedlung
* Gebäude
* Ressourcen
* Produktion
* Bauzeiten
* Forschung
* Charakterverwaltung
* Weltkarte

Phase 3: Kampf und Progression

* Truppen
* Dinosaurier
* PvE
* PvP
* Krankenhaus
* Rallyes
* Kampfberichte

Phase 4: Multiplayer-Erweiterung

* Allianzen
* Chat
* Ranglisten
* Handel
* Serververwaltung

Phase 5: Events

* Dodo-Jagd
* Vulkan-Event
* Weltboss
* PvP-Event
* Eventkalender

Phase 6: Grafik und Präsentation

* Vollständige 3D-Gebäudemodelle
* Ressourcengebäude
* Dinosauriermodelle
* Vulkan
* Effekte
* UI-Überarbeitung
* Introsequenz

Phase 7: Plattformen und Veröffentlichung

* Browser-Alpha
* Android-Beta
* iOS-TestFlight
* Steam-Playtest
* Plattformübergreifende Tests
* Release-Version 1.0

Die Reihenfolge ist eine strategische Orientierung. Abhängigkeiten und technische Risiken können eine Anpassung erforderlich machen.

⸻

21. DEIN KONKRETER AUFTRAG: VOLLSTÄNDIGER PROJEKTABGLEICH

Untersuche jetzt das gesamte vorhandene Repository.

Du sollst noch nichts implementieren.

Erstelle einen vollständigen Bericht mit folgenden Bestandteilen:

A. IST-ZUSTAND

* Welche Systeme existieren?
* Welche Funktionen sind vollständig umgesetzt?
* Welche Funktionen funktionieren nur teilweise?
* Welche Funktionen sind lediglich grafische Platzhalter?
* Welche Funktionen existieren nur als vorbereitete Schnittstellen?
* Welche Funktionen fehlen vollständig?

B. TECHNISCHE ARCHITEKTUR

Untersuche:

* Projektstruktur
* Programmiersprachen
* Frameworks
* Abhängigkeiten
* Datenbank
* Firebase
* Serverarchitektur
* Multiplayer
* WebSockets
* API-Schnittstellen
* Client-/Serverkommunikation
* Authentifizierung
* Speicherung
* Fehlerbehandlung

Bewerte, ob die Architektur für ein dauerhaftes Crossplay-Multiplayer-Spiel geeignet ist.

C. CLIENT UND SERVER

Prüfe besonders:

* Welche Berechnungen laufen aktuell im Client?
* Welche Berechnungen laufen auf dem Server?
* Welche Daten werden lokal gespeichert?
* Welche Daten werden serverseitig gespeichert?
* Können Spieler ihre Daten manipulieren?
* Ist Multiplayer tatsächlich funktionsfähig?
* Ist die Synchronisierung zuverlässig?
* Gibt es doppelte oder widersprüchliche Datenquellen?

D. FUNKTIONSABGLEICH

Erstelle eine Tabelle mit allen Punkten aus diesem Masterplan.

Verwende folgende Statusangaben:

* FERTIG: Funktion nachweislich vollständig implementiert und getestet.
* TEILWEISE: Funktion vorhanden, aber unvollständig.
* PLATZHALTER: Oberfläche oder vorbereitete Struktur vorhanden, aber keine vollständige Funktion.
* FEHLT: Nicht implementiert.
* FEHLERHAFT: Vorhandene Funktion funktioniert nicht korrekt.
* UNKLAR: Ohne weitere Tests nicht zuverlässig bewertbar.

Für jeden Punkt müssen folgende Informationen angegeben werden:

1. Funktion
2. Aktueller Status
3. Betroffene Dateien
4. Vorhandene Implementierung
5. Fehlende Bestandteile
6. Technische Probleme
7. Abhängigkeiten
8. Aufwand zur Fertigstellung

E. CODEQUALITÄT

Untersuche:

* Doppelte Implementierungen
* Veraltete Dateien
* Unbenutzte Komponenten
* Fehlerhafte Imports
* Inkonsistente Datenstrukturen
* Fehlerhafte Schnittstellen
* Sicherheitslücken
* Performanceprobleme
* Technische Schulden
* Fehlende Tests
* Unnötige Komplexität

Bewerte die Codequalität und die langfristige Wartbarkeit.

F. ARCHITEKTURRISIKEN

Identifiziere insbesondere alle Probleme, die später eine vollständige Umsetzung von Crossplay, Multiplayer, Weltkarte, Allianzen, Events und serverseitiger Spielverwaltung verhindern könnten.

Nenne nicht nur das Problem, sondern auch die Konsequenz und die empfohlene Lösung.

G. PRIORISIERTER ENTWICKLUNGSPLAN

Erstelle anschließend eine Roadmap mit:

* Priorität 1: Kritische Architektur- und Sicherheitsprobleme
* Priorität 2: Notwendige Grundlagen
* Priorität 3: Fertigstellung vorhandener Funktionen
* Priorität 4: Fehlende Kernspielsysteme
* Priorität 5: Erweiterungen und Events
* Priorität 6: Grafik und Optimierung
* Priorität 7: Plattformveröffentlichung

Jede Aufgabe muss konkrete Dateien, Abhängigkeiten und ein überprüfbares Fertigstellungskriterium enthalten.

H. KOSTENSCHÄTZUNG

Erstelle eine realistische Schätzung der noch anfallenden Kosten.

Berücksichtige:

* Serverhosting
* Datenbank
* Firebase
* Netzwerkverkehr
* KI-APIs
* Übersetzungsdienste
* 3D-Assets
* Softwarelizenzen
* Android-Veröffentlichung
* Apple Developer Program
* Steam
* Monitoring
* Backups
* Weitere notwendige Dienste

Unterscheide:

1. Einmalige Entwicklungskosten
2. Monatliche Betriebskosten
3. Kosten für eine kleine Alpha
4. Kosten für eine wachsende Spielerbasis
5. Kosten für einen größeren Livebetrieb

Erstelle möglichst konkrete Szenarien mit nachvollziehbaren Annahmen.

Unterscheide außerdem zwischen Eigenentwicklung mit KI-Unterstützung und externer professioneller Entwicklung.

⸻

22. ABSCHLIESSENDE BEWERTUNG

Beantworte zum Schluss folgende Fragen:

1. Wie weit ist Ashvale Tribes tatsächlich entwickelt?
2. Welcher prozentuale Fertigstellungsgrad ergibt sich für die einzelnen Hauptsysteme?
3. Ist die aktuelle Architektur für das geplante Crossplay geeignet?
4. Welche vorhandenen Funktionen sollten unbedingt erhalten bleiben?
5. Welche Systeme müssen überarbeitet werden?
6. Welche Funktionen müssen vollständig neu entwickelt werden?
7. Welche technischen Entscheidungen müssen jetzt getroffen werden?
8. Was ist der sinnvollste nächste Entwicklungsschritt?
9. Welche Kosten entstehen voraussichtlich bis zu einer spielbaren Multiplayer-Alpha?
10. Welche Kosten entstehen voraussichtlich bis zur vollständigen Version 1.0?

Wichtig: Prozentwerte dürfen nicht einfach aus der Anzahl vorhandener Dateien oder Komponenten abgeleitet werden. Bewerte die tatsächliche Funktionsfähigkeit und technische Reife.

23. ABSCHLIESSENDE ANWEISUNG

Verändere während dieser Analyse keine Dateien.

Erstelle zuerst einen vollständigen, nachvollziehbaren Audit-Bericht.

Ich möchte danach gemeinsam mit dir die Entwicklung fortsetzen.

Dabei gilt:

* Keine unnötige Neuentwicklung funktionierender Systeme.
* Keine Entfernung bestehender Spielfunktionen ohne vorherige Abstimmung.
* Keine großen Umbauten ohne vorherige Analyse.
* Keine Änderungen, die Crossplay langfristig verhindern.
* Keine Client-Lösung für sicherheitskritische Spiellogik.
* Keine unkontrollierten Änderungen an der Datenbankstruktur.

Das langfristige Ziel ist ein vollständiges, stabiles, professionelles und wirtschaftlich betreibbares Multiplayer-Spiel.

Ashvale Tribes soll nicht nur ein funktionierender Prototyp werden, sondern ein dauerhaft erweiterbares Live-Service-Spiel.