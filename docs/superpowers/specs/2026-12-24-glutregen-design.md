# Glutregen (Ereignis auf der Weltkarte)

Stand: 24.12.2026. Vom Auftraggeber am 24.12.2026 freigegeben, samt der geänderten Stein-Menge (siehe „Belohnung“). Bauplan: `docs/superpowers/plans/2026-12-24-glutregen-etappe1.md`.

## Worum es geht
Allein kann man auf der Weltkarte heute jagen und sammeln, aber ein gemeinsamer Termin für die ganze Welt fehlt: Der erste Vulkankampf ist in beiden Welten erst am 13.02.2027. Der Glutregen füllt diese Lücke: Zweimal am Tag schleudert der Vulkan glühende Brocken auf die Karte, und jeder Spieler schickt Trupps los, um sich welche zu holen.

## Ziele
- Feste Termine, zu denen sich der Blick auf die Karte lohnt.
- Allein spielbar, ab dem ersten Helden oder Soldaten, auch im Startgebiet.
- Fair für kleine Spieler: kein Kampf, gleiche Gegenstände für jeden.
- Zeiten, Orte und Belohnungen bestimmt der Server.

## Nicht dabei
- Kein Kampf um Brocken, keine Rangliste, keine Allianz-Wertung.
- Keine neuen Gegenstände, keine Saphire, keine Dodo-Runensteine (die bleiben ein Grund für die Dodo-Jagd).
- Kein „großer Glutregen“ am Wochenende und keine Ankündigung auf Discord. Beides lässt sich später ergänzen.

## Ablauf
1. **Wann:** Täglich um 12:00 und 19:00 Uhr deutscher Winterzeit (11:00 und 18:00 UTC, im Sommer also 13:00 und 20:00 Uhr), jeweils eine Stunde, in allen Welten gleichzeitig. So passt mittags oder abends fast jedem ein Termin. Der Vulkankampf (alle 4 Wochen samstags, 13 bis 19 Uhr) liegt genau dazwischen.
2. **Wo:** Zufällig in allen offenen Gebieten. Nie im Nebel, nie im roten Vulkanbereich, nie auf Höhlen, Nestern oder Stammeslagern, mit Abstand zu Dörfern, Dinos und Sammelstellen. Ein Marsch dauert selbst quer über die Karte höchstens rund 4 Minuten, weit weg zu wohnen ist also kein Nachteil.
3. **Wie viele:** 10 Brocken plus 2 je aktivem Spieler (letzte 7 Tage, ohne Testbots), höchstens 120. Bis 10 aktive Spieler reicht es für alle, darüber wird es ein Wettlauf.
4. **Einsammeln:** Wie beim Sammeln mit mindestens einem Helden oder Soldaten und einem freien Marsch. Wer zuerst einen Trupp losschickt, hat den Brocken sicher. So läuft niemand umsonst, und es gibt keinen Kampf. Der Feuerring bleibt bestehen. Die Bergung dauert für jeden 2 Minuten.
5. **Grenze:** Höchstens 3 Brocken pro Spieler und Glutregen, gezählt beim Losschicken. Wer zwei Charaktere hat, darf mit jedem 3 holen, die beiden sind ja überall unabhängig.
6. **Ende:** Nach einer Stunde verschwinden die übrigen Brocken. Wer vorher losgeschickt hat, bekommt seine Beute.

## Belohnung

| Belohnung | Pro Brocken |
|---|---|
| Stein | sicher, 10 Minuten der eigenen Stein-Produktion, mindestens 400 |
| Splitter-Amethyst | sicher, 3 Stück |
| Vulkanasche | 50 % Chance auf 1, höchstens 3 am Tag |
| Urzeit-Amethyst | 25 % Chance auf 1 |
| 5-Min.-Beschleuniger | 20 % Chance auf 1 |
| Goldener Knochen | 10 % Chance auf 1 |

Jeder bekommt alles ganz, egal wie groß der Trupp ist. Die normale Zusatzbeute beim Sammeln (Knochen, Helden-XP) gibt es hier nicht.

**Geändert: Stein.** Vorgeschlagen waren bis zu 400 Stein, begrenzt durch die Tragekraft. Nachgerechnet ist das fast nichts: Ein voll besetzter Steinbruch macht 400 Stein auf Stufe 5 in gut 3 Minuten, auf Stufe 10 in einer Minute. Deshalb wächst die Menge jetzt mit der eigenen Produktion, wie bei den Wochenzielen. Das sind auf Steinbruch-Stufe 5 rund 1.200 und auf Stufe 10 rund 4.100 Stein pro Brocken.

**Vergleich mit dem Tagesverdienst** (für jemanden, der beide Regen voll mitnimmt, also 6 Brocken):

| | Glutregen am Tag | Zum Vergleich |
|---|---|---|
| Stein | 60 Minuten Produktion | 4 % der Tagesproduktion |
| Ausrüstungs-XP aus Amethysten | im Schnitt 330 | eine gewonnene Jagd im Startgebiet: 64 bis 150 |
| Vulkanasche | im Schnitt 2,5 | Erkundung 8 bis 22 am Tag, Expeditionen höchstens 15 |
| Goldene Knochen | im Schnitt 0,6, also rund 4 pro Woche | alle Wochenziele zusammen 2 pro Woche; Sammelstellen ab Stufe 5 (nur außerhalb des Startgebiets) 18 % Chance je Fahrt |
| 5-Min.-Beschleuniger | im Schnitt 1,2 | 1 je Ausbau des Signalfeuers |

