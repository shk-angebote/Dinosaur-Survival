/** Wiki: Forschung und Truppen. Alle Zahlen kommen aus den Spielregeln. */
import { calcHealing, HEAL_COST_PER_UNIT } from '../src/shared/healRules.ts';
import { createInitialHeroState, HERO_ROSTER, MAX_HERO_LEVEL, MAX_HERO_STARS, type HeroRarity } from '../src/shared/heroRules.ts';
import { getRarityDisplayLabel } from '../src/shared/i18n.ts';
import { getTechDisplayMeta, getTroopDisplayMeta, getTroopTierDisplayMeta } from '../src/shared/i18nBuildingsAndUnits.ts';
import { researchText } from '../src/shared/i18nResearch.ts';
import { heroMarchCapacity, MARCH_BASE, RALLY_BASE } from '../src/shared/marchSize.ts';
import { techPower } from '../src/shared/powerRules.ts';
import { pvpCarry } from '../src/shared/pvpRules.ts';
import { calcResearchDuration, RESEARCH_COMPLETION_REWARD, RESEARCH_RULES } from '../src/shared/researchRules.ts';
import { BASE_RESEARCH_IDS, RESEARCH_GREAT, RESEARCH_LEVELS, RESEARCH_LINES, researchTreeOf, type ResearchTreeId } from '../src/shared/researchTree.ts';
import {
  getTroopTrainingCost, getTroopTrainingDurationSec, getTroopUpgradeCost, getTroopUpgradeDurationSec, TROOP_RULES, TROOP_TIER_LEVELS, TROOP_TIER_RULES, TROOP_TYPES,
} from '../src/shared/troopRules.ts';
import { ASH_ITEM } from '../src/shared/volcanicAsh.ts';
import { fmtTime, num } from './buildings.ts';
import { esc, range, slug, type Kit } from './kit.ts';

type Link = { url: string; title: string };
const RES: [string, string][] = [['meat', 'Fleisch'], ['wood', 'Holz'], ['stone', 'Stein'], ['fur', 'Fell']];
const TREES: Record<ResearchTreeId, string> = { economy: 'Wirtschaft', settlement: 'Siedlung', battle: 'Schlacht' };

