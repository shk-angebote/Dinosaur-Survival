# CLAUDE.md – Übergabe für Claude Code (Projekt Ashvale Tribes)

Diese Datei wird von Claude Code automatisch gelesen. Sie fasst zusammen, was in der bisherigen Arbeit (im Chat) beschlossen, geändert und gefunden wurde. Stand: 11. Dezember 2026 (Übergabe vom Chat an Claude Code nach M2b-1).

## 1. Projekt

**Ashvale Tribes** ist ein 3D-Multiplayer-Aufbaustrategiespiel in einer prähistorischen Welt mit Dinosauriern (Spielprinzip ähnlich wie Whiteout Survival, aber eigene grafische Identität, isometrische 3D-Ansicht).

- Technik: Three.js, React 19, Vite, TypeScript/JavaScript, Express, WebSockets (`ws`), Firebase.
- Der Prototyp wurde mit Google AI Studio erstellt. **Er wird weiterentwickelt, nicht neu gebaut.**
- GitHub: https://github.com/shk-angebote/Dinosaur-Survival (Arbeitsbranch `alpha-0.1`, `main` steuert die Live-Seite https://dinosurvival.dpdns.org/ über GitHub Pages).
- Ziel: echtes **Crossplay** (Browser, Android, iOS, Steam) mit gemeinsamer Spielwelt. Veröffentlichungsreihenfolge: Alpha 0.1 Browser, Alpha 0.2 Android, Beta 0.5 iOS, Beta 0.8 Steam, Version 1.0 gemeinsam.
- **Langfristige Produktvision:** `docs/MASTERPLAN.md`. Vor der Planung neuer Funktionen den passenden Abschnitt lesen. Es ist ein Zielbild, kein Arbeitsauftrag.

## 2. Wer arbeitet hier, und wie? (verbindliche Regeln)

Der Auftraggeber ist **kein ausgebildeter Programmierer**. Deshalb:

1. Technische Dinge verständlich erklären, Fachbegriffe vermeiden, begründen, warum etwas nötig ist.
2. In **kleinen, nachvollziehbaren Schritten** arbeiten. Nicht mehrere kritische Systeme gleichzeitig ändern.
3. **Vor größeren Änderungen** Auswirkungen erklären und auf Freigabe warten. Grundlegende Architekturentscheidungen nie allein treffen, sondern Vor- und Nachteile nennen.
4. Kein unnötiger Neubau, keine großen unkontrollierten Umbauten, **keine bestehende Funktion ohne Zustimmung entfernen**.
5. **Keine Platzhalter als fertige Funktion ausgeben.** Ehrlich trennen zwischen: Fertig, Teilweise fertig, Nur visuell vorhanden, Platzhalter, Fehlerhaft, Nicht vorhanden. Fakten, Annahmen und Empfehlungen getrennt nennen.
6. **Kostenpflichtige Dienste oder Abonnements nie ohne ausdrückliche Zustimmung** aktivieren. Neue Pakete nur mit Begründung und Kostenangabe.
7. Bei größeren Aufgaben den **Aufwand in Etappen** nennen (der Auftraggeber arbeitet seit 11.12.2026 mit **Claude Pro**, nicht mehr mit API-Guthaben; Dollar-Schätzungen entfallen, Nutzungslimits beachten). Vor jeder größeren Aufgabe zuerst **einen** Plan zeigen und auf Freigabe warten, nicht mehrere Planungsrunden. Große Aufgaben in kleine Etappen mit Commit teilen. Zwischen Aufgaben `/clear` verwenden, große Dateien nur gezielt lesen.
8. Vor größeren Änderungen einen **Git-Commit** (wiederherstellbarer Stand). Auf `alpha-0.1` arbeiten, nicht auf `main`.
9. **Keine Zugangsdaten, API-Schlüssel oder `.env`-Dateien in Git.** `data/` ist absichtlich nicht in Git (enthält die lokale Welt und `data/.session-secret`).
10. Bestehende Spielstände und Daten dürfen nicht unbeabsichtigt verloren gehen.
11. Jede wichtige Änderung **testen** (`npm run lint`, `npm test`, Spiel im Browser anspielen) und dem Auftraggeber sagen, wie er sie selbst prüfen kann (Windows, einfache Schritte).
12. Antworten auf Deutsch.
13. **Agenten:** In `~/.claude/agents` liegen Fach-Agenten (u. a. Wirtschafts-Designer, Spieldesigner, Level-Designer, Erzähler, Audio, Code Reviewer, Sicherheit). Bei fachlichen Fragen (Balance, Level, Sicherheit, Erzählung, Architektur) einen passenden Agenten **empfehlen und vor dem Start nachfragen**. Nie ungefragt starten (kostet Nutzungslimit). Agenten nur lesen und bewerten lassen, Änderungen am Code weiter in kleinen Schritten nach Freigabe.

Der Auftraggeber testet **allein**, es gibt keine fremden Spieler, deren Daten erhalten bleiben müssten.

## 2a. Arbeitsordner (wichtig)

- **Arbeitsordner ist der Git-Klon `G:\Games\Ashvale Tribes\Dinosaur-Survival`, Branch `alpha-0.1`.** Der Ordner `G:\Games\Ashvale Tribes\alpha-0.1` (aus dem ZIP) ist nur noch eine Sicherheitskopie ohne Git, dort wird nicht gearbeitet.
- `main` ist das Live-Spiel (GitHub Pages) und darf nicht verändert werden. `git push` ist in den Claude-Code-Einstellungen gesperrt. Hochladen macht der Auftraggeber selbst.
- Vor jeder Arbeit mit `git branch --show-current` prüfen: Es muss `alpha-0.1` sein.

## 3. Verbindliche Entscheidungen

