/**
 * Erstübernahme des Browser-Spielstands (Aufgabe M6b).
 *
 * Beim allerersten Abgleich eines Kontos übernimmt der Server den gemeldeten Stand als Startbuch. Das ist die einzige Stelle, an der
 * der Browser noch Werte "festlegt". Deshalb gibt es zwei Betriebsarten (Umgebungsvariable `ECONOMY_IMPORT`):
 *
 * - `open`  : alles wird übernommen (lokale Entwicklung und Tests, damit vorhandene Spielstände weiterlaufen).
 * - `fresh` : nur ein frischer Startstand wird übernommen. Alles, was deutlich über dem Start liegt, wird abgelehnt.
 *             Standard im Live-Betrieb (`NODE_ENV=production`).
 *
 * Die Startwerte stammen aus INITIAL_GAME_STATE in src/game/gameRuntime.js (Test: tests/economyImport.test.ts).
 */
export type ImportMode = 'open' | 'fresh';

export function importMode(env: Record<string, string | undefined> = process.env): ImportMode {
  if (env.ECONOMY_IMPORT === 'open') return 'open';
  if (env.ECONOMY_IMPORT === 'fresh') return 'fresh';
  return env.NODE_ENV === 'production' ? 'fresh' : 'open';
}

/** Startwerte des Spiels. */
export const START_VALUES = { resources: { meat: 100, wood: 160, stone: 50, fur: 35 }, popTotal: 5, stamina: 120 } as const;

/** Was ein frischer Spieler beim ersten Abgleich höchstens mitbringt (Start plus Spielraum für die ersten Minuten). */
export const FRESH_LIMITS = {
  resourceExtra: 1500,
  sapphires: 50,
  vipPoints: 100,
  troopsTotal: 20,
  heroesUnlocked: 1,
  heroLevel: 5,
  buildingLevel: 2,
  buildingLevelSum: 6,
  inventoryEach: 20,
  inventoryTotal: 200,
  popTotal: 12,
  stamina: 300,
  gearItems: 10,
} as const;

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

export type FreshCheck = { ok: true } | { ok: false; reason: string };

export function checkFreshImport(blob: unknown): FreshCheck {
  if (!isObj(blob)) return { ok: false, reason: 'Ungültiger Spielstand.' };
  const L = FRESH_LIMITS;
  const bad = (reason: string): FreshCheck => ({ ok: false, reason });
  const res = isObj(blob.resources) ? blob.resources : {};
  for (const k of ['meat', 'wood', 'stone', 'fur'] as const) {
    if (num(res[k]) > START_VALUES.resources[k] + L.resourceExtra) return bad(`Zu viele Rohstoffe (${k}) für einen neuen Spielstand.`);
  }
  if (num(blob.sapphires) > L.sapphires) return bad('Zu viele Saphire für einen neuen Spielstand.');
  if (num(blob.vipPoints) > L.vipPoints) return bad('Zu viele VIP-Punkte für einen neuen Spielstand.');
  if (isObj(blob.pop) && num(blob.pop.total) > L.popTotal) return bad('Zu viele Bewohner für einen neuen Spielstand.');
  if (num(blob.stamina) > L.stamina) return bad('Zu viel Ausdauer für einen neuen Spielstand.');

  let troops = 0;
  if (isObj(blob.troopTiers)) {
    for (const tiers of Object.values(blob.troopTiers)) if (isObj(tiers)) for (const n of Object.values(tiers)) troops += Math.max(0, num(n));
  }
  if (troops > L.troopsTotal) return bad('Zu viele Truppen für einen neuen Spielstand.');

  if (isObj(blob.heroes)) {
    let unlocked = 0;
    for (const h of Object.values(blob.heroes)) {
      if (!isObj(h) || h.unlocked !== true) continue;
      unlocked++;
      if (num(h.level) > L.heroLevel) return bad('Heldenstufe zu hoch für einen neuen Spielstand.');
    }
    if (unlocked > L.heroesUnlocked) return bad('Zu viele Helden für einen neuen Spielstand.');
  }

  if (isObj(blob.buildings)) {
    let sum = 0;
    for (const b of Object.values(blob.buildings)) {
      const lv = isObj(b) ? Math.max(0, num(b.level)) : 0;
      if (lv > L.buildingLevel) return bad('Gebäudestufe zu hoch für einen neuen Spielstand.');
      sum += lv;
    }
    if (sum > L.buildingLevelSum) return bad('Gebäudestufen zu hoch für einen neuen Spielstand.');
  }

  if (isObj(blob.inventory)) {
    let total = 0;
    for (const n of Object.values(blob.inventory)) {
      const q = Math.max(0, num(n));
      if (q > L.inventoryEach) return bad('Zu viele Gegenstände für einen neuen Spielstand.');
      total += q;
    }
    if (total > L.inventoryTotal) return bad('Zu viele Gegenstände für einen neuen Spielstand.');
  }

  const gear = blob.gear ?? blob.equipmentBag;
  if (Array.isArray(gear) && gear.length > L.gearItems) return bad('Zu viel Ausrüstung für einen neuen Spielstand.');
  if (isObj(gear) && Object.keys(gear).length > L.gearItems) return bad('Zu viel Ausrüstung für einen neuen Spielstand.');
  return { ok: true };
}
