/**
 * Stand der vier Dino-Höhlen beim Freitagskampf (docs/superpowers/specs/2026-12-25-dino-hoehlen-design.md).
 * Jede Höhle ist ein Dinonest mit Besetzungszeit; Kampf und Zeiten rechnen dieselben Funktionen wie am Vulkan. Reine Funktionen.
 */
import type { CavesDTO, NestDTO } from '../shared/apiTypes.ts';
import { CAVES_LIVE, CAVE_BATTLE, awardCaves, caveGuardianPower, caveLimit, type CaveWindow } from '../shared/caveBattle.ts';
import { CAVE_SPOTS } from '../shared/caveSpots.ts';
import { creditHold, holdStandings, takeHold, type VolcanoControl } from '../shared/volcanoControl.ts';
import type { VolcanoContribution } from '../shared/volcanoGarrison.ts';
import { applyNest, guardians } from './nests.ts';
import { assaultVolcano, type AssaultOptions, type AssaultResult } from './volcanoAssault.ts';

export interface CaveOwner {
  allianceId: string;
  /** Gewertete Besetzungszeit. */
  ms: number;
  /** Mitglieder am Ende des Kampfs: Anspruch hat, wer hier steht und noch in der Allianz ist. */
  members: string[];
}

export interface Cave extends NestDTO, VolcanoControl {
  holderSide: string | null;
  /** Besitzer bis zum Beginn des nächsten Kampfs; null = die Höhle bleibt zu. */
  owner: CaveOwner | null;
}

export interface CaveWorld {
  /** Beginn des laufenden oder letzten Kampfs, 0 = noch keiner. */
  startsAt: number;
  endsAt: number;
  /** Der Kampf läuft oder ist noch nicht ausgewertet. */
  fighting: boolean;
  /** Beginn des Kampfs, der zuletzt angekündigt wurde. */
  announcedFor: number;
  guardianPower: number;
  /** Allianzen, die vor diesem Kampf eine Höhle hatten. */
  previousOwners: string[];
  caves: Record<string, Cave>;
}

export type CaveEvent =
  | { type: 'soon'; startsAt: number }
  | { type: 'start'; endsAt: number }
  | { type: 'result'; won: { caveId: string; allianceId: string; ms: number }[] };

type AllianceOf = (allianceId: string) => { tag: string; name: string; members: { uid: string }[] } | undefined;

/**
 * Schalter: DINO_CAVES=off macht die Höhlen zur Kulisse, ebenso eine abgeschaltete Server-Wirtschaft (ECONOMY_AUTHORITY).
 * CAVE_BATTLE=now und CAVE_EASY=true sind nur zum Testen und wirken nicht im Live-Betrieb.
 */
export function caveSwitches(env: Record<string, string | undefined>, live = CAVES_LIVE): { enabled: boolean; testFight: boolean; easy: boolean } {
  const prod = env.NODE_ENV === 'production';
  return {
    enabled: env.DINO_CAVES !== 'off' && env.ECONOMY_AUTHORITY !== 'false' && (live || !prod),
    testFight: !prod && env.CAVE_BATTLE === 'now',
    easy: !prod && env.CAVE_EASY === 'true',
  };
}

const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : 0);
const names = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

export function createCaves(saved?: unknown): CaveWorld {
  const s = (saved && typeof saved === 'object' ? saved : {}) as Partial<Record<keyof CaveWorld, unknown>>;
  const old = (s.caves && typeof s.caves === 'object' ? s.caves : {}) as Record<string, Partial<Cave> | undefined>;
  const guardianPower = count(s.guardianPower) || caveGuardianPower(false);
  const caves: Record<string, Cave> = {};
  for (const spot of CAVE_SPOTS) {
    const kept = old[spot.id];
    caves[spot.id] = {
      ...guardians(guardianPower), phase: 'peace', battleEndsAt: 0, holds: {}, owner: null, updatedAt: 0,
      ...(Array.isArray(kept?.contributions) ? kept : {}),
      ...spot,
    };
  }
  return {
    startsAt: count(s.startsAt), endsAt: count(s.endsAt), fighting: s.fighting === true, announcedFor: count(s.announcedFor),
    guardianPower, previousOwners: names(s.previousOwners), caves,
  };
}

