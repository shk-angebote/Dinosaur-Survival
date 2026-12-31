/**
 * Angriffe auf Allianz-Bauwerke (Totempfahl, Hauptstützpunkt, zweites HQ). Reine Regeln für Server und Browser.
 * Entschieden am 19.12.2026: Ein Sieg zieht dem Bauwerk HP ab, bei 0 HP ist es zerstört. Angreifen darf jeder Spieler mit
 * Allianz ab Signalfeuer 6, dessen eigenes Allianzgebiet an das Zielfeld grenzt. Besatzungstrupps reparieren wie beim Bau.
 * HIER ANPASSEN: SIEGE_DAMAGE_PER_POWER (HP-Schaden je Kampfkraft der überlebenden Angreifer).
 */
import { ALLIANCE_TOTEM_FIELD_SIZE, allianceFieldSize, fieldsConnected, structureFields } from './allianceConfig.ts';
import { CONSTRUCTION_WORK, type ConstructionKind } from './allianceConstruction.ts';
import { PVP_MIN_BONFIRE } from './pvpRules.ts';

/** Angreifbare Bauwerke (HQ, zweites HQ, Totem, Dodonest). */
export type StructureKind = ConstructionKind;

/** Anteil der Kampfkraft der überlebenden Angreifer, der als HP-Schaden ankommt. */
export const SIEGE_DAMAGE_PER_POWER = 0.015;

export const structureHpMax = (kind: StructureKind): number => Math.round(CONSTRUCTION_WORK[kind] / 1000);

/** Gespeicherter Zustand eines Bauwerks: `hp` fehlt, solange es unbeschädigt ist. `hpAt` = bis wann die Reparatur gerechnet ist. */
export interface StructureHpState {
  hp?: number;
  hpAt?: number;
}

/** Aktuelle HP: Besatzungs-Soldaten reparieren 1 HP je 1.000 Soldaten-Sekunden (wie beim Bau). Zerstörtes bleibt bei 0. */
export function structureHpNow(state: StructureHpState, kind: StructureKind, soldiersInside: number, nowMs: number): number {
  const max = structureHpMax(kind);
  if (state.hp == null) return max;
  const hp = Math.max(0, Math.min(max, state.hp));
  if (hp <= 0) return 0;
  const seconds = Math.max(0, (nowMs - (state.hpAt ?? nowMs)) / 1000);
  return Math.min(max, Math.floor(hp + (Math.max(0, soldiersInside) * seconds) / 1000));
}

export type SiegeCheck = { ok: true } | { ok: false; code: string; error: string };

export function siegeCheck(o: {
  attackerAllianceId: string | null;
  targetAllianceId: string;
  attackerBonfire: number;
  /** Grenzt ein eigenes Allianzfeld an das Zielfeld? */
  adjacent: boolean;
  /** Nur für Testschalter des Servers; sonst gilt PVP_MIN_BONFIRE. */
  minBonfire?: number;
}): SiegeCheck {
  const no = (code: string, error: string): SiegeCheck => ({ ok: false, code, error });
  if (!o.attackerAllianceId) return no('no_alliance', 'Nur Allianzmitglieder können Bauwerke angreifen.');
  if (o.attackerBonfire < (o.minBonfire ?? PVP_MIN_BONFIRE)) return no('attacker_protected', 'Angriffe sind erst ab Signalfeuer Stufe 6 möglich.');
  if (o.attackerAllianceId === o.targetAllianceId) return no('own_alliance', 'Das ist ein Bauwerk deiner eigenen Allianz.');
  if (!o.adjacent) return no('not_adjacent', 'Dein Allianzgebiet muss an dieses Bauwerk grenzen.');
  return { ok: true };
}

type Anchor = { tileX: number; tileY: number };

/** Berührt oder überlappt eines der Allianzfelder (HQ, 2. HQ, Totems) das Feld des Ziels? */
export function isAdjacentToAlliance(
  mine: { hq?: Anchor | null; hq2?: Anchor | null; totems?: Anchor[] },
  target: Anchor & { kind: StructureKind },
): boolean {
  // Das Dodonest hat kein Gebietsfeld; für das Angrenzen zählt es wie ein Totem-Feld (25×25)
  const size = target.kind === 'nest' ? ALLIANCE_TOTEM_FIELD_SIZE : allianceFieldSize(target.kind);
  return structureFields(mine).some((f) => fieldsConnected(f.tileX, f.tileY, target.tileX, target.tileY, f.size, size));
}

type Troops = { slinger: number; clubman: number; dinorider: number };
const KEYS = ['slinger', 'clubman', 'dinorider'] as const;

/** Verteilt die Verluste der ganzen Besatzung anteilig auf die Trupps (größter Rest zuerst, nie mehr als ein Trupp hat). */
export function splitLosses(squads: Troops[], total: Troops): Troops[] {
  const out: Troops[] = squads.map(() => ({ slinger: 0, clubman: 0, dinorider: 0 }));
  for (const k of KEYS) {
    const have = squads.reduce((a, s) => a + s[k], 0);
    let left = Math.min(Math.max(0, Math.floor(total[k])), have);
    if (!have || !left) continue;
    const exact = squads.map((s) => (s[k] / have) * left);
    exact.forEach((x, i) => {
      out[i][k] = Math.min(squads[i][k], Math.floor(x));
      left -= out[i][k];
    });
    const order = exact.map((x, i) => ({ i, rest: x - Math.floor(x) })).sort((a, b) => b.rest - a.rest);
    for (const { i } of order) {
      if (left <= 0) break;
      if (out[i][k] < squads[i][k]) {
        out[i][k]++;
        left--;
      }
    }
  }
  return out;
}

type Owner = { tileX: number; tileY: number };
/**
 * Zerstörtes Bauwerk aus der Allianz nehmen. Übrige Totems bleiben stehen; hängen sie nicht mehr am HQ, gelten sie als inaktiv.
 * Das zweite HQ steht eigenständig und bleibt. Gibt die entfernten Bauwerke zurück.
 */
export function removeDestroyedStructure<T extends Owner & { totemId?: string }>(
  a: { hq?: Owner | null; hq2?: Owner | null; nest?: Owner | null; totems: T[] },
  kind: StructureKind,
  totemId?: string
): Owner[] {
  const removed: Owner[] = [];
  if (kind === 'totem') {
    const hit = a.totems.find((t) => t.totemId === totemId);
    if (hit) removed.push(hit);
    a.totems = a.totems.filter((t) => t !== hit);
  } else if (kind === 'nest') {
    if (a.nest) removed.push(a.nest);
    a.nest = null;
  } else if (kind === 'hq2') {
    if (a.hq2) removed.push(a.hq2);
    a.hq2 = null;
  } else {
    if (a.hq) removed.push(a.hq);
    a.hq = null;
  }
  return removed;
}
