# Helden-Fähigkeiten

Stand: 28.12.2026. Jeder der 10 Helden hat drei PvP-Fähigkeiten und drei für Dinojagd und Wildnis. Bis Patch 0.12.5 gaben sie nur
allgemein etwas Kampfkraft. Seitdem tut jede genau das, was ihr Text sagt.

**Eine Quelle für alles:** Wirkung und Zahlen stehen in `src/shared/heroSkills.ts` (Tabelle `HERO_SKILLS`). Der Server rechnet
damit, die Vorschau im Browser auch, und die Texte in 8 Sprachen (`src/shared/i18nHeroSkills.ts`) nehmen ihre Zahlen von dort.
Wer eine Zahl ändert, ändert also Wirkung und Text zugleich.

## Regeln

- Eine Fähigkeit wirkt in jedem Trupp, in dem ihr Held mitzieht. Gesperrte Helden wirken nicht.
- **Allgemeiner Zuschlag, wie bisher:** Jede Stufe über 1 gibt dem Helden 120 Kampfkraft und dem ganzen Trupp +2,5 % gegen Spieler
  (PvP-Fähigkeiten) oder +2 % gegen Dinos (Dinojagd-Fähigkeiten). In Rallyes zählt dieser Zuschlag vom Starter ganz und von vier
  Mitstreitern je die erste Fähigkeit des Startheldes.
- **Eigene Kraft zählt zu X %:** gilt nur für die Kraft dieses einen Helden, nicht für den Trupp. Gegen Dinos nur bei seiner Beute.
- **Weniger Verluste:** Mehrere Helden wirken nacheinander, zusammen höchstens 60 % weniger. Die Forschung „Schildwall“ kommt dazu.
- **Mehr vom Sammeln:** Die Stelle verliert nicht mehr als sonst, der Trupp bringt mehr heim.
- **Kürzerer Marsch:** höchstens die Hälfte. Gilt nur zu Dinos, Sammelstellen, Glutbrocken und Dino-Höhlen, nicht bei Angriffen,
  am Vulkan und in Rallyes.
- **Angriff und Verteidigung:** nur beim Kampf um Siedlungen und Allianz-Bauwerke, nicht am Vulkan, an Nestern und in Dino-Höhlen.
- **PvP** heißt: Vulkan, Dinonester, Kampf um die Dino-Höhlen, Angriffe auf Siedlungen und Bauwerke, umkämpfte Sammelstellen.
  **Dinojagd** heißt: Jagd, Boss-Rallyes, Erkundung und die Kammern der Dino-Höhlen.
- „Rudelführerin“ von Kaya hat eigene Regeln, siehe `docs/kaya.md`.

## Alle 60 Fähigkeiten

### Rexar

| Fähigkeit | Wirkung auf Stufe 1 | auf Stufe 6 |
|---|---|---|
| Horn-Ansturm (PvP) | Im Kampf gegen Spieler verliert der Trupp 25% weniger Soldaten. | 50% |
| Glutreiter-Panzer (PvP) | Im Kampf gegen Spieler sind die Dinoreiter des Trupps 14% stärker. | 34% |
| Konterklaue (PvP) | Bei der Verteidigung von Siedlung und Allianz-Bauwerken ist der Trupp 11% stärker. | 26% |
| Rudel-Hohn (Dinojagd) | Im Kampf gegen Dinos verliert der Trupp 14% weniger Soldaten. | 34% |
| Caldera-Bollwerk (Dinojagd) | Von Sammelstellen bringt der Trupp 12% mehr Holz und Stein heim. | 32% |
| Last-Packtier (Dinojagd) | Von Sammelstellen bringt der Trupp 15% mehr Rohstoffe heim. | 40% |

### Aurelia

| Fähigkeit | Wirkung auf Stufe 1 | auf Stufe 6 |
|---|---|---|
| Vulkan-Salve (PvP) | Im Kampf gegen Spieler schlägt dieser Held mit 215% seiner Kampfkraft zu. | 390% |
| Präzisionsgesang (PvP) | Im Kampf gegen Spieler sind die Steinschleuderer des Trupps 11% stärker. | 26% |
| Rauchvorhang (PvP) | Im Kampf gegen Spieler verliert der Trupp 10% weniger Soldaten. | 25% |
| Schwachstellen-Rune (Dinojagd) | Im Kampf gegen gepanzerte Dinos (Stegosaurus, Triceratops, Ankylosaurus) schlägt dieser Held mit 205% seiner Kampfkraft zu. | 380% |
| Flammen-Weisheit (Dinojagd) | Verkürzt den Marsch zu Dinos um 7%. | 17% |
| Rohstoff-Gabe (Dinojagd) | Von der Dinojagd bringt der Trupp 12% mehr Rohstoffe heim. | 32% |

