/**
 * Ausdauer und Dinojagden im Server-Buch (Aufgabe 10, Etappe B). Reine Funktionen.
 *
 * - Ausdauer gehört dem Server: Erholung, Marktplatz-Lieferung und Jagd-Kosten rechnet er selbst.
 *   Der Browser meldet den Stand nur einmal beim ersten Abgleich (Startübernahme, auf 900 begrenzt).
 * - Eine Jagd wird beim Start vom Server entschieden (Kampfkraft aus dem Buch, Verluste, Beute, XP) und als Auftrag
 *   gespeichert. Beute und Verluste bucht erst `hunt_collect`, frühestens bei der Rückkehr, genau einmal.
 * - Bis zur Ankunft lässt sich der Trupp mit `hunt_recall` zurückrufen: kein Kampf, keine Beute, keine Verluste.
 */
import { homeTravelSec, skillResourceBonus } from '../shared/heroSkills.ts';
import { researchBonus } from '../shared/researchTree.ts';
import type { EconomyLedgerDTO, HuntJobDTO, WorldStateDTO } from '../shared/apiTypes.ts';
import type { FireRainTally } from '../shared/fireRain.ts';
import { DINO_SPECIES } from '../shared/dinoRules.ts';
import {
  DINO_HUNT_STAMINA_COST, MAX_HUNT_MARCHES, STAMINA_HARD_CAP, STAMINA_START, regenStamina, resolveHunt,
} from '../shared/huntRules.ts';
import { squadLossFactor } from './economyCombat.ts';
import { addPlayDrop, huntDrop } from '../shared/playDrops.ts';
import { boostSupply, companionLossFactor, huntSupply } from '../shared/companionRules.ts';
import { addItems, stableSupply } from './economyCompanions.ts';
import { cleanCompanion, cleanCounts, cleanGathers, isMarching, marchCount, prepareHuntSquad, type Reservation } from './economyGather.ts';
import { cleanCaveState } from './economyCaves.ts';
import { queueCasualties } from './economyTroops.ts';

const num = (v: unknown, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

function cleanJob(raw: unknown): HuntJobDTO | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || typeof r.dinoId !== 'string' || typeof r.speciesId !== 'string') return null;
  const resources: HuntJobDTO['resources'] = {};
  for (const k of ['meat', 'wood', 'stone', 'fur'] as const) {
    const n = Math.floor(num((r.resources as Record<string, unknown> | undefined)?.[k]));
    if (n > 0) resources[k] = Math.min(n, 1_000_000);
  }
  const items: Record<string, number> = {};
  if (r.items && typeof r.items === 'object') {
    for (const [k, v] of Object.entries(r.items as Record<string, unknown>).slice(0, 30)) {
      const n = Math.floor(num(v));
      if (n > 0 && k.length <= 40) items[k] = Math.min(n, 1_000_000);
    }
  }
  return {
    id: r.id.slice(0, 64),
    dinoId: r.dinoId.slice(0, 64),
    speciesId: r.speciesId.slice(0, 32),
    dinoLevel: Math.max(1, Math.min(60, Math.floor(num(r.dinoLevel, 1)))),
    heroIds: Array.isArray(r.heroIds) ? r.heroIds.filter((x): x is string => typeof x === 'string').slice(0, 3).map((x) => x.slice(0, 20)) : [],
    troops: cleanCounts(r.troops),
    ...cleanCompanion(r.companion),
    squadPower: Math.max(0, Math.floor(num(r.squadPower))),
    dinoPower: Math.max(0, Math.floor(num(r.dinoPower))),
    victory: r.victory === true,
    losses: cleanCounts(r.losses),
    resources,
    items,
    xp: Math.max(0, Math.min(1_000_000, Math.floor(num(r.xp)))),
    startedAt: num(r.startedAt),
    arriveAt: num(r.arriveAt),
    returnAt: num(r.returnAt),
  };
}