- **Der eigene Spielserver (`server.ts`) ist die zentrale Datenschicht.** Firebase bleibt für die Anmeldung (Google, Gast). Ob Firestore als Datenbank dahinter dient, wird erst mit dem Hosting entschieden (Aufgabe 5b/6).
- **Unity ist nicht geplant.** Crossplay läuft über Web-Technik (Capacitor für Android/iOS, Electron oder Tauri für Steam). Noch nicht festgelegt, vor dem Start von Alpha 0.2 prüfen.
- **Android-App (Entscheidung des Auftraggebers):** Zum Testen lädt die APK die Spieloberfläche direkt vom eigenen Server (Updates ohne neue APK). Für die Store-Versionen wird die Oberfläche fest eingebaut. Das Spiel muss nur mit Internet funktionieren. Voraussetzung: Hosting mit https.
- **Erst lokal weiterarbeiten.** Hosting/Datenbank-Wahl ist verschoben (Weg 1: nur lokal, keine Hosting-Kosten). Kein kostenpflichtiger Dienst ohne Zustimmung.
- **Nur online spielbar (Entscheidung 11.12.2026, Anti-Cheat):** Ist der Spielserver nicht erreichbar, soll das Spiel nicht spielbar sein (Sperr-/Pausenbildschirm mit „Erneut versuchen“). Folge: Die statische Live-Seite braucht dann einen gehosteten Server (Aufgabe 6), bis dahin nur lokal spielen. Ein Build-Schalter `VITE_ALLOW_OFFLINE=true` erlaubt Offline-Spiel für Entwicklung und Live-Seite.
- Spielregeln gehören langfristig **auf den Server**. Der Browser darf keine verbindlichen Werte bestimmen (Ressourcen, Kämpfe, Bauzeiten, Produktion).

## 4. Befehle (Windows, Ordner `G:\Games\Ashvale Tribes\Dinosaur-Survival`)

| Zweck | Befehl |
|---|---|
| Installieren | `npm install --legacy-peer-deps` (ohne die Option gibt es einen `ERESOLVE`-Konflikt bei `esbuild`; der GitHub-Ablauf nutzt dieselbe Option) |
| Spiel und Server starten | `npm run dev` (startet `tsx server.ts`, Adresse `http://localhost:3000`) |
| Typprüfung | `npm run lint` (`tsc --noEmit`) |
| Automatische Tests | `npm test` (Node-Testläufer über `tsx`, `tests/**/*.test.ts`; mit dem Paket M2b-1 erwartet: 144 Tests bestanden) |

Hinweise: Windows fragt beim ersten Start wegen der Firewall. Der Server lauscht auf `0.0.0.0`, lokal reicht „Abbrechen“. Das Fenster, in dem der Server läuft, muss offen bleiben.

## 5. Architektur in Kürze

**Drei Schichten laufen nebeneinander:**

1. **Spiel im Browser:** fast die gesamte Spiellogik steckt in `src/game/gameRuntime.js` (**ca. 24.400 Zeilen, reines JavaScript**). Spielstand im Browserspeicher (`localStorage`). 3D-Ansichten: `src/village3d.ts` (Dorf), `src/worldmap3d.ts` (Weltkarte). Oberfläche: React-Komponenten in `src/components/`.
2. **Spielserver `server.ts` (ca. 3.300 Zeilen):** Express plus WebSocket (`/ws`), rund 60 Schnittstellen (Weltkarte, Siedlungen, Märsche, Chat, Handel, Vulkan, Allianzen, Gruppenangriffe). Beschrieben in `docs/api.md`. Hilfsmodule in `src/server/` (`worldStore.ts`, `worldPersistence.ts`, `firebaseTokenVerifier.ts`, `requestGuards.ts`, `economy.ts`, `economyShadow.ts`, `economyShadowTracker.ts`, `economyAuthority.ts`).
3. **Firebase/Firestore direkt aus dem Browser:** `src/services/firebaseClient.ts` schreibt Siedlungen, Märsche, Chat, Handel; Regeln in `firestore.rules`. **Zweiter, paralleler Datenweg zum Server** (soll mit Aufgabe 12 abgeschafft werden).

**Gemeinsamer Code (Server und Browser):** `src/shared/` (`buildingRules.ts`, `economySim.ts`, `weather.ts`, `gameEngine.ts`, `gameConfig.ts`, `apiTypes.ts`, `rallyEngine.ts`, `allianceConfig.ts`, Übersetzungen `i18n*.ts`). Das soll die einzige Quelle der Spielregeln werden. **Stand: Gebäude-Regeln (Kosten, Bauzeit, Produktion pro Arbeiter, Arbeiter- und Bewohner-Grenzen) stehen seit M1 Teil 2 in `buildingRules.ts`, die Produktionsrechnung und die Tick-Schritte (Ressourcen, Glut, Moral, Bevölkerung) seit M1 Teil 3 in `economySim.ts`. Beide werden von Browser und Server benutzt.** Alle anderen Regeln (Wetter, Truppen, Forschung, Inventar, Kampf, Ausdauer) stehen noch im Browser (`gameRuntime.js`, `staminaAndResources.js`) und müssen noch umziehen. Davor galt `gameConfig.ts` fälschlich als Quelle der Wahrheit, seine Zahlen wichen in 395 von 400 Baukosten-Werten vom echten Spiel ab.

**Client-Zugriff auf den Server:** `src/services/gameApiClient.ts`, `src/multiplayerBridge.ts` (ca. 3.200 Zeilen, Verbindung zwischen Spiel und Server).

**Spieluhr:** Im Client-Code **immer `gameNow()` aus `src/game/gameClock.ts` statt `Date.now()` verwenden** (Serverzeit statt Geräteuhr). Ausnahmen: `src/services/firebaseClient.ts` (Firestore-Regeln prüfen `request.time`), `src/services/localAllianceStore.ts`, kleine Bedienanimationen (`SwipeableTabStrip.tsx`), `App.tsx` (nonce).

## 6. Stand der Arbeit (Aufgaben aus dem Entwicklungsplan)

Der Plan hat die Aufgaben 1–15 (Etappe 1: 1–8, Etappe 2: 9–12, Etappe 3: 13–15).

