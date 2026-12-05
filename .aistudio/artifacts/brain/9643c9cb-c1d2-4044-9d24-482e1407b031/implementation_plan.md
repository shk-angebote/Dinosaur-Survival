# Dinosaur Survival — Technische Bestandsaufnahme & Architektur-Umstellungsplan

Dieses Dokument liefert eine vollständige, leicht verständliche Bestandsaufnahme des bestehenden Spiels **Dinosaur Survival (Glut & Basalt)** und beschreibt den schrittweisen Umbau zu einer erweiterbaren, servergesteuerten Multiplayer-Architektur, die heute im Browser läuft und später nahtlos von einem **Unity-Client** mitgenutzt werden kann. Es wurden noch keine bestehenden Funktionen verändert oder Dateien gelöscht.

---

## Freigabe & Bestätigte Grundentscheidungen

> [!IMPORTANT]
> **Deine bestätigten Entscheidungen aus der Vorabklärung bilden die Grundlage für diesen Plan:**
> - **Cloud & Firebase:** Derzeit ist noch kein eigenes Firebase- oder Google-Cloud-Projekt vorhanden. Wir starten mit einer sauberen Neueinrichtung und planen den späteren Übergang auf ein eigenes Cloud-Projekt für den produktiven Serverbetrieb sauber ein.
> - **Spieler-Anmeldung:** Spieler können sofort **als Gast** losspielen (ohne Hürde) und ihr Dorf später dauerhaft mit einem **Google- oder E-Mail-Konto verknüpfen**, damit der Spielstand geräteübergreifend — und später auch in Unity — erhalten bleibt.
> - **Erste Multiplayer-Stufe:** Gemeinsame Weltkarte mit **echten Spielerdörfern, sichtbaren Märschen und Welt-Chat** (ohne direktes Spieler-gegen-Spieler-Kämpfen in Stufe 1).
> - **Umstellungsstrategie:** **Schrittweise pro Spielbereich ohne Funktionsverlust**, sodass das Spiel nach jedem Bauabschnitt spielbar bleibt.

---

## 1. Technische Bestandsaufnahme (Ist-Zustand)

### Wie das Projekt heute aufgebaut ist

Aktuell ist *Dinosaur Survival* ein sehr umfangreicher, voll spielbarer **Einzelspieler-Prototyp im Browser**. Technisch gesehen gibt es drei wesentliche Befunde:

1. **Fast das gesamte Spiel steckt in einer einzigen Datei:**  
   Rund **13.000 Zeilen** — also das komplette Design, alle Menüs, alle Spielregeln, Rohstoffberechnungen, Helden, Weltkarte, Dino-Jagd, Kampfanimationen und Sounds — liegen zusammen in einer einzigen HTML-Hauptdatei. Das war für schnelles Testen ideal, macht langfristiges Erweitern, Teamarbeit und Fehlerbehebung aber zunehmend schwer.
2. **Die 3D-Dorfansicht ist bereits ausgelagert:**  
   Das animierte 3D-Dorf (mit Three.js, rund **2.500 Zeilen**) läuft bereits in einem eigenen TypeScript-Modul und kommuniziert über eine kleine Schnittstelle mit dem Spiel. Das ist eine hervorragende Basis.
3. **React & Server sind installiert, aber noch nicht aktiv:**  
   Die Pakete für **React 19**, **TypeScript**, **Tailwind CSS**, **Three.js** und **Express (Node.js-Server)** sind im Projekt zwar bereits vorhanden, das Spiel nutzt React und den Server aber noch nicht — es läuft zu **100 % lokal im Browser** und speichert den Spielstand ausschließlich im lokalen Browser-Speicher (`localStorage`).

### Was im Ist-Zustand fehlt (für Multiplayer & Unity)
- **Kein zentraler Spielserver:** Alle Bauzeiten, Rohstoffe, Kämpfe und Ziehungen werden direkt auf dem Gerät des Spielers berechnet.
- **Keine gemeinsame Spielwelt:** Andere Spieler und ihre Dörfer existieren aktuell noch nicht in einer gemeinsamen Datenbank.
- **Keine Benutzerkonten:** Wechselt jemand das Handy oder löscht Browserdaten, ist das Dorf verloren.
- **Keine einheitliche Schnittstelle (API):** Ein zukünftiger Unity-Client hätte derzeit nichts, woran er sich verbinden könnte.

---