### Kaya

| Fähigkeit | Wirkung auf Stufe 1 | auf Stufe 6 |
|---|---|---|
| Rudelführerin (PvP) | Stärkt die Heldenkraft aller Helden im Marsch oder in der Rallye im PvP um +5%. | 20% |
| Reißzahn-Sprung (PvP) | Im Kampf gegen Spieler schlägt dieser Held mit 180% seiner Kampfkraft zu. | 330% |
| Peitschenknall (PvP) | Beim Angriff auf Siedlungen und Allianz-Bauwerke ist der Trupp 9% stärker. | 24% |
| Jagdinstinkt (Dinojagd) | Im Kampf gegen Raubsaurier (Compsognathus, Velociraptor, Dilophosaurus, Spinosaurus, T-Rex) schlägt dieser Held mit 114% seiner Kampfkraft zu. | 134% |
| Fährtenleserin (Dinojagd) | Von der Dinojagd bringt der Trupp 12% mehr Fleisch und Fell heim. | 32% |
| Säbelzahn-Gefährte (Dinojagd) | Verkürzt den Marsch zu Dinos um 6%. | 16% |

### Valkor

| Fähigkeit | Wirkung auf Stufe 1 | auf Stufe 6 |
|---|---|---|
| Hornwall (PvP) | Im Kampf gegen Spieler sind die Keulenschwinger des Trupps 19% stärker. | 39% |
| Bollwerk-Front (PvP) | Bei der Verteidigung von Siedlung und Allianz-Bauwerken ist der Trupp 11% stärker. | 26% |
| Basalt-Erschütterung (PvP) | Im Kampf gegen Spieler verliert der Trupp 9% weniger Soldaten. | 24% |
| Stampfer-Schutz (Dinojagd) | Im Kampf gegen Dinos verliert der Trupp 16% weniger Soldaten. | 36% |
| Großwild-Spur (Dinojagd) | Im Kampf gegen gepanzerte Dinos (Stegosaurus, Triceratops, Ankylosaurus) schlägt dieser Held mit 114% seiner Kampfkraft zu. | 134% |
| Schwere Fracht (Dinojagd) | Von Sammelstellen bringt der Trupp 14% mehr Stein heim. | 34% |

### Zara

| Fähigkeit | Wirkung auf Stufe 1 | auf Stufe 6 |
|---|---|---|
| Fokus-Schuss (PvP) | Im Kampf gegen Spieler schlägt dieser Held mit 190% seiner Kampfkraft zu. | 340% |
| Schnellschuss (PvP) | Im Kampf gegen Spieler sind die Steinschleuderer des Trupps 9% stärker. | 24% |
| Ausweichrolle (PvP) | Im Kampf gegen Spieler verliert der Trupp 8% weniger Soldaten. | 18% |
| Sturzflug-Kiesel (Dinojagd) | Im Kampf gegen flinke Dinos (Compsognathus, Velociraptor, Dilophosaurus) schlägt dieser Held mit 178% seiner Kampfkraft zu. | 318% |
| Nest-Plünderung (Dinojagd) | Von der Dinojagd bringt der Trupp 14% mehr Fleisch heim. | 34% |
| Rückzugs-Eile (Dinojagd) | Verkürzt den Rückweg von Dinos und Sammelstellen um 9%. | 24% |

### Brak

| Fähigkeit | Wirkung auf Stufe 1 | auf Stufe 6 |
|---|---|---|
| Erdbeben-Schwung (PvP) | Im Kampf gegen Spieler schlägt dieser Held mit 222% seiner Kampfkraft zu. | 382% |
| Arena-Zorn (PvP) | Beim Angriff auf Siedlungen und Allianz-Bauwerke ist der Trupp 12% stärker. | 32% |
| Stammes-Bollwerk (PvP) | Bei der Verteidigung von Siedlung und Allianz-Bauwerken ist der Trupp 11% stärker. | 26% |
| Alpha-Brecher (Dinojagd) | Im Kampf gegen Riesen (Spinosaurus, T-Rex) schlägt dieser Held mit 117% seiner Kampfkraft zu. | 142% |
| Beute-Schlächter (Dinojagd) | Von Sammelstellen bringt der Trupp 14% mehr Fleisch und Holz heim. | 34% |
| Aschepfad-Marsch (Dinojagd) | Verkürzt den Marsch zu Dinos, Sammelstellen und Dino-Höhlen um 9%. | 24% |

### Krag