| Aufgabe | Inhalt | Stand |
|---|---|---|
| 1 | Branch `alpha-0.1` auf GitHub | erledigt |
| 2 | Spiel lokal starten, Testliste | erledigt (alle 11 Punkte vom Auftraggeber als „funktioniert“ gemeldet: Start, Bauen, Verbessern, Ressourcen, Neuladen, Forschung, Truppen, Dino-Jagd, Weltkarte, Mehrspieler-Anzeige, Allianz) |
| 3 | **Gast-Sicherheitslücke**: Gast-Kennung konnte ohne Nachweis übernommen werden. Jetzt gibt der Server einen Wiederherstellungsschlüssel aus (`firebaseTokenVerifier.ts`, `/api/v1/auth/guest`) | umgesetzt und vom Auftraggeber bestätigt (Spielstand da, Bauen geht) |
| 4 | **Server-Grundschutz** (`requestGuards.ts`): Anfragelimits, Zugriffsbeschränkung (CORS) auf bekannte Webseiten, WebSocket-Grenzen, Pflicht-Geheimnis `GAME_SESSION_SECRET` im Produktivbetrieb. Dazu klarere Chat-Fehlermeldung bei Limit (`ApiRateLimitError`) | umgesetzt und bestätigt |
| 9a | **Wirtschaftsdaten auf dem Server, Vorbereitung**: `EconomyStateDTO` (nur Ressourcen, Gebäude, Bau-Warteschlange) in `src/shared/apiTypes.ts`, reine Funktionen in `src/server/economy.ts`, `GET /api/v1/economy/state` (Spieler nur aus dem Token, liefert vorerst eine leere Startstruktur), 7 neue Tests (45 gesamt). **Kein Schreib-Endpunkt, keine Produktionsberechnung.** Lokaler Commit `999f667`, Endpunkt per Funktionstest geprüft (401 ohne Token, fremde uid wird ignoriert) | erledigt |
| M0 | Landkarte der Simulation (Doc): 252 Änderungsstellen für 53 Zustandsfelder in 71 Funktionen, Einnahmequellen, Zufall, Zuordnung zu M1–M6 | erledigt |
| M1 Teil 1 | Charakterisierungs-Tests `tests/gameRules.test.ts` (Baukosten, Bauzeit, Lager, Ausdauer, Produktion in 11 Szenarien) halten das heutige Verhalten fest | erledigt |
| M1 Teil 2 | **Gebäude-Regeln in `src/shared/buildingRules.ts`** (aus `villageBuildings.js` übernommen), Browser und Server benutzen dieselben Funktionen, `gameConfig.ts` und `gameEngine.ts` abgeleitet. Fingerabdruck-Test `tests/buildingRules.test.ts` sichert, dass sich nichts geändert hat (Anzeigetexte sind sprachabhängig und werden nicht verglichen) | erledigt (73 Tests grün, Spiel vom Auftraggeber geprüft) |
| M1 Teil 3 | **Produktionsrechnung und Tick-Schritte in `src/shared/economySim.ts`**: `calculateEconomyRates`, `calcPopMax`, `applyOnlineEconomyTick` (Moral, Ressourcen, Glut, Bevölkerung, Heilung), `applyOfflineResources`, `applyOfflineEmberAndPopulation`. `gameTick` und `runOfflineSimulation` rufen sie auf. Vergleichstests `tests/economySim.test.ts` (Kopie der alten Rechnung gegen neue Funktion, über ca. 10.000 Zustände; Fehler-Gegenprobe mit 4 absichtlichen Fehlern bestanden) | erledigt (Tests und Spiel bestätigt) |
| M2a Teil 1 | **Deterministisches Wetter** `src/shared/weather.ts` (Ruhe 187,5 s, Vorwarnung 75 s, Sturm 105 s, Typ aus Kennung und Zyklusnummer, pro Spieler zeitversetzt; Kennung = Server-Kennung aus `window.DinoMultiplayer.getSession().uid`, sonst lokale Spieler-ID). `advanceWeather` in `gameRuntime.js` benutzt es statt Zufall. **Schattenrechnung** `src/server/economyShadow.ts` (reine Logik: `projectEconomy`, `compareShadow`), noch nicht in den Server eingebaut. Tests `tests/weather.test.ts`, `tests/economyShadow.test.ts` | erledigt (99 Tests grün, Spieltest ok) |
| 5a | **Datensicherung** (`worldPersistence.ts`): defekte Weltdatei wird aufgehoben statt überschrieben, automatische Backups in `data/backups`, Warnung bei Obergrenze von 500 Spielerständen | geliefert, vom Auftraggeber bestätigt (fehlerfrei) |
| 7 | **Serverzeit** (`gameClock.ts`, `GET /api/v1/time`): alle Zeitberechnungen im Client laufen über `gameNow()` | geliefert, vom Auftraggeber bestätigt (fehlerfrei) |
| 8 | Aufräumen (Paketname `ashvale-tribes`, Unity-Verweise aus Kommentaren entfernt), 38 Tests in `tests/`, `docs/abhaengigkeiten.md` | geliefert, vom Auftraggeber bestätigt (fehlerfrei) |

**Wichtig:** Änderungen kamen bisher als ZIP-Pakete aus dem Chat in den Klon und wurden dort **lokal** committet (kein Push). Das Paket M2b-1 (8 Dateien) ist geliefert; `npm run lint` und `npm test` laufen laut Auftraggeber fehlerfrei (bis hierher alle Versuche ohne Fehler). Zuerst prüfen: `git status`, `npm run lint`, `npm test`. Der Typ-Check (`npm run lint`) konnte im Chat nie ausgeführt werden.

**Offene Altlasten:** `.aistudio/`, "Neuer Ordner", `data/`, `node_modules` liegen noch auf GitHub (lokal per `git rm --cached` entfernt, Commit f481910; wirkt erst nach einem Push, den der Auftraggeber selbst entscheidet). Der Branch ist 3 Commits hinter `main`. `package-lock.json` ist nicht committet. `npm audit fix --force` **nicht** verwenden. Ungenutzte Pakete (`@google/genai`, `dotenv`, `lucide-react`, `motion`, `autoprefixer`) nur mit Zustimmung entfernen.