## 2. Vorhandene Funktionen (Bestandsschutz)

Alle folgenden, bereits laufenden Spielsysteme bleiben beim schrittweisen Umbau vollständig erhalten und wandern nach und nach in die neue Architektur:

- **3D-Siedlung & Überlebens-Kern:** Interaktive 3D-Dorfszene mit animierten Gebäuden, fester Kamerarichtung und Kameraverschiebung; 4 Rohstoffe (Fleisch, Holz, Stein, Fell), Bevölkerung, Moral, Kälte- und Aschestürme sowie das zentrale **Signalfeuer (bis Stufe 25)** mit Normal- und Überhitzen-Modus.
- **11 Gebäude & Ausbildung:** Gebäude-Abhängigkeiten, Arbeiter-Zuweisung, Bauwarteschlange, Gratis-Sofortabschluss unter 30 Sekunden sowie Ausbildung von **Steinschleuderern, Keulenschwingern und Dinoreitern**.
- **Forschung, Inventar & Heldenhöhle:** Urzeit-Forschungsbaum im Forschungszelt, Lager-Inventar (Pakete, Beschleuniger, Knochen) und die **Heldenhöhle** zum Ziehen von Helden, Splittern und Rohstoffen mit Knochen bzw. Goldenen Knochen.
- **Helden, Ausrüstung, Fähigkeiten & Kampf-Animationen:** Helden-Aufwertung (Level & Sterne), 4 klassenspezifische Gear-Slots inkl. Ausrüstungskisten, **6 Fähigkeiten pro Held** (3× PvP / 3× PvE mit Malerei) sowie das animierte **Kampf-Arena-Popup** und der gespeicherte **Kampf-Log** im Helden-Reiter.
- **Weltkarte, Teleport, Dino-Jagd & Bestiarium:** Verschiebbare Weltkarte mit 48×27-Raster und Minimap, **2×2-Siedlungs-Teleport** mit grün/roter Live-Vorschau, bis zu **5 Marschwarteschlangen** (freigeschaltet durch Signalfeuer-Stufen), Rohstoff-Sammelstellen, wilde Dinos (St. 1–25) für Jagdtrupps (max. 3 Helden, 1 pro Klasse + Soldaten), Wildnis-Expeditionen und das **Dino-Bestiarium**.

---

## 3. Technologien — Verständlich erklärt (Ist vs. Ziel)

| Technologie | Einfach erklärt: Wofür ist sie da? | Status heute | Rolle in der Ziel-Architektur |
| :--- | :--- | :--- | :--- |
| **React** | Baut Menüs, Fenster, Buttons und Listen aus wiederverwendbaren Bausteinen. | Installiert, ungenutzt | Ersetzt schrittweise die starre HTML-Oberfläche in saubere, wartbare Einzelteile. |
| **TypeScript** | JavaScript mit „Rechtschreibprüfung“ für Daten — verhindert Flüchtigkeitsfehler. | Nur für 3D-Dorf genutzt | Einheitliche Sprache für Oberfläche, Spielregeln und Server. |
| **Three.js** | Zeichnet das 3D-Dorf (und später 3D-Karten/Animationen) direkt im Browser. | Aktiv (3D-Dorf) | Bleibt reine „Grafik-Schicht“ im Browser — strikt getrennt von Spielregeln. |
| **Node.js (Express)** | Der zentrale Spielserver, der Befehle prüft, Kämpfe auswürfelt und Zeiten überwacht. | Paket da, kein Server | Zentrale Autorität: Rechnet Rohstoffe, Bauzeiten, Forschung & Kämpfe fälschungssicher aus. |
| **Google Cloud Run** | Betreibt den Spielserver zuverlässig im Internet und skaliert automatisch mit Spielerzahlen. | Noch nicht eingerichtet | Produktiver Spielserver für Browser-Spieler **und** später Unity-Spieler gleichzeitig. |
| **Firebase Authentication** | Verwaltet Spieler-Konten (Gast-Start, Google-Login, E-Mail) mit sicheren Zugangstoken. | Noch nicht eingerichtet | Ein einziges Login-System, das sowohl im Web als auch offiziell in Unity funktioniert. |
| **Cloud Firestore** | Langfristige Datenbank für Dörfer, Helden, Inventar, Forschung, Bestiarium & Welt-Sektoren. | Noch nicht eingerichtet | Dauerhafte, sichere Speicherung aller Spieler- und Weltkartendaten. |
| **Firebase Realtime Database** | Extrem schnelle Echtzeit-Datenbank für Live-Ereignisse. | Noch nicht eingerichtet | Überträgt Chat-Nachrichten, Online-Status und laufende Märsche sofort an alle Spieler. |
| **GitHub** | Sicherheitskopie und Versionsgeschichte für den gesamten Code. | Noch nicht verknüpft | Ermöglicht saubere Meilensteine, Sicherungen vor Umbauten und späteres Unity-Repo. |
| **Unity (später)** | Professionelle 3D-Spiele-Engine für Mobile-Apps (iOS/Android) und Desktop. | Zukünftige Phase | Nutzt exakt denselben Spielserver, dieselbe API und dieselben Spielerdaten wie die Web-Version. |

