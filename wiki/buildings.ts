/**
 * Gebäude im Wiki: kurze Erklärung und die Werte je Stufe. Die Zahlen kommen alle aus den Spielregeln,
 * nur die Erklärungen stehen hier. tests/workerTexts.test.ts prüft die Prozentwerte der Arbeiter.
 */
import { BUILDING_RULES, STABLE_BONFIRE } from '../src/shared/buildingRules.ts';
import { getBonfireSecondReq } from '../src/shared/buildingRequirements.ts';
import { getMaxExpeditions } from '../src/shared/expeditionRules.ts';
import { calcInfirmaryCapacity, graveyardRevivePerTotem, healSpeedMult } from '../src/shared/healRules.ts';
import { FREE_BONES_PER_DAY, calcFreeBoneCooldownMs } from '../src/shared/heroCaveRules.ts';
import { calcStaminaRegenIntervalMs, MARKET_STAMINA_REWARD, STAMINA_REGEN_CAP } from '../src/shared/huntRules.ts';
import { tavernBonus } from '../src/shared/marchSize.ts';
import { pvpBarricade } from '../src/shared/pvpRules.ts';
import { getMaxUnlockedTroopTier, getTroopMaxBatchSize, type TroopType } from '../src/shared/troopRules.ts';
import { calcWarehouseSafeCaps } from '../src/shared/warehouseRules.ts';
import { companionLevelCap } from '../src/shared/companionRules.ts';
import { num, T } from './i18n.ts';
import { getBuildingDisplayMeta } from '../src/shared/i18nBuildingsAndUnits.ts';

/** Dauer in Worten, z. B. „2 T 6 Std.“. */
export function fmtTime(sec: number): string {
  const s = Math.round(sec);
  const parts: [number, string][] = [[Math.floor(s / 86400), T`T`], [Math.floor((s % 86400) / 3600), T`Std.`], [Math.floor((s % 3600) / 60), T`Min.`], [s % 60, T`Sek.`]];
  return parts.filter(([n]) => n > 0).slice(0, 3).map(([n, unit]) => `${n} ${unit}`).join(' ') || T`0 Sek.`;
}

export interface Column { head: string; at: (level: number) => string; /** Text statt Zahl: links ausgerichtet, darf umbrechen. */ text?: boolean }
export interface BuildingFacts { does: string; notes: string[]; columns: Column[] }

const workers = (id: string): Column => ({ head: T`Arbeiter`, at: (l) => num(BUILDING_RULES[id].maxWorkers!(l)) });
const output = (id: string, head: string, key: 'prodPerWorkerPerMin' | 'meatPerWorkerPerMin' | 'furPerWorkerPerMin'): Column => ({
  head, at: (l) => num(BUILDING_RULES[id].maxWorkers!(l) * BUILDING_RULES[id][key]!(l)),
});
const name = (id: string): string => getBuildingDisplayMeta(id).name;
const fullCrew = (): string => T`Der Ertrag gilt, wenn alle Arbeitsplätze besetzt sind, ohne Boni und bei guter Moral.`;

const barracks = (type: TroopType, does: string): BuildingFacts => ({
  does,
  notes: [T`Neue Soldaten haben immer den höchsten freigeschalteten Rang. Ältere lassen sich hier aufwerten.`, T`Die Truppgröße gilt ohne Forschung.`],
  columns: [
    { head: T`Höchster Rang`, at: (l) => num(getMaxUnlockedTroopTier(l)) },
    { head: T`Soldaten je Ausbildung`, at: (l) => T`bis ${num(getTroopMaxBatchSize(type, l))}` },
  ],
});

