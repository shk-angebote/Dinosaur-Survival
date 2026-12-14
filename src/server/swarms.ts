/**
 * Dinoschwärme (docs/vulkan.md, Etappe 4): Nester einer anderen Seite schwächen die Vulkan-Besatzung. Reine Funktionen.
 */
import type { NestDTO } from '../shared/apiTypes.ts';
import type { VolcanoContribution } from '../shared/volcanoGarrison.ts';
import type { Nests } from './nests.ts';

export const SWARM_INTERVAL_MS = 30_000;
/** Verwundete je Schwarm, gemessen an der vollen Besatzung. */
export const SWARM_SHARE = 0.0025;

type Troops = { slinger: number; clubman: number; dinorider: number };
const KEYS = ['slinger', 'clubman', 'dinorider'] as const;
type Holder = { phase?: string; holderUid?: string | null; holderSide?: string | null };

/** Nester, die gerade Schwärme schicken. Neutrale Wächter greifen nie an und werden nie getroffen. */
export function foreignNests(nests: Nests, v: Holder): NestDTO[] {
  if (v.phase !== 'battle' || !v.holderUid) return [];
  return Object.values(nests).filter((n) => n.holderUid && n.holderUid !== v.holderUid && n.holderSide !== v.holderSide);
}

/** `nextAt` = Ankunft der fliegenden Schwärme, 0 = nichts in der Luft. */
export function tickSwarms(v: Holder, nests: Nests, nextAt: number, nowMs: number): { arrived: number; launched: NestDTO[]; nextAt: number } {
  const from = foreignNests(nests, v);
  if (from.length === 0) return { arrived: 0, launched: [], nextAt: 0 };
  if (nextAt > nowMs) return { arrived: 0, launched: [], nextAt };
  return { arrived: nextAt > 0 ? from.length : 0, launched: from, nextAt: nowMs + SWARM_INTERVAL_MS };
}

/** Verwundet Soldaten aller Teilnehmer im Verhältnis ihrer Truppen. */
export function swarmStrike(list: readonly VolcanoContribution[], capacity: number, swarms: number): { next: VolcanoContribution[]; lost: Record<string, Troops> } {
  const inside = list.reduce((a, c) => a + KEYS.reduce((s, t) => s + c.troops[t], 0), 0);
  const total = swarms > 0 ? Math.min(inside, Math.max(1, Math.round((capacity || inside) * SWARM_SHARE)) * swarms) : 0;
  // Größte Reste zuerst, damit die Summe genau stimmt
  const cells = list.flatMap((c) => KEYS.map((t) => {
    const exact = inside > 0 ? (c.troops[t] * total) / inside : 0;
    return { uid: c.uid, t, take: Math.floor(exact), rest: exact - Math.floor(exact) };
  }));
  let left = total - cells.reduce((a, c) => a + c.take, 0);
  for (const cell of [...cells].sort((a, b) => b.rest - a.rest)) {
    if (left <= 0) break;
    cell.take++;
    left--;
  }
  const lost: Record<string, Troops> = {};
  const next: VolcanoContribution[] = [];
  for (const c of list) {
    const gone: Troops = { slinger: 0, clubman: 0, dinorider: 0 };
    const troops = { ...c.troops };
    for (const cell of cells) if (cell.uid === c.uid) gone[cell.t] = cell.take;
    let before = 0;
    let after = 0;
    for (const t of KEYS) {
      troops[t] -= gone[t];
      before += c.troops[t];
      after += troops[t];
    }
    lost[c.uid] = gone;
    if (after === 0 && c.heroIds.length === 0) continue;
    next.push({ ...c, troops, troopBase: before > 0 ? Math.round((c.troopBase * after) / before) : c.troopBase });
  }
  return { next, lost };
}
