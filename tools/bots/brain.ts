/**
 * Das "Gehirn" der Test-Bots: reine Entscheidungslogik ohne Netzwerk (gut testbar).
 * Die Bots benutzen dieselben Regeln wie echte Spieler (src/shared): Kosten, Voraussetzungen, Arbeitergrenzen.
 * Der Server prüft jeden Befehl trotzdem selbst, die Bots können also nichts, was Spieler nicht auch könnten.
 */
import { BUILDING_RULES, calcBuildingCost } from '../../src/shared/buildingRules.ts';
import { evaluateBuildingRequirements } from '../../src/shared/buildingRequirements.ts';
import { TROOP_TYPES, getMaxUnlockedTroopTier, getTroopMaxBatchSize, getTroopTrainingCost, type TroopType } from '../../src/shared/troopRules.ts';

export type ResourceKey = 'meat' | 'wood' | 'stone' | 'fur';
export type Resources = Record<ResourceKey, number>;
export type PersonalityId = 'peaceful' | 'gatherer' | 'raider';

export interface Personality {
  id: PersonalityId;
  label: string;
  /** Wie gern das Gebäude (höher = früher). Jedes Gebäude muss hier stehen, sonst baut der Bot es nie. */
  buildWeights: Record<string, number>;
  /** Wie wichtig der Rohstoff beim Verteilen der Arbeiter ist. */
  resourceWeights: Resources;
  /** Anteil der Rohstoffe, den der Bot für Truppen ausgeben darf (0 = keine Truppen). */
  troopSpend: number;
  /** Welche Truppen er bevorzugt. */
  troopWeights: Record<TroopType, number>;
  /** Anteil seiner Überschüsse, den er in das Allianz-Lager spendet. */
  donateShare: number;
}

export const PERSONALITIES: Record<PersonalityId, Personality> = {
  peaceful: {
    id: 'peaceful',
    label: 'Friedlich',
    buildWeights: { bonfire: 6, hut: 3, lumber: 3, hunter: 3, quarry: 2.5, warehouse: 1.5, infirmary: 1.2, marketplace: 0.6, hero_cave: 1, barricade: 1.5, workshop: 1.2, scout: 0.6, graveyard: 0.6, stable: 0.6, tavern: 0.6, slinger: 1, clubman: 0.6, dinorider: 0.4 },
    resourceWeights: { meat: 1.1, wood: 1, stone: 0.8, fur: 0.5 },
    troopSpend: 0.25,
    troopWeights: { slinger: 1, clubman: 0.5, dinorider: 0.2 },
    donateShare: 0.12,
  },
  gatherer: {
    id: 'gatherer',
    label: 'Sammler',
    buildWeights: { bonfire: 5, hut: 3.5, lumber: 4, hunter: 4, quarry: 4, warehouse: 2.5, marketplace: 1.2, hero_cave: 1, infirmary: 0.8, workshop: 1.2, scout: 0.8, graveyard: 0.4, barricade: 0.6, stable: 0.8, tavern: 0.8, slinger: 0.6, clubman: 0.4, dinorider: 0.3 },
    resourceWeights: { meat: 1, wood: 1.3, stone: 1.2, fur: 0.9 },
    troopSpend: 0.1,
    troopWeights: { slinger: 1, clubman: 0.3, dinorider: 0.1 },
    donateShare: 0.2,
  },
  raider: {
    id: 'raider',
    label: 'Angreifer',
    buildWeights: { bonfire: 6, hut: 3, lumber: 2.5, hunter: 3, quarry: 2.5, slinger: 3, clubman: 3, dinorider: 2.5, infirmary: 2, graveyard: 1.5, barricade: 1, warehouse: 1, workshop: 1.2, scout: 1.2, stable: 1, tavern: 1, hero_cave: 1, marketplace: 0.5 },
    resourceWeights: { meat: 1.2, wood: 1, stone: 1, fur: 0.9 },
    troopSpend: 0.6,
    troopWeights: { slinger: 1, clubman: 1, dinorider: 0.8 },
    donateShare: 0.05,
  },
};

/** So viele Stufen darf ein Gebäude höchstens hinter dem Signalfeuer liegen, bevor es Vorrang bekommt. */
export const MAX_BEHIND = 3;