const ownersOf = (world: CaveWorld): string[] => [...new Set(Object.values(world.caves).flatMap((c) => (c.owner ? [c.owner.allianceId] : [])))];

function startFight(world: CaveWorld, window: CaveWindow, nowMs: number, guardianPower: number): CaveEvent {
  Object.assign(world, { ...window, fighting: true, guardianPower, previousOwners: ownersOf(world) });
  for (const c of Object.values(world.caves)) {
    Object.assign(c, guardians(guardianPower), { phase: 'battle', battleEndsAt: window.endsAt, holds: {}, owner: null, updatedAt: nowMs });
  }
  return { type: 'start', endsAt: window.endsAt };
}

/** Auswertung: Die Zeiten stehen fest, die Sieger bekommen ihre Höhle, alle Besatzungen gehen heim. */
function finishFight(world: CaveWorld, nowMs: number, allianceOf: AllianceOf): CaveEvent {
  const endsAt = Math.min(nowMs, world.endsAt);
  const caves = Object.values(world.caves);
  const claims = caves.flatMap((c) =>
    holdStandings(c, endsAt).map((s) => ({ caveId: c.id, allianceId: s.key.slice(2), ms: s.ms, inside: s.key === c.holderSide })));
  const awarded = awardCaves(claims.filter((c) => allianceOf(c.allianceId)), (id) => caveLimit(world.previousOwners, id));
  const won: Extract<CaveEvent, { type: 'result' }>['won'] = [];
  for (const c of caves) {
    const claim = awarded.get(c.id);
    creditHold(c, endsAt);
    Object.assign(c, guardians(world.guardianPower), { phase: 'peace', owner: null, updatedAt: nowMs });
    if (!claim) continue;
    const { allianceId, ms } = claim;
    c.owner = { allianceId, ms, members: (allianceOf(allianceId)?.members ?? []).map((m) => m.uid) };
    won.push({ caveId: c.id, allianceId, ms });
  }
  Object.assign(world, { fighting: false, endsAt });
  return { type: 'result', won };
}

/** Zeitplan: abgelaufenen Kampf auswerten, den nächsten ankündigen und beginnen. Fällige Ankünfte vorher abwickeln. */
export function settleCaves(world: CaveWorld, window: CaveWindow | null, nowMs: number, guardianPower: number, allianceOf: AllianceOf): CaveEvent[] {
  const events: CaveEvent[] = [];
  const starts = window !== null && nowMs >= window.startsAt && nowMs < window.endsAt && window.startsAt > world.startsAt;
  if (world.fighting && (starts || nowMs >= world.endsAt)) events.push(finishFight(world, nowMs, allianceOf));
  if (starts) {
    events.push(startFight(world, window, nowMs, guardianPower));
  } else if (window && nowMs < window.startsAt && nowMs >= window.startsAt - CAVE_BATTLE.announceMs && world.announcedFor !== window.startsAt) {
    world.announcedFor = window.startsAt;
    events.push({ type: 'soon', startsAt: window.startsAt });
  }
  return events;
}

/** Höhlen abgeschaltet: Ein laufender Kampf endet ohne Sieger. */
export function stopCaves(world: CaveWorld, nowMs: number): boolean {
  if (!world.fighting) return false;
  world.fighting = false;
  for (const c of Object.values(world.caves)) Object.assign(c, guardians(world.guardianPower), { phase: 'peace', holds: {}, updatedAt: nowMs });
  return true;
}