Der Glutregen ist damit ein spürbarer Zuschlag, macht aber keine andere Quelle überflüssig. Alle Zahlen sind Startwerte.

## So sieht es aus
- **Karte:** Dunkler Fels mit glühenden Rissen, der beim Erscheinen vom Himmel fällt. Auf der Übersichtskarte ein orangefarbener Punkt. Vergebene Brocken sind als solche zu erkennen.
- **Leiste** oben auf der Weltkarte, nur während des Regens:

```
Glutregen · noch 42:10 · Brocken 1 von 3       [ Zum nächsten Brocken ]
```

- **Fenster** beim Antippen:

```
Glutbrocken                                     [X: 312, Y: 908]
Sicher:     1.206 Stein · 3 Splitter-Amethyste
Mit Glück:  Vulkanasche 50 % · Urzeit-Amethyst 25 %
            5-Min.-Beschleuniger 20 % · Goldener Knochen 10 %
Marsch 1:08 · Bergung 2:00 · du darfst noch 2 holen
[ Trupp wählen ]   [ Direkt starten ]
```

- **Rückkehr:** Eine Meldung zählt alles auf, was der Trupp mitbringt.
- **Ankündigung:** Eintrag im Eventkalender („Nächster Glutregen“ und „Glutregen läuft“) und beim Start eine Nachricht in „Server Ereignisse“.
- **Name:** „Glut“ heißt im Spiel schon das Feuer des Signalfeuers. Die Brocken füllen es nicht auf, deshalb zeigt das Fenster genau, was drin ist.

## Ansätze
- **A (empfohlen): Eigene Brocken, vorhandene Sammel-Märsche.** Die Brocken sind neue Ziele auf der Karte. Marsch, Truppwahl und Abholen gibt es schon. 2 Etappen.
- **B: Vorhandene Steinstellen glühen eine Stunde lang und geben mehr.** Nur etwa 1 Etappe, aber es fällt nichts vom Himmel, es gibt nicht mehr Ziele als sonst, und um die Stellen wird weiter gekämpft.
- **C: Antippen und sofort mitnehmen.** Am einfachsten, aber ohne Trupp. Das widerspricht der Regel „Sammeln braucht Held oder Soldat“, und ein Schummelprogramm hätte in Sekunden alles.

## Für die Umsetzung
- Alle Zahlen und die Zeitrechnung in `src/shared/fireRain.ts` (nicht `ember`, das steht im Code schon für die Glut des Signalfeuers).
- Brocken als eigene Liste im Weltstand, getrennt von `nodeWorld`, damit sie nicht als normale Stellen zählen, nachwachsen oder umziehen. Die Liste übersteht einen Neustart mitten im Regen.
- Start und Abholen über die vorhandenen Befehle `gather_start` und `gather_collect`. Beute und Zeiten stehen schon beim Start im Wirtschaftsbuch fest, ein Trupp geht deshalb nie verloren.
- Zähler für 3 Brocken je Regen und 3 Asche je Tag im Wirtschaftsbuch. Der Asche-Zähler ist getrennt von dem der Expeditionen.
- Ein geborgener Brocken zählt als Sammelauftrag für die Wochenziele. Tempo-Items wirken auf Hin- und Rückweg.
- Im Fenster kein Stufen-Bonus und kein Rückruf-Knopf, weil der Server beides beim Sammeln nicht kennt.
- Testbots lassen die Brocken liegen und zählen nicht als aktive Spieler: Gezählt werden gespeicherte Spielstände, und die legt nur der Browser an. (Berichtigt am 24.12.2026. Hier stand, die Bots zählten beim Wachsen der Welt mit. Das stimmt nicht.) Neue Dörfer entstehen nicht auf einem Brocken.
- Schalter `FIRE_RAIN=now` (nur lokal: es regnet sofort) und `FIRE_RAIN=off` (Notaus).
- Tests für Regeln und Serverlogik, Texte in allen 8 Sprachen, `docs/api.md`, Patchnote.

## Etappen
1. **Server:** Zeiten, Orte, Losschicken, Belohnung, Grenzen, Tests. Im Spiel ist davon noch nichts zu sehen.
2. **Spiel:** Karte, Leiste, Fenster, Kalender, Nachricht, Übersetzungen, Patchnote.

Jede Etappe wird einzeln freigegeben, getestet und mit einem Commit gesichert. Auf die Live-Welten kommt der Glutregen erst nach dem Test durch den Auftraggeber.

## So prüft der Auftraggeber es
Nach Etappe 2 lokal mit dem Testschalter starten, dann regnet es sofort. Prüfen: Brocken und Leiste sind auf der Weltkarte zu sehen, ein Trupp bringt Stein und Amethyste zurück, der vierte Brocken wird abgelehnt, und der Kalender zeigt den nächsten Termin.

## Für später (Brainstorming vom 24.12.2026)
Höhlen erforschen, fremde Stämme in den drei Lagern, Herdenzug, Weltboss.
