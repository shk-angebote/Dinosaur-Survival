/**
 * Gebäude im Wiki: kurze Erklärung und die Werte je Stufe. Die Zahlen kommen alle aus den Spielregeln,
 * nur die Erklärungen stehen hier. Die Anzeigetexte aus dem Spiel werden bewusst nicht übernommen,
 * weil dort einige Prozentwerte nicht zur Rechnung passen.
 */
import { BUILDING_RULES, STABLE_BONFIRE } from '../src/shared/buildingRules.ts';
import { getBonfireSecondReq } from '../src/shared/buildingRequirements.ts';
import { getMaxExpeditions } from '../src/shared/expeditionRules.ts';
import { calcInfirmaryCapacity, graveyardRevivePerTotem, healSpeedMult } from '../src/shared/healRules.ts';
import { calcFreeBoneCooldownMs } from '../src/shared/heroCaveRules.ts';
import { calcStaminaRegenIntervalMs, MARKET_STAMINA_REWARD, STAMINA_REGEN_CAP } from '../src/shared/huntRules.ts';
import { pvpBarricade } from '../src/shared/pvpRules.ts';
import { getMaxUnlockedTroopTier, getTroopMaxBatchSize, type TroopType } from '../src/shared/troopRules.ts';
import { calcWarehouseSafeCaps } from '../src/shared/warehouseRules.ts';
import { companionLevelCap } from '../src/shared/companionRules.ts';
import { getBuildingDisplayMeta } from '../src/shared/i18nBuildingsAndUnits.ts';

export const num = (n: number): string => (Math.round(n * 10) / 10).toLocaleString('de-DE');

/** Dauer in Worten, z. B. „2 T 6 Std.“. */
export function fmtTime(sec: number): string {
  const s = Math.round(sec);
  const parts: [number, string][] = [[Math.floor(s / 86400), 'T'], [Math.floor((s % 86400) / 3600), 'Std.'], [Math.floor((s % 3600) / 60), 'Min.'], [s % 60, 'Sek.']];
  return parts.filter(([n]) => n > 0).slice(0, 3).map(([n, unit]) => `${n} ${unit}`).join(' ') || '0 Sek.';
}

export interface Column { head: string; at: (level: number) => string; /** Text statt Zahl: links ausgerichtet, darf umbrechen. */ text?: boolean }
export interface BuildingFacts { does: string; notes: string[]; columns: Column[] }

const workers = (id: string): Column => ({ head: 'Arbeiter', at: (l) => num(BUILDING_RULES[id].maxWorkers!(l)) });
const output = (id: string, head: string, key: 'prodPerWorkerPerMin' | 'meatPerWorkerPerMin' | 'furPerWorkerPerMin'): Column => ({
  head, at: (l) => num(BUILDING_RULES[id].maxWorkers!(l) * BUILDING_RULES[id][key]!(l)),
});
const name = (id: string): string => getBuildingDisplayMeta(id).name;
const FULL_CREW = 'Der Ertrag gilt, wenn alle Arbeitsplätze besetzt sind, ohne Boni und bei guter Moral.';

const barracks = (type: TroopType, does: string): BuildingFacts => ({
  does,
  notes: ['Neue Soldaten haben immer den höchsten freigeschalteten Rang. Ältere lassen sich hier aufwerten.', 'Die Truppgröße gilt ohne Forschung.'],
  columns: [
    { head: 'Höchster Rang', at: (l) => num(getMaxUnlockedTroopTier(l)) },
    { head: 'Soldaten je Ausbildung', at: (l) => `bis ${num(getTroopMaxBatchSize(type, l))}` },
  ],
});

