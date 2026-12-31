/** Wiki: Helden und ihre Ausrüstung. Alle Zahlen kommen aus den Spielregeln. */
import { heroPower, huntSquadPower, SKILL_POWER_PER_EXTRA_LEVEL, volcanoSquadParts } from '../src/shared/combatPower.ts';
import { EXPLORATION_IDLE_CAP_HOURS, EXPLORATION_MAX_STAGE, getExplorationEnemyPower } from '../src/shared/explorationConfig.ts';
import {
  AMETHYST_LARGE_XP, AMETHYST_SMALL_XP, GEAR_CHEST_UNLOCK_BONFIRE_LEVEL, GEAR_MAX_LEVEL, GEAR_MILESTONES, GEAR_RARITY_TABLE, GEAR_ROLES, GEAR_SLOT_KEYS,
  gearEnhanceXpRequired, gearMasteryDodoRequired, gearMasteryGoldRequired, gearPower,
} from '../src/shared/gearRules.ts';
import { rollSummon, type BannerType } from '../src/shared/heroCaveRules.ts';
import {
  createInitialHeroState, generalShardItem, HERO_ROLE, HERO_ROSTER, HERO_STAR_PART_COSTS, heroLevelCost, isPaidOnlyHero, MAX_HERO_LEVEL, MAX_HERO_STARS, MAX_SKILL_LEVEL,
  skillUpgradeCost, SUMMON_DUPLICATE_SHARDS, UNLOCK_SHARDS, type HeroRarity, type HeroStateDTO,
} from '../src/shared/heroRules.ts';
import { HERO_SKILLS, skillIds, type SkillBranch } from '../src/shared/heroSkills.ts';
import { getGearItemDisplayName, getGearSlotDisplayTitle, getHeroBonusText, getHeroDisplayName, getHeroLoreText, getRarityDisplayLabel, getRoleDisplayLabel } from '../src/shared/i18n.ts';
import { heroSkillText } from '../src/shared/i18nHeroSkills.ts';
import { heroMarchCapacity } from '../src/shared/marchSize.ts';
import { inLanguage, lang, num, span, T } from './i18n.ts';
import { esc, range, slug, type Kit } from './kit.ts';

/** Dauerbonus fürs Dorf je Held: Art und Grundwert in Prozent, wie in HEROES_LIST (gameRuntime.js). tests/wikiPeople.test.ts vergleicht beides. */
export const HERO_BONUS: Readonly<Record<string, { type: string; pct: number }>> = {
  rexar: { type: 'wood_stone', pct: 12 },
  aurelia: { type: 'fire_research', pct: 14 },
  kaya: { type: 'meat_fur', pct: 16 },
  valkor: { type: 'stone', pct: 14 },
  zara: { type: 'meat_fur', pct: 14 },
  brak: { type: 'wood', pct: 14 },
  krag: { type: 'stone', pct: 9 },
  mira: { type: 'march', pct: 10 },
  torv: { type: 'wood', pct: 9 },
  sera: { type: 'fur', pct: 12 },
};
/** Gleiche Rechnung wie heroResearchBonus und heroMarchPct in den Regeln. */
const bonusPct = (id: string, level: number, stars: number): number => Math.round(HERO_BONUS[id].pct * (1 + (stars - 1) * 0.25 + (level - 1) * 0.03));

const RARITIES: HeroRarity[] = ['legendary', 'epic', 'rare'];
const LEVELS = [1, 10, 20, 30, 40, 50];
const hero = (level: number, stars: number): HeroStateDTO => ({ ...createInitialHeroState(), unlocked: true, level, stars });
const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);
/** Chancen aus der echten Ziehung: Der erste Wurf entscheidet über den Helden, also alle Werte in Tausendsteln durchgehen. */
const drawChances = (banner: BannerType): string[] => (['rare', 'epic', 'legendary'] as const).map((rarity) => {
  const hits = range(1000).filter((n) => {
    const rolls = [(n - 1) / 1000];
    const r = rollSummon(banner, 1, () => rolls.shift() ?? 0);
    return r.kind === 'hero' && r.rarity === rarity;
  }).length;
  return hits ? `${num(hits / 10)} %` : T`nicht möglich`;
});
/** Zuschlag auf den ganzen Trupp für eine Fähigkeitsstufe über 1. */
const skilled = { rexar: { ...hero(1, 1), skills: { pvp: [2, 1, 1], pve: [2, 1, 1] } } };
const perSkillLevel = {
  pvp: volcanoSquadParts(['rexar'], {}, skilled, undefined).pvpPct,
  pve: huntSquadPower(['rexar'], {}, null, skilled, undefined, 0).pveBonusPct,
};
const starLabel = (n: number): string => (n === 1 ? T`1 Stern` : T`${n} Sterne`);