---

## 4. Spielgefühl & Visuelle Ausrichtung

- **Sofort spielbar (Gast-Einstieg):** Neue Spieler landen ohne Registrierungszwang direkt an ihrem Großen Signalfeuer. Ab einem frühen Fortschritt (z. B. Signalfeuer Stufe 3) bietet ein dezenter Hinweis im Menü an, den Gast-Spielstand mit Google oder E-Mail dauerhaft zu sichern.
- **Einheitliche Urzeit-Atmosphäre:** Die bestehende Basalt-, Obsidian-, Glut-Orange- und Gold-Ästhetik bleibt unverändert das Markenzeichen. Die 3D-Szene steht im Mittelpunkt; Bedienfelder bleiben kompakt, einzeilig und verdecken das 3D-Dorf nicht.
- **Flüssige Reaktion trotz Serverprüfung:** Wenn ein Spieler z. B. einen Bau startet oder Truppen entsendet, reagiert die Oberfläche sofort sichtbar, während der Server den Befehl im Hintergrund bestätigt und absichert. Lehnt der Server etwas ab (z. B. zu wenig Holz oder Feld bereits belegt), korrigiert die Oberfläche den Zustand sauber zurück.

---

## 5. Modulare Architektur, Struktur & Unity-fähige API

### Das Grundprinzip: Strikte Trennung von „Anzeige“ und „Regeln“

Der wichtigste Schlüssel für den späteren Wechsel auf **Unity** ist eine klare Trennung:  
**Browser (React + Three.js)** und später **Unity** sind reine *Anzeige- und Bedien-Clients*. Sie zeigen das 3D-Dorf, spielen Animationen ab und senden Spielerwünsche („Baue Steinbruch aus“, „Greife Raptor St. 4 an“).  
Die eigentliche Wahrheit — ob genug Rohstoffe da sind, wann ein Bau fertig ist, wer einen Kampf gewinnt und wem welche Weltkarten-Kachel gehört — entscheidet ausschließlich der **Spielserver**.

```
┌──────────────────────────────────────┐      ┌──────────────────────────────────────┐
│      WEB-CLIENT (Heute / Phase 1)    │      │     UNITY-CLIENT (Später / 3D App)   │
│  • React + TypeScript (Menüs & HUD)  │      │  • Unity 3D / C# (Grafik & UI)       │
│  • Three.js (3D-Dorf & Weltkarte)    │      │  • Eigene 3D-Modelle & Effekte       │
│  • Firebase Auth SDK (Gast / Google) │      │  • Firebase Auth Unity SDK           │
└──────────────────┬───────────────────┘      └──────────────────┬───────────────────┘
                   │  HTTPS JSON-API (/api/v1/...)               │  Identische API &
                   │  + Echtzeit-Kanal (Live-Updates)            │  identisches Login!
                   └──────────────────────┬──────────────────────┘
                                          ▼
┌────────────────────────────────────────────────────────────────────────────────────┐
│                    SPIELSERVER (Node.js / TypeScript auf Cloud Run)                │
│  ┌──────────────────────┐  ┌──────────────────────────┐  ┌──────────────────────┐  │
│  │  Authentifizierung   │  │  Dokumentierte Game-API  │  │  Gemeinsame Regeln   │  │
│  │  (Token-Prüfung)     │─▶│  (Validierung & Schutz)  │─▶│  (Wirtschaft, Kampf, │  │
│  └──────────────────────┘  └──────────────────────────┘  │   Bau, Welt-Grid)    │  │
│                                                          └──────────┬───────────┘  │
└─────────────────────────────────────────────────────────────────────┼──────────────┘
                                                                      ▼
┌──────────────────────────────────────────┐   ┌─────────────────────────────────────┐
│        CLOUD FIRESTORE (Langzeit)        │   │  FIREBASE REALTIME DB (Live-Daten)  │
│  • Spielerkonten & Siedlungen            │   │  • Welt-Chat (Nachrichten)          │
│  • Gebäude, Forschung, Helden, Inventar  │   │  • Laufende Märsche (Live-Pfade)    │
│  • Weltkarte (in Sektoren / Chunks)      │   │  • Online-Anwesenheit               │
│  • Kampfberichte & Bestiarium            │   └─────────────────────────────────────┘
└──────────────────────────────────────────┘
```