export const PERSONALITY_ORDER: PersonalityId[] = ['peaceful', 'gatherer', 'raider'];

export interface BotView {
  levels: Record<string, number>;
  resources: Resources;
  pop: { total: number };
  /** Belegte Bauschleifen (nur die Gebäude-Kennungen). */
  buildingNow: string[];
  /** Mehr als eine Bauschleife frei? Der Server entscheidet am Ende, hier zählt nur "mindestens eine frei". */
  freeSlot: boolean;
}

const RESOURCE_KEYS: ResourceKey[] = ['meat', 'wood', 'stone', 'fur'];
/** Gebäude, in denen Arbeiter etwas erzeugen. */
export const PRODUCERS: { id: string; resources: ResourceKey[] }[] = [
  { id: 'hunter', resources: ['meat', 'fur'] },
  { id: 'lumber', resources: ['wood'] },
  { id: 'quarry', resources: ['stone'] },
];

const affordable = (cost: Partial<Record<string, number>>, res: Resources, reserve = 0): boolean =>
  Object.entries(cost).every(([k, v]) => (res[k as ResourceKey] ?? 0) - reserve >= (v ?? 0));

/** Was als Nächstes gebaut wird (oder null: warten, sparen oder nichts Sinnvolles frei). */
export function chooseBuild(view: BotView, p: Personality): string | null {
  if (!view.freeSlot) return null;
  const lvl = (id: string) => Math.max(0, Math.floor(view.levels[id] ?? 0));
  // Was das Große Signalfeuer gerade blockiert, wird bevorzugt gebaut
  const bonfireReq = evaluateBuildingRequirements(view.levels, 'bonfire');
  const blockers = new Set(bonfireReq.checks.filter((c) => !c.met && c.buildingId !== 'bonfire').map((c) => c.buildingId));

  let best: { id: string; score: number } | null = null;
  for (const [id, weight] of Object.entries(p.buildWeights)) {
    if (!(id in BUILDING_RULES) || view.buildingNow.includes(id)) continue;
    const req = evaluateBuildingRequirements(view.levels, id);
    if (req.isMax || !req.allMet) continue;
    // Vorrang hat auch, was zu weit hinter dem Signalfeuer liegt: So wächst das ganze Dorf mit
    const urgent = blockers.has(id) || lvl('bonfire') - lvl(id) > MAX_BEHIND;
    const score = weight / (lvl(id) + 1) + (urgent ? 4 : 0);
    if (!best || score > best.score) best = { id, score };
  }
  if (!best) return null;
  const req = evaluateBuildingRequirements(view.levels, best.id);
  // Sparen statt etwas Unwichtiges zu bauen: Nur das beste Ziel wird gebaut, sobald es bezahlbar ist
  const cost = calcBuildingCost(best.id, req.targetLevel);
  if (affordable(cost, view.resources)) return best.id;
  // Fehlt ein Rohstoff, wird zuerst das Gebäude ausgebaut, das ihn erzeugt (sonst käme der Bot nie weiter)
  const missing = RESOURCE_KEYS.filter((r) => (cost[r] ?? 0) > view.resources[r]);
  let fallback: { id: string; level: number } | null = null;
  for (const prod of PRODUCERS) {
    if (view.buildingNow.includes(prod.id) || !prod.resources.some((r) => missing.includes(r))) continue;
    const pr = evaluateBuildingRequirements(view.levels, prod.id);
    if (pr.isMax || !pr.allMet || !affordable(calcBuildingCost(prod.id, pr.targetLevel), view.resources)) continue;
    if (!fallback || lvl(prod.id) < fallback.level) fallback = { id: prod.id, level: lvl(prod.id) };
  }
  return fallback ? fallback.id : null;
}

