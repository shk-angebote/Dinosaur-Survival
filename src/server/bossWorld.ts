/**
 * Boss-Dinos auf dem Server: erzeugen nach Serveralter, nur eine Rallye je Boss, nach einem Sieg später
 * an anderer Stelle neu. Reine Funktionen auf `BossWorld`.
 */
import type { BossDTO } from '../shared/apiTypes.ts';
import { BOSS_RESPAWN_MS, bossSlots } from '../shared/bossRules.ts';
import { WORLD_RALLY_TARGETS, type RallyDTO, type RallyTargetDTO } from '../shared/rallyEngine.ts';
import { pickFreeSpawnSpot, type ExclusionPoint } from '../shared/worldDinos.ts';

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
      ...(typeof b.rallyId === 'string' ? { rallyId: b.rallyId } : {}),
      ...(Number(b.respawnAt) > 0 ? { respawnAt: Number(b.respawnAt) } : {}),
    };
  }
  return out;
}

/** Freier Platz mit Abstand zu Dörfern, Stellen, Dinos und den anderen Bossen. */
function spotFor(world: BossWorld, exceptId: string, exclusions: ExclusionPoint[], rand: () => number) {
  const others = Object.values(world.bosses)
    .filter((b) => b.id !== exceptId)
    .map((b) => ({ gx: b.xPct * 12, gy: b.yPct * 12, minDist: 60 }));
  const { xPct, yPct } = pickFreeSpawnSpot([...exclusions, ...others], rand);
  return { xPct, yPct };
}

/** Freigeschaltete Plätze anlegen; Plätze, die es laut Tabelle nicht mehr gibt, ohne laufende Rallye entfernen. */
export function ensureBosses(world: BossWorld, nowMs: number, unlockAll: boolean, exclusions: ExclusionPoint[], rand: () => number): boolean {
  const slots = bossSlots(nowMs - world.startedAt, unlockAll);
  const wanted = new Set(slots.map((s) => s.id));
  let changed = false;
  for (const b of Object.values(world.bosses)) {
    if (!wanted.has(b.id) && !b.rallyId) {
      delete world.bosses[b.id];
      changed = true;
    }
  }
  for (const s of slots) {
    if (has(world.bosses, s.id)) continue;
    world.bosses[s.id] = { id: s.id, typeId: s.typeId, ...spotFor(world, s.id, exclusions, rand), spawnVersion: 0 };
    changed = true;
  }
  return changed;
}

/** Ausgang der Rallyes übernehmen und fällige Bosse neu setzen. */
export function settleBosses(
  world: BossWorld,
  rallyById: (rallyId: string) => RallyDTO | undefined,
  nowMs: number,
  exclusions: ExclusionPoint[],
  rand: () => number
): boolean {
  let changed = false;
  for (const b of Object.values(world.bosses)) {
    if (b.rallyId) {
      const rally = rallyById(b.rallyId);
      if (!rally || rally.status === 'resolved') {
        if (rally?.battleResult?.victory) b.respawnAt = rally.battleResult.battleTimestamp + BOSS_RESPAWN_MS;
        delete b.rallyId;
        changed = true;
      }
    }
    if (b.respawnAt && nowMs >= b.respawnAt) {
      Object.assign(b, spotFor(world, b.id, exclusions, rand));
      b.spawnVersion += 1;
      delete b.respawnAt;
      changed = true;
    }
  }
  return changed;
}

/** Bosse, die gerade auf der Karte stehen. */
export const visibleBosses = (world: BossWorld): BossDTO[] => Object.values(world.bosses).filter((b) => !b.respawnAt);

export type BossTargetResult = { ok: true; target: RallyTargetDTO } | { ok: false; code: 'no_boss' | 'boss_busy'; error: string };

/** Rally-Ziel aus dem Boss auf der Karte. Vom Browser zählt nur die Kennung. */
export function bossRallyTarget(world: BossWorld, requested: unknown): BossTargetResult {
  const id = requested && typeof requested === 'object' ? (requested as { targetId?: unknown }).targetId : undefined;
  const boss = typeof id === 'string' && has(world.bosses, id) ? world.bosses[id] : undefined;
  const base = boss && !boss.respawnAt ? template(boss.typeId) : undefined;
  if (!boss || !base) return { ok: false, code: 'no_boss', error: 'Diesen Boss gibt es gerade nicht.' };
  if (boss.rallyId) return { ok: false, code: 'boss_busy', error: 'Gegen diesen Boss läuft bereits eine Rallye.' };
  return {
    ok: true,
    target: {
      ...base,
      targetId: boss.id,
      x: Math.round((boss.xPct / 100) * 1200),
      y: Math.round((boss.yPct / 100) * 1200),
      hpCurrent: base.hpMax,
      rewardResources: { ...base.rewardResources },
    },
  };
}