### Empfohlene Projekt- und Ordner-Aufteilung (logische Module)

Statt einer riesigen Einzeldatei gliedert sich das Projekt in **fünf klar getrennte Hauptbereiche** — jeder Bereich hat genau eine Aufgabe:

1. **Bereich „Gemeinsame Spielregeln“ (`shared`)**  
   Enthält alle Spielwerte und Rechenformeln an einer einzigen Stelle: Gebäudekosten, Bauzeiten, Forschungsbaum, Heldenwerte, Dino-Arten, Beute-Tabellen und das Datenformat der API. Sowohl der Server als auch die Web-Vorschau greifen auf exakt dieselben Definitionen zu.
2. **Bereich „Spielserver & API“ (`server`)**  
   Der Node.js-Server mit klaren Unterbereichen:
   - *Konto & Anmeldung:* Prüft die Firebase-Anmeldung und verknüpft Gast-Konten.
   - *Siedlung & Wirtschaft:* Berechnet Rohstoffproduktion anhand der Server-Uhr, startet/beendet Ausbauten, Forschung und Truppentraining.
   - *Helden & Inventar:* Steuert Ziehungen in der Heldenhöhle, Ausrüstungskisten, Skill-Upgrades und Ausrüstung fälschungssicher auf dem Server.
   - *Weltkarte & Kämpfe:* Verwaltet das gemeinsame 2×2-Siedlungsraster, Teleports (atomar gegen Doppelbelegung geschützt), Marschwarteschlangen und serverseitige Dino-Kämpfe inklusive Kampf-Log.
   - *Chat & Echtzeit:* Verteilt Welt-Chat-Nachrichten und aktive Märsche live an verbundene Spieler.
3. **Bereich „Web-Oberfläche & 3D“ (`client` / `src`)**  
   Aufgeteilt in übersichtliche Funktionsmodule:
   - *API-Brücke & Zustand:* Ein einziger zentraler Kommunikationskanal zum Spielserver (kein direktes Herumschreiben im Speicher).
   - *3D-Szene:* Das bestehende Three.js-3D-Dorf (und später 3D-Weltkarte) als rein visuelle Schicht.
   - *Spielansichten (React):* Eigene, kleine Komponenten für Kopfzeile, Dorf-Dialoge, Weltkarte, Helden & Kampf-Log, Inventar, Wildnis/Bestiarium und Welt-Chat.
4. **Bereich „Datenbank & Sicherheit“ (`firebase`)**  
   Enthält die Datenbank-Strukturbeschreibung (`firebase-blueprint.json`) und strikte Sicherheitsregeln (`firestore.rules`), damit niemand fremde Dörfer lesen oder eigene Rohstoffe manipulieren kann.
5. **Bereich „API-Dokumentation“ (`docs`)**  
   Eine gepflegte Schnittstellen-Beschreibung (OpenAPI / Klartext-Doku), aus der ein Unity-Entwickler später direkt die passenden C#-Datenklassen ableiten kann.

### Dokumentierte Server-API (Kern-Endpunkte für Web & Unity)

Alle Befehle folgen einer festen, versionierten Struktur (`/api/v1/...`) und erwarten den Anmelde-Ausweis (Firebase ID-Token) des Spielers:

