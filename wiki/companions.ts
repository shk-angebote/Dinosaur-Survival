/** Wiki: Stall und Begleiter. Alle Zahlen kommen aus companionRules.ts. */
import { COMPANION_NAMES, SKILL_NAMES, SLOT_NAMES, STAT_NAMES, TIER_NAMES, TRAIT_NAMES } from '../src/game/companionStore.ts';
import {
  COMPANION_CAP, COMPANION_IDS, COMPANION_ITEMS as I, COMPANION_MAX_LEVEL, COMPANION_MAX_STARS, COMPANION_SKINS, COMPANION_SLOTS, COMPANION_STATS, COMPANIONS,
  companionAttackPct, companionBonus, companionLevelCap, companionLevelCost, companionLossFactor, companionStarCap, dailyRation, DUPLICATE_FRAGMENTS, FRAGMENT_EXCHANGE,
  GEAR_BONUS_LEVELS, GEAR_IMPROVE_STABLE, GEAR_LEVEL_CAP, GEAR_REROLL_COST, GEAR_TIER_COST, gearBonus, gearLevelCost, gearStats, gearTierCap, PASSIVE_IMPROVE, PASSIVE_UNLOCK,
  PLACEHOLDER_COMPANIONS, RECRUIT_ODDS, RECRUIT_PITY, sanitizeCompanions, SKILL_ACTIVE_MS, SKILL_COOLDOWN_MS, STABLE_BONFIRE, STABLE_MAX_LEVEL, STAR_FRAGMENTS, traitBonus, UNLOCK_FRAGMENTS,
  type CompanionBonus, type CompanionId, type CompanionStat, type GearTier,
} from '../src/shared/companionRules.ts';
import { num } from './buildings.ts';
import { range, slug, type Kit } from './kit.ts';

/** Wie im Stall-Fenster (StableModal.tsx). */
const RARITY = ['', 'Gewöhnlich', 'Selten', 'Episch', 'Legendär'];
const TIERS = [1, 2, 3, 4, 5] as const;
const HOUR = 3_600_000;
const pct = (n: number): string => `${num(n)} %`;
const words = (b: CompanionBonus): string => COMPANION_STATS.filter((s) => b[s]).map((s) => `${STAT_NAMES[s]} +${pct(b[s]!)}`).join(', ');
const pet = (id: CompanionId, level: number, stars: number) => sanitizeCompanions({ pets: { [id]: { unlocked: true, level, stars } } }).pets[id];
const minStable = (cap: (stable: number) => number, need: number): number => range(STABLE_MAX_LEVEL).find((s) => cap(s) >= need)!;

const STAT_TEXT: Record<CompanionStat, string> = {
  attack: 'Dein Trupp hat mehr Kampfkraft.',
  lethality: `Der Gegner verliert mehr Soldaten. Gegen Dinos, am Vulkan, an Dinonestern und in Dino-Höhlen zählen stattdessen ${num(companionAttackPct({ lethality: 100 }, 'dinos'))} % davon als Angriff.`,
  defense: 'Du verlierst weniger Soldaten.',
  health: `Du verlierst weniger Soldaten. Mit Verteidigung zusammen höchstens ${num((1 - companionLossFactor({ defense: 100 })) * 100)} % weniger.`,
  capacity: 'In deine Trupps passen mehr Soldaten.',
  march: 'Deine Trupps laufen schneller.',
  gather: 'Sammelstellen bringen mehr ein.',
  loot: 'Die Dinojagd bringt mehr ein.',
};

