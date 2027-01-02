/** Wiki: VIP und Kampfkraft. Alle Zahlen kommen aus vipRules.ts und powerRules.ts. */
import { gearPower, GEAR_MAX_MASTERY, GEAR_MAX_PLUS, GEAR_SLOT_KEYS } from '../src/shared/gearRules.ts';
import { COMPANION_IDS, COMPANION_MAX_LEVEL, COMPANION_MAX_STARS, COMPANION_SLOTS, companionPower, companionsPower, GEAR_LEVEL_CAP, type CompanionsDTO, type CompanionStateDTO } from '../src/shared/companionRules.ts';
import { heroPower } from '../src/shared/combatPower.ts';
import { COMPANION_NAMES } from '../src/game/companionStore.ts';
import { BUILDING_RULES, maxLevelOf } from '../src/shared/buildingRules.ts';
import { createInitialHeroState, HERO_ROSTER, MAX_HERO_LEVEL, MAX_HERO_STARS, MAX_SKILL_LEVEL, type HeroStateDTO } from '../src/shared/heroRules.ts';
import { getRarityDisplayLabel } from '../src/shared/i18n.ts';
import { getVipLevelDisplayTitle } from '../src/shared/i18nBuildingsAndUnits.ts';
import { buildingPower, buildingsPower, gearShare, heroShare, researchPower, techPower } from '../src/shared/powerRules.ts';
import { RESEARCH_RULES } from '../src/shared/researchRules.ts';
import { BASE_RESEARCH_IDS, RESEARCH_GREAT, RESEARCH_LINES } from '../src/shared/researchTree.ts';
import { VIP_LEVEL_RULES, VIP_SAPPHIRE_PACKAGES, VIP_TOKEN_POINTS, vipDailyPoints, vipFillCost } from '../src/shared/vipRules.ts';
import { fmtTime } from './buildings.ts';
import { num, T, tr } from './i18n.ts';
import { esc, range, type Kit } from './kit.ts';

export function addVip(kit: Kit): void {
  const url = `${kit.root}/vip`;
  const pct = (n: number): string => (n ? `+${n} %` : '–');
  const extra = VIP_LEVEL_RULES.find((r) => r.extraMarchSlot > 0)!;
  kit.entry(T`VIP`, T`Erklärung`, url, T`${VIP_LEVEL_RULES.length} Stufen und ihre Boni`, T`vip punkte stufen saphire token`);
  kit.add(url, {
    title: T`VIP`, section: 'vip', lead: T`VIP-Stufen geben dir dauerhafte Boni. Punkte gibt es jeden Tag kostenlos.`,
    body: `${kit.table(T`Boni je VIP-Stufe`, [T`Stufe`, T`Titel`, T`Punkte`, T`Rohstoffe`, T`Bauen`, T`Forschen`, T`Marsch`, T`Kampfkraft`, T`Gratis ab`, T`Trupps`], VIP_LEVEL_RULES.map((r) => [
      String(r.level), esc(getVipLevelDisplayTitle(r.level)), num(r.reqPoints), pct(r.resProdPct), pct(r.buildSpeedPct), pct(r.researchSpeedPct), pct(r.marchSpeedPct), pct(r.troopPowerPct), fmtTime(r.freeFinishSec), r.extraMarchSlot ? `+${r.extraMarchSlot}` : '–',
    ]), 1)}
${kit.notes([
      T`„Bauen“, „Forschen“ und „Marsch“ zeigen, um wie viel das Tempo steigt.`,
      T`„Gratis ab“: Ist höchstens so viel Zeit übrig, stellst du Bauten, Forschungen und Heilungen kostenlos fertig.`,
      T`Ab VIP ${extra.level} kannst du einen Trupp mehr gleichzeitig losschicken.`,
      T`Der Rohstoff-Bonus gilt für deine Gebäude und für das Sammeln auf der Weltkarte.`,
    ])}
<h2>${T`So bekommst du Punkte`}</h2>
${kit.table(T`Quellen für VIP-Punkte`, [T`Quelle`, T`Punkte`, T`Preis`], [
      [T`Täglich abholen`, T`${num(vipDailyPoints(1))} auf VIP 1 bis ${num(vipDailyPoints(VIP_LEVEL_RULES.length))} auf VIP ${VIP_LEVEL_RULES.length}`, T`kostenlos`],
      ...Object.entries(VIP_TOKEN_POINTS).map(([id, points]) => [kit.itemLink(id), num(points), T`Item`]),
      ...Object.entries(VIP_SAPPHIRE_PACKAGES).map(([points, price]) => [T`Mit Saphiren kaufen`, num(Number(points)), T`${num(price)} Saphire`]),
    ])}
<p>${T`Du kannst auch genau bis zur nächsten Stufe auffüllen. Das kostet ${num(vipFillCost(1000))} Saphire je 1.000 Punkte. Der neue Tag beginnt um 0 Uhr Weltzeit, das ist 1 Uhr deutscher Winterzeit.`}</p>`,
  });
}