/** Rufname ohne Beinamen: Je nach Sprache steht er vorn oder hinten. */
const shortName = (title: string): string => { const words = title.split(/[ ·]/); return ['tr', 'ko', 'zh'].includes(lang()) ? words.at(-1)! : words[0]; };

export function addHeroes(kit: Kit): { url: string; title: string }[] {
  const { root } = kit;
  const url = `${root}/helden`;
  const heroes = RARITIES.flatMap((rarity) => Object.keys(HERO_ROSTER).filter((id) => HERO_ROSTER[id] === rarity).map((id) => {
    const title = getHeroDisplayName({ id });
    return { id, rarity, title, url: `${url}/${inLanguage('de', () => slug(getHeroDisplayName({ id })))}`, role: getRoleDisplayLabel(HERO_ROLE[id]) };
  }));

  for (const h of heroes) {
    const bonus = (level: number, stars: number): string => getHeroBonusText({ id: h.id, bonusType: HERO_BONUS[h.id].type }, bonusPct(h.id, level, stars));
    const skills = (branch: SkillBranch): string => `<dl class="skills">${skillIds(h.id, branch).map((id, i) => {
      const t = heroSkillText(id, 1, lang())!;
      const e = HERO_SKILLS[h.id][branch][i];
      return `<div class="skill"><dt>${esc(t.name)}</dt><dd>${esc(t.desc)} <small>${T`Je weitere Stufe +${num(e.perLevel)} %, auf Stufe ${MAX_SKILL_LEVEL} sind es ${num(e.base + e.perLevel * MAX_SKILL_LEVEL)} %.`}</small></dd></div>`;
    }).join('')}</dl>`;
    const names = (['pvp', 'pve'] as const).flatMap((b) => skillIds(h.id, b).map((id) => heroSkillText(id, 1, lang())!.name));
    const rarity = getRarityDisplayLabel(h.rarity);
    kit.entry(h.title, T`Held`, h.url, `${rarity}, ${h.role}`, T`${names.join(' ')} heldin faehigkeiten`);
    kit.add(h.url, {
      title: h.title, lead: getHeroLoreText({ id: h.id }), section: 'helden', crumbs: [[T`Helden`, url]],
      body: `<div class="hero"><img src="${kit.files}/helden/${h.id}.webp" alt="${esc(T`Porträt: ${h.title}`)}" width="360" height="482">
${kit.facts([
        [T`Seltenheit`, rarity], [T`Kampfart`, h.role],
        [T`Bonus fürs Dorf`, esc(bonus(1, 1))], [T`Mit Stufe ${MAX_HERO_LEVEL} und ${MAX_HERO_STARS} Sternen`, esc(bonus(MAX_HERO_LEVEL, MAX_HERO_STARS))],
      ])}</div>
<p>${T`Den Bonus fürs Dorf hast du dauerhaft, sobald der Held freigeschaltet ist.`} ${isPaidOnlyHero(h.id)
        ? T`${esc(shortName(h.title))} gibt es nur im Shop: Freischalten und Sterne gehen nur mit ihren eigenen Splittern, allgemeine Heldensplitter zählen bei ihr nicht.`
        : T`Diesen Helden bekommst du durch Beschwörungen in der ${kit.buildingLink('hero_cave')}. Für Sterne zählt auch: ${kit.itemLink(generalShardItem(h.rarity))}.`}</p>
<h2>${T`Fähigkeiten gegen Spieler`}</h2>
${skills('pvp')}
<h2>${T`Fähigkeiten gegen Dinos und beim Sammeln`}</h2>
${skills('pve')}
<h2>${T`Kampfkraft im Trupp`}</h2>
<p>${T`Ohne Ausrüstung und mit allen Fähigkeiten auf Stufe 1. Jede weitere Fähigkeitsstufe bringt ${SKILL_POWER_PER_EXTRA_LEVEL} dazu.`}</p>
${kit.table(T`${h.title}: Kampfkraft`, [T`Stufe`, ...range(MAX_HERO_STARS).map(starLabel)], LEVELS.map((l) => [String(l), ...range(MAX_HERO_STARS).map((s) => num(heroPower(h.id, hero(l, s), undefined)))]))}
<h2>${T`So viele Soldaten führt der Held`}</h2>
${kit.table(T`${h.title}: geführte Soldaten`, [T`Stufe`, ...range(MAX_HERO_STARS).map(starLabel)], LEVELS.map((l) => [String(l), ...range(MAX_HERO_STARS).map((s) => num(heroMarchCapacity(h.id, hero(l, s))))]))}
<p>${T`Was Stufen, Sterne und Fähigkeiten kosten, steht unter <a href="${url}#verbessern">Helden verbessern</a>.`}</p>`,
    });
  }

  const xpTo = (level: number): number => sum(range(level - 1).map(heroLevelCost));
  const stars = range(MAX_HERO_STARS).slice(1);
  const starCost = (to: number): number => sum(HERO_STAR_PART_COSTS[to - 1]);
  kit.entry(T`Erkundung`, T`Erklärung`, `${url}#erkundung`, T`Stufen, auf denen nur Helden kämpfen`, T`wildnis stufen gegner idle beute`);
  kit.entry(T`Helden verbessern`, T`Erklärung`, `${url}#verbessern`, T`Stufen, Sterne, Fähigkeiten`, T`splitter helden xp malerei kosten`);
  kit.add(url, {
    title: T`Helden`, section: 'helden',
    lead: T`Helden führen deine Trupps an und geben deinem Dorf einen dauerhaften Bonus.`,
    body: `${RARITIES.map((r) => `<h2>${getRarityDisplayLabel(r)}</h2>
${kit.list(heroes.filter((h) => h.rarity === r).map((h) => ({
      url: h.url, title: h.title, icon: `<img src="${kit.files}/helden/${h.id}.webp" alt="" width="48" height="64" loading="lazy">`,
      info: `${h.role}. ${getHeroBonusText({ id: h.id, bonusType: HERO_BONUS[h.id].type }, HERO_BONUS[h.id].pct)}${isPaidOnlyHero(h.id) ? `. ${T`Nur im Shop`}` : ''}`,
    })))}`).join('\n')}
<h2>${T`So bekommst du Helden`}</h2>
<p>${T`In der ${kit.buildingLink('hero_cave')} rufst du Helden mit Knochen. Jeder gezogene Held bringt ${SUMMON_DUPLICATE_SHARDS} seiner Splitter, und ${UNLOCK_SHARDS} Splitter schalten ihn frei. Ziehst du ihn noch einmal, sparst du Splitter für seine Sterne.`}</p>
${kit.table(T`Chancen je Beschwörung`, [T`Knochen`, T`Selten`, T`Episch`, T`Legendär`], [
      [kit.itemLink('bones'), ...drawChances('normal')], [kit.itemLink('goldenBones'), ...drawChances('golden')],
    ])}
<p>${T`Sonst findest du Items, zum Beispiel ${kit.itemLink('gearChest', T`Ausrüstungskisten`)}, oder Rohstoffe. Auf die Jagd nimmst du bis zu drei Helden mit, aus jeder Kampfart einen.`}</p>
<h2 id="verbessern">${T`Helden verbessern`}</h2>
<h3>${T`Stufen`}</h3>
<p>${T`Stufen kosten ${kit.itemLink('heroXp')}. Bei Stufe ${MAX_HERO_LEVEL} ist Schluss. Kosten für alle Helden gleich:`}</p>
${kit.table(T`Helden-XP je Stufe`, [T`Stufe`, T`Für diese Stufe`, T`Insgesamt ab Stufe 1`], range(10).map((i) => i * 5).map((l) => [String(l), num(heroLevelCost(l - 1)), num(xpTo(l))]))}
<h3>${T`Sterne`}</h3>
<p>${T`Ein neuer Held hat einen Stern. Jeder weitere besteht aus fünf Teilen, und schon jedes Teil macht den Helden stärker. Sterne erlauben auch höhere Fähigkeiten.`}</p>
${kit.table(T`Splitter je Stern`, [T`Stern`, T`Teil 1 bis 4, je`, T`Teil 5`, T`Zusammen`, T`Fähigkeiten bis Stufe`], stars.map((s) => [String(s), num(HERO_STAR_PART_COSTS[s - 1][0]), num(HERO_STAR_PART_COSTS[s - 1][4]), num(starCost(s)), String(Math.min(MAX_SKILL_LEVEL, s + 1))]))}
<p>${T`Bis zum fünften Stern sind das ${num(sum(stars.map(starCost)))} Splitter. Eigene und allgemeine Splitter kannst du mischen.`}</p>
<h3>${T`Fähigkeiten`}</h3>
<p>${T`Jeder Held hat drei Fähigkeiten gegen Spieler und drei gegen Dinos und fürs Sammeln. Du verbesserst sie mit ${kit.itemLink('pvpPaint')} und ${kit.itemLink('pvePaint')}. Neben der eigenen Wirkung macht jede Stufe über 1 den ganzen Trupp stärker: gegen Spieler um ${num(perSkillLevel.pvp)} %, gegen Dinos um ${num(perSkillLevel.pve)} %.`}</p>
${kit.table(T`Malerei je Fähigkeitsstufe`, [T`Auf Stufe`, T`Malereien`], [...range(MAX_SKILL_LEVEL - 1).map((l) => [String(l + 1), String(skillUpgradeCost(l))]), [T`Summe`, String(sum(range(MAX_SKILL_LEVEL - 1).map(skillUpgradeCost)))]])}
<p>${T`Dazu kommt die <a href="${root}/ausruestung">Ausrüstung</a>: Jeder Held trägt bis zu vier Teile.`}</p>
<h2 id="erkundung">${T`Erkundung`}</h2>
<p>${T`In der Erkundung (im Spiel unter Wildnis) kämpfen nur Helden, aus jeder Kampfart dein stärkster. Soldaten zählen dort nicht. Stufen, Sterne, Fähigkeiten, Ausrüstung, Forschung und Begleiter machen den Trupp stärker.`}</p>
<p>${T`Es gibt ${EXPLORATION_MAX_STAGE} Stufen. Jeder erste Sieg bringt eine Belohnung, und mit jeder Stufe sammelt sich von selbst mehr Beute an, höchstens ${EXPLORATION_IDLE_CAP_HOURS} Stunden lang. Die letzten Stufen sind mit den heutigen Helden noch nicht zu schaffen.`}</p>
${kit.table(T`Gegner der Erkundung`, [T`Stufe`, T`Kampfkraft`], [1, 10, 25, 50, 75, 100, 125, 150, 175, 200].map((n) => [String(n), num(getExplorationEnemyPower(n))]))}`,
  });
  return heroes.map((h) => ({ url: h.url, title: shortName(h.title) }));
}

