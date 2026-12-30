/**
 * Spieler-Wiki unter /wiki. Der Server baut alle Seiten beim ersten Aufruf aus den Spielregeln und behält sie im Speicher:
 * Ändert sich eine Zahl im Spiel, stimmt sie nach dem Neustart auch hier. Keine Anmeldung, keine Spielerdaten.
 */
import fs from 'node:fs';
import type { Express, Response } from 'express';
import { BUILDING_UNLOCK_BONFIRE_LEVEL } from '../src/shared/buildingRequirements.ts';
import { BUILDING_RULES, calcBuildingCost, calcBuildingDuration, FREE_FINISH_SEC, maxLevelOf } from '../src/shared/buildingRules.ts';
import { DINO_SPECIES, getDinoCombatPower, type DinoSpeciesRule } from '../src/shared/dinoRules.ts';
import { GIFT_ITEMS, type GiftGroup, type GiftItem } from '../src/shared/giftItems.ts';
import { HERO_ROSTER } from '../src/shared/heroRules.ts';
import { DINO_HUNT_STAMINA_COST, HUNT_SAFE_RATIO } from '../src/shared/huntRules.ts';
import { getInventoryItemDisplay, getLanguage, setLanguage } from '../src/shared/i18n.ts';
import { getBuildingDisplayMeta } from '../src/shared/i18nBuildingsAndUnits.ts';
import { getDinoSpeciesDisplayMeta } from '../src/shared/i18nWorldAndCombat.ts';
import { buildingPower } from '../src/shared/powerRules.ts';
import { SHIELD_ITEMS } from '../src/shared/shieldRules.ts';
import { DINO_SPECIES_WEIGHTS_BY_ZONE } from '../src/shared/worldDinos.ts';
import { getDinoIconSVG } from '../src/game/worldHuntAndCombat.js';
import { addAlliance, addAttacks } from './alliance.ts';
import { addResearch, addTroops } from './army.ts';
import { BUILDING_FACTS, fmtTime, num } from './buildings.ts';
import { addCompanions } from './companions.ts';
import { addEvents } from './events.ts';
import { addGear, addHeroes } from './heroes.ts';
import { esc, slug, type Kit, type ListRow, type PageOptions } from './kit.ts';
import { addPower, addVip } from './power.ts';
import { itemSources, type Source, type SourceArea } from './sources.ts';
import { addStart } from './start.ts';

const RES = { meat: 'Fleisch', wood: 'Holz', stone: 'Stein', fur: 'Fell' } as const;
type Res = keyof typeof RES;
const KEYS = Object.keys(RES) as Res[];

const GROUPS: Record<GiftGroup, string> = {
  heroes: 'Helden und Ausrüstung', boosts: 'Beschleuniger', travel: 'Reisen und Schutz', crates: 'Vorratskisten', stable: 'Stall und Begleiter', other: 'Sonstiges',
};
const SECTIONS: [string, string][] = [
  ['start', 'Einstieg'], ['gebaeude', 'Gebäude'], ['items', 'Items'], ['dinos', 'Dinos'], ['helden', 'Helden'], ['ausruestung', 'Ausrüstung'],
  ['forschung', 'Forschung'], ['truppen', 'Truppen'], ['begleiter', 'Begleiter'], ['vip', 'VIP'], ['kampfkraft', 'Kampfkraft'],
  ['events', 'Events'], ['allianz', 'Allianz'], ['angriffe', 'Angriffe'],
];
/** Gebäude und Item-Gruppen, zu denen es einen eigenen Bereich gibt. */
const MORE: Record<string, string[]> = {
  workshop: ['forschung'], slinger: ['truppen'], clubman: ['truppen'], dinorider: ['truppen'], hero_cave: ['helden'], stable: ['begleiter'], infirmary: ['truppen'], barricade: ['angriffe'], warehouse: ['angriffe'], bonfire: ['start'],
  heroXp: ['helden'], bones: ['helden'], goldenBones: ['helden'], pvpPaint: ['helden'], pvePaint: ['helden'], hero_shard_rare: ['helden'], hero_shard_epic: ['helden'], hero_shard_legendary: ['helden'],
  gearChest: ['ausruestung'], amethystSmall: ['ausruestung'], amethystLarge: ['ausruestung'], dodoEssence: ['ausruestung'], volcanicAsh: ['forschung'], vipToken100: ['vip'], vipToken500: ['vip'],
  ...Object.fromEntries(Object.keys(SHIELD_ITEMS).map((id) => [id, ['angriffe']])),
};
const AREAS: SourceArea[] = ['Jagd', 'Sammeln', 'Expedition', 'Erkundung', 'Dorf', 'Belohnungen', 'Events', 'Allianz', 'Saphire', 'Shop'];