**Befunde der Schattenrechnung (`data/economy-shadow.log`, ca. 200 Speicherungen):** 185 von 191 Online-Vergleichen ohne Abweichung. Größte Gutschrift einmalig 6.160 Fleisch (Kisten/Beute). Ein Browser-Tab im Hintergrund verliert Spielzeit (`gameTick` begrenzt dt auf 5 s, kein `visibilitychange`), deshalb tauchen "Offline"-Einträge auf. Beschlossen: Spielzeit läuft in Echtzeit auch im Hintergrund, und der Server entscheidet beim Öffnen über Offline-Gewinne.

**Dodonest und Dodo-Jagd (20.12.2026, Patch 0.3.0, Alpha 0.1):** Neues Allianz-Gebäude Dodonest (bauen, ausbauen 1–5, besetzen, angreifbar; `src/shared/dodoNest.ts`) und Allianz-Event Dodo-Jagd (30 Minuten, 47 Stunden Wartezeit, Rallye gegen den Dodo, Schaden vom Server, Belohnung nach unbegrenzten Schadensstufen, Allianz-Belohnung und Dodo-Stufe; `src/shared/dodoEvent.ts`, alle Zahlen in `DODO_CONFIG` und `DODO_REWARD`, Oberfläche `DodoEventCard.tsx`). Schnittstellen in `docs/api.md`. Vom Auftraggeber im Spiel noch zu prüfen, Zahlen sind Startwerte. Vergleich mit dem Masterplan: `docs/MASTERPLAN_ABGLEICH.md` (Stand 18.12.2026). Neu seit der Übergabe: Allianzforschung mit Timer, Angriffe auf Allianz-Bauwerke (`docs/pvp.md`), Totems ruhen ohne Verbindung zum HQ, zweites HQ eigenständig und nur im 2. Gebiet.

**Weitere Funktionen seit der Übergabe (alle live, vollständige Liste in `patchnotes/`, eine Datei je Version):**

- **Einsteiger-Führung (0.4.0):** Leiste „Nächstes Ziel“ mit 18 Schritten (`src/shared/missionRules.ts`, `MissionBar.tsx`) und drei Karten beim ersten Start (`WelcomeCards.tsx`).
- **Eventkalender (0.5.0):** Reiter „Kalender“ im Events-Fenster (`src/shared/eventCalendar.ts`, `EventCalendarView.tsx`). Neue Events dort eintragen.
- **Wochenziele (0.6.0, Belohnungen 0.7.0):** 6 Ziele, Belohnungen bei 2, 4 und 6 erledigten. Der Server zählt mit (`src/shared/weeklyRules.ts`).
- **Krankenzelt (0.8.0):** eigenes 3D-Modell mit 6 Ausbaustufen. Betten und Heilung in `src/shared/healRules.ts`.
- **Warnung (0.9.0):** Der Bildschirmrand blinkt gelb beim Ausspähen und rot bei einem Angriff.
- **Weltdichte (0.10.0):** Dinos und Sammelstellen wachsen mit den aktiven Spielern (`src/shared/worldDensity.ts`, aus mit `WORLD_GROWTH=false`).
- **Angriffe auf Siedlungen und Spähen (PvP, seit 14.12.2026):** laufen über den Server (`docs/pvp.md`). Verstärkung und Allianz-Rallyes gegen Siedlungen bleiben gesperrt.
- **Gebiete und Vulkan:** Das 2. Gebiet öffnet 14 Tage nach dem Start einer Welt, die Mitte am Tag des ersten Vulkankampfs (`src/shared/worldZones.ts`). Der Kampf um den Vulkan kommt alle 28 Tage, auf beiden Live-Welten zuerst am 13.02.2027 (`src/shared/volcanoSchedule.ts`).

**Glutregen (seit 25.12.2026 live auf beiden Welten, Patch 0.11.0):** Täglich um 11:00 und 18:00 Uhr Weltzeit fallen eine Stunde lang Glutbrocken auf die Weltkarte. Wer zuerst einen Trupp losschickt, hat den Brocken sicher. Alle Zahlen in `FIRE_RAIN` (`src/shared/fireRain.ts`), Ablauf in `src/server/fireRain.ts`, Anzeige in `src/game/fireRainView.ts`. Schalter: `FIRE_RAIN=off` (aus), zum Testen `FIRE_RAIN=now`. Entwurf: `docs/superpowers/specs/2026-12-24-glutregen-design.md`, Schnittstelle in `docs/api.md`.

**Dino-Höhlen (seit 25.12.2026 live auf beiden Welten, Patch 0.12.0):** Jeden Freitag von 19:00 bis 19:30 Uhr Weltzeit kämpfen die Allianzen um die vier Höhlen im 2. Gebiet (erster Kampf: Welt 1 am 01.01.2027, Welt 2 am 08.01.2027, live noch nicht beobachtet). Wer am längsten drin sitzt, darf bis zum nächsten Kampf die zehn Kammern räumen. Erlaubt ist eine Höhle je Allianz, zwei nur mit einer Höhle aus der Vorwoche. Die Stärken sind bewusst hoch, weil das 2. Gebiet für Fortgeschrittene ist (Entscheidung des Auftraggebers). Zahlen in `src/shared/caveBattle.ts` (Kampf) und `src/shared/dinoCaves.ts` (Kammern), Server in `src/server/caves.ts`, `caveAttacks.ts` und `economyCaves.ts`, Anzeige in `src/game/caveView.ts` und `chamberView.ts`. Schalter: `DINO_CAVES=off` (aus), zum Testen `WORLD_PHASE=2`, `CAVE_BATTLE=now`, `CAVE_EASY=true`. Die Testschalter wirken im Livebetrieb nicht. Nicht verwechseln mit der Heldenhöhle (`heroCaveRules.ts`). Entwurf: `docs/superpowers/specs/2026-12-25-dino-hoehlen-design.md`, Schnittstelle in `docs/api.md`.

## 7. Offene Aufgaben (Reihenfolge und Schätzung)

