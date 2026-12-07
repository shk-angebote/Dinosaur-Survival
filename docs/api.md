# Dinosaur Survival — Spielserver-API Dokumentation (v1)

Diese dokumentierte HTTP- & WebSocket-API wird gemeinsam vom **Web-Client (React + TypeScript + Three.js)** und von den späteren Android-, iOS- und Steam-Clients (Verpackungen desselben Web-Clients) genutzt.

- **Basis-URL (Entwicklung / Cloud Run):** `https://<host>` (lokal `http://localhost:3000`)
- **Echtzeit-WebSocket:** `wss://<host>/ws`
- **Authentifizierung:** `Authorization: Bearer <token>`
  - **Google/Firebase-Konto:** Reguläres Firebase Auth ID-Token (`user.getIdToken()` im Web-SDK). Der Server prüft die RS256-Signatur kryptographisch gegen Googles öffentliche Zertifikate (ohne IAM-Abhängigkeit).
  - **Gast-Modus:** Signiertes HMAC-SHA256-Gasttoken über `POST /api/v1/auth/guest` (wird im Client nur im Arbeitsspeicher gehalten).

---

## 1. Gesundheit & Server-Uhr

### `GET /api/v1/time`

Liefert nur die Serverzeit. Der Client gleicht damit seine Spieluhr (`gameNow()`) ab, damit das Umstellen der Geräteuhr keinen Vorteil bringt.

```json
{ "ok": true, "serverTimeMs": 1795730000000 }
```

### `GET /api/v1/health`
Liefert Serverstatus, Serverzeit (`serverTimeMs`), Online-Spielerzahl und Speicherstatus.

## 2. Zentrale Spielkonfiguration (Single Source of Truth)

### `GET /api/v1/config`
Liefert verbindliche Konstanten für alle Clients:
- `maxLevel` (`25`), `marchQueueUnlockLevels` (`[1, 4, 9, 15, 21]`), `worldGrid` (`48 × 27`), Gebäude-Regeln (Grundkosten und Bauzeit-Faktoren, abgeleitet aus `src/shared/buildingRules.ts`) und die 8 Dinosaurier-Arten inkl. Beute-Tabellen.

## 3. Gast-Sitzung & Konto-Migration

### `POST /api/v1/auth/guest`
Erzeugt oder erneuert eine kryptographisch signierte Gast-Sitzung.
```json
{ "existingGuestUid": "guest_optional", "recoveryKey": "optional, nur zusammen mit existingGuestUid" }
```
Ohne gültigen `recoveryKey` vergibt der Server **immer eine neue Kennung**. Eine bestehende Kennung wird nur mit dem Schlüssel erneuert, den der Server beim ersten Gastzugang ausgegeben hat. Der Schlüssel gehört nur ins eigene Gerät.

Antwort:
```json
{ "ok": true, "uid": "guest_...", "token": "guest.<payload>.<sig>", "expiresAtMs": 1798322000000, "recoveryKey": "...", "isNewIdentity": false, "serverTimeMs": 1795730000000 }
```

### `POST /api/v1/world/migrate-guest` *(Bearer: Firebase ID-Token erforderlich)*
Überführt eine bisherige Gast-Siedlung und einen Gast-Spielstand atomar auf die verifizierte Firebase-UID und entfernt den alten Gast-Eintrag live von der Weltkarte.
```json
{ "guestToken": "guest.<payload>.<sig>" }
```

## 4. Dauerhafter Spielstand (Server & Cloud Firestore)

### `GET /api/v1/player/save` *(Bearer erforderlich)*
Lädt den dauerhaft auf dem Server gespeicherten Spielstand für die verifizierte UID.

### `POST /api/v1/player/save` *(Bearer erforderlich)*
Speichert den aktuellen Spielstand dauerhaft unter der verifizierten UID (ergänzend zur Cloud-Firestore-Sicherung unter `users/{uid}/private/save`).
```json
{ "schemaVersion": 1, "tribeName": "Glutstamm", "state": { "...": "..." } }
```

## 5. Autoritative Spiellogik

### `POST /api/v1/economy/validate-build`
Prüft Gebäudestufe, Kosten, Signalfeuer-Abhängigkeiten und berechnet autoritative Bauzeit & Endzeitstempel.

### `POST /api/v1/combat/dino-hunt`
Berechnet Dino-Jagdkämpfe serverseitig inkl. Helden-Konterbonus, Runden-Kampflog, Verlusten, Beute und nächstem Dino-Level.

### `POST /api/v1/combat/exploration`
Erkundung (Stufen-Kampagne): Berechnet den Kampf gegen den Gegner einer Stufe. Gegner, Name und Gegnerstärke bestimmt der Server aus der Stufe (`src/shared/explorationConfig.ts`), nie der Client. Es gibt keine Truppenverluste; die Erstbelohnung einer Stufe schreibt der Client bei einem Sieg gut (deterministisch aus derselben Konfiguration).
```json
{ "stage": 12, "squadPower": 5400, "heroes": [ { "id": "torv", "name": "Torv", "shortName": "Torv", "role": "Nahkampf", "rarity": "rare", "color": "#f59e0b", "level": 3, "skillName": "Hieb" } ] }
```
`stage` muss zwischen 1 und 120 liegen (sonst `400`). Antwort: `victory`, `enemyName`, `enemyPower`, `squadPower`, `counterMatched`, `squadHpMax`, `dinoHpMax` und der Runden-Kampflog `rounds` (Format wie bei der Dino-Jagd).

## 6. Gemeinsame Multiplayer-Weltkarte & Welt-Chat

### `GET /api/v1/world/state`
Liefert alle aktiven Spielerdörfer (`settlements`), laufende Märsche (`marches`), aktuelle Welt-Chat-Nachrichten (`chat`) und Online-Zahl (`onlinePlayers`).

### `POST /api/v1/world/settlement` *(Bearer erforderlich)*
Registriert oder teleportiert das eigene 2×2-Dorf atomar auf dem 48×27-Raster. Gibt `409 Conflict` zurück, wenn eine der 4 Kacheln durch Hindernisse oder einen anderen Stamm belegt ist.

### `POST /api/v1/world/march` *(Bearer erforderlich)*
Meldet einen aktiven Sammel- oder Jagdmarsch (`status: "active"`) oder schließt ihn ab (`status: "completed"`).

### `GET /api/v1/chat` & `POST /api/v1/chat` *(POST erfordert Bearer)*
Liest die letzten 60 Welt-Chat-Nachrichten oder sendet eine neue Nachricht (max. 240 Zeichen) an alle verbundenen Spieler.

## 7. WebSocket-Ereignisse (`/ws`)
Alle Ereignisse folgen `{ "type": string, "payload": object }`:
- `world:init` — Vollständiger Start-Snapshot
- `world:settlement` — Neue oder verschobene Spielersiedlung
- `world:settlement_removed` — Entfernte Gast-Siedlung nach Konto-Migration
- `world:march` — Neuer oder abgeschlossener Marsch
- `chat:message` — Neue Welt-Chat-Nachricht
- `world:presence` — Aktualisierte Online-Spielerzahl