- **Konto & Spielstand:** Gast-Profil laden/anlegen, Konto mit Google/E-Mail verknüpfen, kompletten aktuellen Spielstand inklusive Serverzeit abrufen.
- **Siedlung & Bau:** Arbeiter zuweisen, Signalfeuer-Modus umschalten, Gebäude-Ausbau starten oder Gratis-Abschluss auslösen, Forschung starten, Soldaten ausbilden.
- **Helden & Lager:** Ziehungen in der Heldenhöhle ausführen (Zufallszahl entsteht auf dem Server!), Kisten öffnen, Ausrüstung anlegen/zerlegen, Helden & Fähigkeiten aufwerten.
- **Multiplayer-Weltkarte:** Sichtbare Weltkarten-Sektoren („Chunks“) mit echten Spielerdörfern, Sammelstellen und wilden Dinos laden; 2×2-Teleport atomar ausführen; Sammel- oder Jagdmarsch starten/zurückrufen; Kampf-Logs abrufen.
- **Echtzeit-Kanal:** Welt-Chat lesen/senden und neue Märsche oder geänderte Dörfer im aktuellen Kartenausschnitt live empfangen.

---

## 6. Schrittweiser Umstellungsplan (6 Phasen ohne Funktionsverlust)

Wir bauen das laufende Spiel **nicht** auf einen Schlag ab, sondern ziehen es Bereich für Bereich sauber um. Nach jeder Phase ist das Spiel voll funktionsfähig.

### Phase 1: Projekt-Fundament, Firebase & Gast-Konto
- Einrichten des neuen Firebase-Projekts (Authentication + Cloud Firestore) inklusive strenger Sicherheitsregeln.
- Anbindung der Gast-Anmeldung (sofort spielen) mit einer klaren Funktion „Konto mit Google verknüpfen“.
- Einmalige Migration eines vorhandenen lokalen Spielstands in die Cloud, damit dein bisheriger Fortschritt nicht verloren geht.

### Phase 2: Spielregeln trennen & Spielserver starten
- Extrahieren der zentralen Spielkonfiguration (Gebäude, Kosten, Forschung, Helden, Dinos, Beute-Chancen) in ein gemeinsames TypeScript-Modul (`shared`).
- Aufbau des Node.js-Spielservers (Express) mit den ersten dokumentierten `/api/v1`-Schnittstellen und **Server-Zeit-Verwaltung** für Rohstoffe, Bauzeiten, Forschung und Ausbildung.
- Erstellung der ersten API-Dokumentation (`docs/api.md`), die bereits auf den späteren Unity-Zugriff zugeschnitten ist.

### Phase 3: Schrittweiser Umbau der Oberfläche auf React (pro Spielbereich)
Die große HTML-Datei wird kontrolliert und schrittweise in saubere React-Komponenten zerlegt — immer nur ein Bereich pro Schritt:
1. Grundrahmen, Ressourcen-Kopfzeile, Navigation & Login-/Konto-Anzeige.
2. **Helden-Reiter** (Helden, 6 Fähigkeiten, Klassen-Gear, Kampf-Log & animiertes Kampf-Popup).
3. **Inventar & Wildnis** (Lager-Pakete, Expeditionen, Dino-Bestiarium).
4. **3D-Dorf-Integration** (Einbindung des bestehenden `village3d.ts` in eine saubere React-Hülle mit Gebäude-, Forschungs-, Kasernen- und Heldenhöhlen-Dialogen).
5. **Weltkarte** (verschiebbares Grid, 2×2-Ghost-Teleport, Marschwarteschlangen & Dino-Jagd).

### Phase 4: Serverseitige Kämpfe & Ziehungen (Betrugsschutz)
- Verlagerung von Dino-Jagdkämpfen, Beute-Auswürfelung, Ausrüstungskisten und Heldenhöhlen-Ziehungen vollständig auf den Server.
- Der Server liefert das fertige Runden-Kampfprotokoll zurück — der Browser (und später Unity) spielt genau dieses Protokoll als flüssige visuelle Animation ab.

### Phase 5: Dauerhafte Multiplayer-Weltkarte & Welt-Chat
- Umstellung der Weltkarte von statischen Einzelspieler-Daten auf eine **echte gemeinsame Multiplayer-Welt** (in Sektoren/Chunks gespeichert).
- Jedes neue Spielerdorf erhält automatisch einen freien 2×2-Platz; Teleports prüfen und reservieren die 4 Kacheln **atomar** auf dem Server, damit niemals zwei Dörfer übereinander landen.
- Sichtbare Märsche anderer Spieler und Einführung des **Welt-Chats** in Echtzeit.

