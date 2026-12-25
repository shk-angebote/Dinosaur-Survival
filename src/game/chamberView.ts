/**
 * Kammern der Dino-Höhlen im Browser: was Fenster, Truppwahl, Marschkarte und Rückkehr-Meldung sagen.
 * Reine Funktionen ohne Zugriff auf Spielstand und Bildschirm. Die Vorschau rechnet mit denselben Regeln wie der Server (src/shared/dinoCaves.ts).
 * Übersetzt wird beim Anzeigen (Zeilen in src/shared/uiTextCaves.ts), nur die Namen der Beute kommen schon übersetzt herein.
 */
import type { CavesDTO, DelveJobDTO } from '../shared/apiTypes.ts';
import { CAVE_SPOTS } from '../shared/caveSpots.ts';
import type { TroopCounts } from '../shared/combatPower.ts';
import {
  CHAMBER_COUNT, DELVE, chamberAt, chamberLoot, chamberPower, clearedChambers, delveLoot, delveWounded, planDelve, type ChamberProgress,
} from '../shared/dinoCaves.ts';
import type { DinoSpeciesRule } from '../shared/dinoRules.ts';
import { DINO_HUNT_STAMINA_COST } from '../shared/huntRules.ts';
import { TROOP_TYPES } from '../shared/troopRules.ts';
import type { DelveMarch } from './delveMarches.ts';
import { lootList, type NameOf } from './lootList.ts';

const num = (n: number) => Math.round(n).toLocaleString('de-DE');
const total = (troops: TroopCounts) => TROOP_TYPES.reduce((sum, t) => sum + troops[t], 0);

const THEMES: Record<string, string> = {
  cave_north: 'Hier liegen Amethyste und Kisten für die Ausrüstung deiner Helden.',
  cave_south: 'Hier liegen Splitter für neue und stärkere Helden.',
  cave_west: 'Hier liegt Malerei für die Fähigkeiten deiner Helden.',
  cave_east: 'Hier liegen Beschleuniger und Marsch-Tempo.',
};
/** Was es in dieser Höhle zu holen gibt. */
export const caveTheme = (caveId: string): string => THEMES[caveId];

/** Ändert sich, sobald ein Kampf beginnt oder endet. Danach muss das Spiel neu fragen, in welche Höhlen der Spieler darf. */
export const caveOwnersKey = (caves: CavesDTO | null): string =>
  caves ? [caves.week, ...caves.caves.map((c) => c.owner?.allianceId ?? '')].join('|') : '';

/** Wo der Trupp gerade ist. In der Höhle geht es nach dem Plan, eine Niederlage zeigt erst die Umkehr. */
export function delvePhaseText(march: DelveMarch, nowMs: number): string {
  const { from, to, arriveAt, troops } = march.job;
  if (march.phase === 'marching_out') return `Hinmarsch (${num(total(troops))} Soldaten)`;
  if (march.phase === 'marching_back') return 'Rückmarsch zur Siedlung';
  const chamber = Math.min(to, from + Math.floor((nowMs - arriveAt) / DELVE.chamberMs));
  return chamber === to ? `Erkundet Kammer ${to}` : `Erkundet Kammer ${chamber} (Ziel: Kammer ${to})`;
}

export interface ChamberBoard {
  caveId: string;
  /** Alle Kammern: geräumt, als Nächstes dran (oder Ziel des Trupps, der unterwegs ist), noch bewohnt. */
  cells: { state: 'cleared' | 'next' | 'waiting'; treasure: boolean }[];
  progress: string;
  /** Nächste Kammer, null = alles geräumt oder ein Trupp ist unterwegs. Dann sagt `note`, warum. */
  next: { title: string; who: string; loot: string[] } | null;
  note: string;
  /** Eigener Trupp in dieser Höhle: was er tut und bis wann. */
  squad: { phase: string; endsAt: number } | null;
}

/** Fenster der Besitzer. `week`: der Kampf, zu dem Besitzer und Kammerstand gehören. `march`: eigener Trupp in dieser Höhle. */
export function chamberBoard(at: {
  caveId: string;
  week: number;
  chambers: Record<string, ChamberProgress> | undefined;
  easy: boolean;
  march: DelveMarch | undefined;
  nowMs: number;
  nameOf: NameOf;
}): ChamberBoard {
  const { caveId, week, march } = at;
  const cleared = clearedChambers(at.chambers, caveId, week);
  const chamber = cleared + 1;
  // Ein Trupp aus der Vorwoche räumt nichts mehr von den neuen Kammern
  const goal = march?.job.fight === week ? march.job.to : chamber;
  const cells = Array.from({ length: CHAMBER_COUNT }, (_, i) => ({
    state: i < cleared ? 'cleared' as const : i < goal ? 'next' as const : 'waiting' as const,
    treasure: chamberAt(i + 1).treasure,
  }));
  const board = { caveId, cells, progress: `${cleared} von ${CHAMBER_COUNT} geräumt`, next: null, note: '', squad: null };
  if (march) {
    return {
      ...board, note: 'In dieser Dino-Höhle ist schon ein Trupp von dir unterwegs.', squad: { phase: delvePhaseText(march, at.nowMs), endsAt: march.phaseEndsAt },
    };
  }
  if (chamber > CHAMBER_COUNT) return { ...board, note: 'Du hast hier schon alle Kammern geräumt. Nach dem nächsten Kampf sind sie wieder bewohnt.' };
  const { species, level, treasure } = chamberAt(chamber);
  return {
    ...board,
    next: {
      title: treasure ? `Als Nächstes: Schatzkammer ${chamber}` : `Als Nächstes: Kammer ${chamber}`,
      who: `${species.name}, Stufe ${level}, Kampfkraft ${num(chamberPower(chamber, at.easy))}`,
      loot: lootList(chamberLoot(caveId, chamber), at.nameOf),
    },
  };
}