/** Verteilt die freien Bewohner auf die Gebäude (Arbeiter je Gebäude, höchstens die Grenze der Stufe). */
export function planWorkers(view: BotView, p: Personality): Record<string, number> {
  const out: Record<string, number> = {};
  const maxOf = (id: string) => BUILDING_RULES[id]?.maxWorkers?.(Math.max(0, Math.floor(view.levels[id] ?? 0))) ?? 0;
  let free = Math.max(0, Math.floor(view.pop.total));
  // Das Signalfeuer braucht einen Wächter (hält Glut und spart Holz)
  if (free > 0 && maxOf('bonfire') > 0) {
    out.bonfire = 1;
    free -= 1;
  }
  const slots = PRODUCERS.filter((b) => maxOf(b.id) > 0);
  const given: Record<string, number> = {};
  while (free > 0) {
    let pick: { id: string; need: number } | null = null;
    for (const b of slots) {
      const have = given[b.id] ?? 0;
      if (have >= maxOf(b.id)) continue;
      // Wie dringend der Rohstoff ist: viel Gewicht, wenig Vorrat, wenige Arbeiter
      const need =
        b.resources.reduce((s, r) => s + p.resourceWeights[r] / (1 + view.resources[r] / 250), 0) / (1 + have);
      if (!pick || need > pick.need) pick = { id: b.id, need };
    }
    if (!pick) break;
    given[pick.id] = (given[pick.id] ?? 0) + 1;
    free -= 1;
  }
  for (const [id, n] of Object.entries(given)) out[id] = n;
  return out;
}

/** Welche Truppen als Nächstes ausgebildet werden (eine Kaserne bildet immer nur einen Auftrag aus). */
export function chooseTraining(view: BotView, p: Personality): { troopType: TroopType; count: number } | null {
  if (p.troopSpend <= 0) return null;
  const reserve = (r: ResourceKey) => (r === 'wood' ? 120 : r === 'meat' ? 150 : 40);
  let best: { troopType: TroopType; count: number; score: number } | null = null;
  for (const type of TROOP_TYPES) {
    const bLvl = Math.max(0, Math.floor(view.levels[type] ?? 0));
    if (bLvl <= 0 || getMaxUnlockedTroopTier(bLvl) < 1) continue;
    const max = getTroopMaxBatchSize(type, bLvl, []);
    // Größte Menge, die im Rahmen des Ausgabe-Anteils bezahlbar ist
    let count = 0;
    for (let n = Math.min(max, 200); n >= 1; n = n > 20 ? n - Math.ceil(n / 10) : n - 1) {
      const cost = getTroopTrainingCost(type, n, bLvl, []);
      const ok = Object.entries(cost).every(([k, v]) => (view.resources[k as ResourceKey] ?? 0) - reserve(k as ResourceKey) >= (v ?? 0) && (v ?? 0) <= (view.resources[k as ResourceKey] ?? 0) * p.troopSpend + 1);
      if (ok) { count = n; break; }
    }
    if (count < 1) continue;
    const score = p.troopWeights[type] * (1 + bLvl / 10);
    if (!best || score > best.score) best = { troopType: type, count, score };
  }
  return best ? { troopType: best.troopType, count: best.count } : null;
}

/** Spende ins Allianz-Lager: der Rohstoff, bei dem der Bot am meisten Überschuss hat. */
export function chooseDonation(res: Resources, p: Personality): { resource: ResourceKey; amount: number } | null {
  if (p.donateShare <= 0) return null;
  const keep: Resources = { meat: 400, wood: 450, stone: 250, fur: 150 };
  let best: { resource: ResourceKey; surplus: number } | null = null;
  for (const r of RESOURCE_KEYS) {
    const surplus = res[r] - keep[r];
    if (surplus > 120 && (!best || surplus > best.surplus)) best = { resource: r, surplus };
  }
  if (!best) return null;
  return { resource: best.resource, amount: Math.max(50, Math.floor(best.surplus * p.donateShare)) };
}

/** Ab welchem Signalfeuer ein Bot einer Allianz beitritt oder eine gründet (wie das Spiel: Allianz ab Stufe 6). */
export const BOT_ALLIANCE_MIN_BONFIRE = 6;

export const BOT_NAMES = [
  'Aschenfuchs', 'Basaltbär', 'Glutfalke', 'Nebelwolf', 'Funkenrabe', 'Steinadler', 'Moosechse', 'Rußluchs',
  'Kratergeist', 'Ginsterfell', 'Obsidiankralle', 'Dampfhirsch', 'Lavaschwan', 'Tuffsteiger', 'Wurzelbär', 'Aschenmöwe',
];

