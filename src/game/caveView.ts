/**
 * Dino-Höhlen im Browser: was Schild und Fenster sagen. Reine Funktionen ohne Zugriff auf Spielstand und Bildschirm.
 * Regeln und Zahlen: src/shared/caveBattle.ts. Übersetzt wird beim Anzeigen (Zeilen in src/shared/uiTextCaves.ts).
 */
import type { CaveDTO, CavesDTO } from '../shared/apiTypes.ts';
import { CAVE_BATTLE, caveLimit, caveRefusal, holdClock } from '../shared/caveBattle.ts';
import { CAVE_ENTRY } from '../shared/dinoCaves.ts';
import { TROOP_TYPES, type TroopType } from '../shared/troopRules.ts';
import { caveTheme } from './chamberView.ts';

/** Wem etwas gehört, aus Sicht des Spielers. 'none' = niemandem, also den Wächtern. */
export type CaveSide = 'own' | 'enemy' | 'none';

export interface CaveViewer {
  allianceId: string | null;
  bonfire: number;
  /** Eigener Trupp in dieser Höhle. */
  squad: { heroIds: string[]; troops: Record<TroopType, number> } | null;
  /** Darf der Spieler in die Kammern dieser Höhle? Das weiß nur der Server, null = noch nicht gefragt. */
  access: boolean | null;
}

export interface CaveSign {
  meta: string;
  side: CaveSide;
  fight: boolean;
}

export interface CaveCard {
  id: string;
  title: string;
  sub: string;
  /** Wer drin sitzt und wer wie lange drin saß, null = gerade kein Kampf. */
  fight: { who: string; side: CaveSide; force: string; standings: { who: string; time: string; side: CaveSide }[] } | null;
  /** Eigener Trupp in der Höhle, '' = keiner. */
  squad: string;
  lines: string[];
  action: 'attack' | 'reinforce' | null;
  /** Warum der Spieler im laufenden Kampf nicht angreifen kann, '' = es geht. */
  problem: string;
  /** Der Spieler darf in die Kammern (src/game/chamberView.ts). */
  open: boolean;
}

const sideOf = (allianceId: string | undefined, mine: string | null): CaveSide =>
  !allianceId ? 'none' : allianceId === mine ? 'own' : 'enemy';
const nameOf = (a: { tag: string; name: string }) => `[${a.tag}] ${a.name}`;
const num = (n: number) => Math.round(n).toLocaleString('de-DE');
/** Angefangene Sekunden zählen, 0:00 steht erst am Ende da. */
const restClock = (endsAt: number, nowMs: number) => holdClock(Math.max(0, Math.ceil((endsAt - nowMs) / 1000)) * 1000);

/** Besetzungszeiten jetzt: Wer drin sitzt, sammelt seit dem letzten Stand des Servers weiter, höchstens bis zum Kampfende. */
export function caveStandings(cave: CaveDTO, caves: CavesDTO, nowMs: number): CaveDTO['standings'] {
  const running = caves.fight ? Math.max(0, Math.min(nowMs, caves.fight.endsAt) - caves.asOf) : 0;
  return cave.standings
    .map((s) => (s.allianceId === cave.holder?.allianceId ? { ...s, ms: s.ms + running } : s))
    .sort((a, b) => b.ms - a.ms);
}

export function caveSign(cave: CaveDTO, caves: CavesDTO, myAllianceId: string | null, nowMs: number): CaveSign {
  const { fight } = caves;
  const who = fight ? cave.holder : cave.owner;
  const tag = who ? `[${who.tag}]` : '';
  const meta = fight ? `⚔ ${restClock(fight.endsAt, nowMs)} ${tag}`.trim() : tag && `👑 ${tag}`;
  return { meta, side: sideOf(who?.allianceId, myAllianceId), fight: fight !== null };
}

/** Wochentag und Uhrzeit in der Zeitzone des Spielers. */
function dayAndTime(atMs: number): { day: string; time: string } {
  const at = new Date(atMs);
  return { day: at.toLocaleDateString('de-DE', { weekday: 'long' }), time: at.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) };
}

