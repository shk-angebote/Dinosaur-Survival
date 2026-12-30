/** Wiki: VIP und Kampfkraft. Alle Zahlen kommen aus vipRules.ts und powerRules.ts. */
import { gearPower, GEAR_MAX_LEVEL, GEAR_SLOT_KEYS } from '../src/shared/gearRules.ts';
import { heroPower } from '../src/shared/combatPower.ts';
import { BUILDING_RULES, maxLevelOf } from '../src/shared/buildingRules.ts';
import { createInitialHeroState, HERO_ROSTER, MAX_HERO_LEVEL, MAX_HERO_STARS, MAX_SKILL_LEVEL, type HeroStateDTO } from '../src/shared/heroRules.ts';
import { getRarityDisplayLabel } from '../src/shared/i18n.ts';
import { getVipLevelDisplayTitle } from '../src/shared/i18nBuildingsAndUnits.ts';
import { buildingPower, buildingsPower, gearShare, heroShare, researchPower, techPower } from '../src/shared/powerRules.ts';
import { RESEARCH_RULES } from '../src/shared/researchRules.ts';
import { BASE_RESEARCH_IDS, RESEARCH_GREAT, RESEARCH_LINES } from '../src/shared/researchTree.ts';
import { VIP_LEVEL_RULES, VIP_SAPPHIRE_PACKAGES, VIP_TOKEN_POINTS, vipDailyPoints, vipFillCost } from '../src/shared/vipRules.ts';
import { fmtTime, num } from './buildings.ts';
import { esc, range, type Kit } from './kit.ts';

export function addVip(kit: Kit): void {
  const url = `${kit.root}/vip`;
  const pct = (n: number): string => (n ? `+${n} %` : '–');
  const extra = VIP_LEVEL_RULES.find((r) => r.extraMarchSlot > 0)!;
  kit.entry('VIP', 'Erklärung', url, `${VIP_LEVEL_RULES.length} Stufen und ihre Boni`, 'vip punkte stufen saphire token');
  kit.add(url, {
    title: 'VIP', section: 'vip', lead: 'VIP-Stufen geben dir dauerhafte Boni. Punkte gibt es jeden Tag kostenlos.',
    body: `${kit.table('Boni je VIP-Stufe', ['Stufe', 'Titel', 'Punkte', 'Rohstoffe', 'Bauen', 'Forschen', 'Marsch', 'Kampfkraft', 'Gratis ab', 'Trupps'], VIP_LEVEL_RULES.map((r) => [
      String(r.level), esc(getVipLevelDisplayTitle(r.level)), num(r.reqPoints), pct(r.resProdPct), pct(r.buildSpeedPct), pct(r.researchSpeedPct), pct(r.marchSpeedPct), pct(r.troopPowerPct), fmtTime(r.freeFinishSec), r.extraMarchSlot ? `+${r.extraMarchSlot}` : '–',
    ]), 1)}
${kit.notes([
      '„Bauen“, „Forschen“ und „Marsch“ zeigen, um wie viel das Tempo steigt.',
      '„Gratis ab“: Ist höchstens so viel Zeit übrig, stellst du Bauten, Forschungen und Heilungen kostenlos fertig.',
      `Ab VIP ${extra.level} kannst du einen Trupp mehr gleichzeitig losschicken.`,
      'Der Rohstoff-Bonus gilt für deine Gebäude und für das Sammeln auf der Weltkarte.',
    ])}
<h2>So bekommst du Punkte</h2>
${kit.table('Quellen für VIP-Punkte', ['Quelle', 'Punkte', 'Preis'], [
      ['Täglich abholen', `${num(vipDailyPoints(1))} auf VIP 1 bis ${num(vipDailyPoints(VIP_LEVEL_RULES.length))} auf VIP ${VIP_LEVEL_RULES.length}`, 'kostenlos'],
      ...Object.entries(VIP_TOKEN_POINTS).map(([id, points]) => [kit.itemLink(id), num(points), 'Item']),
      ...Object.entries(VIP_SAPPHIRE_PACKAGES).map(([points, price]) => ['Mit Saphiren kaufen', num(Number(points)), `${num(price)} Saphire`]),
    ])}
<p>Du kannst auch genau bis zur nächsten Stufe auffüllen. Das kostet ${num(vipFillCost(1000))} Saphire je 1.000 Punkte. Der neue Tag beginnt um 0 Uhr Weltzeit, das ist 1 Uhr deutscher Winterzeit.</p>`,
  });
}

