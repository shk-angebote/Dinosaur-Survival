/**
 * Boss-Dinos auf dem Server: erzeugen nach Serveralter, mehrere Rallyes je Boss möglich (wer zuerst ankommt
 * und gewinnt, bekommt ihn), nach einem Sieg später an anderer Stelle neu. Reine Funktionen auf `BossWorld`.
 */
import type { BossDTO } from '../shared/apiTypes.ts';
import { BOSS_RESPAWN_MS, bossSlots, bossTarget } from '../shared/bossRules.ts';
import { onTimeParticipants } from '../shared/rallyJoin.ts';
import { isRallyDueForResolution, WORLD_RALLY_TARGETS, type RallyBattleResultDTO, type RallyDTO, type RallyTargetDTO, emptyRallyTroops, sanitizeRallyTroops } from '../shared/rallyEngine.ts';
import { isNoSpawnSpot, pickFreeSpawnSpot, spawnAnywhere, type ExclusionPoint, type SpawnAllowed } from '../shared/worldDinos.ts';

export interface BossWorld {
  /** Erster Start des Servers mit Bossen; daraus ergibt sich das Serveralter. */
  startedAt: number;
  bosses: Record<string, BossDTO>;
}

const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const template = (typeId: string) => WORLD_RALLY_TARGETS.find((t) => t.targetId === typeId);

export function sanitizeBossWorld(raw: unknown, nowMs: number): BossWorld {
  const r = raw && typeof raw === 'object' ? (raw as Partial<BossWorld>) : {};
  const out: BossWorld = { startedAt: Number(r.startedAt) > 0 ? Number(r.startedAt) : nowMs, bosses: {} };
  for (const b of Object.values(r.bosses ?? {})) {
    if (!b || typeof b.id !== 'string' || !template(b.typeId)) continue;
    if (!(b.xPct >= 0 && b.xPct <= 100 && b.yPct >= 0 && b.yPct <= 100)) continue;
    out.bosses[b.id] = {
      id: b.id, typeId: b.typeId, xPct: b.xPct, yPct: b.yPct,
      spawnVersion: Math.max(0, Math.floor(Number(b.spawnVersion) || 0)),
      ...(Number(b.respawnAt) > 0 ? { respawnAt: Number(b.respawnAt) } : {}),
    };
  }
  return out;
}

/** Freier Platz mit Abstand zu Dörfern, Stellen, Dinos und den anderen Bossen. */
function spotFor(world: BossWorld, exceptId: string, exclusions: ExclusionPoint[], rand: () => number, allowed: SpawnAllowed) {
  const others = Object.values(world.bosses)
    .filter((b) => b.id !== exceptId)
    .map((b) => ({ gx: b.xPct * 12, gy: b.yPct * 12, minDist: 60 }));
  const { xPct, yPct } = pickFreeSpawnSpot([...exclusions, ...others], rand, allowed);
  return { xPct, yPct };
}

/** Freigeschaltete Plätze anlegen; Plätze, die es laut Tabelle nicht mehr gibt, ohne laufende Rallye entfernen. */
export function ensureBosses(world: BossWorld, nowMs: number, unlockAll: boolean, exclusions: ExclusionPoint[], rand: () => number, allowed: SpawnAllowed = spawnAnywhere): boolean {
  const slots = bossSlots(nowMs - world.startedAt, unlockAll);
  const wanted = new Set(slots.map((s) => s.id));
  let changed = false;
  for (const b of Object.values(world.bosses)) {
    if (!wanted.has(b.id)) {
      delete world.bosses[b.id];
      changed = true;
    } else if (!allowed(b.xPct * 12, b.yPct * 12) || isNoSpawnSpot(b.xPct * 12, b.yPct * 12)) {
      // Steht im Nebel, im roten Bereich oder auf einer Höhle: umsetzen
      Object.assign(b, spotFor(world, b.id, exclusions, rand, allowed));
      b.spawnVersion += 1;
      changed = true;
    }
  }
  for (const s of slots) {
    if (has(world.bosses, s.id)) continue;
    world.bosses[s.id] = { id: s.id, typeId: s.typeId, ...spotFor(world, s.id, exclusions, rand, allowed), spawnVersion: 0 };
    changed = true;
  }
  return changed;
}