export function sanitizeWorld(raw: unknown, nowMs: number): WorldStateDTO {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const stamina = Math.max(0, Math.min(STAMINA_HARD_CAP, num(o.stamina, STAMINA_START)));
  const hunts = Array.isArray(o.hunts) ? o.hunts.map(cleanJob).filter((j): j is HuntJobDTO => !!j).slice(0, MAX_HUNT_MARCHES) : [];
  return {
    stamina,
    staminaRegenAt: Math.min(nowMs, num(o.staminaRegenAt, nowMs)) || nowMs,
    marketClaimAt: Math.max(0, num(o.marketClaimAt)),
    hunts,
    gathers: cleanGathers(o.gathers),
    ...cleanCaveState(o.delves, o.chambers),
    // Kaputte Werte fängt fireRainTally beim nächsten Losschicken ab
    ...(o.fireRain ? { fireRain: o.fireRain as FireRainTally } : {}),
  };
}

/** Startübernahme aus dem Browser-Spielstand (nur beim ersten Abgleich benutzt). */
export function extractWorldReport(blob: unknown): { stamina: number; staminaRegenAt: number; marketClaimAt: number } | undefined {
  const o = blob && typeof blob === 'object' ? (blob as Record<string, unknown>) : {};
  if (typeof o.stamina !== 'number' || !Number.isFinite(o.stamina)) return undefined;
  return { stamina: o.stamina, staminaRegenAt: num(o.staminaRegenAt), marketClaimAt: num(o.marketClaimAt) };
}

export function worldFromReport(r: { stamina: number; staminaRegenAt: number; marketClaimAt: number }, nowMs: number): WorldStateDTO {
  return sanitizeWorld({ stamina: r.stamina, staminaRegenAt: r.staminaRegenAt, marketClaimAt: r.marketClaimAt, hunts: [] }, nowMs);
}

export const marketLevel = (ledger: EconomyLedgerDTO) => ledger.buildings.marketplace?.level ?? 0;

/** Ausdauer-Erholung bis `nowMs`. */
export function tickWorld(ledger: EconomyLedgerDTO, nowMs: number): void {
  if (!ledger.world) return;
  const w = ledger.world;
  const s = { stamina: w.stamina, regenAt: w.staminaRegenAt, marketClaimAt: w.marketClaimAt };
  regenStamina(s, marketLevel(ledger), nowMs);
  w.stamina = s.stamina;
  w.staminaRegenAt = s.regenAt;
}

export type StartHuntResult = { ok: true; job: HuntJobDTO } | { ok: false; code: string; error: string };

export function startHunt(
  ledger: EconomyLedgerDTO,
  req: { marchId?: string; dinoId?: string; speciesId?: string; dinoLevel?: number; heroIds?: unknown; troops?: unknown; travelSec?: number },
  nowMs: number,
  rand: () => number,
  reserved?: Reservation
): StartHuntResult {
  const w = ledger.world;
  if (!w) return { ok: false, code: 'no_world', error: 'Ausdauer ist noch nicht abgeglichen.' };
  const marchId = typeof req.marchId === 'string' ? req.marchId.slice(0, 64) : '';
  const dinoId = typeof req.dinoId === 'string' ? req.dinoId.slice(0, 64) : '';
  const species = DINO_SPECIES.find((s) => s.id === req.speciesId);
  if (!marchId || !dinoId || !species) return { ok: false, code: 'invalid_target', error: 'Unbekanntes Jagdziel.' };
  if (isMarching(ledger, marchId)) return { ok: false, code: 'duplicate', error: 'Diese Jagd läuft bereits.' };
  // Nach der Ankunft ist er erlegt oder wieder frei: Unter seiner Kennung steht dann vielleicht schon der nächste
  if (w.hunts.some((h) => h.dinoId === dinoId && nowMs < h.arriveAt)) return { ok: false, code: 'dino_busy', error: 'Auf diesen Saurier marschiert bereits ein Jagdtrupp.' };
  if (marchCount(ledger) + (reserved?.marches ?? 0) >= MAX_HUNT_MARCHES) return { ok: false, code: 'busy', error: 'Zu viele Jagdtrupps unterwegs.' };
  const level = Math.floor(num(req.dinoLevel, species.levelRange[0]));
  if (level < species.levelRange[0] || level > species.levelRange[1]) return { ok: false, code: 'invalid_level', error: 'Ungültige Dino-Stufe.' };
  const squad = prepareHuntSquad(ledger, req, { id: species.id, counterRole: species.counterRole }, reserved, nowMs);
  if (!squad.ok) return squad;
  const { heroIds, travelSec, companion } = squad;
  const { dinoLoot } = researchBonus((id) => ledger.inputs.completedTechs.includes(id));
  const out = resolveHunt(species, level, squad.power.total, squad.troops, rand, squadLossFactor(ledger, heroIds, 'pve') * companionLossFactor(companion?.bonus),
    (resource) => dinoLoot + (companion?.bonus.loot ?? 0) / 100 + skillResourceBonus(heroIds, ledger.heroes, 'loot', resource));
  w.stamina -= DINO_HUNT_STAMINA_COST;
  if (out.victory) {
    addPlayDrop(ledger, out.items, huntDrop(), nowMs, rand);
    addItems(out.items, stableSupply(ledger, boostSupply(huntSupply(level), companion?.bonus.loot, rand) as Record<string, number>));
  }
  const job: HuntJobDTO = {
    id: marchId, dinoId, speciesId: species.id, dinoLevel: level,
    heroIds, troops: squad.troops, ...(companion ? { companion } : {}),
    squadPower: squad.power.total, dinoPower: out.dinoPower, victory: out.victory,
    losses: out.troopsLost, resources: out.resources, items: out.items, xp: out.xp,
    startedAt: nowMs, arriveAt: nowMs + travelSec * 1000,
    returnAt: nowMs + (travelSec + homeTravelSec(travelSec, heroIds, ledger.heroes)) * 1000,
  };
  w.hunts.push(job);
  return { ok: true, job };
}