/** Im Spiel haben die Stall-Gegenstände keine Beschreibung, nur einen Namen. */
const STABLE_USES: Record<string, string> = {
  companionTicket: 'Damit wirbst du im Stall einen zufälligen Begleiter an.',
  companionFood: 'Damit steigt ein Begleiter eine Stufe auf.',
  companionKit: 'Zusammen mit Futter nötig, wenn ein Begleiter ab Stufe 5 weiter aufsteigt.',
  companionFragment: 'Damit schaltest du Begleiter frei und gibst ihnen Sterne.',
  companionLeather: 'Zum Herstellen und Verbessern der Begleiter-Ausrüstung.',
  companionStone: 'Zum Herstellen und Verbessern der Begleiter-Ausrüstung.',
  companionEssence: 'Für bessere Begleiter-Ausrüstung ab Violett und um ihren Zusatzwert neu auszuwürfeln.',
};

/** Für die Suche: „Holzfäller“, „holzfaeller“ und „HOLZFALLER“ sind dasselbe. */
const fold = (s: string): string =>
  s.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/([aou])e/g, '$1').replace(/[^a-z0-9]+/g, ' ').trim();

export interface WikiEntry { title: string; kind: string; url: string; info: string; words: string }
export interface Wiki { pages: Map<string, string>; index: WikiEntry[]; search: (q: string) => string; notFound: () => string }

/** `basePath`: Pfad der Welt, z. B. '' oder '/w/2'. */
export function createWiki(basePath: string): Wiki {
  const before = getLanguage();
  setLanguage('de');
  try {
    return build(basePath);
  } finally {
    setLanguage(before);
  }
}