export function addResearch(kit: Kit): Link[] {
  const root = `${kit.root}/forschung`;
  interface Topic { key: string; ids: string[]; gate: string[]; name: string; effect: string; tree: ResearchTreeId; kind: 'base' | 'line' | 'great' }
  const topics: Topic[] = [
    ...BASE_RESEARCH_IDS.map((id): Topic => ({ key: id, ids: [id], gate: [...RESEARCH_RULES[id].reqTechs], ...getTechDisplayMeta(id), tree: 'economy', kind: 'base' })),
    ...RESEARCH_LINES.map((l): Topic => {
      const text = researchText(`${l.key}_1`, 'de')!;
      return { key: l.key, ids: range(RESEARCH_LEVELS).map((n) => `${l.key}_${n}`), gate: l.gate, name: text.name.replace(/ 1\/\d$/, ''), effect: text.effect, tree: l.tree, kind: 'line' };
    }),
    ...RESEARCH_GREAT.map((g): Topic => ({ key: g.key, ids: [g.key], gate: g.gate, name: researchText(g.key, 'de')!.name, effect: researchText(g.key, 'de')!.effect, tree: researchTreeOf(g.key)!, kind: 'great' })),
  ];
  const urlOf = (t: Topic): string => `${root}/${slug(t.name)}`;
  /** Name mit Stufe, z. B. „Fleischwirtschaft 5“. */
  const techLink = (id: string): string => {
    const t = topics.find((x) => x.ids.includes(id))!;
    return `<a href="${urlOf(t)}">${esc(t.name)}${t.kind === 'line' ? ` ${id.slice(t.key.length + 1)}` : ''}</a>`;
  };
  const perLevel = (t: Topic): string => (t.kind === 'line' ? `Je Stufe ${t.effect}` : t.effect);
  /** Wirkung bis zu dieser Stufe zusammen: aus „+4 % Fleisch“ wird auf Stufe 5 „+20 % Fleisch“. */
  const total = (t: Topic, level: number): string => t.kind !== 'line' ? t.effect : t.effect.replace(/[\d.]+/, (n) => num(Number(n.replace(/\./g, '')) * level));
  const workshop = kit.buildingLink('workshop', 'Schamanen-Zelt');
  const reward = RESEARCH_COMPLETION_REWARD;

  for (const t of topics) {
    const rules = t.ids.map((id) => RESEARCH_RULES[id]);
    const res = RES.filter(([k]) => rules.some((r) => r.cost[k as 'wood']));
    const ash = rules.some((r) => r.ash);
    const next = topics.filter((x) => x.gate.some((g) => t.ids.includes(g)));
    kit.entry(t.name, 'Forschung', urlOf(t), perLevel(t), `${TREES[t.tree]} ${t.effect}`);
    kit.add(urlOf(t), {
      title: t.name, lead: perLevel(t), section: 'forschung', crumbs: [['Forschung', root]],
      body: `${kit.facts([
        ['Baum', TREES[t.tree]], ['Stufen', String(t.ids.length)], ['Zuerst nötig', t.gate.length ? t.gate.map(techLink).join(', ') : 'nichts'],
        ['Kampfkraft insgesamt', num(t.ids.reduce((s, id) => s + techPower(id), 0))],
      ])}
${next.length ? `<p>Wird gebraucht für: ${next.map((n) => `<a href="${urlOf(n)}">${esc(n.name)}</a>`).join(', ')}.</p>` : ''}
<h2>Kosten und Dauer</h2>
${kit.table(`${t.name}: Kosten und Dauer`, ['Stufe', 'Wirkung zusammen', 'Schamanen-Zelt', ...res.map(([, l]) => l), ...(ash ? ['Vulkanasche'] : []), 'Dauer'], rules.map((r, i) => [
        String(i + 1), esc(total(t, i + 1)), String(r.reqWorkshop), ...res.map(([k]) => num(r.cost[k as 'wood'] ?? 0)), ...(ash ? [num(r.ash ?? 0)] : []), fmtTime(calcResearchDuration(t.ids[i], 0, 0, 0)),
      ]), 1)}
${ash ? `<p>Woher du ${kit.itemLink(ASH_ITEM)} bekommst, steht auf ihrer Seite.</p>` : ''}`,
    });
  }

  const line = topics.find((t) => t.kind === 'line')!;
  const great = topics.find((t) => t.kind === 'great')!;
  const costRow = (label: string, id: string): string[] => {
    const r = RESEARCH_RULES[id];
    return [label, String(r.reqWorkshop), ...RES.map(([k]) => num(r.cost[k as 'wood'] ?? 0)), num(r.ash ?? 0), fmtTime(calcResearchDuration(id, 0, 0, 0))];
  };
  kit.add(root, {
    title: 'Forschung', section: 'forschung', lead: 'Forschungen wirken dauerhaft. Es gibt drei Bäume, und immer nur eine Forschung läuft.',
    body: `${kit.notes([
      `Geforscht wird im ${workshop}. Jeder Schüler dort macht sie schneller, dazu kommen VIP, die Heldin Aurelia und die Forschung Forscherwissen.`,
      `Jede fertige Forschung bringt ${reward.sapphires} Saphire, ${reward.items.bones} ${kit.itemLink('bones')} und ${num(reward.items.heroXp)} ${kit.itemLink('heroXp')}.`,
      'Fast alle Forschungen haben fünf Stufen. Die großen Forschungen am Ende gibt es erst, wenn ihre Vorgänger auf Stufe 5 sind.',
    ])}
${(Object.keys(TREES) as ResearchTreeId[]).map((tree) => `<h2>${TREES[tree]}</h2>\n${kit.list(topics.filter((t) => t.tree === tree).map((t) => ({ url: urlOf(t), title: t.name, info: perLevel(t) })))}`).join('\n')}
<h2>Was die Stufen kosten</h2>
<p>Alle Forschungen mit fünf Stufen kosten gleich viel, ebenso alle großen Forschungen.</p>
${kit.table('Kosten der Forschungsstufen', ['Stufe', 'Schamanen-Zelt', ...RES.map(([, l]) => l), 'Vulkanasche', 'Dauer'], [...line.ids.map((id, i) => costRow(String(i + 1), id)), costRow('Große Forschung', great.key)])}`,
  });
  kit.entry('Forschung', 'Erklärung', root, 'Alle Bäume im Überblick', 'forschungsbaum werkstatt');
  return topics.map((t) => ({ url: urlOf(t), title: t.name }));
}