/** Rückruf auf dem Hinweg. Zurück dauert es so lange, wie der Trupp schon unterwegs war. */
export function recallHunt(ledger: EconomyLedgerDTO, marchId: string | undefined, nowMs: number): StartHuntResult {
  const job = ledger.world?.hunts.find((h) => h.id === marchId);
  if (!job) return { ok: false, code: 'no_hunt', error: 'Jagd nicht gefunden.' };
  if (nowMs >= job.arriveAt) return { ok: false, code: 'too_late', error: 'Dieser Jagdtrupp lässt sich nicht mehr zurückrufen.' };
  job.victory = false;
  job.losses = { slinger: 0, clubman: 0, dinorider: 0 };
  job.resources = {};
  job.items = {};
  job.xp = 0;
  job.arriveAt = nowMs;
  job.returnAt = nowMs + Math.max(1500, nowMs - job.startedAt);
  return { ok: true, job };
}

export type CollectHuntResult = { ok: true; job: HuntJobDTO } | { ok: false; code: string; error: string };

/** Der Trupp ist zurück: Beute und Verluste, genau einmal. */
export function collectHunt(ledger: EconomyLedgerDTO, marchId: string | undefined, nowMs: number): CollectHuntResult {
  const w = ledger.world;
  if (!w) return { ok: false, code: 'no_world', error: 'Jagden sind noch nicht abgeglichen.' };
  const idx = w.hunts.findIndex((h) => h.id === marchId);
  if (idx < 0) return { ok: false, code: 'no_hunt', error: 'Jagd nicht gefunden.' };
  const job = w.hunts[idx];
  if (nowMs < job.returnAt) return { ok: false, code: 'not_ready', error: 'Der Jagdtrupp ist noch unterwegs.' };
  for (const k of ['meat', 'wood', 'stone', 'fur'] as const) ledger.resources[k] += job.resources[k] ?? 0;
  if (ledger.inventory) {
    for (const [id, q] of Object.entries(job.items)) ledger.inventory[id] = (ledger.inventory[id] || 0) + q;
    if (job.xp > 0) ledger.inventory.heroXp = (ledger.inventory.heroXp || 0) + job.xp;
  }
  // Nicht die Marsch-Kennung: Die wählt der Browser, und mit einer schon benutzten gäbe es keine Verluste
  queueCasualties(ledger, { id: `hunt:${job.startedAt}:${job.dinoId}`, mode: 'capacity', troops: job.losses });
  w.hunts.splice(idx, 1);
  return { ok: true, job };
}
