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
  /** Wie gern das Gebäude (höher = früher). */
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
    buildWeights: { bonfire: 6, hut: 3, lumber: 3, hunter: 3, quarry: 2.5, warehouse: 1.5, infirmary: 1.2, marketplace: 0.6, hero_cave: 1, barricade: 1.5, slinger: 1, clubman: 0.6 },
    resourceWeights: { meat: 1.1, wood: 1, stone: 0.8, fur: 0.5 },
    troopSpend: 0.25,
    troopWeights: { slinger: 1, clubman: 0.5, dinorider: 0.2 },
    donateShare: 0.12,
  },
  gatherer: {
    id: 'gatherer',
    label: 'Sammler',
    buildWeights: { bonfire: 5, hut: 3.5, lumber: 4, hunter: 4, quarry: 4, warehouse: 2.5, marketplace: 1.2, hero_cave: 1, infirmary: 0.8, slinger: 0.6 },
    resourceWeights: { meat: 1, wood: 1.3, stone: 1.2, fur: 0.9 },
    troopSpend: 0.1,
    troopWeights: { slinger: 1, clubman: 0.3, dinorider: 0.1 },
    donateShare: 0.2,
  },
  raider: {
    id: 'raider',
    label: 'Angreifer',
    buildWeights: { bonfire: 6, hut: 3, lumber: 2.5, hunter: 3, quarry: 2.5, slinger: 3, clubman: 3, dinorider: 2.5, infirmary: 2, graveyard: 1.5, barricade: 1, warehouse: 1 },
    resourceWeights: { meat: 1.2, wood: 1, stone: 1, fur: 0.9 },
    troopSpend: 0.6,
    troopWeights: { slinger: 1, clubman: 1, dinorider: 0.8 },
    donateShare: 0.05,
  },
};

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
    const score = weight / (lvl(id) + 1) + (blockers.has(id) ? 4 : 0);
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
