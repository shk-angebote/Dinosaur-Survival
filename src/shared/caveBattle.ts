/**
 * Freitagskampf um die vier Dino-Höhlen (docs/superpowers/specs/2026-12-25-dino-hoehlen-design.md).
 * Reine Regeln, einzige Quelle für Browser und Server. HIER ANPASSEN: alle Zahlen stehen in CAVE_BATTLE.
 */
import { CAVE_SPOTS } from './caveSpots.ts';
import { DINO_SPECIES, getDinoCombatPower } from './dinoRules.ts';
import { SECOND_ZONE_AFTER_DAYS } from './worldZones.ts';

const MIN_MS = 60 * 1000;
const HOUR_MS = 60 * MIN_MS;
const DAY_MS = 24 * HOUR_MS;
const WEEK_MS = 7 * DAY_MS;

/** Im Live-Betrieb bleiben die Höhlen aus, bis sie auch im Spiel zu sehen sind (Etappe 4). */
export const CAVES_LIVE = false;

export const CAVE_BATTLE = {
  /** Beginn in Weltzeit (UTC): Freitag 19 Uhr, also 20 Uhr deutscher Winterzeit. Sonntag = 0. */
  weekday: 5,
  startHourUtc: 19,
  durationMs: 30 * MIN_MS,
  /** So lange vor dem Beginn steht die Ankündigung im Ereignis-Chat. */
  announceMs: 10 * MIN_MS,
  minBonfire: 6,
  /** So viele Höhlen darf eine Allianz besetzen und gewinnen, mit einer aus der Vorwoche maxCavesReigning. */
  maxCaves: 1,
  maxCavesReigning: 2,
  /** Wächter: so stark wie dieser Dino auf der Karte. */
  guardian: { name: 'Raptor-Rudel', species: 'velociraptor', level: 3 },
  /** Testschalter: Dauer bei CAVE_BATTLE=now, Teiler der Wächter bei CAVE_EASY=true. */
  testDurationMs: 10 * MIN_MS,
  easyDivisor: 100,
};

export interface CaveWindow {
  /** Beginn, zugleich die Kennung des Kampfs. */
  startsAt: number;
  endsAt: number;
}

/** Der 01.01.1970 war ein Donnerstag (4). */
const FIRST_START = ((CAVE_BATTLE.weekday + 3) % 7) * DAY_MS + CAVE_BATTLE.startHourUtc * HOUR_MS;
const MAX_WEEKS_AHEAD = Math.ceil(SECOND_ZONE_AFTER_DAYS / 7) + 1;

/** Der laufende oder nächste Kampf. `openAt`: ob das 2. Gebiet zu dieser Zeit offen ist. Öffnet es nie (Testschalter), gibt es keinen. */
export function caveWindow(nowMs: number, openAt: (atMs: number) => boolean): CaveWindow | null {
  const week = Math.floor((nowMs - CAVE_BATTLE.durationMs - FIRST_START) / WEEK_MS) + 1;
  for (let i = 0; i <= MAX_WEEKS_AHEAD; i++) {
    const startsAt = FIRST_START + (week + i) * WEEK_MS;
    if (openAt(startsAt)) return { startsAt, endsAt: startsAt + CAVE_BATTLE.durationMs };
  }
  return null;
}

/** Testschalter CAVE_BATTLE=now: ein kurzer Kampf ab Serverstart, danach null. */
export function testCaveWindow(testStartedAt: number, nowMs: number): CaveWindow | null {
  const endsAt = testStartedAt + CAVE_BATTLE.testDurationMs;
  return nowMs < endsAt ? { startsAt: testStartedAt, endsAt } : null;
}

export function caveGuardianPower(easy: boolean): number {
  const { species, level } = CAVE_BATTLE.guardian;
  return Math.round(getDinoCombatPower(DINO_SPECIES.find((s) => s.id === species), level) / (easy ? CAVE_BATTLE.easyDivisor : 1));
}

/** So viele Höhlen darf die Allianz in diesem Kampf besetzen und gewinnen. `previousOwners`: Besitzer der Vorwoche. */
export const caveLimit = (previousOwners: string[], allianceId: string): number =>
  previousOwners.includes(allianceId) ? CAVE_BATTLE.maxCavesReigning : CAVE_BATTLE.maxCaves;

/** Warum jemand gerade nicht mitkämpfen darf, null = er darf. Dieselbe Regel für den Server und das Fenster im Spiel. */
export function caveRefusal(who: {
  allianceId?: string | null;
  bonfire: number;
  /** So viele Höhlen hält die eigene Allianz gerade. */
  held: number;
  /** Sie sitzt in genau dieser Höhle: Verstärken geht immer. */
  own: boolean;
  previousOwners: string[];
}): { code: 'no_alliance' | 'bonfire' | 'cave_limit'; error: string } | null {
  if (!who.allianceId) return { code: 'no_alliance', error: 'Nur Allianzmitglieder kämpfen um die Dino-Höhlen.' };
  if (who.bonfire < CAVE_BATTLE.minBonfire) {
    return { code: 'bonfire', error: `Für den Kampf um die Dino-Höhlen brauchst du Signalfeuer Stufe ${CAVE_BATTLE.minBonfire}.` };
  }
  if (who.own || who.held < caveLimit(who.previousOwners, who.allianceId)) return null;
  return { code: 'cave_limit', error: `Eure Allianz sitzt schon in ${who.held > 1 ? 'zwei Dino-Höhlen' : 'einer Dino-Höhle'}. Mehr darf sie heute nicht besetzen.` };
}

/** Besetzungszeit als „8:10“. */
export const holdClock = (ms: number): string => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

/** Besetzungszeit einer Allianz an einer Höhle. */
export interface CaveClaim {
  caveId: string;
  allianceId: string;
  ms: number;
  /** Sitzt am Ende drin; entscheidet bei Gleichstand. */
  inside: boolean;
}

/** Vergibt die Höhlen: längste Zeit zuerst, jede an die erste Allianz, die ihre Grenze noch nicht erreicht hat. */
export function awardCaves(claims: CaveClaim[], limitOf: (allianceId: string) => number): Map<string, CaveClaim> {
  const place = (c: CaveClaim) => CAVE_SPOTS.findIndex((s) => s.id === c.caveId);
  const sorted = claims.filter((c) => c.ms > 0).sort((a, b) => b.ms - a.ms || Number(b.inside) - Number(a.inside) || place(a) - place(b));
  const won = new Map<string, CaveClaim>();
  const count = new Map<string, number>();
  for (const c of sorted) {
    const has = count.get(c.allianceId) ?? 0;
    if (won.has(c.caveId) || has >= limitOf(c.allianceId)) continue;
    won.set(c.caveId, c);
    count.set(c.allianceId, has + 1);
  }
  return won;
}