export function addPower(kit: Kit): void {
  const url = `${kit.root}/kampfkraft`;
  const hero = (level: number, stars: number, skill = 1): HeroStateDTO => ({ ...createInitialHeroState(), unlocked: true, level, stars, skills: { pvp: [skill, skill, skill], pve: [skill, skill, skill] } });
  const heroIds = Object.keys(HERO_ROSTER);
  const own = (id: string, h: HeroStateDTO): number => heroPower(id, h, undefined);
  const fullGear = gearShare(GEAR_SLOT_KEYS.length * gearPower('gold', GEAR_MAX_PLUS, GEAR_MAX_MASTERY).power);
  const pet = (level: number, stars: number, geared = false): Pick<CompanionStateDTO, 'unlocked' | 'level' | 'stars' | 'gear'> => ({
    unlocked: true, level, stars, gear: geared ? Object.fromEntries(COMPANION_SLOTS.map((s) => [s, { tier: 5, level: GEAR_LEVEL_CAP[5] }])) : {},
  });
  const full = {
    buildings: buildingsPower(Object.fromEntries(Object.keys(BUILDING_RULES).map((id) => [id, { level: maxLevelOf(id) }]))),
    heroes: heroIds.reduce((s, id) => s + heroShare(own(id, hero(MAX_HERO_LEVEL, MAX_HERO_STARS, MAX_SKILL_LEVEL))), 0),
    gear: heroIds.length * fullGear,
    research: researchPower(Object.keys(RESEARCH_RULES)),
    companions: companionsPower({ pets: Object.fromEntries(COMPANION_IDS.map((id) => [id, pet(COMPANION_MAX_LEVEL, COMPANION_MAX_STARS, true)])) as CompanionsDTO['pets'] }),
  };
  const line = RESEARCH_LINES[0].key;
  const rarityHero = (r: string): string => heroIds.find((id) => HERO_ROSTER[id] === r)!;
  const million = (n: number): string => T`${num(n / 1e6)} Mio.`;
  kit.entry(T`Kampfkraft`, T`Erklärung`, url, T`Woraus deine KK besteht`, T`kk gesamt power staerke`);
  kit.add(url, {
    title: T`Kampfkraft`, section: 'kampfkraft', lead: T`Deine gesamte Kampfkraft (KK) zeigt, wie weit du bist. Sie zählt für Ranglisten und für die Aufnahme in Allianzen.`,
    body: `<p>${T`In einem Kampf zählt dagegen nur der Trupp, den du losschickst: seine Helden, seine Soldaten und die Boni darauf. Gebäude helfen dort nicht mit, nur die ${kit.buildingLink('barricade')} beim Verteidigen deines Dorfs.`}</p>
<h2>${T`Woraus die KK besteht`}</h2>
${kit.table(T`Teile der Kampfkraft`, [T`Teil`, T`Voll ausgebaut`, T`Was zählt`], [
      [T`<a href="${kit.root}/gebaeude">Gebäude</a>`, million(full.buildings), T`Jede Stufe, hohe Stufen viel mehr als niedrige`],
      [T`<a href="${kit.root}/helden">Helden</a>`, million(full.heroes), T`Stufe, Sterne und Fähigkeiten, starke Helden besonders`],
      [T`<a href="${kit.root}/ausruestung">Ausrüstung</a>`, million(full.gear), T`Nur Teile, die ein Held trägt`],
      [T`<a href="${kit.root}/forschung">Forschung</a>`, million(full.research), T`Jede fertige Forschung`],
      [T`<a href="${kit.root}/begleiter">Begleiter</a>`, million(full.companions), T`Stufe, Sterne und Ausrüstung aller Begleiter, auch der nicht gewählten`],
      [T`<a href="${kit.root}/truppen">Soldaten</a>`, T`ohne Grenze`, T`Anzahl und Rang, dazu der Kampfkraft-Bonus aus VIP und Allianz`],
    ], 2)}
<p>${T`Helden und Ausrüstung gelten für alle ${heroIds.length} Helden, auch für Kaya aus dem Shop.`}</p>
<h2>${T`Gebäude`}</h2>
${kit.table(T`Kampfkraft der Gebäude`, [T`Stufe`, T`Signalfeuer`, T`Barrikade`, T`Jedes andere Gebäude`], [1, 5, 10, 15, 20, 25].map((l) => [String(l), ...['bonfire', 'barricade', 'lumber'].map((id) => num(buildingPower(id, l)))]))}
<p>${T`Der ${kit.buildingLink('stable', T`Stall`)} hat nur ${maxLevelOf('stable')} Stufen und zählt deshalb nach dem Signalfeuer, das er dafür braucht. Voll ausgebaut sind das ${num(buildingPower('stable', maxLevelOf('stable')))}.`}</p>
<h2>${T`Helden`}</h2>
${kit.table(T`Kampfkraft der Helden in der KK`, [T`Held`, T`Neu`, T`Stufe ${MAX_HERO_LEVEL}`, T`Dazu ${MAX_HERO_STARS} Sterne`, T`Dazu alle Fähigkeiten auf ${MAX_SKILL_LEVEL}`], ['rare', 'epic', 'legendary'].map((r) => {
      const id = rarityHero(r);
      return [getRarityDisplayLabel(r), ...[hero(1, 1), hero(MAX_HERO_LEVEL, 1), hero(MAX_HERO_LEVEL, MAX_HERO_STARS), hero(MAX_HERO_LEVEL, MAX_HERO_STARS, MAX_SKILL_LEVEL)].map((h) => num(heroShare(own(id, h))))];
    }))}
<p>${T`Vier mythische Teile auf +${GEAR_MAX_PLUS} und Level ${GEAR_MAX_MASTERY} bringen je Held noch einmal ${num(fullGear)}.`}</p>
<h2>${T`Forschung`}</h2>
${kit.table(T`Kampfkraft der Forschung`, [T`Stufe`, T`Kampfkraft`], [...range(5).map((n) => [String(n), num(techPower(`${line}_${n}`))]), [T`Große Forschung`, num(techPower(RESEARCH_GREAT[0].key))]])}
<p>${T`Die ${BASE_RESEARCH_IDS.length} Grundforschungen vom Anfang zählen weniger: ${num(techPower(BASE_RESEARCH_IDS[0]))} bis ${num(Math.max(...BASE_RESEARCH_IDS.map(techPower)))}.`}</p>
<h2>${T`Begleiter`}</h2>
${kit.table(T`Kampfkraft der Begleiter`, [T`Begleiter`, T`Neu`, T`Stufe ${COMPANION_MAX_LEVEL}`, T`Dazu ${COMPANION_MAX_STARS} Sterne`, T`Dazu volle Ausrüstung`], COMPANION_IDS.map((id) => [
      tr(COMPANION_NAMES[id]), ...[pet(1, 0), pet(COMPANION_MAX_LEVEL, 0), pet(COMPANION_MAX_LEVEL, COMPANION_MAX_STARS), pet(COMPANION_MAX_LEVEL, COMPANION_MAX_STARS, true)].map((p) => num(companionPower(id, p))),
    ]))}
<p>${T`In einem Kampf hilft trotzdem nur der gewählte Begleiter.`}</p>`,
  });
}