/** Name im Spiel: immer klar als Testbot erkennbar. */
export const BOT_PREFIX = '[Bot] ';
export const botTribeName = (index: number): string =>
  `${BOT_PREFIX}${BOT_NAMES[index % BOT_NAMES.length]}${index >= BOT_NAMES.length ? ` ${Math.floor(index / BOT_NAMES.length) + 1}` : ''}`.slice(0, 28);

// ------------------------------------------------------------ Jagd und Sammeln (Etappe 2b)

import { DINO_SPECIES, getDinoCombatPower } from '../../src/shared/dinoRules.ts';
import { huntSquadPower, type TierCounts } from '../../src/shared/combatPower.ts';
import { DINO_HUNT_STAMINA_COST, MAX_HUNT_MARCHES } from '../../src/shared/huntRules.ts';
import { MARCH_BASE } from '../../src/shared/marchSize.ts';

export type TroopCounts = Record<TroopType, number>;
export interface MapDino { id: string; speciesId: string; level: number; xPct: number; yPct: number; busy: boolean }
export interface MapNode { id: string; resource: ResourceKey; remaining: number; xPct: number; yPct: number }

/** Anteil der freien Soldaten, der sammeln geht (der Rest jagt). */
export const GATHER_SHARE: Record<PersonalityId, number> = { peaceful: 0.4, gatherer: 0.6, raider: 0.2 };
/** Verhältnis Trupp-Kraft zu Dino-Kraft, ab dem der Bot jagt (Server: ab 1.0 sicherer Sieg). */
export const HUNT_MIN_RATIO: Record<PersonalityId, number> = { peaceful: 1.15, gatherer: 1.1, raider: 1.0 };

const dist = (a: { xPct: number; yPct: number }, b: { xPct: number; yPct: number }) => Math.hypot(a.xPct - b.xPct, a.yPct - b.yPct);
export const totalSoldiers = (t: TroopCounts) => TROOP_TYPES.reduce((s, k) => s + (t[k] || 0), 0);

/** Teilt die freien Soldaten in einen Sammel- und einen Jagdtrupp (jeweils nur, wenn es das Ziel gibt). */
export function splitSquads(free: TroopCounts, p: Personality, canHunt: boolean, canGather: boolean): { hunt: TroopCounts; gather: TroopCounts } {
  const zero = (): TroopCounts => ({ slinger: 0, clubman: 0, dinorider: 0 });
  const hunt = zero();
  const gather = zero();
  const share = canHunt && canGather ? GATHER_SHARE[p.id] : canGather ? 1 : 0;
  for (const k of TROOP_TYPES) {
    const n = Math.max(0, Math.floor(free[k] || 0));
    const g = canGather ? Math.min(n, Math.round(n * share)) : 0;
    gather[k] = g;
    hunt[k] = canHunt ? n - g : 0;
  }
  // Mindestens ein Soldat je Auftrag, sonst der ganze Trupp auf eine Seite
  if (canHunt && canGather && (totalSoldiers(hunt) === 0 || totalSoldiers(gather) === 0)) {
    const all = totalSoldiers(hunt) + totalSoldiers(gather);
    if (all >= 2) {
      const src = totalSoldiers(hunt) === 0 ? gather : hunt;
      const dst = src === gather ? hunt : gather;
      const k = TROOP_TYPES.find((t) => src[t] > 0)!;
      src[k] -= 1; dst[k] += 1;
    }
  }
  // Marschgröße (ohne Helden und Forschung): Obergrenze des Servers
  for (const q of [hunt, gather]) {
    let sum = totalSoldiers(q);
    for (const k of TROOP_TYPES) { const cut = Math.min(q[k], Math.max(0, sum - MARCH_BASE)); q[k] -= cut; sum -= cut; }
  }
  return { hunt, gather };
}