function build(basePath: string): Wiki {
  const root = `${basePath}/wiki`;
  const pages = new Map<string, string>();
  const index: WikiEntry[] = [];

  const buildings = Object.keys(BUILDING_RULES).map((id) => ({ id, meta: getBuildingDisplayMeta(id), unlock: BUILDING_UNLOCK_BONFIRE_LEVEL[id] ?? 0 }))
    .sort((a, b) => a.unlock - b.unlock).map((b) => ({ ...b, url: `${root}/gebaeude/${slug(b.meta.shortName)}` }));
  const items = GIFT_ITEMS.map((i) => ({ ...i, url: `${root}/items/${slug(i.name)}`, desc: STABLE_USES[i.id] ?? getInventoryItemDisplay({ id: i.id }).desc.replace(/\.\.$/, '.') }));
  const dinos = DINO_SPECIES.map((s) => ({ ...s, meta: getDinoSpeciesDisplayMeta(s.id) })).map((d) => ({ ...d, url: `${root}/dinos/${slug(d.meta.name)}` }));
  const sources = itemSources();

  const linkOf = (key: string | undefined): string | undefined => {
    const [kind, id] = (key ?? '').split(':');
    return kind === 'dino' ? dinos.find((d) => d.id === id)?.url : kind === 'building' ? buildings.find((b) => b.id === id)?.url : kind === 'page' ? `${root}/${id}` : undefined;
  };

  // ------------------------------------------------------------ Bausteine

  const searchForm = (q: string, big: boolean): string => `<form class="search${big ? ' big' : ''}" action="${root}/suche" role="search" data-index="${root}/index.json">
<label for="${big ? 'q' : 'qs'}">Wiki durchsuchen</label>
<div><input id="${big ? 'q' : 'qs'}" name="q" type="search" value="${esc(q)}" placeholder="Zum Beispiel: Teleport" autocomplete="off" maxlength="60"><button>Suchen</button></div>
<ul class="hits" hidden></ul>
</form>`;

  const page = (o: PageOptions): string => `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(o.title)}${o.title === 'Ashvale Wiki' ? '' : ' | Ashvale Wiki'}</title>
<meta name="description" content="${esc(o.desc ?? o.lead ?? 'Nachschlagewerk für Ashvale Tribes: Gebäude, Items, Dinos, Helden, Forschung und mehr.')}">
<meta name="theme-color" content="#1a1613">
<link rel="icon" type="image/svg+xml" href="${basePath}/favicon.svg">
<link rel="stylesheet" href="${root}/wiki.css">
<script src="${root}/wiki.js" defer></script>
</head>
<body>
<a class="skip" href="#inhalt">Zum Inhalt</a>
<header class="top">
<a class="brand" href="${root}"><img src="${basePath}/favicon.svg" alt="" width="30" height="30">Ashvale Wiki</a>
<nav aria-label="Bereiche">${SECTIONS.map(([s, l]) => `<a href="${root}/${s}"${o.section === s ? ' aria-current="true"' : ''}>${l}</a>`).join('')}</nav>
<a class="play" href="${basePath}/">Zum Spiel</a>
${o.bigSearch ? '' : searchForm(o.q ?? '', false)}
</header>
<main id="inhalt">
${o.crumbs ? `<nav class="crumbs" aria-label="Pfad">${o.crumbs.map(([l, u]) => `<a href="${u}">${esc(l)}</a>`).join(' / ')}</nav>` : ''}
<h1>${esc(o.title)}</h1>
${o.lead ? `<p class="lead">${esc(o.lead)}</p>` : ''}
${o.body}
</main>
<footer><p>Die Zahlen kommen direkt aus den Spielregeln und ändern sich mit jedem Update des Spiels. Boni durch VIP, Forschung, Helden und Allianz sind nicht eingerechnet, wenn nichts anderes dabeisteht.</p></footer>
</body>
</html>`;

  const table = (caption: string, heads: string[], rows: string[][], textCol = -1): string => `<div class="scroll" tabindex="0" role="region" aria-label="${esc(caption)}"><table>
<caption>${esc(caption)}</caption>
<thead><tr>${heads.map((h, i) => `<th scope="col"${i === textCol ? ' class="text"' : ''}>${esc(h)}</th>`).join('')}</tr></thead>
<tbody>
${rows.map((r) => `<tr>${r.map((c, i) => (i === 0 ? `<th scope="row">${c}</th>` : `<td${i === textCol ? ' class="text"' : ''}>${c}</td>`)).join('')}</tr>`).join('\n')}
</tbody></table></div>`;

  const list = (rows: ListRow[]): string =>
    `<ul class="list">${rows.map((r) => `<li><a href="${r.url}">${r.icon ?? ''}<span><b>${esc(r.title)}</b><small>${esc(r.info)}</small></span></a></li>`).join('')}</ul>`;

  const add = (path: string, html: string): void => {
    if (pages.has(path)) throw new Error(`Wiki: zwei Seiten unter ${path}`);
    pages.set(path, html);
  };
  const entry = (title: string, kind: string, url: string, info: string, more = ''): void => {
    index.push({ title, kind, url, info, words: fold(`${title} ${kind} ${more}`) });
  };
  const path = (url: string): string => url.slice(root.length);

  /** „Mehr dazu“ unter Gebäuden und Items, die zu einem eigenen Bereich gehören. */
  const more = (id: string): string => (MORE[id] ?? []).map((s) => `<p>Mehr dazu: <a href="${root}/${s}">${SECTIONS.find(([k]) => k === s)![1]}</a></p>`).join('');
  const kit: Kit = {
    root, table, list, entry,
    add: (url, o) => add(path(url), page(o)),
    facts: (rows) => `<dl class="facts">${rows.map(([t, d]) => `<div><dt>${t}</dt><dd>${d}</dd></div>`).join('')}</dl>`,
    notes: (rows) => `<ul class="notes">${rows.map((n) => `<li>${n}</li>`).join('')}</ul>`,
    itemLink: (id, label) => { const i = items.find((x) => x.id === id)!; return `<a href="${i.url}">${esc(label ?? i.name)}</a>`; },
    buildingLink: (id, label) => { const b = buildings.find((x) => x.id === id)!; return `<a href="${b.url}">${esc(label ?? b.meta.name)}</a>`; },
  };

  // ------------------------------------------------------------ Gebäude

  const unlockText = (b: { id: string; unlock: number }): string => (b.id === 'bonfire' ? 'Von Anfang an da' : `Ab Signalfeuer ${b.unlock}`);
  for (const b of buildings) {
    const facts = BUILDING_FACTS[b.id];
    const max = maxLevelOf(b.id);
    const levels = Array.from({ length: max }, (_, i) => i + 1);
    const costs = levels.map((l) => calcBuildingCost(b.id, l));
    const used = KEYS.filter((k) => costs.some((c) => c[k]));
    const total = used.map((k) => costs.reduce((s, c) => s + (c[k] ?? 0), 0));
    const time = levels.reduce((s, l) => s + calcBuildingDuration(b.id, l), 0);
    const power = (l: number): string => num(buildingPower(b.id, l));
    entry(b.meta.name, 'Gebäude', b.url, unlockText(b), `${b.meta.shortName} ${b.meta.role} ausbau kosten bauzeit`);
    add(path(b.url), page({
      title: b.meta.name, lead: facts.does, section: 'gebaeude', crumbs: [['Gebäude', `${root}/gebaeude`]],
      body: `<dl class="facts">
<div><dt>Freigeschaltet</dt><dd>${unlockText(b)}</dd></div>
<div><dt>Höchste Stufe</dt><dd>${max}</dd></div>
<div><dt>Kampfkraft voll ausgebaut</dt><dd>${power(max)}</dd></div>
<div><dt>Bauzeit insgesamt</dt><dd>${fmtTime(time)}</dd></div>
</dl>
${facts.notes.length || !['bonfire', 'stable'].includes(b.id) ? `<ul class="notes">${facts.notes.map((n) => `<li>${esc(n)}</li>`).join('')}${['bonfire', 'stable'].includes(b.id) ? '' : `<li>Für Stufe 10 brauchst du auch Signalfeuer 10, für Stufe 11 Signalfeuer 11 und so weiter.</li>`}</ul>` : ''}
<h2>Kosten und Bauzeit</h2>
<p>Jede Zeile zeigt, was der Ausbau auf diese Stufe kostet. Sobald höchstens ${FREE_FINISH_SEC} Sekunden übrig sind, kannst du gratis fertigstellen.</p>
${table(`${b.meta.name}: Kosten und Bauzeit`, ['Stufe', ...used.map((k) => RES[k]), 'Bauzeit'], [
        ...levels.map((l, i) => [String(l), ...used.map((k) => num(costs[i][k] ?? 0)), fmtTime(calcBuildingDuration(b.id, l))]),
        ['Summe', ...total.map(num), fmtTime(time)],
      ])}
<h2>Was jede Stufe bringt</h2>
${table(`${b.meta.name}: Werte je Stufe`, ['Stufe', ...facts.columns.map((c) => c.head), 'Kampfkraft'], levels.map((l) => [String(l), ...facts.columns.map((c) => esc(c.at(l))), power(l)]), facts.columns.findIndex((c) => c.text) + 1 || -1)}
${more(b.id)}`,
    }));
  }
  add('/gebaeude', page({
    title: 'Gebäude', section: 'gebaeude', lead: 'Alle Gebäude in der Reihenfolge, in der du sie freischaltest.',
    body: list(buildings.map((b) => ({ url: b.url, title: b.meta.name, info: `${unlockText(b)}. ${b.meta.role.replace(/ \(T1–T8\)/, '')}` }))),
  }));

  // ------------------------------------------------------------ Items

  const sourceList = (all: Source[]): string => AREAS.filter((a) => all.some((s) => s.area === a)).map((a) => `<div><dt>${a}</dt><dd><ul>${all.filter((s) => s.area === a).map((s) => {
    const url = linkOf(s.link);
    return `<li>${url ? `<a href="${url}">${esc(s.text)}</a>` : esc(s.text)}</li>`;
  }).join('')}</ul></dd></div>`).join('');
  for (const i of items) {
    const all = sources.get(i.id) ?? [];
    entry(i.name, 'Item', i.url, GROUPS[i.group], `${GROUPS[i.group]} woher bekommen`);
    add(path(i.url), page({
      title: i.name, lead: i.desc, section: 'items', crumbs: [['Items', `${root}/items`]],
      body: `<h2>Hier bekommst du es</h2>\n<dl class="sources">${sourceList(all)}</dl>\n${i.group === 'stable' ? `<p>Mehr dazu: <a href="${root}/begleiter">Begleiter</a></p>` : more(i.id)}`,
    }));
  }
  const grouped = (Object.keys(GROUPS) as GiftGroup[]).map((g) => ({ g, rows: items.filter((i) => i.group === g) }));
  const areasOf = (i: GiftItem): string => AREAS.filter((a) => a !== 'Shop' && sources.get(i.id)?.some((s) => s.area === a)).join(', ');
  add('/items', page({
    title: 'Items', section: 'items', lead: `Alle ${items.length} Items und wo du sie bekommst. Jedes davon lässt sich ohne den Shop erspielen.`,
    body: grouped.map(({ g, rows }) => `<h2>${GROUPS[g]}</h2>\n${list(rows.map((i) => ({ url: i.url, title: i.name, info: areasOf(i) })))}`).join('\n'),
  }));

  // ------------------------------------------------------------ Dinos

  const inStart = (d: DinoSpeciesRule): boolean => DINO_SPECIES.indexOf(DINO_SPECIES.find((s) => s.id === d.id)!) < DINO_SPECIES_WEIGHTS_BY_ZONE.start.length;
  const icon = (d: DinoSpeciesRule, size: number): string => getDinoIconSVG(d.id, size, d.accent).replace('<svg ', '<svg aria-hidden="true" ');
  for (const d of dinos) {
    const [from, to] = d.levelRange;
    const levels = Array.from({ length: to - from + 1 }, (_, i) => from + i);
    entry(d.meta.name, 'Dino', d.url, `Stufe ${from} bis ${to}`, `${d.name} jagd beute`);
    const itemLink = (l: DinoSpeciesRule['lootTable'][number]): string => {
      const it = items.find((i) => i.id === l.itemKey);
      return it ? `<a href="${it.url}">${esc(it.name)}</a>` : esc(l.label);
    };
    add(path(d.url), page({
      title: d.meta.name, lead: d.meta.desc, section: 'dinos', crumbs: [['Dinos', `${root}/dinos`]],
      body: `<div class="dino">${icon(d, 150)}<dl class="facts">
<div><dt>Stufen</dt><dd>${from} bis ${to}</dd></div>
<div><dt>Zu finden</dt><dd>${inStart(d) ? 'Startgebiet und innere Gebiete' : 'nur in den inneren Gebieten'}</dd></div>
<div><dt>Beste Helden</dt><dd>${esc(d.counterRole)}</dd></div>
<div><dt>Ausdauer je Jagd</dt><dd>${DINO_HUNT_STAMINA_COST}</dd></div>
</dl></div>
<p>${esc(d.meta.weaknessTip)}</p>
<h2>Wie stark muss dein Trupp sein?</h2>
<p>Ist dein Trupp mindestens so stark wie der Dino, gewinnst du sicher. Ist er ${num((HUNT_SAFE_RATIO - 1) * 100)} % stärker, verlierst du dabei keine Soldaten. Schwächere Trupps können mit Glück gewinnen, unter der Hälfte nie.</p>
${table(`${d.meta.name}: Kampfkraft je Stufe`, ['Stufe', 'Kampfkraft des Dinos', 'Sieg ohne Verluste ab'], levels.map((l) => { const p = getDinoCombatPower(d, l); return [String(l), num(p), num(Math.ceil(p * HUNT_SAFE_RATIO))]; }))}
<h2>Beute bei einem Sieg</h2>
<p>Die Rohstoffe gelten für Stufe ${from}, jede Stufe darüber bringt 14 % davon mehr. Dazu kommen immer Splitter-Amethyste und Helden-XP.</p>
${table(`${d.meta.name}: Beute`, ['Beute', 'Chance', 'Menge'], d.lootTable.map((l) => [itemLink(l), `${num(l.chancePct)} %`, l.min === l.max ? num(l.min) : `${num(l.min)} bis ${num(l.max)}`]))}`,
    }));
  }
  const dinoRows = dinos.map((d) => ({ url: d.url, title: d.meta.name, info: `Stufe ${d.levelRange.join(' bis ')}, ${inStart(d) ? 'ab dem Startgebiet' : 'innere Gebiete'}`, icon: icon(d, 40) }));
  add('/dinos', page({ title: 'Dinos', section: 'dinos', lead: 'Acht Arten leben auf der Weltkarte, vom schwächsten zum stärksten.', body: `${list(dinoRows)}\n<p>Dazu kommen fünf <a href="${root}/events/boss-dinos">Boss-Dinos</a>, die nur eine Allianz gemeinsam besiegt.</p>` }));

  // ------------------------------------------------------------ Helden, Ausrüstung, Forschung, Truppen, Begleiter, VIP, Kampfkraft

  const heroes = addHeroes(kit);
  const gear = addGear(kit);
  const research = addResearch(kit);
  const troops = addTroops(kit);
  const companions = addCompanions(kit);
  addVip(kit);
  addPower(kit);

  // ------------------------------------------------------------ Einstieg, Events, Allianz, Angriffe

  addStart(kit);
  const events = addEvents(kit);
  const alliance = addAlliance(kit);
  addAttacks(kit);

  // ------------------------------------------------------------ Startseite und Suche

  const short = (rows: { url: string; title: string }[]): string => `<ul class="links">${rows.map((r) => `<li><a href="${r.url}">${esc(r.title)}</a></li>`).join('')}</ul>`;
  add('/', page({
    title: 'Ashvale Wiki', bigSearch: true,
    lead: 'Was kostet der nächste Ausbau, welcher Held passt, und wie stark muss dein Trupp sein? Hier steht es.',
    body: `${searchForm('', true)}
<img class="village" src="${basePath}/assets/images/settlement_default.webp" alt="" width="1024" height="1024">
<div class="home">
<section><h2><a href="${root}/start">Einstieg</a></h2><p>Neu hier? Die ersten Schritte, Tipps und die Gebiete der Weltkarte.</p></section>
<section><h2><a href="${root}/events">Events</a></h2>${short(events)}</section>
<section><h2><a href="${root}/allianz">Allianz</a></h2>${short(alliance.slice(1))}</section>
<section><h2><a href="${root}/angriffe">Angriffe</a></h2><p>Angreifen, spähen und dein Dorf schützen.</p></section>
<section><h2><a href="${root}/gebaeude">Gebäude</a></h2>${short(buildings.map((b) => ({ url: b.url, title: b.meta.shortName })))}</section>
<section><h2><a href="${root}/dinos">Dinos</a></h2>${short(dinos.map((d) => ({ url: d.url, title: d.meta.name })))}</section>
${([['helden', heroes], ['ausruestung', gear], ['truppen', troops], ['begleiter', companions]] as const).map(([s, rows]) => `<section><h2><a href="${root}/${s}">${SECTIONS.find(([k]) => k === s)![1]}</a></h2>${short(rows)}</section>`).join('\n')}
<section><h2><a href="${root}/vip">VIP</a></h2><p>Alle zehn Stufen, ihre Boni und woher die Punkte kommen.</p></section>
<section><h2><a href="${root}/kampfkraft">Kampfkraft</a></h2><p>Woraus deine KK besteht und was am meisten bringt.</p></section>
<section class="wide"><h2><a href="${root}/forschung">Forschung</a></h2>${short(research)}</section>
<section class="wide"><h2><a href="${root}/items">Items</a></h2>${grouped.map(({ g, rows }) => `<h3>${GROUPS[g]}</h3>${short(rows.map((i) => ({ url: i.url, title: i.name })))}`).join('')}</section>
</div>`,
  }));

  const search = (q: string): string => {
    const words = fold(q).split(' ').filter(Boolean);
    const hits = words.length ? index.filter((e) => words.every((w) => e.words.includes(w))) : [];
    const rank = (e: WikiEntry): number => (fold(e.title).startsWith(words[0]) ? 0 : fold(e.title).includes(words[0]) ? 1 : 2);
    hits.sort((a, b) => rank(a) - rank(b));
    return page({
      title: 'Suche', q,
      body: !words.length ? '<p>Gib oben ein, was du suchst, zum Beispiel ein Gebäude, ein Item oder einen Helden.</p>'
        : hits.length ? `<p>${hits.length === 1 ? 'Ein Treffer' : `${hits.length} Treffer`} für „${esc(q)}“</p>${list(hits.map((h) => ({ url: h.url, title: h.title, info: `${h.kind}, ${h.info}` })))}`
          : `<p>Nichts gefunden für „${esc(q)}“. Versuch es mit einem kürzeren Wort oder schau in den Listen: ${SECTIONS.map(([s, l]) => `<a href="${root}/${s}">${l}</a>`).join(', ')}.</p>`,
    });
  };
  const notFound = (): string => page({ title: 'Diese Seite gibt es nicht', body: `<p>Such oben nach dem Begriff oder geh zur <a href="${root}">Startseite</a>.</p>` });
  return { pages, index, search, notFound };
}