export function addGear(kit: Kit): { url: string; title: string }[] {
  const url = `${kit.root}/ausruestung`;
  const levels = [1, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
  const xpTo = (level: number): number => sum(range(level - 1).map(gearEnhanceXpRequired));
  const rarities = GEAR_RARITY_TABLE.map((r) => getRarityDisplayLabel(r.key));
  // Meisterschaft: Bereiche, in denen gleich viele Teile nötig sind
  const steps = range(GEAR_MAX_LEVEL - 1).filter((l) => l === 1 || gearMasteryGoldRequired(l) !== gearMasteryGoldRequired(l - 1));
  const sections: [string, string, string][] = [
    ['seltenheit', T`Seltenheiten`, `<p>${T`Jede ${kit.itemLink('gearChest')} enthält ein zufälliges Teil. Öffnen kannst du Kisten ab Signalfeuer ${GEAR_CHEST_UNLOCK_BONFIRE_LEVEL}.`}</p>
${kit.table(T`Seltenheiten`, [T`Seltenheit`, T`Chance je Kiste`, T`Kampfkraft neu`, T`Kampfkraft auf Stufe ${GEAR_MAX_LEVEL}`, T`Helden-XP beim Zerlegen`], GEAR_RARITY_TABLE.map((r, i) => [rarities[i], `${r.weight} %`, num(r.bonus), num(gearPower(r.key, GEAR_MAX_LEVEL).power), num(r.xpValue)]))}`],
    ['teile', T`Alle Teile`, `<p>${T`Ein Teil passt nur zu Helden mit derselben Kampfart. Jeder Held trägt eine Waffe, eine Rüstung, einen Helm und ein Amulett.`}</p>
${kit.table(T`Teile je Kampfart`, [T`Kampfart`, ...GEAR_SLOT_KEYS.map(getGearSlotDisplayTitle)], GEAR_ROLES.map((role) => [getRoleDisplayLabel(role), ...GEAR_SLOT_KEYS.map((slot) => esc(getGearItemDisplayName({ role, slot })))]))}`],
    ['verstaerken', T`Verstärken`, `<p>${T`Teile steigen bis Stufe ${GEAR_MAX_LEVEL}. Dafür verbrauchst du ${kit.itemLink('amethystSmall')} (${AMETHYST_SMALL_XP} Punkte), ${kit.itemLink('amethystLarge')} (${AMETHYST_LARGE_XP} Punkte) oder andere Teile. Ein geopfertes Teil zählt so viel wie seine Helden-XP beim Zerlegen, dazu alles, was du schon hineingesteckt hast.`}</p>
<p>${T`Ab bestimmten Stufen gibt es einen Sprung: ${GEAR_MILESTONES.map((m) => T`Stufe ${m.level} bringt ${num(m.pct)} %`).join(', ')}. Die Werte zählen zusammen.`}</p>
${kit.table(T`Kampfkraft und Punkte je Stufe`, [T`Stufe`, ...rarities, T`Punkte ab Stufe 1`], levels.map((l) => [String(l), ...GEAR_RARITY_TABLE.map((r) => num(gearPower(r.key, l).power)), num(xpTo(l))]))}`],
    ['meisterschaft', T`Meisterschaft`, `<p>${T`Der zweite Weg nach oben: Für genau eine Stufe opferst du mythische Teile und zahlst mit ${kit.itemLink('dodoEssence')}. Das lohnt sich vor allem auf hohen Stufen, wo eine Stufe viele Amethyste kostet.`}</p>
${kit.table(T`Kosten der Meisterschaft`, [T`Stufe des Teils`, T`Mythische Teile`, T`Runensteine`], steps.map((from, i) => {
      const to = (steps[i + 1] ?? GEAR_MAX_LEVEL) - 1;
      return [span(from, to), String(gearMasteryGoldRequired(from)), span(num(gearMasteryDodoRequired(from)), num(gearMasteryDodoRequired(to)))];
    }))}`],
    ['neu-schmieden', T`Neu schmieden`, `<p>${T`Damit setzt du ein Teil auf Stufe 1 zurück und bekommst die Hälfte der Amethyste und Runensteine wieder. Geopferte mythische Teile kommen nicht zurück.`}</p>`],
  ];
  kit.entry(T`Ausrüstung`, T`Erklärung`, url, T`Teile, Verstärken, Meisterschaft`, T`${GEAR_ROLES.flatMap((role) => GEAR_SLOT_KEYS.map((slot) => getGearItemDisplayName({ role, slot }))).join(' ')} waffe ruestung helm amulett neu schmieden`);
  kit.add(url, {
    title: T`Ausrüstung`, section: 'ausruestung', lead: T`Waffen, Rüstungen, Helme und Amulette machen deine Helden stärker.`,
    body: sections.map(([id, title, html]) => `<h2 id="${id}">${title}</h2>
${html}`).join('\n'),
  });
  return sections.map(([id, title]) => ({ url: `${url}#${id}`, title }));
}