function ownerLine(cave: CaveDTO, nextStartsAt: number | null, mine: boolean): string {
  const { owner } = cave;
  if (nextStartsAt === null) {
    if (!owner) return 'Diese Höhle gehört noch niemandem.';
    return mine ? 'Gehört eurer Allianz bis zum nächsten Kampf.' : `Gehört ${nameOf(owner)} bis zum nächsten Kampf.`;
  }
  const { day, time } = dayAndTime(nextStartsAt);
  if (!owner) return `Diese Höhle gehört noch niemandem. Gekämpft wird am ${day} um ${time} Uhr.`;
  return mine ? `Gehört eurer Allianz bis ${day}, ${time} Uhr.` : `Gehört ${nameOf(owner)} bis ${day}, ${time} Uhr.`;
}

/** Alles, was das Fenster einer Höhle zeigt. `duration`: Dauer in Worten, z. B. „3 T. 4 Std.“. */
export function caveCard(cave: CaveDTO, caves: CavesDTO, viewer: CaveViewer, nowMs: number, duration: (sec: number) => string): CaveCard {
  const mine = viewer.allianceId;
  const two = mine !== null && caveLimit(caves.previousOwners, mine) > 1;
  const { fight, nextStartsAt } = caves;
  const theme = caveTheme(cave.id);

  if (!fight) {
    const own = sideOf(cave.owner?.allianceId, mine) === 'own';
    const lines = [ownerLine(cave, nextStartsAt, own), theme];
    const card = { id: cave.id, title: cave.name, sub: `[X: ${cave.x}, Y: ${cave.y}]`, fight: null, squad: '', lines, action: null, problem: '' };
    if (own && viewer.access !== false) return { ...card, open: viewer.access === true };
    lines.push(own ? CAVE_ENTRY.joinedLate : CAVE_ENTRY.notOwner);
    if (nextStartsAt !== null) lines.push(`Nächster Kampf in ${duration(Math.max(0, nextStartsAt - nowMs) / 1000)}`);
    lines.push(
      `Einmal in der Woche wird ${CAVE_BATTLE.durationMs / 60_000} Minuten lang um die vier Dino-Höhlen gekämpft. Wer eine Höhle am längsten besetzt, dem gehört sie bis zum nächsten Kampf.`,
      `Mitkämpfen dürfen Allianzmitglieder ab Signalfeuer Stufe ${CAVE_BATTLE.minBonfire}.`
    );
    if (mine) {
      lines.push(two
        ? 'Eure Allianz darf im nächsten Kampf zwei Höhlen gewinnen, weil ihr schon eine gehört.'
        : 'Eure Allianz darf im nächsten Kampf eine Höhle gewinnen.');
    }
    return { ...card, open: false };
  }

  const { holder } = cave;
  const side = sideOf(holder?.allianceId, mine);
  const held = caves.caves.filter((c) => mine !== null && c.holder?.allianceId === mine).length;
  const problem = nowMs >= fight.endsAt
    ? 'Der Kampf ist vorbei. Gleich steht fest, wem die Höhle gehört.'
    : caveRefusal({ allianceId: mine, bonfire: viewer.bonfire, held, own: side === 'own', previousOwners: caves.previousOwners })?.error ?? '';
  const soldiers = TROOP_TYPES.reduce((sum, t) => sum + (viewer.squad?.troops[t] ?? 0), 0);
  return {
    id: cave.id,
    title: `Kampf um die ${cave.name}`,
    sub: `noch ${restClock(fight.endsAt, nowMs)}`,
    fight: {
      who: holder ? nameOf(holder) : CAVE_BATTLE.guardian.name,
      side,
      force: holder ? `${num(cave.soldiers)} von ${num(cave.capacity)} Soldaten, Kampfkraft ${num(cave.power)}` : `Kampfkraft ${num(cave.power)}`,
      standings: caveStandings(cave, caves, nowMs).map((s) => ({ who: s.name, time: holdClock(s.ms), side: sideOf(s.allianceId, mine) })),
    },
    squad: !viewer.squad ? '' : soldiers > 0
      ? `Dein Trupp sitzt drin (${num(soldiers)} Soldaten) und kommt nach dem Kampf von selbst zurück.`
      : 'Dein Trupp sitzt drin und kommt nach dem Kampf von selbst zurück.',
    lines: problem ? [theme] : [
      theme,
      two
        ? 'Eure Allianz darf heute zwei Höhlen gewinnen, weil ihr letzte Woche eine gehört hat.'
        : 'Eure Allianz darf heute eine Höhle gewinnen.',
      'Zurückrufen geht nicht: Ein Trupp in der Höhle bleibt bis zum Kampfende drin.',
    ],
    action: problem ? null : side === 'own' ? 'reinforce' : 'attack',
    problem,
    open: false,
  };
}