### Phase 6: Cloud Run Produktivbetrieb & Unity-Übergabe
- Deployment-Vorbereitung für Google Cloud Run, GitHub-Workflows und Belastungstests.
- Einfrieren der stabilen `/api/v1`-Schnittstelle inklusive Beispiel-Datenpaketen, damit ein Unity-Projekt direkt über Firebase Auth + dieselbe Server-URL auf genau diese Spielwelt zugreifen kann.

---

## 7. Mögliche Probleme, Risiken & Wie wir sie lösen

> [!WARNING]
> **Wichtige technische Rahmenbedingungen (bitte vor dem Start beachten):**
> 1. **Firebase Starter-Stufe vs. eigenes Cloud-Projekt:**  
>    Ein frisch in Google AI Studio erstelltes Firebase-Projekt startet im kostenlosen Starter-Modus. Damit funktionieren Google-Anmeldung und Firestore direkt über die App sofort. **Wichtig:** Für **Gast-Anmeldung (Anonyme Authentifizierung)** und die **Firebase Realtime Database** müssen die entsprechenden Schalter einmalig in der Firebase-Konsole aktiviert werden. Zudem benötigt ein eigener Node.js-Spielserver, der per **Admin-SDK** direkt auf Firestore zugreift (und später auf **Cloud Run** läuft), ein auf dich laufendes Standard-Google-Cloud-Projekt (Pay-as-you-go mit großzügigen Freikontingenten). Wir können Phase 1 sofort im Starter-Modus beginnen und den Übergang auf Cloud Run sauber vorbereiten.
> 2. **Größe der bestehenden Spiel-Datei (~13.000 Zeilen):**  
>    Da aktuell alle Systeme eng miteinander verwoben sind, wäre ein harter Komplett-Neuaufbau sehr fehleranfällig. Durch das schrittweise Herauslösen pro Spielbereich stellen wir sicher, dass keine einzige Funktion kaputtgeht.
> 3. **Cloud Run „Schlafmodus“ (Cold Starts) vs. laufende Timer:**  
>    Cloud Run fährt Server-Instanzen bei wenig Betrieb automatisch herunter, um Kosten zu sparen. Wenn Bauzeiten oder Märsche nur im Arbeitsspeicher des Servers liefen, gingen sie verloren. **Unsere Lösung:** Alle laufenden Aktionen werden mit festen **Server-Endzeitstempeln** in der Datenbank gespeichert. Der Server rechnet beim nächsten Aufruf oder Tick exakt ab, egal ob er zwischendurch pausiert hat.
> 4. **Manipulation von Uhrzeit & Spielwerten (Anti-Cheat):**  
>    Auf dem Handy kann ein Spieler die Systemuhr verstellen oder Daten im Browser manipulieren. **Unsere Lösung:** Der Client darf niemals selbst Rohstoffe gutschreiben oder Kämpfe auswürfeln — er sendet nur Absichten an den Server.
> 5. **Datenbank-Kosten bei vielen Spielern auf der Weltkarte:**  
>    Wenn jeder Spieler ständig die gesamte Weltkarte lädt, entstehen sehr viele Datenbank-Zugriffe. **Unsere Lösung:** Die Karte wird in Sektoren („Chunks“, z. B. 16×16 Felder) unterteilt. Jeder Client lädt immer nur den gerade sichtbaren Kartenausschnitt.
> 6. **Verlust von Gast-Spielständen:**  
>    Spielt jemand als Gast und löscht seine Browserdaten, bevor er ein Konto verknüpft, ist das Dorf nicht wiederherstellbar. **Unsere Lösung:** Frühzeitige, freundliche „Dorf sichern“-Funktion mit Ein-Klick-Verknüpfung zu Google oder E-Mail.
> 7. **Abweichungen zwischen Web-Version und späterem Unity-Client:**  
>    Wenn Formeln (z. B. Kampfstärke oder Gebäudekosten) doppelt programmiert werden, entstehen leicht Unterschiede zwischen Web und Unity. **Unsere Lösung:** Alle Spielwerte und Formeln liefert der Server als feste Datenbasis (`/api/v1/config`), sodass beide Clients immer exakt denselben Regeln folgen.

---

### Nächster Schritt nach deiner Freigabe
Sobald du diesen Plan freigibst, starten wir geordnet mit **Phase 1 & Phase 2** (ohne bestehende Spielfunktionen zu beschädigen): Zuerst richten wir gemeinsam dein neues Firebase-Projekt ein und legen die modulare Architektur mit den gemeinsamen Spielregeln und dem ersten API-Grundgerüst an.
