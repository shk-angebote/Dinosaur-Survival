/**
 * Helden im Server-Wirtschaftsbuch (M5 Teil 3b). Reine Funktionen.
 * Der Server führt Freischaltung, Stufe, Sterne, Splitter und Fähigkeiten. Ausrüstung folgt mit Teil 3c.
 */
import {
  HERO_ROSTER,
  HERO_STAR_PARTS,
  MAX_HERO_LEVEL,
  MAX_HERO_STARS,
  MAX_SKILL_LEVEL,
  SKILL_COUNT,
  SUMMON_DUPLICATE_SHARDS,
  createInitialHeroState,
  HERO_ROLE,
  isPaidOnlyHero,
  type HeroStateDTO,
} from '../shared/heroRules.ts';
import { GEAR_SLOT_KEYS, type GearItemDTO } from '../shared/gearRules.ts';

export type HeroesMap = Record<string, HeroStateDTO>;

const clampInt = (v: unknown, min: number, max: number, fallback: number): number => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
};

function sanitizeSkills(raw: unknown): number[] {
  const arr = Array.isArray(raw) ? raw : [];
  return Array.from({ length: SKILL_COUNT }, (_, i) => clampInt(arr[i], 1, MAX_SKILL_LEVEL, 1));
}

export function sanitizeHeroState(raw: unknown): HeroStateDTO {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const unlocked = Boolean(r.unlocked);
  const stars = clampInt(r.stars, 1, MAX_HERO_STARS, 1);
  const sk = r.skills && typeof r.skills === 'object' ? (r.skills as Record<string, unknown>) : {};
  const h: HeroStateDTO = {
    unlocked,
    level: unlocked ? clampInt(r.level, 1, MAX_HERO_LEVEL, 1) : 1,
    stars: unlocked ? stars : 1,
    starTier: unlocked && stars < MAX_HERO_STARS ? clampInt(r.starTier, 0, HERO_STAR_PARTS - 1, 0) : 0,
    shards: clampInt(r.shards, 0, 1_000_000, 0),
    skills: { pvp: sanitizeSkills(sk.pvp), pve: sanitizeSkills(sk.pve) },
  };
  if (r.equipped && typeof r.equipped === 'object') {
    const eq = r.equipped as Record<string, unknown>;
    const out = { waffe: null, ruestung: null, helm: null, amulett: null } as NonNullable<HeroStateDTO['equipped']>;
    for (const slot of GEAR_SLOT_KEYS) {
      const v = eq[slot];
      const id = typeof v === 'string' ? v : v && typeof v === 'object' && typeof (v as { id?: unknown }).id === 'string' ? (v as { id: string }).id : null;
      out[slot] = id ? id.slice(0, 64) : null;
    }
    h.equipped = out;
  }
  if (!unlocked) h.skills = { pvp: [1, 1, 1], pve: [1, 1, 1] };
  else {
    // Fähigkeiten dürfen das Stern-Limit nicht übersteigen
    const cap = Math.min(MAX_SKILL_LEVEL, h.stars + 1);
    h.skills = { pvp: h.skills.pvp.map((l) => Math.min(l, cap)), pve: h.skills.pve.map((l) => Math.min(l, cap)) };
  }
  return h;
}

/** Bereinigt die Heldenliste; jeder Held der Liste ist immer vorhanden, Unbekannte fallen weg. */
export function sanitizeHeroes(raw: unknown): HeroesMap {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const out: HeroesMap = {};
  for (const id of Object.keys(HERO_ROSTER)) out[id] = id in src ? sanitizeHeroState(src[id]) : createInitialHeroState();
  return out;
}

/** Bericht des Browsers (nur für die einmalige Übernahme). */
export function extractHeroesReport(blob: unknown): HeroesMap | undefined {
  const o = blob && typeof blob === 'object' ? (blob as Record<string, unknown>) : null;
  if (!o || !o.heroes || typeof o.heroes !== 'object') return undefined;
  const heroes = sanitizeHeroes(o.heroes);
  // Bezahlte Helden kommen nur über den Shop, der Browser kann sie nicht melden
  for (const id of Object.keys(heroes)) if (isPaidOnlyHero(id)) heroes[id] = createInitialHeroState();
  return heroes;
}

/** Entfernt ungültige Ausrüstungs-Zuordnungen: unbekannter Gegenstand, falscher Platz, falsche Rolle, doppelt vergeben, Held gesperrt. */
export function validateEquipment(heroes: HeroesMap, gear: Record<string, GearItemDTO>): void {
  const used = new Set<string>();
  for (const [heroId, h] of Object.entries(heroes)) {
    if (!h.equipped) continue;
    for (const slot of GEAR_SLOT_KEYS) {
      const id = h.equipped[slot];
      if (!id) continue;
      const it = gear[id];
      if (!h.unlocked || !it || it.slot !== slot || it.role !== HERO_ROLE[heroId] || used.has(id)) h.equipped[slot] = null;
      else used.add(id);
    }
  }
}

/** Ledger-Bücher vor Teil 3c-2 kennen keine Ausrüstung: einmalig aus dem Bericht ergänzen. */
export function adoptLateEquipment(heroes: HeroesMap, report: HeroesMap | undefined, gear: Record<string, GearItemDTO> | undefined): void {
  if (!report || !gear) return;
  let changed = false;
  for (const [id, h] of Object.entries(heroes)) {
    if (!h.equipped && report[id]?.equipped) {
      h.equipped = structuredClone(report[id].equipped);
      changed = true;
    }
  }
  if (changed) validateEquipment(heroes, gear);
}

/** Jeder Held hat ein Ausrüstungsfeld (leer, falls nichts angelegt). */
export function ensureEquipped(heroes: HeroesMap): void {
  for (const h of Object.values(heroes)) if (!h.equipped) h.equipped = { waffe: null, ruestung: null, helm: null, amulett: null };
}

export const isEquippedAnywhere = (heroes: HeroesMap, itemId: string): boolean =>
  Object.values(heroes).some((h) => h.equipped && GEAR_SLOT_KEYS.some((s) => h.equipped![s] === itemId));

/** Heldentreffer einer Ziehung: neuer Held oder +10 Splitter. Verändert `heroes`. */
export function applySummonHit(heroes: HeroesMap, heroId: string): boolean {
  const h = heroes[heroId];
  if (!h) return false;
  if (!h.unlocked) {
    h.unlocked = true;
    return true;
  }
  h.shards = Math.min(1_000_000, h.shards + SUMMON_DUPLICATE_SHARDS);
  return false;
}
