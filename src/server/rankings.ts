/**
 * Ranglisten (reine Funktionen). Alle Werte kommen aus dem Server-Buch, nie aus einer Anfrage.
 */
import { RANKING_KEYS, type AvatarDTO, type EconomyLedgerDTO, type RankingEntryDTO, type RankingKey, type RankingListDTO } from '../shared/apiTypes.ts';
import { COMPANION_IDS, companionPower, companionsPower, type CompanionId } from '../shared/companionRules.ts';
import { heroPower } from '../shared/combatPower.ts';
import { sanitizeEmblemSymbol } from '../shared/allianceConfig.ts';
import { HERO_ROSTER } from '../shared/heroRules.ts';
import { playerPower } from '../shared/powerRules.ts';

export const RANKING_TOP = 50;

export interface RankingPlayer {
  uid: string;
  name: string;
  ledger: EconomyLedgerDTO;
  avatar?: AvatarDTO;
}

export interface RankingAlliance {
  id: string;
  name: string;
  tag: string;
  memberUids: string[];
  emblemSymbol?: string;
  emblemColor?: string;
}

type Row = Omit<RankingEntryDTO, 'rank' | 'self'> & { self: boolean };

/** Sortiert (höchster Wert zuerst, bei Gleichstand nach Name), ohne Einträge mit Wert 0. */
function toList(rows: Row[]): RankingListDTO {
  const ranked = rows
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
    .map((r, i): RankingEntryDTO => ({ ...r, rank: i + 1 }));
  return { top: ranked.slice(0, RANKING_TOP), own: ranked.find((r) => r.self) ?? null, total: ranked.length };
}

export function buildRankings(input: {
  players: RankingPlayer[];
  alliances: RankingAlliance[];
  viewerUid: string;
  /** PvP-Punkte des laufenden Monats (pvpRanking.ts). */
  pvpScores?: Record<string, number>;
}): Record<RankingKey, RankingListDTO> {
  const { players, alliances, viewerUid, pvpScores = {} } = input;
  const tagByUid = new Map<string, string>();
  for (const a of alliances) for (const uid of a.memberUids) tagByUid.set(uid, a.tag);

  const rows: Record<RankingKey, Row[]> = { power: [], alliance: [], hero: [], heroTotal: [], companion: [], companionTotal: [], exploration: [], bonfire: [], pvp: [] };
  const powerByUid = new Map<string, number>();

  for (const p of players) {
    const base = { id: p.uid, name: p.name, tag: tagByUid.get(p.uid), self: p.uid === viewerUid };
    const power = playerPower(p.ledger).total;
    powerByUid.set(p.uid, power);

    let best = 0;
    let bestId: string | undefined;
    let sum = 0;
    for (const id of Object.keys(HERO_ROSTER)) {
      const value = heroPower(id, p.ledger.heroes?.[id], p.ledger.gear);
      sum += value;
      if (value > best) {
        best = value;
        bestId = id;
      }
    }

    let bestPet: CompanionId | undefined;
    let petPower = 0;
    for (const id of COMPANION_IDS) {
      const value = companionPower(id, p.ledger.companions?.pets?.[id]);
      if (value > petPower) {
        petPower = value;
        bestPet = id;
      }
    }

    rows.power.push({ ...base, value: power });
    rows.pvp.push({ ...base, value: pvpScores[p.uid] ?? 0 });
    rows.hero.push({ ...base, value: best, heroId: bestId });
    rows.heroTotal.push({ ...base, value: sum });
    rows.companion.push({ ...base, value: petPower, companionId: bestPet });
    rows.companionTotal.push({ ...base, value: companionsPower(p.ledger.companions) });
    rows.exploration.push({ ...base, value: Math.max(0, Math.floor(Number(p.ledger.exploration?.highestCleared) || 0)) });
    rows.bonfire.push({ ...base, value: Math.max(0, Math.floor(Number(p.ledger.buildings?.bonfire?.level) || 0)) });
  }

  for (const a of alliances) {
    rows.alliance.push({
      id: a.id,
      name: a.name,
      tag: a.tag,
      emblem: { symbol: sanitizeEmblemSymbol(a.emblemSymbol), color: a.emblemColor || '#ea580c' },
      self: a.memberUids.includes(viewerUid),
      value: a.memberUids.reduce((s, uid) => s + (powerByUid.get(uid) ?? 0), 0),
    });
  }

  return Object.fromEntries(RANKING_KEYS.map((k) => [k, toList(rows[k])])) as Record<RankingKey, RankingListDTO>;
}

/** Nur die Bilder der Spieler, die in einer Liste wirklich vorkommen. */
export function rankingAvatars(lists: Record<RankingKey, RankingListDTO>, players: RankingPlayer[]): Record<string, AvatarDTO> {
  const shown = new Set<string>();
  for (const list of Object.values(lists)) for (const e of [...list.top, list.own]) if (e) shown.add(e.id);
  const out: Record<string, AvatarDTO> = {};
  for (const p of players) if (p.avatar && shown.has(p.uid)) out[p.uid] = p.avatar;
  return out;
}