export function addPower(kit: Kit): void {
  const url = `${kit.root}/kampfkraft`;
  const hero = (level: number, stars: number, skill = 1): HeroStateDTO => ({ ...createInitialHeroState(), unlocked: true, level, stars, skills: { pvp: [skill, skill, skill], pve: [skill, skill, skill] } });
  const heroIds = Object.keys(HERO_ROSTER);
  const own = (id: string, h: HeroStateDTO): number => heroPower(id, h, undefined);
  const fullGear = gearShare(GEAR_SLOT_KEYS.length * gearPower('gold', GEAR_MAX_LEVEL).power);
  const full = {
    buildings: buildingsPower(Object.fromEntries(Object.keys(BUILDING_RULES).map((id) => [id, { level: maxLevelOf(id) }]))),
    heroes: heroIds.reduce((s, id) => s + heroShare(own(id, hero(MAX_HERO_LEVEL, MAX_HERO_STARS, MAX_SKILL_LEVEL))), 0),
    gear: heroIds.length * fullGear,
    research: researchPower(Object.keys(RESEARCH_RULES)),
  };
  const line = RESEARCH_LINES[0].key;
  const rarityHero = (r: string): string => heroIds.find((id) => HERO_ROSTER[id] === r)!;
  const million = (n: number): string => `${num(n / 1e6)} Mio.`;
  kit.entry('Kampfkraft', 'Erklärung', url, 'Woraus deine KK besteht', 'kk gesamt power staerke');
  kit.add(url, {
    title: 'Kampfkraft', section: 'kampfkraft', lead: 'Deine gesamte Kampfkraft (KK) zeigt, wie weit du bist. Sie zählt für Ranglisten und für die Aufnahme in Allianzen.',
    body: `<p>In einem Kampf zählt dagegen nur der Trupp, den du losschickst: seine Helden, seine Soldaten und die Boni darauf. Gebäude helfen dort nicht mit, nur die ${kit.buildingLink('barricade')} beim Verteidigen deines Dorfs.</p>
<h2>Woraus die KK besteht</h2>
${kit.table('Teile der Kampfkraft', ['Teil', 'Voll ausgebaut', 'Was zählt'], [
      [`<a href="${kit.root}/gebaeude">Gebäude</a>`, million(full.buildings), 'Jede Stufe, hohe Stufen viel mehr als niedrige'],
      [`<a href="${kit.root}/helden">Helden</a>`, million(full.heroes), 'Stufe, Sterne und Fähigkeiten, starke Helden besonders'],
      [`<a href="${kit.root}/ausruestung">Ausrüstung</a>`, million(full.gear), 'Nur Teile, die ein Held trägt'],
      [`<a href="${kit.root}/forschung">Forschung</a>`, million(full.research), 'Jede fertige Forschung'],
      [`<a href="${kit.root}/truppen">Soldaten</a>`, 'ohne Grenze', 'Anzahl und Rang, dazu der Kampfkraft-Bonus aus VIP und Allianz'],
    ], 2)}
<p>Helden und Ausrüstung gelten für alle ${heroIds.length} Helden, auch für Kaya aus dem Shop.</p>
<h2>Gebäude</h2>
${kit.table('Kampfkraft der Gebäude', ['Stufe', 'Signalfeuer', 'Barrikade', 'Jedes andere Gebäude'], [1, 5, 10, 15, 20, 25].map((l) => [String(l), ...['bonfire', 'barricade', 'lumber'].map((id) => num(buildingPower(id, l)))]))}
<p>Der ${kit.buildingLink('stable', 'Stall')} hat nur ${maxLevelOf('stable')} Stufen und zählt deshalb nach dem Signalfeuer, das er dafür braucht. Voll ausgebaut sind das ${num(buildingPower('stable', maxLevelOf('stable')))}.</p>
<h2>Helden</h2>
${kit.table('Kampfkraft der Helden in der KK', ['Held', 'Neu', `Stufe ${MAX_HERO_LEVEL}`, `Dazu ${MAX_HERO_STARS} Sterne`, `Dazu alle Fähigkeiten auf ${MAX_SKILL_LEVEL}`], ['rare', 'epic', 'legendary'].map((r) => {
      const id = rarityHero(r);
      return [getRarityDisplayLabel(r), ...[hero(1, 1), hero(MAX_HERO_LEVEL, 1), hero(MAX_HERO_LEVEL, MAX_HERO_STARS), hero(MAX_HERO_LEVEL, MAX_HERO_STARS, MAX_SKILL_LEVEL)].map((h) => num(heroShare(own(id, h))))];
    }))}
<p>Vier mythische Teile auf Stufe ${GEAR_MAX_LEVEL} bringen je Held noch einmal ${num(fullGear)}.</p>
<h2>Forschung</h2>
${kit.table('Kampfkraft der Forschung', ['Stufe', 'Kampfkraft'], [...range(5).map((n) => [String(n), num(techPower(`${line}_${n}`))]), ['Große Forschung', num(techPower(RESEARCH_GREAT[0].key))]])}
<p>Die ${BASE_RESEARCH_IDS.length} Grundforschungen vom Anfang zählen weniger: ${num(techPower(BASE_RESEARCH_IDS[0]))} bis ${num(Math.max(...BASE_RESEARCH_IDS.map(techPower)))}.</p>`,
  });
}
