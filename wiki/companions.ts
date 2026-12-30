/** Wiki: Stall und Begleiter. Alle Zahlen kommen aus companionRules.ts. */
import { COMPANION_NAMES, SKILL_NAMES, SLOT_NAMES, STAT_NAMES, TIER_NAMES, TRAIT_NAMES } from '../src/game/companionStore.ts';
import {
  COMPANION_CAP, COMPANION_IDS, COMPANION_ITEMS as I, COMPANION_MAX_LEVEL, COMPANION_MAX_STARS, COMPANION_SKINS, COMPANION_SLOTS, COMPANION_STATS, COMPANIONS,
  companionAttackPct, companionBonus, companionLevelCap, companionLevelCost, companionLossFactor, companionStarCap, dailyRation, DUPLICATE_FRAGMENTS, FRAGMENT_EXCHANGE,
  GEAR_BONUS_LEVELS, GEAR_IMPROVE_STABLE, GEAR_LEVEL_CAP, GEAR_REROLL_COST, GEAR_TIER_COST, gearBonus, gearLevelCost, gearStats, gearTierCap, PASSIVE_IMPROVE, PASSIVE_UNLOCK,
  PLACEHOLDER_COMPANIONS, RECRUIT_ODDS, RECRUIT_PITY, sanitizeCompanions, SKILL_ACTIVE_MS, SKILL_COOLDOWN_MS, STABLE_BONFIRE, STABLE_MAX_LEVEL, STAR_PART_FRAGMENTS, traitBonus, UNLOCK_FRAGMENTS,
  type CompanionBonus, type CompanionId, type CompanionStat, type GearTier,
} from '../src/shared/companionRules.ts';
import { both, num, T, tr } from './i18n.ts';
import { range, slug, type Kit } from './kit.ts';

/** Wie im Stall-Fenster (StableModal.tsx). */
const rarityName = (r: number): string => ['', T`Gewöhnlich`, T`Selten`, T`Episch`, T`Legendär`][r];
const TIERS = [1, 2, 3, 4, 5] as const;
const HOUR = 3_600_000;
const pct = (n: number): string => `${num(n)} %`;
const words = (b: CompanionBonus): string => COMPANION_STATS.filter((s) => b[s]).map((s) => `${tr(STAT_NAMES[s])} +${pct(b[s]!)}`).join(', ');
const pet = (id: CompanionId, level: number, stars: number) => sanitizeCompanions({ pets: { [id]: { unlocked: true, level, stars } } }).pets[id];
const minStable = (cap: (stable: number) => number, need: number): number => range(STABLE_MAX_LEVEL).find((s) => cap(s) >= need)!;

const statText = (): Record<CompanionStat, string> => ({
  attack: T`Dein Trupp hat mehr Kampfkraft.`,
  lethality: T`Der Gegner verliert mehr Soldaten. Gegen Dinos, am Vulkan, an Dinonestern und in Dino-Höhlen zählen stattdessen ${num(companionAttackPct({ lethality: 100 }, 'dinos'))} % davon als Angriff.`,
  defense: T`Du verlierst weniger Soldaten.`,
  health: T`Du verlierst weniger Soldaten. Mit Verteidigung zusammen höchstens ${num((1 - companionLossFactor({ defense: 100 })) * 100)} % weniger.`,
  capacity: T`In deine Trupps passen mehr Soldaten.`,
  march: T`Deine Trupps laufen schneller.`,
  gather: T`Sammelstellen bringen mehr ein.`,
  loot: T`Die Dinojagd bringt mehr ein.`,
});