/** Ergebnis für eine Rallye, die zu spät kommt: kein Kampf, keine Verluste, keine Beute. */
function missedBattle(rally: RallyDTO, nowMs: number): RallyBattleResultDTO {
  const outcomes: RallyBattleResultDTO['participantOutcomes'] = {};
  for (const p of onTimeParticipants(rally)) {
    outcomes[p.playerId] = {
      surviving: sanitizeRallyTroops(p.troops),
      wounded: emptyRallyTroops(),
      dead: emptyRallyTroops(),
      loot: { meat: 0, wood: 0, stone: 0, fur: 0 },
    };
  }
  return {
    victory: false,
    missed: true,
    totalRallyPower: onTimeParticipants(rally).reduce((sum, p) => sum + Math.max(0, Math.round(Number(p.power) || 0)), 0),
    targetPower: Math.max(1, Math.round(rally.target.power)),
    lossRate: 0,
    battleTimestamp: nowMs,
    returnEndsAt: nowMs + rally.returnDurationMs,
    participantOutcomes: outcomes,
  };
}

/**
 * Besteht eine Rallye nach der Sammelzeit nur aus dem Starter, wird sie storniert: kein Kampf, keine Verluste,
 * die Truppen sind sofort frei, der Boss bleibt stehen. Gibt die stornierten Rallyes zurück.
 */
export function cancelLoneRallies(rallies: Iterable<RallyDTO>, nowMs: number): RallyDTO[] {
  return [...rallies]
    .filter((r) => r.bossSpawn !== undefined && r.status === 'gathering' && nowMs >= r.gatherEndsAt && onTimeParticipants(r).length < 2)
    .map((rally) => ({
      ...rally,
      status: 'resolved' as const,
      battleResult: { ...missedBattle(rally, nowMs), missed: undefined, cancelled: true, returnEndsAt: nowMs },
    }));
}

const arrival = (r: RallyDTO) => r.gatherEndsAt + r.marchDurationMs;

/**
 * Alle angekommenen Boss-Rallyes in der Reihenfolge ihrer Ankunft auswerten. Die erste siegreiche nimmt den Boss,
 * spätere finden ihn nicht mehr vor. Gibt die ausgewerteten Rallyes zurück.
 */
export function resolveBossRallies(
  world: BossWorld,
  rallies: Iterable<RallyDTO>,
  nowMs: number,
  fight: (rally: RallyDTO, nowMs: number) => { battleResult: RallyBattleResultDTO; updatedTarget: RallyTargetDTO }
): RallyDTO[] {
  const due = [...rallies]
    .filter((r) => r.bossSpawn !== undefined && isRallyDueForResolution(r, nowMs))
    .sort((a, b) => arrival(a) - arrival(b) || a.createdAt - b.createdAt);
  return due.map((rally) => {
    const boss = has(world.bosses, rally.target.targetId) ? world.bosses[rally.target.targetId] : undefined;
    if (!boss || boss.respawnAt || boss.spawnVersion !== rally.bossSpawn) {
      return { ...rally, status: 'resolved', battleResult: missedBattle(rally, nowMs) };
    }
    // Nur wer rechtzeitig beim Starter war, kämpft mit und bekommt Beute
    const { battleResult, updatedTarget } = fight({ ...rally, participants: onTimeParticipants(rally) }, nowMs);
    if (battleResult.victory) boss.respawnAt = nowMs + BOSS_RESPAWN_MS;
    return { ...rally, status: 'resolved', battleResult, target: updatedTarget };
  });
}

/** Fällige Bosse an neuer Stelle erscheinen lassen. */
export function settleBosses(world: BossWorld, nowMs: number, exclusions: ExclusionPoint[], rand: () => number, allowed: SpawnAllowed = spawnAnywhere): boolean {
  let changed = false;
  for (const b of Object.values(world.bosses)) {
    if (b.respawnAt && nowMs >= b.respawnAt) {
      Object.assign(b, spotFor(world, b.id, exclusions, rand, allowed));
      b.spawnVersion += 1;
      delete b.respawnAt;
      changed = true;
    }
  }
  return changed;
}

/** Bosse, die gerade auf der Karte stehen. */
export const visibleBosses = (world: BossWorld): BossDTO[] => Object.values(world.bosses).filter((b) => !b.respawnAt);

export type BossTargetResult = { ok: true; target: RallyTargetDTO; spawnVersion: number } | { ok: false; code: 'no_boss'; error: string };

/** Rally-Ziel aus dem Boss auf der Karte. Vom Browser zählt nur die Kennung. */
export function bossRallyTarget(world: BossWorld, requested: unknown): BossTargetResult {
  const id = requested && typeof requested === 'object' ? (requested as { targetId?: unknown }).targetId : undefined;
  const boss = typeof id === 'string' && has(world.bosses, id) ? world.bosses[id] : undefined;
  const target = boss && !boss.respawnAt ? bossTarget(boss) : null;
  if (!boss || !target) return { ok: false, code: 'no_boss', error: 'Diesen Boss gibt es gerade nicht.' };
  return { ok: true, target, spawnVersion: boss.spawnVersion };
}