| Fähigkeit | Wirkung auf Stufe 1 | auf Stufe 6 |
|---|---|---|
| Felsbrecher-Hieb (PvP) | Im Kampf gegen Spieler schlägt dieser Held mit 181% seiner Kampfkraft zu. | 311% |
| Eisenfaust (PvP) | Im Kampf gegen Spieler sind die Keulenschwinger des Trupps 7% stärker. | 17% |
| Basalthaut (PvP) | Im Kampf gegen Spieler verliert der Trupp 7% weniger Soldaten. | 17% |
| Knochen-Spalter (Dinojagd) | Im Kampf gegen gepanzerte Dinos (Stegosaurus, Triceratops, Ankylosaurus) schlägt dieser Held mit 169% seiner Kampfkraft zu. | 289% |
| Steinbruch-Ernte (Dinojagd) | Der Trupp sammelt Stein an Sammelstellen 12% schneller. | 32% |
| Geröll-Träger (Dinojagd) | Von Sammelstellen bringt der Trupp 12% mehr Stein heim. | 32% |

### Mira

| Fähigkeit | Wirkung auf Stufe 1 | auf Stufe 6 |
|---|---|---|
| Ablenkungsstein (PvP) | Im Kampf gegen Spieler schlägt dieser Held mit 157% seiner Kampfkraft zu. | 267% |
| Flinke Finger (PvP) | Im Kampf gegen Spieler sind die Steinschleuderer des Trupps 7% stärker. | 17% |
| Schluchten-Deckung (PvP) | Im Kampf gegen Spieler verliert der Trupp 7% weniger Soldaten. | 17% |
| Kiesel-Hagel (Dinojagd) | Im Kampf gegen flinke Dinos (Compsognathus, Velociraptor, Dilophosaurus) schlägt dieser Held mit 164% seiner Kampfkraft zu. | 284% |
| Kundschafter-Spur (Dinojagd) | Verkürzt den Marsch zu Sammelstellen und Dino-Höhlen um 9%. | 24% |
| Asche-Spurt (Dinojagd) | Der Trupp sammelt Rohstoffe an Sammelstellen 12% schneller. | 32% |

### Torv

| Fähigkeit | Wirkung auf Stufe 1 | auf Stufe 6 |
|---|---|---|
| Stumpfer Hieb (PvP) | Im Kampf gegen Spieler schlägt dieser Held mit 169% seiner Kampfkraft zu. | 289% |
| Wächter-Mut (PvP) | Im Kampf gegen Spieler sind die Keulenschwinger des Trupps 7% stärker. | 17% |
| Dickes Fell (PvP) | Im Kampf gegen Spieler verliert der Trupp 6% weniger Soldaten. | 16% |
| Stamm-Spalter (Dinojagd) | Im Kampf gegen alle Dinos schlägt dieser Held mit 114% seiner Kampfkraft zu. | 134% |
| Rodungs-Eifer (Dinojagd) | Der Trupp sammelt Holz an Sammelstellen 14% schneller. | 34% |
| Lastenbündel (Dinojagd) | Von Sammelstellen bringt der Trupp 12% mehr Holz heim. | 32% |

### Sera

| Fähigkeit | Wirkung auf Stufe 1 | auf Stufe 6 |
|---|---|---|
| Kollision (PvP) | Im Kampf gegen Spieler schlägt dieser Held mit 157% seiner Kampfkraft zu. | 267% |
| Zähigkeit (PvP) | Bei der Verteidigung von Siedlung und Allianz-Bauwerken ist der Trupp 9% stärker. | 24% |
| Rudel-Geist (PvP) | Im Kampf gegen Spieler verliert der Trupp 7% weniger Soldaten. | 17% |
| Echsen-Zähmung (Dinojagd) | Im Kampf gegen Dinos verliert der Trupp 11% weniger Soldaten. | 26% |
| Packtier-Gespann (Dinojagd) | Von Sammelstellen bringt der Trupp 14% mehr Rohstoffe heim. | 34% |
| Fell-Meisterin (Dinojagd) | Von der Dinojagd bringt der Trupp 12% mehr Fleisch und Fell heim. | 32% |

## So prüfst du es (Windows)

1. Server neu starten, Seite neu laden, unten auf „Helden“ tippen, einen Helden öffnen, Reiter „Skills“.
2. Eine Fähigkeit aufwerten: Die Zahl im Text steigt.
3. Auf der Weltkarte einen Dino antippen und denselben Trupp einmal mit und einmal ohne passenden Helden wählen: Kampfkraft und
   Marschzeit ändern sich sofort in der Anzeige.

Tests: `tests/heroSkills.test.ts`.
