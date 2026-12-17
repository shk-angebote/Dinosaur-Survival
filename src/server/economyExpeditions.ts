/**
 * Expeditionen im Server-Wirtschaftsbuch (M5 Etappe 2a). Reine Funktionen.
 * Der Server würfelt die Beute selbst, sobald die Serverzeit das Ende erreicht, und schreibt sie
 * erst beim Einsammeln gut. Der Browser meldet Expeditionen nur einmalig beim ersten Abgleich.
 */
import type { ExpeditionJobDTO, ExpeditionStateDTO, ResourceKey } from '../shared/apiTypes.ts';
import { EXPEDITION_RULES, rollExpeditionOutcome } from '../shared/expeditionRules.ts';

const KEYS: ResourceKey[] = ['meat', 'wood', 'stone', 'fur'];
const MAX_ACTIVE = 3;

function num(v: unknown, max: number): number {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0;
}

/** Bereinigt eine Expedition aus Speicher oder Browser-Bericht. Beute wird auf die Spanne des Ziels begrenzt. */
export function sanitizeExpeditionJob(raw: unknown): ExpeditionJobDTO | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const def = typeof r.targetId === 'string' ? EXPEDITION_RULES[r.targetId] : undefined;
  if (!def || typeof r.id !== 'string' || r.id.length === 0 || r.id.length > 64) return null;
  const startedAt = num(r.startedAt, 1e15);
  const endsAt = num(r.endsAt, 1e15);
  if (!startedAt || !endsAt) return null;
  const job: ExpeditionJobDTO = {
    id: r.id,
    targetId: def.id,
    scouts: def.scoutsNeeded,
    startedAt,
    endsAt,
    completed: Boolean(r.completed),
    loot: null,
    injured: 0,
  };
  if (job.completed) {
    const loot = {} as Record<ResourceKey, number>;
    const src = (r.loot && typeof r.loot === 'object' ? r.loot : {}) as Record<string, unknown>;
    for (const k of KEYS) {
      const [min, max] = def.loot[k];
      loot[k] = Math.min(max, Math.max(min, Math.floor(Number(src[k]) || 0)));
    }
    job.loot = loot;
    job.injured = Math.max(0, Math.min(4, Math.floor(Number(r.injured) || 0)));
    if (r.items && typeof r.items === 'object') {
      const items: Record<string, number> = {};
      for (const [id, q] of Object.entries(r.items as Record<string, unknown>)) {
        const n = num(q, 100);
        if (n > 0 && /^[A-Za-z0-9_]{1,40}$/.test(id)) items[id] = n;
      }
      job.items = items;
    }
    if (!job.items) {
      const fallback = rollExpeditionOutcome(def, false, () => 0.5);
      job.items = fallback.items;
      job.heroXp = fallback.heroXp;
    }
    if (typeof r.heroXp === 'number') job.heroXp = Math.min(1000, Math.max(0, Math.floor(r.heroXp)));
    if (typeof r.speciesId === 'string') job.speciesId = r.speciesId.slice(0, 40);
  }
  return job;
}

export function sanitizeExpeditionState(raw: unknown): ExpeditionStateDTO {
  const arr = raw && typeof raw === 'object' && Array.isArray((raw as { active?: unknown }).active) ? (raw as { active: unknown[] }).active : [];
  const seen = new Set<string>();
  const active: ExpeditionJobDTO[] = [];
  for (const item of arr) {
    const job = sanitizeExpeditionJob(item);
    if (job && !seen.has(job.id) && active.length < MAX_ACTIVE) {
      seen.add(job.id);
      active.push(job);
    }
  }
  return { active };
}

/** Bericht des Browsers (nur für die einmalige Übernahme). */
export function extractExpeditionReport(blob: unknown): ExpeditionStateDTO | undefined {
  const o = blob && typeof blob === 'object' ? (blob as Record<string, unknown>) : null;
  if (!o || !Array.isArray(o.activeExpeditions)) return undefined;
  return sanitizeExpeditionState({ active: o.activeExpeditions });
}

/** Schließt fällige Expeditionen ab und würfelt ihre Beute. Verändert `state`. */
export function completeExpeditions(state: ExpeditionStateDTO, nowMs: number, hasNets: boolean, rnd: () => number = Math.random, lootBonus = 0): void {
  for (const job of state.active) {
    if (job.completed || nowMs < job.endsAt) continue;
    const out = rollExpeditionOutcome(EXPEDITION_RULES[job.targetId], hasNets, rnd, lootBonus);
    job.completed = true;
    job.loot = out.loot;
    job.injured = out.injured;
    job.items = out.items;
    job.heroXp = out.heroXp;
    job.speciesId = out.speciesId;
  }
}

export function scoutsOut(state: ExpeditionStateDTO | undefined): number {
  return (state?.active ?? []).reduce((a, j) => a + j.scouts, 0);
}