| Nr. | Aufgabe | grobe API-Kosten |
|---|---|---|
| 5b | Echte Datenbank statt Datei. **SQLite ist umgesetzt** (`sqlitePersistence.ts`, Stufe 2a, Notausstieg `WORLD_STORAGE=file`). Offen: Datenbank für mehrere Server und Welten | 20–45 $ |
| 6 | Hosting festlegen, Server veröffentlichen, `VITE_API_BASE_URL` im Build setzen. **Nur nach ausdrücklicher Zustimmung zu Kosten** (Cloud Run grob 40–50 $/Monat bei Dauerbetrieb, lt. Preisliste gerechnet, VPS geschätzt 5–10 €, nicht geprüft) | 10–25 $ |
| 9a (erledigt, siehe Abschnitt 6) | Wirtschaftsdaten (Ressourcen, Gebäudestufen, Bauwarteschlangen) pro Spieler **auf dem Server** speichern. **Nur Datenmodell, Speichern/Laden (alte Weltdateien müssen weiter laden), lesender Endpunkt `GET /api/v1/economy/state` (Spieler nur aus dem Anmelde-Token, kein uid-Parameter, nur eigene Daten) und Tests.** Kein Schreib-Endpunkt (kommt mit 9b), keine Produktionsberechnung (kommt mit 9c). Der Browser ändert in 9a nichts am Spielablauf | 15–30 $ |
| M2b-1 | **Server-Wirtschaftsbuch (nur Server, noch nicht vom Browser benutzt)**: `src/server/economyAuthority.ts` (`reconcileEconomy`, `sanitizeClaims`, `sanitizeLedger`, Obergrenzen `CLAIM_LIMITS_PER_HOUR`), neuer Endpunkt `POST /api/v1/economy/sync` in `server.ts` (Feuerschalter `ECONOMY_AUTHORITY=false`), Buch pro Spieler in `worldStore.ts` (`economyLedgers`, wird gespeichert, bei Reset gelöscht, bei Gast-Übertragung mitgenommen), Typen in `apiTypes.ts` (`EconomyLedgerDTO`, `EconomySyncRequest/Response`). Regel: Browser meldet weniger = Ausgabe, Server folgt; mehr ohne Gutschrift = abgelehnt; Gutschriften nur mit Grund-Code, Obergrenze pro Stunde, einmalige Kennung. Tests `tests/economyAuthority.test.ts` (27, Gegenprobe mit 9 absichtlichen Fehlern bestanden) | geliefert, vom Auftraggeber fehlerfrei bestätigt |
| M2b-2 | Browser-Teil: Abgleich-Schleife (ca. alle 10 s) in `multiplayerBridge.ts`/`gameApiClient.ts`, Gutschriften an ca. 10 Stellen in `gameRuntime.js` anmelden, Antwort als Korrektur anwenden (nur die Differenz, nicht den Gesamtwert), angemeldete Gutschriften bis zur Bestätigung im Spielstand aufbewahren | Teil A und B umgesetzt (Commits siehe git log): `src/shared/economyClaims.ts`, Hilfsfunktion `creditResources(amounts, grund)` in `gameRuntime.js`, neue Grundcodes `volcano_loot`, `hero_cave`, `mailbox` (Server). Geschenkcodes laufen über das Postfach (`mailbox`), die Tagesbelohnung gibt keine Ressourcen. **Noch vom Auftraggeber im Spiel zu prüfen**, danach M2b-3 |
| M2a Teil 2 | **Schattenrechnung im Server**: `src/server/economyShadowTracker.ts` (`EconomyShadowTracker`, `extractShadowSnapshot`, `createFileLogSink`) wird bei jedem akzeptierten `player/save` aufgerufen (`server.ts`), vergleicht den gemeldeten Stand mit der Vorausrechnung und protokolliert Auffälligkeiten (Gutschriften unbekannter Herkunft, Offline-Zeiträume) in `data/economy-shadow.log`. Verändert und lehnt nichts ab, fängt Fehler selbst ab. Der Browser legt in `saveState` einen Schnappschuss `state.economyInputs` (Forschung, Heldenboni, VIP, Vulkan, Feuermodus) ab. Tests `tests/economyShadowTracker.test.ts` (18). **Noch kein Herzschlag (Heartbeat):** nicht nötig, solange der Browser alle ca. 3 s speichert; Online/Offline wird über die Zeit zwischen zwei Spielständen (über 120 s = offline) erkannt. | geliefert, vom Auftraggeber fehlerfrei bestätigt |
| M1–M6 (ersetzt 9b–9e) | **Vollständige Server-Autorität für die Siedlungswirtschaft.** Entscheidung des Auftraggebers: Der Server rechnet Ressourcen, Inventar, Bauen usw. selbst, der Browser schickt nur Befehle (wegen Materialkisten, Saphiren, Geschenkcodes). Die Etappen stehen unter der Tabelle. | M1, M2a, M2b, M3 (Bauen, Rucksack, Kisten, Saphire, VIP, Tagesbelohnung) und M4 (Forschung `researchRules.ts`, Truppen `troopRules.ts`, Heilung/Wiederbelebung `healRules.ts`) sind umgesetzt, jeweils mit Tests und Gegenprobe (253 Tests); Details in `docs/api.md`. M5 Etappe 1 (Geschenkcodes über Server-Befehl `gift_redeem`, Spieler-Handel mit Umbuchung im Server-Buch, Postfach-Limits gesenkt) ist umgesetzt, 262 Tests. M5 Etappe 2a (Expeditionen: Regeln in `expeditionRules.ts`, Beute vom Server gewürfelt, Befehle `expedition_start/collect`) ist umgesetzt, 271 Tests. M5 Etappe 2b (Erkundungs-Kampagne: Stufenfortschritt, Erstbelohnung und Idle-Beute auf dem Server, Befehle `exploration_fight/claim_idle`) ist umgesetzt, 277 Tests. M5 Teil 3a (Heldenhöhle: Gratis-Knochen und Beschwörung auf dem Server, `heroCaveRules.ts`, Befehle `cave_free_bone/cave_summon`) ist umgesetzt, 285 Tests; M5 Teil 3b (Helden-Entwicklung: Freischaltung, Stufe, Sterne, Splitter, Fähigkeiten auf dem Server, `heroRules.ts`, Befehle `hero_level_up/hero_ascend/hero_convert_shards/hero_skill_up`) ist umgesetzt, 295 Tests. M5 Teil 3c-1 (Ausrüstung: Kisten öffnen und Zerlegen auf dem Server, `gearRules.ts`, Befehle `gear_open_chest/gear_dismantle`) ist umgesetzt, 301 Tests. M5 Teil 3c-2 (Anlegen/Ablegen: `gear_equip/gear_unequip/gear_unequip_all`, Ausrüstung je Held im Server-Buch) ist umgesetzt, 310 Tests. M5 Teil 3c-3 (Verstärken, Meisterschaft, Neu-Schmieden: `gear_enhance/gear_mastery/gear_reforge`) ist umgesetzt, 317 Tests, damit ist M5 Teil 3 (Heldenhöhle, Helden, Ausrüstung) fertig. Aufgabe 10 Etappe A (Kampfkraft auf dem Server: `combatPower.ts`, `dinoRules.ts`, `economyCombat.ts`, Jagd-Endpunkt nur noch mit Anmeldung, Kraft aus dem Buch) ist umgesetzt, 323 Tests. Aufgabe 10 Etappe B (Ausdauer und Dinojagd auf dem Server: `huntRules.ts`, `economyHunt.ts`, Befehle `hunt_start/hunt_collect/stamina_claim`, Beute nur über den Server, 330 Tests) ist umgesetzt; Verluste meldet der Browser noch selbst. Etappe C1 (gemeinsame Dino-Welt für alle Spieler, Grundlage: `worldDinos.ts`, `dinoWorld.ts`, Speicherung im `worldStore`, 337 Tests) ist umgesetzt. Etappe C2 (Jagd gegen den globalen Dino: Art/Stufe vom Server, ein Trupp je Dino, Server setzt besiegte Dinos neu und meldet es live, Browser-Relocate gesperrt, 342 Tests) ist umgesetzt. Etappe C3 (Browser übernimmt den Dino-Stand vom Server, zeigt besetzte Dinos an, setzt nichts mehr selbst neu) ist umgesetzt, damit ist Aufgabe 10 Etappe C fertig: alle Spieler haben dieselben Dinos. Etappe D1 (Sammelstellen-Welt: `shared/worldNodes.ts`, `server/nodeWorld.ts`, gespeichert im `worldStore`, noch nicht an den Browser angeschlossen, 350 Tests) ist umgesetzt. Sammeln braucht künftig mindestens einen Helden oder Soldaten (Entscheidung des Auftraggebers, kein Dorfbewohner-Sammeln mehr). Etappe D2 (Befehle `gather_start/gather_collect` mit Held-/Soldatenpflicht, `economyGather.ts`, `gatherRules.ts`, Stellen als `dynamicSpawns` an alle verteilt, 364 Tests) ist umgesetzt. Etappe D3 (ein Trupp pro Stelle, Kampf bei Ankunft mit Kampfkraft aus dem Buch, `nodeArrivals.ts`, die geteilte Stelle aus D2 entfällt, 369 Tests) ist umgesetzt. Etappe D4 (Browser benutzt `gather_start/gather_collect`, Stellen und Besetzer vom Server, Kampfbericht aus `job.contest`, `/world/node/occupy` und Spawn-Relocate gesperrt, 370 Tests) ist umgesetzt; damit ist Aufgabe 10 Etappe D (Weltsammeln, M5 Etappe 2c) fertig. M6a (`player/save` überschreibt Wirtschaftswerte aus dem Server-Buch, `saveOverlay.ts`, 373 Tests) ist umgesetzt. M6b (Erstübernahme begrenzt: `economyImport.ts`, Schalter `ECONOMY_IMPORT=open|fresh`, im Live-Betrieb nur frischer Startstand, 379 Tests) ist umgesetzt; damit ist M6 fertig. Aufgabe 12 (nur ein Datenweg) läuft: 12a (Rallies dauerhaft in der Weltdatei, Liste nur mit Anmeldung, 384 Tests) ist umgesetzt, 12b (Browser ohne Firestore, nur noch Server; Selbstblockade beim Server-Start behoben) ist umgesetzt; Google-Anmeldung noch vom Auftraggeber zu prüfen. 12c (firestore.rules sperrt alles, **nicht vor dem Hosting veröffentlichen**, die Live-Seite nutzt dasselbe Firebase-Projekt) ist umgesetzt, damit ist Aufgabe 12 fertig. Behoben: Ein neuer Browser setzte das Konto komplett zurück (`saveSync.ts`, 390 Tests). Vulkan Etappe 1 (Server rechnet Kampfkraft, prüft Helden und Soldaten, Besatzung gilt als unterwegs, 396 Tests) ist umgesetzt. Vulkan Etappe 2 (Server bucht die Verluste beider Seiten, auch für Offline-Verteidiger, 400 Tests) ist umgesetzt. Angriff und Verstärkung auf andere Siedlungen sind gesperrt (`settlementActions.ts`, 401 Tests), bis es echtes PvP auf dem Server gibt (überholt: Angriffe sind seit 14.12.2026 wieder frei, siehe Abschnitt 6). Auch die Allianz-Rallye gegen Siedlungen ist gesperrt (Fenster, Browser und Server, 402 Tests). Rallye Etappe 1 (Ziel, Belohnung, Zeiten und Kapazität vom Server, 406 Tests) ist umgesetzt. Rallye Etappe 2 (Truppen und Kampfstärke aus dem Buch, Soldaten bleiben gebunden im Bestand, 414 Tests) ist umgesetzt. Rallye Etappe 3 (Beute und Verluste bucht der Server, 418 Tests) ist umgesetzt, damit sind die Rallyes abgesichert. Boss-Dinos (nur per Rallye, Freischaltung nach Serveralter in `src/shared/bossRules.ts`, Test mit `BOSS_UNLOCK_ALL=true`) sind umgesetzt, normale Dinos haben keinen Rallye-Knopf mehr. Mehrere Rallyes je Boss (erste siegreiche Ankunft gewinnt), Marschzeit zum Boss nach Entfernung. Dorf-Position bestimmt der Server (neue Spieler zufällig, Teleport nur mit Item, fremde Allianzgebiete gesperrt). Rallye nur mit Starter wird nach der Sammelzeit storniert (Testschalter `RALLY_ALLOW_SOLO=true`). Tempo-Items (25 %/50 %, Befehl `march_boost`, `src/server/marchBoost.ts`, Testcode `TEMPO2026`) sind umgesetzt. Die Marschzeit für Jagd, Sammeln und Expedition bestimmt der Server (`src/server/marchTime.ts`), Rallye-Mitstreiter marschieren sichtbar zum Starter (`src/shared/rallyJoin.ts`), Verspätete laufen heim. Shop-Angebote kauft man über den Server (`shop_buy`: Kaufgrenzen und Gutschrift auf dem Server, ohne Bezahlung nur im Testbetrieb, 454 Tests). Shop-Beschriftungen vollständig übersetzt (`tests/shopTexts.test.ts`, 456 Tests). **Postfach liegt seit Etappe 1-3 auf dem Server** (`POST /api/v1/mailbox/sync`, Datei je Spieler in `data/mail`, Vulkan- und PvP-Berichte schreibt der Server selbst, siehe `docs/api.md`). **Patchnotes:** pro Aenderung eine Datei `patchnotes/<version>.json` (Patch = mittlere Zahl +1, Hotfix = letzte Zahl +1), der Discord-Bot holt sie ueber `GET /admin/v1/patchnotes` (siehe `docs/bot-schnittstelle.md`); Bot-Zusatzfunktionen (Giveaway, Abstimmung mit Kuchen, Zaehler-Kanaele, Rollen-Praefixe) liegen nur auf dem Server unter `/opt/translatorbot/ashvale-bot`, nicht im Repo. **Offen:** eigene Browser-Meldung bei abgelehnter Übernahme (heute Sperrbildschirm), Hosting. Offen: Verluste/Verletzte und Marschzeit bestimmt der Browser noch, D (Weltsammeln = M5 Etappe 2c), dann M6. Offen: Verwundete/Gefallene und Kampfausgang bestimmt der Browser noch (Aufgabe 10) **13.12.2026:** Der Server nimmt keine vom Browser gemeldeten Gutschriften mehr an (`claimsClosed`); Vulkan-Beute und Beschleuniger-Erstattung bucht er selbst. |
| 10 | (Weitgehend erledigt, siehe M5/Etappen A–D oben.) Dino-Kampf vollständig serverseitig (früher meldete der Browser die Truppenstärke, ohne Serverantwort entscheidet ein Zufallswurf im Browser; siehe `gameRuntime.js` um Zeile 5600–5700) | 25–60 $ |
| 11 | `POST /api/v1/player/save` darf keine Spielwerte mehr überschreiben | 15–35 $ |
| 12 | Nur noch ein Datenweg (Firestore-Schreibzugriffe aus dem Browser abschalten, `firestore.rules` anpassen) | 30–70 $ |
| 13 | Charaktere und Welten: **weitgehend erledigt (19.12.2026).** Zwei unabhängige Charaktere je Welt (`characterRules.ts`, `characters.ts`, Kopf `X-Character-Slot`, Uid des zweiten Charakters `<Konto>_c2`), mehrere Welten (je Welt ein Prozess mit eigenem `DATA_DIR`, `WORLD_ID/NAME/BASE_PATH`, `WORLDS_FILE`), Welten-Liste, Wechsel und Ansehen-Modus (`worldPreview.ts`). Live: Welt 1 und Welt 2 (`/w/2`, Port 3002), siehe `docs/hosting.md`. Offen: Charakterauswahl beim Start, Handel/Allianz zwischen den eigenen zwei Charakteren sperren | 25–60 $ |
| 14 | Mobile Leistung messen (Modelle ca. 10 MB, große Texturen) | 10–25 $ |
| 15 | Mehrspieler-Test mit zwei Browsern, Alpha-Testbericht | 10–25 $ |