export interface Odds {
  chance: string;
  tone: 'sure' | 'risky' | 'hopeless';
}

/** „sicher“ und „keine Chance“ stehen nur da, wenn es genau so ist. */
function odds(chance: number): Odds {
  if (chance >= 1) return { chance: 'sicher', tone: 'sure' };
  if (chance <= 0) return { chance: 'keine Chance', tone: 'hopeless' };
  return { chance: `${Math.max(1, Math.min(99, Math.round(chance * 100)))} %`, tone: 'risky' };
}

export interface DelvePreview {
  caveId: string;
  from: number;
  /** Ziel des Zugs: vorgeschlagen oder mit − und + gewählt. */
  depth: number;
  rows: ({ chamber: string; who: string; power: string } & Odds)[];
  /** Beute aller Kammern dieses Zugs. */
  loot: string[];
  /** Verwundete, wenn der Trupp sein Ziel erreicht. */
  wounded: number;
  squadPower: string;
  /** Aussicht, bis zum Ziel zu kommen. */
  outlook: Odds;
  /** Was eine Niederlage kostet, '' = der Zug ist sicher. */
  risk: string;
}

/** Vorschau eines Zugs. `depth`: null = die tiefste sichere Kammer, mindestens die nächste. */
export function delvePreview(run: {
  caveId: string;
  cleared: number;
  depth: number | null;
  troops: TroopCounts;
  powerOf: (troops: TroopCounts, species: DinoSpeciesRule) => number;
  lossFactor: number;
  easy: boolean;
  nameOf: NameOf;
}): DelvePreview {
  const { caveId, troops, lossFactor } = run;
  const from = run.cleared + 1;
  const all = planDelve({ from, to: CHAMBER_COUNT, troops, powerOf: run.powerOf, lossFactor, easy: run.easy });
  const unsure = all.findIndex((s) => s.chance < 1);
  const wanted = run.depth ?? (unsure < 0 ? CHAMBER_COUNT : from + unsure - 1);
  const depth = Math.max(from, Math.min(CHAMBER_COUNT, wanted));
  const steps = all.slice(0, depth - from + 1);
  const outlook = odds(steps.reduce((product, s) => product * s.chance, 1));
  const lost = total(delveWounded(troops, troops, false, lossFactor));
  return {
    caveId, from, depth, outlook,
    rows: steps.map((s) => ({ chamber: `Kammer ${s.chamber}`, who: chamberAt(s.chamber).species.name, power: num(s.power), ...odds(s.chance) })),
    loot: lootList(delveLoot(caveId, from, depth), run.nameOf),
    wounded: total(troops) - total(steps[steps.length - 1].standing),
    squadPower: num(steps[0].squadPower),
    risk: outlook.tone === 'sure' ? ''
      : lost > 0 ? `Scheitert der Trupp, kommt er ohne Beute und mit mindestens ${num(lost)} Verwundeten zurück.`
      : 'Scheitert der Trupp, kommt er ohne Beute zurück.',
  };
}

/** Warum gerade kein Trupp losziehen kann, '' = es geht. `soldiers`: gewählte Soldaten. */
export function delveProblem(at: { freeMarches: number; stamina: number; freeSoldiers: number; soldiers: number }): string {
  if (at.freeMarches < 1) return 'Alle Marschwarteschlangen belegt';
  if (at.stamina < DINO_HUNT_STAMINA_COST) return `Dir fehlt Ausdauer: Du hast ${at.stamina} von ${DINO_HUNT_STAMINA_COST}.`;
  if (at.freeSoldiers < 1) return 'Gerade ist kein Soldat frei.';
  return at.soldiers < 1 ? 'Wähle mindestens einen Soldaten.' : '';
}

/** Meldung nach der Rückkehr. `items`: was der Server gebucht hat. */
export function delveNotice(job: DelveJobDTO, items: Record<string, number>, nameOf: NameOf): { title: string; detail: string } {
  const cave = CAVE_SPOTS.find((s) => s.id === job.caveId)!.name;
  const wounded = total(job.wounded);
  return {
    title: !job.victory ? `${cave}: Kammer ${job.reached} war zu stark`
      : job.from < job.to ? `${cave}: Kammern ${job.from} bis ${job.to} geräumt` : `${cave}: Kammer ${job.to} geräumt`,
    detail: [...(job.victory ? lootList(items, nameOf) : ['Ohne Beute zurück']), ...(wounded > 0 ? [`${num(wounded)} Verwundete`] : [])].join(', '),
  };
}
