# Der Stall und das Begleitersystem – Entwurf

Grundlage: Konzept des Auftraggebers vom 29.12.2026, Plan freigegeben („baue mir das ganze fertig“). Zahlen sind Startwerte
und stehen alle in `src/shared/companionRules.ts`.

## Ziel
Ab Signalfeuer 15 rekrutiert, trainiert und rüstet der Spieler Tierbegleiter aus. Ein gewählter Begleiter
wirkt auf alle Märsche und auf die Verteidigung des Dorfs. Alles Spielrelevante ist über normales Spielen erreichbar, nichts davon wird für echtes Geld verkauft.

## Nicht Teil davon
Kein neues Kampfsystem, keine zeitlich begrenzten Begleiter (kommen mit einem eigenen Event).

## Wege, die geprüft wurden
1. Auswahl beim Losschicken (zuerst gebaut, nie live): Jeder Trupp nimmt höchstens einen Begleiter mit, der so lange weg ist.
2. Feste Zuteilung je Tätigkeit: weniger Klicks, aber der Begleiter wirkte in mehreren Trupps zugleich.
3. **Ein gewählter Begleiter für alles (Entscheidung des Auftraggebers, 29.12.2026):** keine Auswahl je Marsch. Er wirkt in
   mehreren Trupps und in der Verteidigung zugleich.

## Regeln
- **Gebäude `stable`:** Stufe 1–5 bei Signalfeuer 15/17/19/21/23. Kosten und Bauzeit wie ein normales Gebäude dieser Stufe.
  1 Rekrutieren und Verwalten (Begleiter bis Stufe 5), 2 Training (bis 10), 3 Ausrüstung herstellen (bis Blau, Training 15),
  4 Ausrüstung verbessern (bis Orange, Training 20), 5 höhere Entwicklung (Rot, Training 30, Stern 4 und 5).
- **Rekrutieren:** 1 Rekrutierungsschein je Versuch. Grün 50 %, Blau 33 %, Violett 14 %, Orange 3 %, spätestens der 50. Versuch
  ist legendär. Doppelte werden zu Fragmenten. Freischalten geht auch mit Fragmenten.
- **Stufen** kosten Futter und ab Stufe 5 Trainingsmaterial, **Sterne** (0–5) Fragmente. Allgemeine Fragmente passen zu jedem.
- **Drei passive Fähigkeiten:** ab Stufe 5, 10 und 20, stärker ab 15, 25 und 30.
- **Besondere Stärke** (seit 0.18.0, z. B. „Rudelführer“): wirkt dauerhaft, je Stern ein Zehntel mehr.
- **Spezialfähigkeit** (seit 0.18.0 zusätzlich, fester Wert, z. B. „Todesbiss“ 2 % Letalität): Der Spieler setzt sie im Stall ein. Sie wirkt eine Stunde für die Verteidigung und alle Trupps, die in
  dieser Zeit losziehen. 8 Stunden nach dem Einsetzen ist sie wieder bereit.
- **Ausrüstung:** 6 Plätze je Begleiter, fünf Farben, Verbesserungsstufen (4/8/12/16/20). Ab Stufe 10 und 20 ein Bonuswert, ab
  Violett ein zufälliger Zusatzwert, der sich neu auswürfeln lässt.
- **Wirkung:** Angriff = Kampfkraft; Letalität = mehr Verluste beim Gegner, gegen Dinos und um Vulkan, Nest und Höhle zählen 30 % davon als Angriff; Verteidigung und
  Gesundheit = weniger eigene Verluste, im eigenen Dorf stärkt Verteidigung die Verteidiger; dazu Marschgröße, Marschtempo,
  Sammelertrag und Jagdbeute. Jeder Wert ist gedeckelt (12–30 %).

## Technik
- `src/shared/companionRules.ts`: reine Regeln. `src/server/economyCompanions.ts`: Befehle. `activeCompanion` liefert den gewählten mit seiner Wirkung.
- Neues Feld `companions` im Server-Buch. Es entsteht nur auf dem Server und wird nie aus dem Browser übernommen.
- Jeder Trupp speichert `companion: { id, skill, bonus }`. Der Bonus steht seit dem Losschicken fest.
- Futter, Material, Scheine und allgemeine Fragmente sind Gegenstände im Rucksack.

## Nachschub (nur mit Stall)
Tägliche Ration im Stall, Jagd (Leder), Sammeln (Steine), Wochenziele, Glutregen, Dodo-Jagd, Weltboss, Boss-Rallye.
Boss-Rallyes zählen höchstens fünfmal am Tag und nur mit mindestens 100 eigenen Soldaten (sie kosten keine Ausdauer).
Hat ein Begleiter alle Sterne, werden Doppelte zu allgemeinen Fragmenten; 10 davon lassen sich gegen 2 Trainingsmaterial tauschen.

## Prüfung vom 29.12.2026
Wirtschafts-Designer und Code-Prüfung sind eingearbeitet. Offen, weil es Bestehendes betrifft: Die dritte Stufe der Wochenziele
braucht alle 6 Ziele und damit eine Allianz. Offen ohne Eile: Tagesgrenze für Steine aus Sammelstellen, Hinweis „Höchstwert erreicht“.

## Modelle
Säbelzahntiger und Raptor nutzen die vorhandenen 3D-Modelle. Wolf, Bär, Mammut und Wildschwein bekommen einfache, im Code
gebaute Platzhalter und sind im Spiel als „vorläufiges Modell“ gekennzeichnet.

## Nachtrag 29.12.2026: Begleiter im Kampfbericht

Berichte zeigen die Begleiter beider Seiten, auch den des Gegners (wie schon die Helden). Gezeigt wird der Stand beim
Losschicken, bei der Dorfverteidigung der Stand im Kampf. Ältere Berichte haben keinen Begleiter und bleiben, wie sie waren.
