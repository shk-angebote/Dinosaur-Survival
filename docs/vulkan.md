# Vulkanschlacht (neuer Entwurf, 14.12.2026)

Stand: mit dem Auftraggeber abgestimmt. **Etappe 1 bis 4 sind gebaut** (Besetzungszeit, Nachfüllen mit Helden, Feuerfürst, Helden in Rallys, Allianz-Rally auf den Vulkan, Rally-Bonus-Fenster, die 4 Dinonester mit Einzelangriff und Allianz-Rally, die Dinoschwärme). Ersetzt die bisherige Regel
„wer am Ende drin sitzt, herrscht“.

## Ablauf

- Zeitplan unverändert: alle 4 Wochen, 6 Stunden (`src/shared/volcanoSchedule.ts`).
- Angriff auf den Vulkan allein oder als Allianz-Rally.
- **Besetzungszeit** wird über die 6 Stunden addiert: für die Allianz, ohne Allianz für den Spieler.
  Die meiste Zeit gewinnt, bei Gleichstand die Seite, die am Ende drin sitzt.
  Hat niemand den Vulkan besetzt, gibt es keinen Feuerfürsten.

## Wächter

- Zu Beginn jeder Schlacht halten neutrale Wächter den Vulkan und die vier Nester.
  Sie sind so stark wie ein Dino der Karte: das Nest wie ein Stegosaurus Stufe 9 (1.701.778),
  der Vulkan wie ein Ankylosaurus Stufe 15 (7.711.310). Zahlen in `src/shared/volcanoGuardians.ts`.
- Zum Vergleich: Ein voller Marsch schafft mit gleich hoher Taverne um Signalfeuer 10 etwa 0,9 Mio., um Signalfeuer 15 etwa 4 Mio., um Signalfeuer 20 etwa 10 Mio.
  Ein Nest fällt also einem guten Einzeltrupp, der Vulkan in der Regel einer Rallye.
- Angriffskraft zählt voll. Die alten Grenzen (250.000 allein, 2,5 Millionen als Rallye) sind seit dem 28.12.2026 weg,
  weil der Server die Kraft selbst rechnet.
- Der Caldera-Kriegsrat (Allianz-Forschung) gibt an der Zitadelle und an den vier Nestern +10 % Kampfkraft je Stufe,
  der Gemeinsame Drillplatz +4 % je Stufe in jedem Kampf.
- Zum Testen allein: `VOLCANO_EASY=true` macht die Wächter hundertmal schwächer (nicht im Live-Betrieb), dazu `VOLCANO_BATTLE_NOW=true`.

## Feuerfürst

- Ohne Allianz: der Spieler selbst.
- Mit Allianz: der **Allianzanführer wählt ein Mitglied** (auch sich selbst).
  Solange er nicht gewählt hat, trägt er den Titel selbst. Er kann **einmal** wählen.
- Der Feuerfürst hat 4 Wochen den bisherigen Kampfbonus (+15 %).
- Er kann im Profil den Marschskin „Magmadrache des Feuerfürsten“ wählen (sonst gesperrt): für alle sichtbar, +1,5 % Tödlichkeit in Anzeige und Kämpfen, bis zur nächsten Krönung.
- Ebenso nur er: der Siedlungsskin „Lava-Zitadelle“ (Dorf und Weltkarte, für alle sichtbar, ohne Bonus).

## Besatzung und Nachfüllen

- Platz in der Besatzung: Rally-Größe des Eroberers, ohne Allianz seine Marschgröße.
- Mitglieder derselben Allianz greifen nicht an, sondern füllen nach.
  Jeder behält seine Truppen; Verluste treffen alle anteilig.
- Wer nachfüllt, schickt Helden mit (siehe unten).
- Nach dem Event gehen alle Truppen heim.
- Die Allianz-Boni (Produktion, Marschtempo) der Siegerseite gelten 4 Wochen,
  fest auf dem höchsten Stand, den ihre Besatzung während der Schlacht erreicht hat.

## Helden in Rallys und beim Nachfüllen

- Jeder Teilnehmer kann Helden mitschicken (höchstens 3), in Rallys und beim Nachfüllen.
- Vom Rallystarter bzw. Eroberer zählen **alle PvP-Fähigkeiten aller 3 Helden**.
- Von den **4 stärksten Mitstreitern** zählt je **eine** PvP-Fähigkeit, die erste des Startheldes.
- „Stärkster“ richtet sich nach der **Heldenkraft des Startheldes**.
- Bei Boss-Dino-Rallys gilt dasselbe mit den PvE-Fähigkeiten.
- Die Marschgröße eines Teilnehmers richtet sich nach den Helden, die er mitschickt.
- Ein Held kann nur an einem Ort sein.

## Dinonester

- 4 Nester rund um den Vulkan, einnehmbar wie er selbst (allein oder Rally).
- Gehört ein Nest einer anderen Seite als der Vulkan, fliegt alle 30 Sekunden ein Dinoschwarm
  auf den Vulkan und verwundet Truppen in Höhe von 0,25 % der Besatzungsgröße
  (4 feindliche Nester: eine volle, nicht nachgefüllte Besatzung ist nach rund 50 Minuten weg).
- Die neutralen Wächter werden nicht getroffen.
- Verwundete wie bei heutigen Vulkanverlusten (Krankenzelt, bei vollem Zelt Friedhof).

Alle Zahlen sind Startwerte zum Nachjustieren.

## Etappen

1. Besetzungszeit, Feuerfürst und Nachfüllen
2. Rallys auf den Vulkan
3. Nester auf der Weltkarte
4. Dinoschwärme
