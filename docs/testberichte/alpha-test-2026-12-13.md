# Alpha-Testbericht: Mehrspieler-Test vom 13.12.2026

Getestet in einer Spielkopie mit zwei Gast-Spielern (A und B) am eigenen Server. Dein Spielstand wurde nicht angefasst, am Spiel wurde nichts geändert. Beide Spieler hatten für den Test Signalfeuer Stufe 8, 500 Soldaten und gefüllte Lager (je ca. 60.000).

## Kurzfassung

Das Grundspiel und das Zusammenspiel zweier Spieler laufen. **Der Tausch von Rohstoffen in der Allianz ist aber fehlerhaft und lässt sich ausnutzen.** Das sollte vor allem anderen repariert werden.

## Funktioniert

| Bereich | Ergebnis |
|---|---|
| Bauen und Arbeiter zuweisen | Bauauftrag läuft, Kosten abgezogen |
| Truppen ausbilden | Auftrag läuft |
| Forschung | gestartet und abgeschlossen |
| Shop | Kauf bucht Saphire, bleibt nach dem Neuladen |
| Jagd | Sieg, Beute kommt an, der Dino wird für alle neu gesetzt |
| Sammeln | Trupp marschiert, holt Holz ab |
| Spieler sehen einander | Siedlungen und Märsche sichtbar, „Online 2“ |
| Allianz | Gründen, Beitreten, Mitgliederliste |
| Chat | Allianz-Chat und Welt-Chat in beide Richtungen |
| Rallye | Starten, Beitreten, Storno ohne Mitstreiter, Verspätete laufen heim, gemeinsamer Sieg mit Beute und Verlusten für beide |
| Neuladen | bei beiden Spielern alles noch da |
| Server-Neustart | mitten in einer Rallye: Rallye, Käufe, Forschung und Bauauftrag bleiben erhalten |

## Fehlerhaft

### Schwer (bitte zuerst)

1. **Ausgaben werden zurückerstattet.** Der Server übersieht Abzüge, die kleiner als etwa 1 % des Lagerbestands sind (bei 60.000 Holz: bis ca. 600), und stellt den alten Stand wieder her. Nachgewiesen bei der Spende ins Allianz-Lager (Lager steigt, Holz kommt nach 5 Sekunden zurück) und beim Bezahlen im Handelsforum. Folge: beliebig oft gratis spenden oder tauschen.
2. **Handelsforum: Der Ersteller bekommt nichts.** Nimmt B die Anfrage von A an, erhält B die angebotene Ware, bei A kommt die gewünschte Ware nicht an. Der Server bewegt bei diesem Handel selbst keine Rohstoffe, alles passiert nur im Browser.
3. **Handelsforum: Anfrage posten geht mit den Vorschlägen nicht.** Die Mengen 250, 500 und 1000 (500 ist voreingestellt) lehnt das Formular als ungültig ab. Gültig sind nur 10, 60, 110 … 510.
4. **Beispiel-Angebote wirken echt.** In jeder neuen Allianz stehen drei erfundene Gesuche („Pelzhändler Tarek“, „Jägerin Nala“, „Steinbruch-Ältester Gorak“), die man annehmen kann und die Rohstoffe aus dem Nichts geben.

### Mittel

5. **Rohe Textkürzel.** Im Code werden rund 150 Texte unter Namen abgefragt, die es nicht gibt. Im Spiel gesehen: Welt-Chat-Fenster (`chat.worldChat`, `chat.placeholderWorld`) und Allianz-Kopf (`alliance.subtitleNoAlliance`). Die meisten Fundstellen: Vulkan-Fenster (84), Postfach (14), Vulkan-Diagramm (14), Profil (12), Kampfkraft-Fenster (7), Chat (7), VIP-Meldungen (7). Nicht jede Stelle habe ich im Spiel angesehen.
6. **Sammeln: Anforderung gilt nicht.** Die Sammelstelle zeigt „St. 2 nötig“, trotzdem lassen sich Truppen der Stufe 1 mit „Direkt starten“ losschicken. Du müsstest entscheiden: Soll die Stufe wirklich Pflicht sein, oder ist die Anzeige falsch?

### Klein

7. Der Postfach-Knopf liegt über dem Sammel-Fenster und über der Marsch- bzw. Bauleiste.
8. Rallye-Meldungen sind ungenau: „Niemand ist der Rallye beigetreten“, obwohl jemand zu spät kam, und „Truppen & Beute erfolgreich eingebucht“ nach einem Storno.

## Hinweis zur Rallye (kein Fehler)

Wohnen zwei Mitglieder weit auseinander (hier ca. 4 Minuten Weg), ist eine 1-Minuten-Rallye nicht zu schaffen. Das Beitritts-Fenster zeigt Weg und Restzeit an.

## Nicht getestet

Google-Anmeldung, Vulkan, Heldenhöhle, Helden und Ausrüstung, Expeditionen, Erkundung, Postfach-Belohnungen, Handy-Ansicht, andere Sprachen als Deutsch.

## Nachtrag: Fehler 1 bis 4 behoben (13.12.2026)

Erneut mit zwei Spielern in einer Spielkopie geprüft:

- Spende ins Lager und Skill-Beitrag bleiben abgezogen.
- Handel: A zahlt 500 Stein und bekommt 250 Fell, B bekommt 500 Stein. Zurückziehen gibt die Hinterlegung zurück.
- Eine Anfrage mit 500 lässt sich im Fenster posten.
- Die erfundenen Händler sind entfernt, ebenso alte offene Anfragen ohne Hinterlegung.
- Signalfeuer-Hilfe beim Nachbarn kostet 20 Holz und bleibt abgezogen.

Neu gesehen (klein, noch offen): Im Handelsforum überlappen sich in der Anzeige „Dein Dorf-Lagerraum“ die Zahlen der vier Rohstoffe.

## Nachtrag: Fehler 5 behoben (13.12.2026)

161 fehlende Texte in allen 8 Sprachen ergänzt (`src/shared/i18nUiGaps.ts`), falsche Platzhalter wie `{cur}` korrigiert. Ein Test (`tests/uiTexts.test.ts`) meldet neue Lücken. Im Spiel angesehen: Vulkan-Fenster, Welt-Chat, Postfach (Deutsch).

Neu gesehen (offen): Ein neues Postfach enthält erfundene Beispiel-Berichte, einer davon mit abholbaren Rohstoffen und 2 Schamanen-Totems.
Behoben: Die Beispiel-Berichte samt Gratis-Belohnung werden nicht mehr angelegt und aus vorhandenen Postfächern entfernt (`tests/mailbox.test.ts`).

## Nachtrag: Punkt 6 entschieden (13.12.2026)

Die Truppenstufe beim Sammeln ist nur eine Empfehlung, keine Pflicht. Die Anzeige sagt jetzt „empfohlen“ statt „nötig“ bzw. „erforderlich“.

## Nachtrag: Punkte 7 und 8 sowie Handelsforum-Anzeige behoben (13.12.2026)

- Der Postfach-Knopf weicht Sammel-Fenster und Kartenleisten aus, die Marschleiste liegt darüber (im Spiel geprüft).
- Rallye: Storno-Text und Rückkehr-Meldungen stimmen jetzt, „Beute“ nur noch, wenn es welche gibt. Der Abholen-Knopf zeigte „Tribut einsammeln“, jetzt richtig. (Per Test geprüft, nicht im Spiel.)
- Handelsforum: Die Lagerzahlen überlappen nicht mehr (im Spiel geprüft).