**Etappen der Server-Autorität (Alpha 0.1 = M0 bis M3 plus Aufgabe 10 und 11):**

| Etappe | Inhalt |
|---|---|
| M0 | Landkarte der Simulation (erledigt) |
| M1 | Regeln in `src/shared` herausziehen: Gebäude (erledigt), dann Produktion, Glut, Moral, Bevölkerung, Wetter als reine Funktionen; jeweils zuerst Tests, die das heutige Verhalten festhalten |
| M2 | Server hält die Ressourcen und rechnet Produktion nach Serverzeit, auch offline. Braucht Forschung, Helden, VIP und Vulkan-Buffs als Eingaben |
| M3 | Bauen, Inventar, Materialkisten, Saphire, VIP, tägliche Belohnung über Server-Befehle |
| M4 | Truppen und Forschung über den Server |
| M5 | Belohnungen und Shops: Expeditionen, Jagdbeute, Handel, Geschenkcodes, Ausrüstung, Heldenhöhle |
| M6 | `player/save` sperren, einmaliger Import vorhandener Spielstände |

**M2b-2 im Detail (Browser-Teil des Wirtschaftsbuchs):**
- Grundcodes und Stundenlimits pro Ressource (`CLAIM_LIMITS_PER_HOUR` in `economyAuthority.ts`): `crate` 25.000; `hunt_loot`, `expedition_loot`, `world_loot`, `trade`, `daily_reward`, `refund` je 5.000; `gift_code` 10.000; `other` 500 (unbekannte Codes zählen als `other`). Fenster 3.600.000 ms, höchstens 50 Claims pro Anfrage, höchstens 100 gemerkte Claim-Kennungen.
- Jede Claim-Kennung ist einmalig. Antwort `corrections` = Serverwert minus gemeldeter Wert. Der Browser addiert **nur** diese Differenz.
- Browser meldet weniger als erwartet = Ausgabe (Server folgt). Mehr ohne Claim = abgelehnt.
- Gutschrift-Stellen in `gameRuntime.js` (zuerst per Suche auflisten, mit Zeilennummern): Kisten (`open_crate`/`useInventoryItem`), Expeditionen, Jagdbeute, Vulkan, Weltkarte, Geschenkcodes, Handel, Tagesbelohnung, Rückerstattungen.
- Nicht bestätigte Claims bleiben im gespeicherten Spielstand, bis der Server sie bestätigt. Ist der Server nicht erreichbar, läuft das Spiel normal weiter. Der Feuerschalter `ECONOMY_AUTHORITY=false` muss weiter funktionieren.
- Danach M2b-3: Limits anhand des Logs nachjustieren, Summe kleiner Abweichungen messen.
- Sonstige Befunde: `Math.random` kommt im Browser 55-mal vor (ca. 30 spielrelevant); Marktplatz-Reset nutzt die Ortszeit des Geräts; Offline-Simulation rechnet bis 7 Tage, Glut mindestens 28 %.