/** Der nächste Dino, den der Trupp sicher besiegt (oder null). */
export function chooseHuntTarget(dinos: MapDino[], village: { xPct: number; yPct: number }, squad: TroopCounts, p: Personality, tiers?: TierCounts): MapDino | null {
  if (totalSoldiers(squad) === 0) return null;
  let best: { d: MapDino; dist: number } | null = null;
  for (const d of dinos) {
    if (d.busy) continue;
    const species = DINO_SPECIES.find((s) => s.id === d.speciesId);
    if (!species) continue;
    const power = huntSquadPower([], squad, { id: species.id, counterRole: species.counterRole }, {}, undefined, 0, [], tiers).total;
    if (power / Math.max(1, getDinoCombatPower(species, d.level)) < HUNT_MIN_RATIO[p.id]) continue;
    const dd = dist(d, village);
    if (!best || dd < best.dist) best = { d, dist: dd };
  }
  return best ? best.d : null;
}

/** Die nächste Sammelstelle für den Rohstoff, der dem Bot am meisten fehlt. */
export function chooseGatherTarget(nodes: MapNode[], village: { xPct: number; yPct: number }, res: Resources, taken: ReadonlySet<string>, p: Personality): MapNode | null {
  const need = (r: ResourceKey) => p.resourceWeights[r] / (1 + res[r] / 400);
  let best: { n: MapNode; score: number } | null = null;
  for (const n of nodes) {
    if (n.remaining <= 0 || taken.has(n.id)) continue;
    const score = need(n.resource) / (1 + dist(n, village) / 25);
    if (!best || score > best.score) best = { n, score };
  }
  return best ? best.n : null;
}

/** Hat der Bot noch einen freien Marsch und genug Ausdauer? */
export function canStartMarch(marchesOut: number, stamina: number, forHunt: boolean): boolean {
  return marchesOut < MAX_HUNT_MARCHES && (!forHunt || stamina >= DINO_HUNT_STAMINA_COST);
}

// ------------------------------------------------------------ PvP (Etappe 3, nur Bot gegen Bot)

export interface MapSettlement { uid: string; tribeName: string; bonfireLevel: number; shieldUntil: number }
export const PVP_MIN_SOLDIERS = 30;
export const PVP_COOLDOWN_MS = 8 * 60_000;
export const PVP_SAME_TARGET_MS = 30 * 60_000;
export const PVP_SQUAD_SHARE = 0.6;

/** Sicherheitsregel: Bots greifen nur andere Bots an, niemals echte Spieler. */
export const isBotName = (name: string) => name.startsWith(BOT_PREFIX);

/**
 * Wählt ein Angriffsziel: nur Angreifer-Bots, nur andere Bots (Name mit "[Bot] "), nicht geschützt,
 * ab Signalfeuer 6 (Anfängerschutz), nicht zuletzt angegriffen. Bevorzugt das schwächste Signalfeuer.
 */
export function choosePvpTarget(
  me: { uid: string; bonfire: number; personality: PersonalityId; soldiers: number },
  settlements: MapSettlement[],
  recentTargets: ReadonlyMap<string, number>,
  nowMs: number,
  /** Kennungen der eigenen Bot-Konten: Nur diese dürfen angegriffen werden (der Name allein genügt nicht). */
  knownBotUids: ReadonlySet<string>
): MapSettlement | null {
  if (me.personality !== 'raider' || me.bonfire < BOT_ALLIANCE_MIN_BONFIRE || me.soldiers < PVP_MIN_SOLDIERS) return null;
  let best: MapSettlement | null = null;
  for (const s of settlements) {
    if (s.uid === me.uid || !knownBotUids.has(s.uid) || !isBotName(s.tribeName) || s.bonfireLevel < BOT_ALLIANCE_MIN_BONFIRE) continue;
    if (s.shieldUntil > nowMs || (recentTargets.get(s.uid) ?? 0) > nowMs) continue;
    if (!best || s.bonfireLevel < best.bonfireLevel) best = s;
  }
  return best;
}

/** Der Angriffstrupp: ein fester Anteil der freien Soldaten, begrenzt durch die Marschgröße. */
export function pvpSquad(free: TroopCounts): TroopCounts {
  const squad: TroopCounts = { slinger: 0, clubman: 0, dinorider: 0 };
  let room = MARCH_BASE;
  for (const k of TROOP_TYPES) { const n = Math.min(room, Math.floor((free[k] || 0) * PVP_SQUAD_SHARE)); squad[k] = n; room -= n; }
  return squad;
}
