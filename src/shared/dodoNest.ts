/**
 * Dodonest: Allianz-Gebäude für die Dodo-Jagd (Entwurf: docs/superpowers/specs/2026-12-20-dodonest-design.md).
 * Reine Regeln für Server und Browser. Das Nest hat kein eigenes Gebietsfeld, es steht IM Allianzgebiet
 * (Felder von Hauptstützpunkt, zweitem HQ und aktiven Totems).
 * HIER ANPASSEN: Baukosten, Ausbaukosten, höchste Stufe.
 */
import type { ResourceKey } from './apiTypes.ts';
import {
  ALLIANCE_STRUCTURE_MIN_SPACING,
  activeTotems,
  hasWarehouseResources,
  isTileInsideField,
  structureFields,
} from './allianceConfig.ts';

type Anchor = { tileX: number; tileY: number };
type Costs = Record<ResourceKey, number>;
const RESOURCES: ResourceKey[] = ['meat', 'wood', 'stone', 'fur'];

export const DODO_NEST_MAX_LEVEL = 5;

/** Kosten aus dem Allianz-Lager für den Bau (Stufe 1). */
export const DODO_NEST_BUILD_COST: Costs = { meat: 150, wood: 300, stone: 280, fur: 80 };

const UPGRADE_BASE: Costs = { meat: 100, wood: 200, stone: 180, fur: 60 };

/** Kosten von `level` auf `level + 1`; null, wenn schon die höchste Stufe erreicht ist. */
export function dodoNestUpgradeCost(level: number): Costs | null {
  const lv = Math.max(1, Math.floor(level));
  if (lv >= DODO_NEST_MAX_LEVEL) return null;
  const factor = 1 + lv * 0.75;
  const out = {} as Costs;
  for (const k of RESOURCES) out[k] = Math.round(UPGRADE_BASE[k] * factor);
  return out;
}

export type NestCheck = { ok: true } | { ok: false; code: string; error: string };

interface NestAlliance {
  hq?: Anchor | null;
  hq2?: Anchor | null;
  totems?: Anchor[];
  nest?: Anchor | null;
  construction?: unknown;
}

/** Darf das Nest an dieser Kachel gebaut werden? Zone, Terrain, Rang und Kosten prüft der Server zusätzlich. */
export function checkDodoNestPlacement(a: NestAlliance, tileX: number, tileY: number): NestCheck {
  if (a.nest) return { ok: false, code: 'already_built', error: 'Die Allianz hat schon ein Dodonest.' };
  if (a.construction) return { ok: false, code: 'construction_busy', error: 'Es wird bereits gebaut. Erst wenn die Baustelle fertig ist, kann die nächste beginnen.' };
  if (!a.hq && !a.hq2) return { ok: false, code: 'no_hq', error: 'Errichtet zuerst den Allianz-Hauptstützpunkt, bevor das Dodonest gebaut werden kann.' };
  const fields = structureFields({ hq: a.hq, hq2: a.hq2, totems: activeTotems({ hq: a.hq, hq2: a.hq2, totems: a.totems ?? [] }) });
  if (!fields.some((f) => isTileInsideField(tileX, tileY, f.tileX, f.tileY, f.size))) {
    return { ok: false, code: 'outside_territory', error: 'Das Dodonest muss im Allianzgebiet stehen (innerhalb der Gebietsfelder von Hauptstützpunkt oder Totems).' };
  }
  for (const o of [a.hq, a.hq2, ...(a.totems ?? [])]) {
    if (o && Math.max(Math.abs(o.tileX - tileX), Math.abs(o.tileY - tileY)) < ALLIANCE_STRUCTURE_MIN_SPACING) {
      return { ok: false, code: 'too_close', error: 'Zu nah an einem eigenen Bauwerk (mind. 3 Kacheln Abstand).' };
    }
  }
  return { ok: true };
}

export type NestUpgradeResult = { ok: true; level: number } | { ok: false; code: 'no_nest' | 'max_level' | 'no_resources'; error: string };

/** Nest um eine Stufe ausbauen: prüft, bucht das Allianz-Lager ab und hebt die Stufe. Bei Ablehnung bleibt alles unverändert. */
export function applyNestUpgrade(a: { warehouse: Costs; nest?: { level: number } | null }): NestUpgradeResult {
  if (!a.nest) return { ok: false, code: 'no_nest', error: 'Die Allianz hat noch kein Dodonest.' };
  const cost = dodoNestUpgradeCost(a.nest.level);
  if (!cost) return { ok: false, code: 'max_level', error: 'Das Dodonest hat schon die höchste Stufe.' };
  if (!hasWarehouseResources(a.warehouse, cost)) return { ok: false, code: 'no_resources', error: 'Nicht genug Rohstoffe im Allianz-Lager.' };
  for (const k of RESOURCES) a.warehouse[k] -= cost[k];
  a.nest.level += 1;
  return { ok: true, level: a.nest.level };
}
