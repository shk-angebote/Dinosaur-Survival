# Kaya die Säbelzahnreiterin: neue bezahlte Heldin mit 3D-Modell

Stand: 15.12.2026. Entwurf, vom Auftraggeber in der Planung bestätigt. Gebaut ist noch nichts.

## Ziel

Eine neue legendäre Heldin, die man **nur im Shop** bekommt (kein Ziehen in der Heldenhöhle), und die im Heldenfenster als
**animierte 3D-Figur** erscheint. Ihre PvP-Fähigkeit macht alle Helden im Kampf stärker.

## Festgelegt (Entscheidungen des Auftraggebers)

- Name: **Kaya die Säbelzahnreiterin**, Seltenheit **legendär**, Rolle **Nahkampf**, Bonus **+16 % Fleisch- & Fell-Ausbeute**
  (vorhandener Bonus-Typ `meat_fur`, dafür muss keine Regel geändert werden).
- **Nicht ziehbar.** Freischalten, Sterne: nur mit **ihren eigenen Splittern** aus Shop-Paketen. **Allgemeine Splitter
  (auch Gold) gelten bei ihr nicht** (das prüft der Server). 10 eigene Splitter schalten sie frei (wie bei allen Helden).
- Stufen steigen weiter mit den allgemeinen Heldenerfahrungs-Items.
- **PvP-Fähigkeit 1 „Rudelführerin“:** alle Helden im Kampf bekommen **+5 % Schaden, plus 3 % je Fähigkeitsstufe** (5 bis 20 %).
  - Gilt nur bei PvP-Kämpfen (Vulkan, Dinonester, Angriffe auf Siedlungen), auch bei der Verteidigung. Nicht bei Jagd und Boss-Dinos.
  - Marsch / Einzelangriff: Alle Helden dieses Marsches (mit ihr) bekommen den Bonus auf ihre Heldenkraft.
  - **Rally: Alle Helden der ganzen Rally** bekommen ihn. Als Starter zählt sie immer, als Mitstreiter nur, wenn sie der
    Anführer-Held des Mitstreiters ist (wie bei den anderen Fähigkeiten).
  - Der Bonus wirkt auf den **Heldenanteil** der Kampfkraft, nicht auf die Truppen. Es gibt nur eine Kaya pro Spieler. Mehrere
    Kayas in einer Rally **stapeln nicht**, es zählt der höchste Wert.
- Ihre anderen Fähigkeiten (2 PvP, 3 PvE) im Stil der übrigen Helden.
- Preise der Shop-Pakete sind **Platzhalter**. Echte Bezahlung gibt es erst mit dem Hosting, bis dahin kauft man nur im Testbetrieb.

## Nicht Teil davon

Keine anderen Helden ändern, keine echte Bezahlung, kein Effekt bei PvE, keine neuen Regeln für Boni.

## Etappen (jede mit Test und Commit)

1. **Regeln und Server:** Kaya in `heroRules.ts` (Liste, Name, Rolle), Sperre für allgemeine Splitter bei ihr (Aufstieg und
   Umwandeln), nicht in den Ziehungs-Töpfen (Test). Shop-Pakete mit ihren Splittern in `offersCatalog.ts`, Gutschrift beim Kauf
   in `economyCommands.ts` (`shop_buy`). Tests mit Gegenprobe.
2. **Rudelführerin:** neue Datei `src/shared/heroAura.ts` (eine Quelle für Browser und Server), eingebaut in
   `volcanoSquadParts` (Vulkan, Nester, PvP-Angriff und -Verteidigung) und in die Rally-Rechnung (Teilnehmer melden Heldenkraft
   und Bonus, Rally rechnet den höchsten Bonus auf alle Heldenanteile). Tests mit Gegenprobe.
3. **Browser:** Eintrag in der Helden-Liste (Name, Geschichte, Bonus, 6 Fähigkeiten), Bild für Listen und Avatar (aus dem Modell
   gerendert), alle Texte in 8 Sprachen (`uiTextMisc`-Muster, Wächter-Tests). Gesperrt-Anzeige „Nur im Shop“, Splitter-Auswahl
   bei ihr ausgeblendet. Shop-Texte übersetzt.