/** Besatzung übernehmen. Fehlt der Eroberer, rückt der Erste nach; ist niemand mehr drin, stehen wieder die Wächter da. */
function setGarrison(world: CaveWorld, c: Cave, list: VolcanoContribution[], nowMs: number): void {
  c.updatedAt = nowMs;
  if (list.length === 0) {
    creditHold(c, nowMs);
    Object.assign(c, guardians(world.guardianPower));
    return;
  }
  if (!list.some((p) => p.uid === c.holderUid)) Object.assign(c, { holderUid: list[0].uid, holderTribeName: list[0].name });
  applyNest(c, list);
}

export function assaultCave(world: CaveWorld, c: Cave, attackers: VolcanoContribution[], o: AssaultOptions): AssaultResult {
  const result = assaultVolcano(c, attackers, { ...o, powerCap: Infinity, guardianName: CAVE_BATTLE.guardian.name }, { apply: applyNest, capture: takeHold });
  setGarrison(world, c, c.contributions, o.nowMs);
  return result;
}

/** Holt Trupps aus den Besatzungen, die dort nicht mehr hingehören. true = es hat sich etwas geändert. */
export function evictFromCaves(world: CaveWorld, isOut: (uid: string, allianceId: string) => boolean, nowMs: number): boolean {
  let changed = false;
  for (const c of Object.values(world.caves)) {
    if (!c.holderSide) continue;
    const allianceId = c.holderSide.slice(2);
    const stay = c.contributions.filter((p) => !isOut(p.uid, allianceId));
    if (stay.length === c.contributions.length) continue;
    setGarrison(world, c, stay, nowMs);
    changed = true;
  }
  return changed;
}

export function renameCavePlayer(world: CaveWorld, fromUid: string, toUid: string): void {
  for (const c of Object.values(world.caves)) {
    for (const p of c.contributions) if (p.uid === fromUid) p.uid = toUid;
    if (c.holderUid === fromUid) c.holderUid = toUid;
    if (c.owner) c.owner.members = c.owner.members.map((uid) => (uid === fromUid ? toUid : uid));
  }
}

/** Eigene Trupps in den Höhlen. */
export const caveGarrisonsOf = (world: CaveWorld, uid: string) =>
  Object.values(world.caves).flatMap((c) =>
    c.contributions.filter((p) => p.uid === uid).map((p) => ({ caveId: c.id, heroIds: p.heroIds, troops: p.troops })));

/** Was alle sehen dürfen: keine Truppen und Namen einzelner Mitstreiter, keine Mitgliederlisten. */
export function cavesView(world: CaveWorld, window: CaveWindow | null, nowMs: number, allianceOf: AllianceOf): CavesDTO {
  const named = (allianceId: string) => {
    const a = allianceOf(allianceId);
    return a ? { allianceId, tag: a.tag, name: a.name } : null;
  };
  return {
    asOf: nowMs,
    fight: world.fighting ? { startsAt: world.startsAt, endsAt: world.endsAt } : null,
    nextStartsAt: window && window.startsAt > nowMs ? window.startsAt : null,
    previousOwners: world.fighting ? world.previousOwners : ownersOf(world),
    caves: Object.values(world.caves).map((c) => {
      const holder = c.holderSide ? named(c.holderSide.slice(2)) : null;
      const owner = c.owner ? named(c.owner.allianceId) : null;
      return {
        id: c.id, name: c.name, x: c.x, y: c.y,
        holder: holder && { ...holder, tribeName: c.holderTribeName ?? '', since: c.holderSince ?? 0 },
        power: c.garrisonPower,
        soldiers: c.garrisonTroops.slinger + c.garrisonTroops.clubman + c.garrisonTroops.dinorider,
        capacity: c.garrisonCapacity,
        standings: holdStandings(c, nowMs).map((s) => ({ allianceId: s.key.slice(2), name: s.name, ms: s.ms })),
        owner: owner && { ...owner, ms: c.owner!.ms },
      };
    }),
  };
}