/** Je Sprache neu gebaut, deshalb eine Funktion. */
export const buildingFacts = (): Record<string, BuildingFacts> => ({
  bonfire: {
    does: T`Das wichtigste Gebäude. Kein anderes Gebäude kann eine höhere Stufe haben als das Signalfeuer. Es verbrennt laufend Holz und hält dafür den Stamm warm.`,
    notes: [T`Jeder Feuerhüter senkt den Holzverbrauch um 10 %.`, T`Geht das Holz aus, sinkt die Glut und damit die Moral.`, T`Für die nächste Stufe brauchst du Wohnhütten und ein zweites Gebäude, das reihum wechselt.`],
    columns: [
      workers('bonfire'),
      { head: T`Das brauchst du dafür`, text: true, at: (l) => { if (l <= 1) return T`nichts`; const r = getBonfireSecondReq(l - 1); return `${name('hut')} ${l - 1}, ${name(r.buildingId)} ${r.minLevel}`; } },
    ],
  },
  lumber: { does: T`Liefert Holz zum Bauen und für das Signalfeuer.`, notes: [fullCrew()], columns: [workers('lumber'), output('lumber', T`Holz je Minute`, 'prodPerWorkerPerMin')] },
  quarry: { does: T`Liefert Stein. Den brauchst du für fast jedes Gebäude und für die Forschung.`, notes: [fullCrew()], columns: [workers('quarry'), output('quarry', T`Stein je Minute`, 'prodPerWorkerPerMin')] },
  hunter: {
    does: T`Liefert Fleisch und Fell. Dein Stamm isst laufend Fleisch, deshalb solltest du hier nie alle Jäger abziehen.`,
    notes: [fullCrew()], columns: [workers('hunter'), output('hunter', T`Fleisch je Minute`, 'meatPerWorkerPerMin'), output('hunter', T`Fell je Minute`, 'furPerWorkerPerMin')],
  },
  hut: {
    does: T`Schafft Platz für Bewohner. Nur wer Platz hat, bekommt neue Stammesmitglieder, und nur Bewohner können arbeiten.`,
    notes: [T`Das Signalfeuer braucht für jede neue Stufe eine Wohnhütte auf seiner jetzigen Stufe.`], columns: [{ head: T`Bewohner`, at: (l) => num(BUILDING_RULES.hut.popCap!(l)) }],
  },
  slinger: barracks('slinger', T`Bildet Steinschleuderer aus, die Fernkämpfer deines Stammes.`),
  clubman: barracks('clubman', T`Bildet Keulenschwinger aus, die Nahkämpfer deines Stammes.`),
  dinorider: barracks('dinorider', T`Bildet Dinoreiter aus, die schweren Kämpfer deines Stammes.`),
  hero_cave: {
    does: T`Hier rufst du mit Knochen neue Helden. In regelmäßigen Abständen gibt es einen Urzeit-Knochen gratis.`,
    notes: [T`Höchstens ${FREE_BONES_PER_DAY} Gratis-Knochen am Tag. Der neue Tag beginnt um 0 Uhr Weltzeit.`, T`Mit höherer Stufe findest du bei Beschwörungen auch mehr Rohstoffe und Helden-XP.`], columns: [{ head: T`Gratis-Knochen alle`, at: (l) => fmtTime(calcFreeBoneCooldownMs(l) / 1000) }],
  },
  workshop: {
    does: T`Hier forschst du. Höhere Stufen schalten weitere Forschungen frei.`,
    notes: [T`Jeder Schüler macht die Forschung um 8 Prozentpunkte schneller.`], columns: [workers('workshop')],
  },
  scout: {
    does: T`Schickt Späher auf Expeditionen. Sie bringen Rohstoffe, Knochen und Ausrüstungskisten mit.`,
    notes: [T`Jeder Fährtenleser im Posten macht Expeditionen um 6 Prozentpunkte schneller.`, T`Die Stufen 1 bis 4 schalten je eine weitere Expedition frei.`],
    columns: [workers('scout'), { head: T`Expeditionen gleichzeitig`, at: (l) => num(getMaxExpeditions(l)) }],
  },
  infirmary: {
    does: T`Heilt verwundete Soldaten. Sind alle Betten voll, landen weitere Verwundete auf dem Friedhof.`,
    notes: [T`Jeder Kräuterheiler erhöht das Grundtempo um 15 Prozentpunkte. Jede Ausbaustufe macht die Heilung noch viel schneller, siehe Tabelle.`, T`Eine laufende Heilung kürzt du nur mit Beschleunigern oder Saphiren.`, T`Betten und Tempo gelten ohne Forschung und Allianz-Bonus.`],
    columns: [workers('infirmary'), { head: T`Betten`, at: (l) => num(calcInfirmaryCapacity(l)) }, { head: T`Heiltempo mit allen Heilern`, at: (l) => `${num(healSpeedMult(l, BUILDING_RULES.infirmary.maxWorkers!(l)) * 100)} %` }],
  },
  graveyard: { does: T`Bewahrt gefallene Soldaten auf. Mit einem Schamanen-Totem holst du einen Teil von ihnen zurück.`, notes: [], columns: [{ head: T`Wiederbelebte je Totem`, at: (l) => num(graveyardRevivePerTotem(l)) }] },
  marketplace: {
    does: T`Zweimal am Tag holst du hier ${MARKET_STAMINA_REWARD} Ausdauer für die Dinojagd ab. Außerdem erholt sich deine Ausdauer schneller.`,
    notes: [T`Von selbst füllt sich die Ausdauer bis ${STAMINA_REGEN_CAP}.`, T`Neue Lieferungen gibt es um 0 und 12 Uhr Weltzeit, das ist 1 und 13 Uhr deutscher Winterzeit.`],
    columns: [{ head: T`1 Ausdauer alle`, at: (l) => fmtTime(calcStaminaRegenIntervalMs(l) / 1000) }],
  },
  warehouse: {
    does: T`Schützt einen Teil deiner Vorräte. Wird dein Dorf geplündert, bleibt diese Menge sicher.`,
    notes: [], columns: (['meat', 'wood', 'stone', 'fur'] as const).map((k, i) => ({ head: [T`Fleisch sicher`, T`Holz sicher`, T`Stein sicher`, T`Fell sicher`][i], at: (l: number) => num(calcWarehouseSafeCaps(l)[k]) })),
  },
  barricade: {
    does: T`Stärkt die Verteidigung deines Dorfs, wenn dich andere Spieler angreifen.`,
    notes: [T`Bei einem verlorenen Kampf nimmt der Sieger weniger mit, und du hast weniger Verwundete.`],
    columns: [
      { head: T`Verteidigung`, at: (l) => `+${num(pvpBarricade(l).pct)} %` },
      { head: T`Weniger Beute`, at: (l) => `${num(pvpBarricade(l).lootCutPct)} %` },
      { head: T`Weniger Verluste`, at: (l) => `${num(pvpBarricade(l).lossCutPct)} %` },
    ],
  },
  tavern: {
    does: T`Vergrößert deine Märsche und die Rallyes, die du startest.`,
    notes: [T`Bei Märschen kommen Forschung und Begleiter noch in Prozent dazu.`],
    columns: [{ head: T`Soldaten je Marsch`, at: (l) => `+${num(tavernBonus('march', l))}` }, { head: T`Plätze je Rallye`, at: (l) => `+${num(tavernBonus('rally', l))}` }],
  },
  stable: {
    does: T`Hier wirbst du Begleiter an, trainierst sie und rüstest sie aus. Der gewählte Begleiter hilft auf allen Märschen und beim Verteidigen.`,
    notes: [T`Der Stall hat nur 5 Stufen. Jede braucht ein bestimmtes Signalfeuer.`],
    columns: [{ head: T`Signalfeuer nötig`, at: (l) => num(STABLE_BONFIRE[l - 1]) }, { head: T`Begleiter bis Stufe`, at: (l) => num(companionLevelCap(l)) }],
  },
});