4. **3D im Heldenfenster:** Modell als `public/assets/models/heroes/kaya.glb` (verkleinert, 24.000 Dreiecke), Lader und Anzeige
   nach dem Vorbild von `IcyDragonPreview.tsx`: dreht sich, spielt „Reiten“, Knopf „Kampf“. Lädt erst beim Öffnen. Ohne 3D-Fähigkeit
   des Geräts bleibt das Bild.
5. **Abnahme:** `npm run lint`, `npm test`, Spieltest in Testkopie (Paket kaufen, Heldenfenster öffnen, Kampf abspielen, Handy-Ansicht).

## Risiken

- Das Modell stammt aus einer eingefrorenen Sprungpose. Die Animation ist einfach und wirkt stilisiert. Kleine dunkle Flecken auf
  Sattel und Riemen. Datei ca. 5 MB, kann bei Bedarf kleiner werden.
- Pay-to-Win: Bonus ist begrenzt (max. 20 % auf den Heldenanteil, kein Stapeln). Nach dem Alpha-Test neu bewerten.
- Bei den anderen Helden wirken Fähigkeiten heute nur über ihre Stufen als Kampfkraft-Prozent, die beschriebenen Einzeleffekte
  gibt es nicht. „Rudelführerin“ ist die erste Fähigkeit mit eigenem, echtem Effekt. Die Texte der übrigen Fähigkeiten von Kaya
  beschreiben deshalb dasselbe wie bei den anderen Helden.

## Abnahme: so prüfst du Kaya selbst (Windows)

Stand: Etappe 1 bis 4 sind fertig. Der Testshop ist bei `npm run dev` automatisch an (kein echtes Geld). Preise sind Platzhalter.

1. **Server neu starten.** Das Fenster mit dem Server schließen (Strg+C), dann im Ordner `G:\Games\Ashvale Tribes\Dinosaur-Survival`: `npm run dev`. Ohne Neustart gelten die neuen Server-Regeln nicht.
2. **Browser neu laden** mit Strg+F5 auf `http://localhost:3000`, dann „Resume Camp“.
3. **Kaya im gesperrten Zustand ansehen:** unten „Helden“. Kaya hat eine Karte mit „Nur im Shop“ und 0/10. Antippen: Im Fenster steht „Nur im Shop erhältlich · 0/10 eigene Splitter · Allgemeine Splitter zählen nicht“, und es gibt keinen Knopf für die Heldenhöhle. Das 3D-Modell dreht sich, „Kampf“ spielt die Kampf-Animation.
4. **Paket kaufen:** im Dorf den Shop öffnen, Reiter „Spezial“, Paket „Kaya erwacht“ (14,99 € Platzhalter) kaufen. Es gibt 10 Splitter, 2 Ausrüstungskisten und 500 Helden-XP. Ein zweiter Kauf muss abgelehnt werden (1× pro Spieler).
5. **Freischalten:** zurück zu „Helden“, Kaya antippen, den Pfeil-Knopf unter den Sternen drücken. Kaya wird freigeschaltet (Level 1, Stern 1), die Splitter gehen auf 0.
6. **Sterne:** Im Shop „Kayas Splitter (klein)“ kaufen (10 Splitter, beliebig oft). Der Pfeil-Knopf muss die Stern-Teile füllen. Goldene allgemeine Splitter (aus „Helden-Reliquiar“) dürfen ihr dabei **nicht** helfen.
7. **Rudelführerin:** im Tab „Skills“ steht „Rudelführerin“ mit +5 % bei Stufe 1. Mit Malerei auf Stufe 2 steigt der Wert auf +8 % (je Stufe +3 %, höchstens +20 % bei Stufe 6).
8. **Wirkung im Kampf:** einen Marsch zum Vulkan mit Kaya und einem zweiten Helden schicken. Die Kampfkraft des Trupps muss höher sein als ohne Kaya (Heldenanteil +5 % bis +20 %). Gegen normale Dinos (Jagd) gibt es **keinen** Aufschlag.
9. **Nicht ziehbar:** in der Heldenhöhle viele Knochen einsetzen. Kaya darf nie erscheinen.

Meldest du etwas, das anders aussieht, bitte mit Schritt-Nummer und Bildschirmfoto.