Entscheidungen, die noch offen sind: Wetter/Zufall nur vom Server; Inventar vollständig im Serverzustand; fester Zeitzonen-Bezug für den Marktplatz-Reset (heute Ortszeit des Geräts, `getNextMarketResetTimestamp`); Umgang mit lokalen Spielständen beim Import.

Jeder Teilschritt wird **einzeln** freigegeben und nach dem Test mit einem Commit eingefroren. **Nicht** `gameRuntime.js` auf einmal umbauen, sondern Bereich für Bereich, damit das Spiel durchgehend spielbar bleibt.

**Bewusst nicht Teil von Alpha 0.1:** Startsequenz mit Dino-Angriff (der Dino soll später als Weltboss wiederkehren), Weltboss, PvP-Event, Admin-Panel, Helden- und Forschungstiefe, Chat-Übersetzer, Shops mit drei Währungen, Android, iOS, Steam. Die Architektur soll sie später aufnehmen können.

## 8. Bekannte Risiken und Stolpersteine

- **Spiellogik liegt im Browser** (`gameRuntime.js`) und ist manipulierbar. Das ist das größte offene Sicherheitsproblem. Behebung durch Aufgaben 9–11.
- **Reset-Version:** Beim Laden werden Siedlungen auf Startwerte zurückgesetzt, wenn die interne `CLEAN_START_RESET_VERSION` nicht passt. Beim Ändern dieser Version gehen Fortschritte verloren. Nur bewusst ändern.
- **Obergrenzen im Server-Speicher:** nur 500 aktivste Spielerstände, 100 Chatnachrichten, 200 Handelsangebote werden in die Weltdatei geschrieben. Bei mehr als 500 Spielerständen gehen die ältesten beim Neustart verloren (der Server warnt). Muss vor Live-Betrieb auf eine Datenbank.
- **Produktivstart:** `npm start` läuft seit dem 12.12.2026 (`tsx start.mjs`, vorher unter Windows und mit Node allein nicht startbar). Braucht `npm run build` und `GAME_SESSION_SECRET` (mind. 32 Zeichen), siehe `docs/produktivstart.md`. Hosting-Anleitung und Vorlagen: `docs/hosting.md`, `deploy/` **Seit 19.12.2026 laufen zwei Welten (Port 3000 und 3002, Pfad `/w/2`, gleiches `GAME_SESSION_SECRET`; Port 3001 = Admin-Schnittstelle, nicht verwenden; Update immer für beide Welten, Schritte in `docs/hosting.md`).** **Seit 16.12.2026 läuft der Server** unter https://play.dinosurvival.dpdns.org (Einrichtung und Update-Schritte in `docs/hosting.md`). Offen: Google-Anmeldung auf dem iPhone vom Home-Bildschirm (Ursache: Das Firebase-Projekt `nice-symbol-kflln` wird von AI Studio verwaltet, das Konto des Auftraggebers darf die OAuth-Einstellungen nicht ändern. Lösung nur über ein eigenes Firebase-Projekt, siehe `docs/hosting.md`; bis dahin Safari oder Gast).
- **Live-Seite ist statisch (GitHub Pages).** Der Build setzt `VITE_API_BASE_URL` nicht, also fehlt dort vermutlich ein Server. Die Spieluhr fällt dann auf die Geräteuhr zurück.
- **Zwei Datenwege** (Server und Firestore) für Siedlungen, Märsche, Chat, Handel. Nicht neue Funktionen auf beiden aufbauen.
- **Alte Gast-Konten** wurden mit Aufgabe 3 einmalig ungültig (neue Kennung). Alte Karteileichen in der lokalen Testwelt sind unkritisch.
- **Kein Typschutz in `gameRuntime.js`** (reines JavaScript). Änderungen dort besonders sorgfältig testen.
- Die Ordner `.aistudio/` und die README stammen aus AI Studio. Sie enthalten alte Pläne (u. a. zu Unity), die **nicht** gelten.
- Kosten: `gameRuntime.js` nicht komplett einlesen, sondern gezielt mit Suche (`grep`) und Zeilenbereichen arbeiten.

## 9. Sicherheitsgrundsätze beim Programmieren

- Der Client darf keine verbindlichen Spielwerte bestimmen. Server prüft Kosten, Voraussetzungen, Zeiten und Kampfergebnisse mit **eigenen** Daten, nicht mit Zahlen aus der Anfrage.
- Zeit kommt vom Server (`serverTimeMs`), nicht von der Geräteuhr.
- Eingaben immer prüfen (Länge, Format). Fremde Kennungen nie vertrauen. Geheimnisse nur über Umgebungsvariablen.
- Neue Schnittstellen bekommen Anfragelimits (siehe `src/server/requestGuards.ts`).
- Neue Funktionen mit einem Test in `tests/` absichern, wo es sich um reine Regeln oder Serverlogik handelt.

## 10. Sprache und Stil

Deutsch, einfache Sprache, Schritt-für-Schritt-Anleitungen für Windows. Nach jedem Arbeitspaket: Was wurde geändert, welche Dateien, welche Auswirkung, wie wurde getestet, wie prüft der Auftraggeber es selbst, aktualisierte Kostenschätzung.