export const BUILDING_FACTS: Record<string, BuildingFacts> = {
  bonfire: {
    does: 'Das wichtigste Gebäude. Kein anderes Gebäude kann eine höhere Stufe haben als das Signalfeuer. Es verbrennt laufend Holz und hält dafür den Stamm warm.',
    notes: ['Jeder Feuerhüter senkt den Holzverbrauch um 10 %.', 'Geht das Holz aus, sinkt die Glut und damit die Moral.', 'Für die nächste Stufe brauchst du Wohnhütten und ein zweites Gebäude, das reihum wechselt.'],
    columns: [
      workers('bonfire'),
      { head: 'Das brauchst du dafür', text: true, at: (l) => { if (l <= 1) return 'nichts'; const r = getBonfireSecondReq(l - 1); return `${name('hut')} ${l - 1} und ${name(r.buildingId)} ${r.minLevel}`; } },
    ],
  },
  lumber: { does: 'Liefert Holz zum Bauen und für das Signalfeuer.', notes: [FULL_CREW], columns: [workers('lumber'), output('lumber', 'Holz je Minute', 'prodPerWorkerPerMin')] },
  quarry: { does: 'Liefert Stein. Den brauchst du für fast jedes Gebäude und für die Forschung.', notes: [FULL_CREW], columns: [workers('quarry'), output('quarry', 'Stein je Minute', 'prodPerWorkerPerMin')] },
  hunter: {
    does: 'Liefert Fleisch und Fell. Dein Stamm isst laufend Fleisch, deshalb solltest du hier nie alle Jäger abziehen.',
    notes: [FULL_CREW], columns: [workers('hunter'), output('hunter', 'Fleisch je Minute', 'meatPerWorkerPerMin'), output('hunter', 'Fell je Minute', 'furPerWorkerPerMin')],
  },
  hut: {
    does: 'Schafft Platz für Bewohner. Nur wer Platz hat, bekommt neue Stammesmitglieder, und nur Bewohner können arbeiten.',
    notes: ['Das Signalfeuer braucht für jede neue Stufe eine Wohnhütte auf seiner jetzigen Stufe.'], columns: [{ head: 'Bewohner', at: (l) => num(BUILDING_RULES.hut.popCap!(l)) }],
  },
  slinger: barracks('slinger', 'Bildet Steinschleuderer aus, die Fernkämpfer deines Stammes.'),
  clubman: barracks('clubman', 'Bildet Keulenschwinger aus, die Nahkämpfer deines Stammes.'),
  dinorider: barracks('dinorider', 'Bildet Dinoreiter aus, die schweren Kämpfer deines Stammes.'),
  hero_cave: {
    does: 'Hier rufst du mit Knochen neue Helden. In regelmäßigen Abständen gibt es einen Urzeit-Knochen gratis.',
    notes: ['Mit höherer Stufe findest du bei Beschwörungen auch mehr Rohstoffe und Helden-XP.'], columns: [{ head: 'Gratis-Knochen alle', at: (l) => fmtTime(calcFreeBoneCooldownMs(l) / 1000) }],
  },
  workshop: {
    does: 'Hier forschst du. Höhere Stufen schalten weitere Forschungen frei.',
    notes: ['Jeder Schüler macht die Forschung um 8 Prozentpunkte schneller.'], columns: [workers('workshop')],
  },
  scout: {
    does: 'Schickt Späher auf Expeditionen. Sie bringen Rohstoffe, Knochen und Ausrüstungskisten mit.',
    notes: ['Jeder Fährtenleser im Posten macht Expeditionen um 6 Prozentpunkte schneller.', 'Die Stufen 1 bis 4 schalten je eine weitere Expedition frei.'],
    columns: [workers('scout'), { head: 'Expeditionen gleichzeitig', at: (l) => num(getMaxExpeditions(l)) }],
  },
  infirmary: {
    does: 'Heilt verwundete Soldaten. Sind alle Betten voll, landen weitere Verwundete auf dem Friedhof.',
    notes: ['Jeder Kräuterheiler macht die Heilung um 15 Prozentpunkte schneller, jede Ausbaustufe um 10.', 'Betten und Tempo gelten ohne Forschung und Allianz-Bonus.'],
    columns: [workers('infirmary'), { head: 'Betten', at: (l) => num(calcInfirmaryCapacity(l)) }, { head: 'Heiltempo mit allen Heilern', at: (l) => `${num(healSpeedMult(l, BUILDING_RULES.infirmary.maxWorkers!(l)) * 100)} %` }],
  },
  graveyard: { does: 'Bewahrt gefallene Soldaten auf. Mit einem Schamanen-Totem holst du einen Teil von ihnen zurück.', notes: [], columns: [{ head: 'Wiederbelebte je Totem', at: (l) => num(graveyardRevivePerTotem(l)) }] },
  marketplace: {
    does: `Zweimal am Tag holst du hier ${MARKET_STAMINA_REWARD} Ausdauer für die Dinojagd ab. Außerdem erholt sich deine Ausdauer schneller.`,
    notes: [`Von selbst füllt sich die Ausdauer bis ${STAMINA_REGEN_CAP}.`, 'Neue Lieferungen gibt es um 0 und 12 Uhr Weltzeit, das ist 1 und 13 Uhr deutscher Winterzeit.'],
    columns: [{ head: '1 Ausdauer alle', at: (l) => fmtTime(calcStaminaRegenIntervalMs(l) / 1000) }],
  },
  warehouse: {
    does: 'Schützt einen Teil deiner Vorräte. Wird dein Dorf geplündert, bleibt diese Menge sicher.',
    notes: [], columns: (['meat', 'wood', 'stone', 'fur'] as const).map((k, i) => ({ head: ['Fleisch', 'Holz', 'Stein', 'Fell'][i] + ' sicher', at: (l: number) => num(calcWarehouseSafeCaps(l)[k]) })),
  },
  barricade: {
    does: 'Stärkt die Verteidigung deines Dorfs, wenn dich andere Spieler angreifen.',
    notes: ['Bei einem verlorenen Kampf nimmt der Sieger weniger mit, und du hast weniger Verwundete.'],
    columns: [
      { head: 'Verteidigung', at: (l) => `+${num(pvpBarricade(l).pct)} %` },
      { head: 'Weniger Beute', at: (l) => `${num(pvpBarricade(l).lootCutPct)} %` },
      { head: 'Weniger Verluste', at: (l) => `${num(pvpBarricade(l).lossCutPct)} %` },
    ],
  },
  stable: {
    does: 'Hier wirbst du Begleiter an, trainierst sie und rüstest sie aus. Der gewählte Begleiter hilft auf allen Märschen und beim Verteidigen.',
    notes: ['Der Stall hat nur 5 Stufen. Jede braucht ein bestimmtes Signalfeuer.'],
    columns: [{ head: 'Signalfeuer nötig', at: (l) => num(STABLE_BONFIRE[l - 1]) }, { head: 'Begleiter bis Stufe', at: (l) => num(companionLevelCap(l)) }],
  },
};