export function addCompanions(kit: Kit): { url: string; title: string }[] {
  const root = `${kit.root}/begleiter`;
  const pets = COMPANION_IDS.map((id) => ({ id, ...COMPANIONS[id], title: COMPANION_NAMES[id], url: `${root}/${slug(COMPANION_NAMES[id])}`, max: companionBonus(id, pet(id, COMPANION_MAX_LEVEL, COMPANION_MAX_STARS)) }));

  for (const p of pets) {
    const stats = COMPANION_STATS.filter((s) => p.max[s]);
    const row = (label: string, level: number, stars: number): string[] => { const b = companionBonus(p.id, pet(p.id, level, stars)); return [label, ...stats.map((s) => (b[s] ? pct(b[s]!) : '–'))]; };
    kit.entry(p.title, 'Begleiter', p.url, `${RARITY[p.rarity]}, ${words(p.max)}`, `${TRAIT_NAMES[p.id]} ${SKILL_NAMES[p.id]} stall`);
    kit.add(p.url, {
      title: p.title, lead: `Voll ausgebaut und ohne Ausrüstung: ${words(p.max)}.`, section: 'begleiter', crumbs: [['Begleiter', root]],
      body: `${kit.facts([
        ['Seltenheit', RARITY[p.rarity]], ['Chance je Schein', pct(RECRUIT_ODDS[p.rarity])], ['Freischalten ohne Glück', `${UNLOCK_FRAGMENTS[p.rarity]} Fragmente`],
        ...(PLACEHOLDER_COMPANIONS.includes(p.id) ? [['Aussehen im Spiel', 'noch vorläufig'] as [string, string]] : []),
      ])}
<h2>Fähigkeiten</h2>
<dl class="skills">
<div><dt>${TRAIT_NAMES[p.id]}</dt><dd>Wirkt dauerhaft: ${words(traitBonus(p.id, 0))}. <small>Mit ${COMPANION_MAX_STARS} Sternen ${words(traitBonus(p.id, COMPANION_MAX_STARS))}.</small></dd></div>
${p.passives.map(([stat, v], i) => `<div><dt>Passive Fähigkeit ${i + 1}</dt><dd>${STAT_NAMES[stat]} +${pct(v)} ab Stufe ${PASSIVE_UNLOCK[i]}, ab Stufe ${PASSIVE_IMPROVE[i]} doppelt.</dd></div>`).join('\n')}
<div><dt>${SKILL_NAMES[p.id]}</dt><dd>Zum Auslösen: ${words(p.skill)} zusätzlich, ${num(SKILL_ACTIVE_MS / HOUR)} Stunde lang. <small>${num(SKILL_COOLDOWN_MS / HOUR)} Stunden nach dem Einsetzen ist die Fähigkeit wieder bereit.</small></dd></div>
</dl>
<h2>Werte je Stufe und Stern</h2>
<p>Die dauerhaften Fähigkeiten sind schon eingerechnet, Ausrüstung und die Fähigkeit zum Auslösen nicht.</p>
${kit.table(`${p.title}: Werte`, ['Stufe und Sterne', ...stats.map((s) => STAT_NAMES[s])], [
        ...[1, 5, 10, 15, 20, 25, 30].map((l) => row(`Stufe ${l}`, l, 0)),
        ...range(COMPANION_MAX_STARS).map((s) => row(`Stufe ${COMPANION_MAX_LEVEL}, ${s === 1 ? '1 Stern' : `${s} Sterne`}`, COMPANION_MAX_LEVEL, s)),
      ])}
<p>Die Ausrüstung und alle Kosten sind für jeden Begleiter gleich und stehen in der <a href="${root}#anwerben">Übersicht</a>.</p>`,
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

  kit.entry('Begleiter-Ausrüstung', 'Erklärung', `${root}#ausruestung`, 'Halsband bis Relikt', `${Object.values(SLOT_NAMES).join(' ')} leder stein essenz`);
  kit.add(root, {
    title: 'Begleiter', section: 'begleiter', lead: 'Ein gewählter Begleiter hilft bei allen Märschen und beim Verteidigen deines Dorfs.',
    body: `<p>Begleiter leben im ${kit.buildingLink('stable', 'Stall')}. Du kannst alle sechs besitzen, aber nur einer wirkt.</p>
${kit.list(pets.map((p) => ({ url: p.url, title: p.title, info: `${RARITY[p.rarity]}. Voll ausgebaut ${words(p.max)}` })))}
<h2>Was die Werte bedeuten</h2>
${kit.table('Werte der Begleiter', ['Wert', 'Wirkung', 'Höchstens'], COMPANION_STATS.map((s) => [STAT_NAMES[s], STAT_TEXT[s], pct(COMPANION_CAP[s])]), 1)}
<h2 id="anwerben">Anwerben</h2>
<p>Ein ${link(I.ticket)} bringt einen zufälligen Begleiter. Spätestens beim ${RECRUIT_PITY}. Versuch ist ein legendärer dabei. Hast du den Begleiter schon, bekommst du Fragmente für ihn. Mit genug Fragmenten schaltest du jeden Begleiter auch ohne Glück frei.</p>
${kit.table('Chancen beim Anwerben', ['Seltenheit', 'Begleiter', 'Chance', 'Fragmente, wenn schon da', 'Fragmente zum Freischalten'], ([1, 2, 3, 4] as const).map((r) => [
      RARITY[r], pets.filter((p) => p.rarity === r).map((p) => p.title).join(' oder '), pct(RECRUIT_ODDS[r]), num(DUPLICATE_FRAGMENTS[r]), num(UNLOCK_FRAGMENTS[r]),
    ]))}
<p>${link(I.fragment, 'Allgemeine Begleiterfragmente')} zählen für jeden Begleiter. ${FRAGMENT_EXCHANGE.fragments} davon tauschst du im Stall gegen ${FRAGMENT_EXCHANGE.kits} ${link(I.kit)}.</p>
<h2>Der Stall</h2>
${kit.table('Was jede Stall-Stufe erlaubt', ['Stall-Stufe', 'Signalfeuer', 'Begleiter bis Stufe', 'Sterne bis', 'Ausrüstung bis', 'Tagesration: Futter', 'Trainingsmaterial', 'Leder und Stein, je'], range(STABLE_MAX_LEVEL).map((s) => {
      const r = dailyRation(s);
      return [String(s), String(STABLE_BONFIRE[s - 1]), String(companionLevelCap(s)), String(companionStarCap(s)), TIER_NAMES[gearTierCap(s)] || 'keine', num(r.companionFood ?? 0), num(r.companionKit ?? 0), num(r.companionLeather ?? 0)];
    }))}
<p>Zu jeder Tagesration gehört außerdem ein ${link(I.ticket)}.</p>
<h2>Stufen und Sterne</h2>
<p>Stufen kosten ${link(I.food)}, ab Stufe 6 auch ${link(I.kit)}.</p>
${kit.table('Futter und Trainingsmaterial', ['Stufe', 'Futter für diese Stufe', 'Material für diese Stufe', 'Futter insgesamt', 'Material insgesamt'], [2, 5, 10, 15, 20, 25, 30].map((l) => [String(l), num(xp[l - 2].food), num(xp[l - 2].kit), num(upTo(l, 'food')), num(upTo(l, 'kit'))]))}
<p>Sterne kosten Fragmente: ${STAR_FRAGMENTS.map((n, i) => `${n} für den ${i + 1}.`).join(', ')} Mit ${COMPANION_SKINS.ash.stars} Sternen gibt es das Aschefell, mit ${COMPANION_SKINS.ember.stars} das Glutfell. Felle ändern nur das Aussehen.</p>
<h2 id="ausruestung">Ausrüstung</h2>
<p>Jeder Begleiter trägt bis zu sechs Teile. Ab Stall-Stufe ${minStable(gearTierCap, 1)} stellst du sie her und wertest sie Farbe für Farbe auf. Dafür brauchst du ${link(I.leather)}, ${link(I.stone, 'geschliffenen Stein')} und ab Violett ${link(I.essence)}.</p>
${kit.table('Plätze', ['Platz', 'Stärkt', 'Bonuswert'], COMPANION_SLOTS.map((slot) => [SLOT_NAMES[slot], ...(slot === 'relic' ? ['die beste Stärke des Begleiters', 'seine zweitbeste Stärke'] : gearStats('wolf', slot).map((s) => STAT_NAMES[s]))]))}
${kit.table('Farben der Begleiter-Ausrüstung', ['Farbe', 'Ab Stall-Stufe', 'Wert neu', 'Voll verbessert', 'Zusatzwert', 'Verbesserung bis', 'Leder', 'Stein', 'Essenz'], TIERS.map((t) => [
      TIER_NAMES[t], String(minStable(gearTierCap, t)), pct(gearAt(t, 0)), pct(gearAt(t, GEAR_LEVEL_CAP[t])), extraAt(t) ? pct(extraAt(t)) : '–', `+${GEAR_LEVEL_CAP[t]}`, ...cost(GEAR_TIER_COST[t]),
    ]))}
<p>Ab Stall-Stufe ${GEAR_IMPROVE_STABLE} kannst du Teile verbessern. Die erste Verbesserung kostet je ${first.leather} Leder und Stein, die letzte bei Rot je ${last.leather} und dazu ${last.essence} Essenz. Bei +${GEAR_BONUS_LEVELS.join(' und +')} kommt jeweils ein Stück Bonuswert dazu. Den zufälligen Zusatzwert würfelst du für ${GEAR_REROLL_COST.essence} Essenz neu.</p>`,
  });
  return pets.map((p) => ({ url: p.url, title: p.title }));
}