const FILES: Record<string, string> = { '/wiki.css': 'text/css', '/wiki.js': 'text/javascript' };

/** Hängt das Wiki in den Spielserver ein. Muss vor der Auslieferung des Spiels stehen, die alle übrigen Adressen beantwortet. */
export function mountWiki(app: Express, basePath: string): void {
  let wiki: Wiki | undefined;
  const send = (res: Response, type: string, body: string): void => {
    res.setHeader('Content-Type', `${type}; charset=utf-8`);
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(body);
  };
  app.get(/^\/wiki(\/.*)?$/, (req, res) => {
    wiki ??= createWiki(basePath);
    const path = req.path.slice('/wiki'.length).replace(/\/+$/, '') || '/';
    if (Object.hasOwn(FILES, path)) return send(res, FILES[path], fs.readFileSync(new URL(`./public${path}`, import.meta.url), 'utf8'));
    const portrait = /^\/helden\/([a-z]+)\.webp$/.exec(path)?.[1];
    if (portrait && Object.hasOwn(HERO_ROSTER, portrait)) {
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.type('image/webp').send(fs.readFileSync(new URL(`./public/helden/${portrait}.webp`, import.meta.url)));
    }
    if (path === '/index.json') return send(res, 'application/json', JSON.stringify(wiki.index));
    if (path === '/suche') return send(res, 'text/html', wiki.search(typeof req.query.q === 'string' ? req.query.q.slice(0, 60) : ''));
    const html = wiki.pages.get(path);
    if (!html) res.status(404);
    send(res, 'text/html', html ?? wiki.notFound());
  });
}