export function addCompanions(kit: Kit): { url: string; title: string }[] {
  const root = `${kit.root}/begleiter`;
  const pets = COMPANION_IDS.map((id) => ({ id, ...COMPANIONS[id], title: tr(COMPANION_NAMES[id]), url: `${root}/${slug(COMPANION_NAMES[id])}`, max: companionBonus(id, pet(id, COMPANION_MAX_LEVEL, COMPANION_MAX_STARS)) }));

  for (const p of pets) {
    const stats = COMPANION_STATS.filter((s) => p.max[s]);
    const row = (label: string, level: number, stars: number): string[] => { const b = companionBonus(p.id, pet(p.id, level, stars)); return [label, ...stats.map((s) => (b[s] ? pct(b[s]!) : '–'))]; };
    kit.entry(p.title, T`Begleiter`, p.url, `${rarityName(p.rarity)}, ${words(p.max)}`, `${tr(TRAIT_NAMES[p.id])} ${tr(SKILL_NAMES[p.id])} stall`);
    kit.add(p.url, {
      title: p.title, lead: T`Voll ausgebaut und ohne Ausrüstung: ${words(p.max)}.`, section: 'begleiter', crumbs: [[T`Begleiter`, root]],
      body: `${kit.facts([
        [T`Seltenheit`, rarityName(p.rarity)], [T`Chance je Schein`, pct(RECRUIT_ODDS[p.rarity])], [T`Freischalten ohne Glück`, T`${UNLOCK_FRAGMENTS[p.rarity]} Fragmente`],
        ...(PLACEHOLDER_COMPANIONS.includes(p.id) ? [[T`Aussehen im Spiel`, T`noch vorläufig`] as [string, string]] : []),
      ])}
<h2>${T`Fähigkeiten`}</h2>
<dl class="skills">
<div><dt>${tr(TRAIT_NAMES[p.id])}</dt><dd>${T`Wirkt dauerhaft: ${words(traitBonus(p.id, 0))}.`} <small>${T`Mit ${COMPANION_MAX_STARS} Sternen ${words(traitBonus(p.id, COMPANION_MAX_STARS))}.`}</small></dd></div>
${p.passives.map(([stat, v], i) => `<div><dt>${T`Passive Fähigkeit ${i + 1}`}</dt><dd>${T`${tr(STAT_NAMES[stat])} +${pct(v)} ab Stufe ${PASSIVE_UNLOCK[i]}, ab Stufe ${PASSIVE_IMPROVE[i]} doppelt.`}</dd></div>`).join('\n')}
<div><dt>${tr(SKILL_NAMES[p.id])}</dt><dd>${T`Zum Auslösen: ${words(p.skill)} zusätzlich, ${num(SKILL_ACTIVE_MS / HOUR)} Stunde lang.`} <small>${T`${num(SKILL_COOLDOWN_MS / HOUR)} Stunden nach dem Einsetzen ist die Fähigkeit wieder bereit.`}</small></dd></div>
</dl>
<h2>${T`Werte je Stufe und Stern`}</h2>
<p>${T`Die dauerhaften Fähigkeiten sind schon eingerechnet, Ausrüstung und die Fähigkeit zum Auslösen nicht.`}</p>
${kit.table(T`${p.title}: Werte`, [T`Stufe und Sterne`, ...stats.map((s) => tr(STAT_NAMES[s]))], [
        ...[1, 5, 10, 15, 20, 25, 30].map((l) => row(T`Stufe ${l}`, l, 0)),
        ...range(COMPANION_MAX_STARS).map((s) => row(T`Stufe ${COMPANION_MAX_LEVEL}, ${s === 1 ? T`1 Stern` : T`${s} Sterne`}`, COMPANION_MAX_LEVEL, s)),
      ])}
<p>${T`Die Ausrüstung und alle Kosten sind für jeden Begleiter gleich und stehen in der <a href="${root}#anwerben">Übersicht</a>.`}</p>`,
    });
  }

  const link = (id: string, label?: string): string => kit.itemLink(id, label);
  const cost = (m: { leather: number; stone: number; essence: number }): string[] => [num(m.leather), num(m.stone), num(m.essence)];
  const gearAt = (tier: GearTier, level: number): number => gearBonus('wolf', 'collar', { tier, level }).attack!;
  const extraAt = (tier: GearTier): number => gearBonus('wolf', 'collar', { tier, level: 0, extra: 'loot' }).loot ?? 0;
  const xp = range(COMPANION_MAX_LEVEL - 1).map(companionLevelCost);
  const upTo = (level: number, key: 'food' | 'kit'): number => xp.slice(0, level - 1).reduce((s, c) => s + c[key], 0);
  const first = gearLevelCost(0);
  const last = gearLevelCost(GEAR_LEVEL_CAP[5] - 1);

  kit.entry(T`Begleiter-Ausrüstung`, T`Erklärung`, `${root}#ausruestung`, T`Halsband bis Relikt`, T`${Object.values(SLOT_NAMES).map(tr).join(' ')} leder stein essenz`);
  kit.add(root, {
    title: T`Begleiter`, section: 'begleiter', lead: T`Ein gewählter Begleiter hilft bei allen Märschen und beim Verteidigen deines Dorfs.`,
    body: `<p>${T`Begleiter leben im ${kit.buildingLink('stable', T`Stall`)}. Du kannst alle sechs besitzen, aber nur einer wirkt.`}</p>
${kit.list(pets.map((p) => ({ url: p.url, title: p.title, info: T`${rarityName(p.rarity)}. Voll ausgebaut ${words(p.max)}` })))}
<h2>${T`Was die Werte bedeuten`}</h2>
${kit.table(T`Werte der Begleiter`, [T`Wert`, T`Wirkung`, T`Höchstens`], COMPANION_STATS.map((s) => [tr(STAT_NAMES[s]), statText()[s], pct(COMPANION_CAP[s])]), 1)}
<h2 id="anwerben">${T`Anwerben`}</h2>
<p>${T`Ein ${link(I.ticket)} bringt einen zufälligen Begleiter. Spätestens beim ${RECRUIT_PITY}. Versuch ist ein legendärer dabei. Hast du den Begleiter schon, bekommst du Fragmente für ihn. Mit genug Fragmenten schaltest du jeden Begleiter auch ohne Glück frei.`}</p>
${kit.table(T`Chancen beim Anwerben`, [T`Seltenheit`, T`Begleiter`, T`Chance`, T`Fragmente, wenn schon da`, T`Fragmente zum Freischalten`], ([1, 2, 3, 4] as const).map((r) => [
      rarityName(r), pets.filter((p) => p.rarity === r).map((p) => p.title).join(', '), pct(RECRUIT_ODDS[r]), num(DUPLICATE_FRAGMENTS[r]), num(UNLOCK_FRAGMENTS[r]),
    ]))}
<p>${T`${link(I.fragment, T`Allgemeine Begleiterfragmente`)} zählen für jeden Begleiter. ${FRAGMENT_EXCHANGE.fragments} davon tauschst du im Stall gegen ${FRAGMENT_EXCHANGE.kits} ${link(I.kit)}.`}</p>
<h2>${T`Der Stall`}</h2>
${kit.table(T`Was jede Stall-Stufe erlaubt`, [T`Stall-Stufe`, T`Signalfeuer`, T`Begleiter bis Stufe`, T`Sterne bis`, T`Ausrüstung bis`, T`Tagesration: Futter`, T`Trainingsmaterial`, T`Leder und Stein, je`], range(STABLE_MAX_LEVEL).map((s) => {
      const r = dailyRation(s);
      return [String(s), String(STABLE_BONFIRE[s - 1]), String(companionLevelCap(s)), String(companionStarCap(s)), tr(TIER_NAMES[gearTierCap(s)]) || T`keine`, num(r.companionFood ?? 0), num(r.companionKit ?? 0), num(r.companionLeather ?? 0)];
    }))}
<p>${T`Zu jeder Tagesration gehört außerdem ein ${link(I.ticket)}.`}</p>
<h2>${T`Stufen und Sterne`}</h2>
<p>${T`Stufen kosten ${link(I.food)}, ab Stufe 6 auch ${link(I.kit)}.`}</p>
${kit.table(T`Futter und Trainingsmaterial`, [T`Stufe`, T`Futter für diese Stufe`, T`Material für diese Stufe`, T`Futter insgesamt`, T`Material insgesamt`], [2, 5, 10, 15, 20, 25, 30].map((l) => [String(l), num(xp[l - 2].food), num(xp[l - 2].kit), num(upTo(l, 'food')), num(upTo(l, 'kit'))]))}
<p>${T`Ein neuer Begleiter hat noch keinen Stern. Jeder Stern besteht aus fünf Teilen, und schon jedes Teil macht ihn stärker. Mit ${COMPANION_SKINS.ash.stars} Sternen gibt es das Aschefell, mit ${COMPANION_SKINS.ember.stars} das Glutfell. Felle ändern nur das Aussehen.`}</p>
${kit.table(T`Fragmente je Stern`, [T`Stern`, T`Teil 1 bis 4, je`, T`Teil 5`, T`Zusammen`], STAR_PART_FRAGMENTS.map((parts, i) => [String(i + 1), num(parts[0]), num(parts[4]), num(parts.reduce((a, b) => a + b, 0))]))}
<h2 id="ausruestung">${T`Ausrüstung`}</h2>
<p>${T`Jeder Begleiter trägt bis zu sechs Teile. Ab Stall-Stufe ${minStable(gearTierCap, 1)} stellst du sie her und wertest sie Farbe für Farbe auf. Dafür brauchst du ${link(I.leather)}, ${link(I.stone, T`geschliffenen Stein`)} und ab Violett ${link(I.essence)}.`}</p>
${kit.table(T`Plätze`, [T`Platz`, T`Stärkt`, T`Bonuswert`], COMPANION_SLOTS.map((slot) => [tr(SLOT_NAMES[slot]), ...(slot === 'relic' ? [T`die beste Stärke des Begleiters`, T`seine zweitbeste Stärke`] : gearStats('wolf', slot).map((s) => tr(STAT_NAMES[s])))]))}
${kit.table(T`Farben der Begleiter-Ausrüstung`, [T`Farbe`, T`Ab Stall-Stufe`, T`Wert neu`, T`Voll verbessert`, T`Zusatzwert`, T`Verbesserung bis`, T`Leder`, T`Stein`, T`Essenz`], TIERS.map((t) => [
      tr(TIER_NAMES[t]), String(minStable(gearTierCap, t)), pct(gearAt(t, 0)), pct(gearAt(t, GEAR_LEVEL_CAP[t])), extraAt(t) ? pct(extraAt(t)) : '–', `+${GEAR_LEVEL_CAP[t]}`, ...cost(GEAR_TIER_COST[t]),
    ]))}
<p>${T`Ab Stall-Stufe ${GEAR_IMPROVE_STABLE} kannst du Teile verbessern. Die erste Verbesserung kostet je ${first.leather} Leder und Stein, die letzte bei Rot je ${last.leather} und dazu ${last.essence} Essenz. Bei +${both(GEAR_BONUS_LEVELS.map(String)).replace(/(\d+)$/, '+$1')} kommt jeweils ein Stück Bonuswert dazu. Den zufälligen Zusatzwert würfelst du für ${GEAR_REROLL_COST.essence} Essenz neu.`}</p>`,
  });
  return pets.map((p) => ({ url: p.url, title: p.title }));
}