export function addTroops(kit: Kit): Link[] {
  const root = `${kit.root}/truppen`;
  const N = 100;
  const tiers = range(TROOP_TIER_LEVELS.length);
  const troops = TROOP_TYPES.map((type) => {
    const meta = getTroopDisplayMeta(type);
    return { type, title: meta.name, role: meta.role.replace(' · ', ': '), url: `${root}/${slug(meta.name)}` };
  });
  const carry = (type: string): number => pvpCarry({ slinger: 0, clubman: 0, dinorider: 0, [type]: 1 }, 0);

  for (const t of troops) {
    const name = (tier: number): string => getTroopTierDisplayMeta(tier).name[t.type];
    const res = RES.filter(([k]) => TROOP_RULES[t.type].cost[k as 'wood']);
    const power = (tier: number): number => TROOP_RULES[t.type].powerPerUnit * TROOP_TIER_RULES[tier].powerMult;
    kit.entry(t.title, 'Truppe', t.url, t.role, `soldaten ausbilden ${tiers.map(name).join(' ')}`);
    kit.add(t.url, {
      title: t.title, lead: t.role, section: 'truppen', crumbs: [['Truppen', root]],
      body: `${kit.facts([
        ['Ausgebildet in', kit.buildingLink(t.type)], ['Kampfkraft je Soldat', `${num(power(1))} bis ${num(power(tiers.length))}`], ['Trägt je Soldat', num(carry(t.type))],
      ])}
<h2>Die acht Ränge</h2>
<p>Kosten und Dauer gelten für ${N} neue Soldaten, ausgebildet auf der Stufe, die den Rang freischaltet. Neue Soldaten haben immer den höchsten Rang, den du freigeschaltet hast.</p>
${kit.table(`${t.title}: Ränge`, ['Rang', 'Name', 'Ab Gebäudestufe', 'Kampfkraft', ...res.map(([, l]) => l), 'Dauer'], tiers.map((n) => {
        const cost = getTroopTrainingCost(t.type, N, TROOP_TIER_LEVELS[n - 1]);
        return [String(n), esc(name(n)), String(TROOP_TIER_LEVELS[n - 1]), num(power(n)), ...res.map(([k]) => num(cost[k])), fmtTime(getTroopTrainingDurationSec(t.type, N, TROOP_TIER_LEVELS[n - 1]))];
      }), 1)}
<h2>Ältere Soldaten aufwerten</h2>
<p>So viel kostet es, ${N} Soldaten um einen Rang anzuheben. Die Dauer gilt auf der Stufe, die den neuen Rang freischaltet.</p>
${kit.table(`${t.title}: Aufwerten`, ['Auf Rang', ...res.map(([, l]) => l), 'Dauer'], tiers.slice(1).map((n) => {
        const cost = getTroopUpgradeCost(t.type, n - 1, n, N);
        return [String(n), ...res.map(([k]) => num(cost[k])), fmtTime(getTroopUpgradeDurationSec(t.type, n - 1, n, N, TROOP_TIER_LEVELS[n - 1]))];
      }))}`,
    });
  }

  const led = (rarity: HeroRarity, level: number, stars: number): string => {
    const id = Object.keys(HERO_ROSTER).find((h) => HERO_ROSTER[h] === rarity)!;
    return num(heroMarchCapacity(id, { ...createInitialHeroState(), unlocked: true, level, stars }));
  };
  const rally = RESEARCH_LINES.find((l) => l.effect === 'rally')!;
  kit.entry('Marschgröße', 'Erklärung', `${root}#marsch`, 'Wie viele Soldaten ein Trupp mitnimmt', 'marschgroesse rallye rally trupp groesse');
  kit.add(root, {
    title: 'Truppen', section: 'truppen', lead: 'Drei Arten von Soldaten, jede mit acht Rängen und eigenem Lager.',
    body: `${kit.list(troops.map((t) => ({ url: t.url, title: t.title, info: t.role })))}
<h2>Kampfkraft je Soldat</h2>
${kit.table('Kampfkraft je Soldat', ['Rang', ...troops.map((t) => t.title)], tiers.map((n) => [String(n), ...troops.map((t) => num(TROOP_RULES[t.type].powerPerUnit * TROOP_TIER_RULES[n].powerMult))]))}
<p>Du schickst Soldaten nach Art los, nicht nach Rang. Im Kampf zählt deshalb der Durchschnitt aller Soldaten dieser Art in deinem Dorf.</p>
<h2 id="marsch">Wie viele Soldaten ein Trupp mitnimmt</h2>
<p>Ein Trupp ohne Helden fasst ${num(MARCH_BASE)} Soldaten. Jeder mitgeschickte Held führt weitere, höchstens drei Helden zählen:</p>
${kit.table('Soldaten je Held', ['Seltenheit', 'Neu', `Stufe ${MAX_HERO_LEVEL}`, `Stufe ${MAX_HERO_LEVEL} mit ${MAX_HERO_STARS} Sternen`], (['rare', 'epic', 'legendary'] as const).map((r) => [getRarityDisplayLabel(r), led(r, 1, 1), led(r, MAX_HERO_LEVEL, 1), led(r, MAX_HERO_LEVEL, MAX_HERO_STARS)]))}
<p>Forschung und Begleiter mit Marschgröße erhöhen das noch. In eine Rallye passen ${num(RALLY_BASE)} Soldaten, voll erforscht ${num(RALLY_BASE + rally.perLevel * RESEARCH_LEVELS)}.</p>
<h2>Verwundete</h2>
<p>Verwundete heilst du im ${kit.buildingLink('infirmary')}. Je Soldat kostet das ${HEAL_COST_PER_UNIT.meat} Fleisch und ${HEAL_COST_PER_UNIT.wood} Holz, egal welchen Rang er hat. ${N} Verwundete brauchen ohne Heiler auf Stufe 1 ungefähr ${num(calcHealing(N, 1, 0).durationSec / 60)} Minuten, auf Stufe 25 ungefähr ${num(calcHealing(N, 25, 0).durationSec / 60)}.</p>`,
  });
  return troops;
}
