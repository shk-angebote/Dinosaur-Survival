/** Wiki: Allianz und Angriffe auf andere Spieler. Zahlen und Kosten kommen aus den Spielregeln. */
import { RECALL_SAPPHIRES } from '../src/shared/marchRecall.ts';
import {
  ALLIANCE_BASE_MEMBER_LIMIT, ALLIANCE_CONTRIBUTION_PACKS, ALLIANCE_HQ2_BUILD_COST, ALLIANCE_HQ2_MIN_MEMBERS, ALLIANCE_HQ_BUILD_COST, ALLIANCE_HQ_MIN_MEMBERS,
  ALLIANCE_RANK_LIST, ALLIANCE_SKILL_BRANCHES, ALLIANCE_SKILL_MAP, ALLIANCE_SKILLS, ALLIANCE_TOTEM_BUILD_COST, ALLIANCE_WAREHOUSE_BASE_CAPACITY, getSkillXpRequiredForNextLevel,
} from '../src/shared/allianceConfig.ts';
import { CONSTRUCTION_WORK, type ConstructionKind } from '../src/shared/allianceConstruction.ts';
import { ALLIANCE_EP_SOURCES, ALLIANCE_LEVEL_EP, allianceLevelBonuses } from '../src/shared/allianceLevel.ts';
import { allianceResearchDurationMs } from '../src/shared/allianceResearch.ts';
import { ALLIANCE_HQ_FIELD_SIZE, ALLIANCE_TOTEM_FIELD_SIZE } from '../src/shared/allianceSizes.ts';
import { maxLevelOf } from '../src/shared/buildingRules.ts';
import { DODO_NEST_BUILD_COST, DODO_NEST_MAX_LEVEL, dodoNestUpgradeCost } from '../src/shared/dodoNest.ts';
import { MAX_HUNT_MARCHES } from '../src/shared/huntRules.ts';
import { JOIN_RULES } from '../src/shared/joinRules.ts';
import { PVP_DEFEAT_SHIELD_MS, PVP_LOOT_SHARE, PVP_MIN_BONFIRE, PVP_NO_DEAD_RATIO, PVP_SCOUT_COST, pvpBarricade } from '../src/shared/pvpRules.ts';
import { PVP_RANK } from '../src/shared/pvpRanking.ts';
import { SHIELD_ITEMS, SHIELD_LOCK_MS } from '../src/shared/shieldRules.ts';
import { SIEGE_DAMAGE_PER_POWER, structureHpMax } from '../src/shared/structureSiege.ts';
import { calcWarehouseSafeCaps } from '../src/shared/warehouseRules.ts';
import { fmtTime } from './buildings.ts';
import { num, T, tr } from './i18n.ts';
import { esc, range, RES, type Kit, type ListRow } from './kit.ts';
import { ALLIANCE_FROM_BONFIRE } from './start.ts';

const pct = (share: number): string => `${num(share * 100)} %`;
const HOUR = 3_600_000;
const dash = (n: number, sign = '+', unit = ''): string => (n ? `${sign}${num(n)}${unit}` : '–');

/** Was eine Stufe wirklich bringt; die Kurztexte im Spiel sind für Karten gekürzt. */
const SKILL_EFFECTS: Record<string, (perLevel: number) => string> = {
  territory_capacity: (n) => T`${n} Mitglieder mehr`,
  territory_hq: () => T`Erlaubt den Bau des Hauptstützpunkts`,
  territory_totems: (n) => T`${n} Totempfähle mehr`,
  territory_deadland: () => T`Stufe 1 erlaubt Totempfähle und das zweite Hauptquartier im 2. Gebiet, Stufe 2 Totempfähle im Kampfbereich`,
  territory_ancestors: (n) => T`${n} Totempfähle mehr`,
  territory_fortress: (n) => T`Besatzungen eurer Bauwerke verteidigen ${n} % stärker`,
  territory_warehouse: (n) => T`Sammelstellen der Allianz liefern ${n} % mehr, dazu 3.500 Platz je Rohstoff im Allianz-Lager`,
  territory_quarries: (n) => T`${n} % mehr Holz und Stein für alle Mitglieder`,
  territory_hunting: (n) => T`${n} % mehr Fleisch und Fell für alle Mitglieder`,
  territory_beacon: (n) => T`Signalfeuer der Mitglieder verbrauchen ${n} % weniger Holz`,
  territory_barracks: (n) => T`Truppen werden ${n} % schneller ausgebildet und haben 4 % mehr Kampfkraft`,
  territory_infirmary: (n) => T`${n} % schnellere Heilung und ${n} % mehr Betten im Krankenzelt`,
  territory_volcano: (n) => T`${n} % mehr Kampfkraft am Vulkan und an den Dinonestern`,
};

export function addAlliance(kit: Kit): ListRow[] {
  const root = `${kit.root}/allianz`;
  const link = (path: string, label: string): string => `<a href="${kit.root}/${path}">${label}</a>`;
  const crumbs: [string, string][] = [[T`Allianz`, root]];
  const rows: ListRow[] = [
    { url: root, title: T`Allianz`, info: T`Beitreten, Ränge, Level und Spenden` },
    { url: `${root}/forschung`, title: T`Allianz-Forschung`, info: T`Alle Forschungen, ihre Wirkung und Kosten` },
    { url: `${root}/bauwerke`, title: T`Allianz-Bauwerke`, info: T`Hauptstützpunkt, Totempfähle und Dodonest` },
  ];

  // ------------------------------------------------------------ Übersicht

  const ep = ALLIANCE_EP_SOURCES;
  kit.entry(T`Allianz`, T`Erklärung`, root, rows[0].info, T`gilde beitreten beitritt gruenden kuerzel raenge anfuehrer spenden lager level ep mitglieder`);
  kit.add(root, {
    title: T`Allianz`, section: 'allianz', lead: T`Gemeinsam forschen, bauen und kämpfen. Die Boni gelten für jedes Mitglied.`,
    body: `${kit.list(rows.slice(1))}
<h2>${T`Beitreten oder gründen`}</h2>
${kit.notes([
      T`Die Allianz öffnet sich im Spiel mit ${kit.buildingLink('bonfire', T`Signalfeuer`)} ${ALLIANCE_FROM_BONFIRE}.`,
      T`Gründen kostet nichts. Du brauchst nur einen Namen und ein Kürzel aus drei Buchstaben, die noch frei sind.`,
      T`Manche Allianzen nehmen jeden sofort auf, andere entscheiden über Anfragen. Die Führung kann ein Signalfeuer und eine Kampfkraft festlegen, die du mindestens brauchst.`,
      T`Du kannst ${JOIN_RULES.maxPerPlayer} Anfragen gleichzeitig offen haben. Nach ${num(JOIN_RULES.lifetimeMs / (24 * HOUR))} Tagen verfällt eine Anfrage. Wirst du abgelehnt, kannst du es bei dieser Allianz nach ${num(JOIN_RULES.retryAfterRejectMs / HOUR)} Stunden wieder versuchen.`,
      T`Eine neue Allianz hat Platz für ${ALLIANCE_BASE_MEMBER_LIMIT} Mitglieder. Mit Forschung und Level werden es mehr.`,
    ])}
<h2>${T`Die Ränge`}</h2>
${kit.table(T`Ränge der Allianz`, [T`Rang`, T`Name`, T`Rechte`], ALLIANCE_RANK_LIST.map((r) => [esc(r.code), esc(r.name), {
      5: T`Darf alles, vergibt alle Ränge und kann die Führung übergeben`,
      4: T`Startet Forschungen und Bauten, nutzt das Lager, ändert Einstellungen, vergibt die Ränge 1 bis 3 und kann diese Mitglieder entfernen`,
      3: T`Legt fest, welche Forschung als Nächstes wichtig ist`,
      2: T`Chat, Spenden und alle Boni`,
      1: T`Chat, Spenden und alle Boni`,
    }[r.rank]]), 2)}
<h2 id="spenden">${T`Spenden`}</h2>
${kit.notes([
      T`Für eine ${link('allianz/forschung', T`Forschung`)}: Deine Rohstoffe werden zu Forschungspunkten.`,
      T`Ins Allianz-Lager: Daraus werden Bauwerke bezahlt, und die Führung kann damit Forschungen füllen. Je zwei gespendete Rohstoffe gibt es dafür ein Allianz-EP. Das Lager fasst am Anfang ${num(ALLIANCE_WAREHOUSE_BASE_CAPACITY)} von jedem Rohstoff.`,
    ])}
${kit.table(T`Spenden für die Forschung`, [T`Rohstoff`, T`Menge`, T`Forschungspunkte`], ALLIANCE_CONTRIBUTION_PACKS.map((p) => [esc(p.label), num(p.amount), num(p.xpGain)]))}
<h2 id="level">${T`Allianz-Level`}</h2>
<p>${T`Mit Allianz-EP steigt das Level. EP gibt es für Spenden ins Lager, je Stufe einer fertigen Forschung (${num(ep.research.unitEp)} mal Stufe), für ein fertiges Bauwerk (${num(ep.structure.unitEp)}), einen besiegten ${link('events/boss-dinos', T`Boss-Dino`)} (${num(ep.boss.unitEp)}), einen Sieg am ${link('events/vulkan', T`Vulkan`)} (${num(ep.volcano.unitEp)}) und eine erfolgreiche ${link('events/dodo-jagd', T`Dodo-Jagd`)} (${num(ep.dodo.unitEp)}).`}</p>
${kit.table(T`Allianz-Level`, [T`Level`, T`EP insgesamt`, T`Mitglieder`, T`Lager`, T`Totems`, T`Verteidigung`, T`Bonus für alle`], ALLIANCE_LEVEL_EP.map((need, i) => {
      const b = allianceLevelBonuses(i + 1);
      return [String(i + 1), num(need), dash(b.memberSlots), dash(b.warehouseCapacityPct, '+', ' %'), dash(b.extraTotems), dash(b.defensePct, '+', ' %'), dash(b.memberBonusPct, '+', ' %')];
    }))}
<p>${T`„Bonus für alle“ heißt: mehr Rohstoffe, schnellere Ausbildung und schnellere Heilung für jedes Mitglied. „Verteidigung“ gilt für die Besatzungen eurer Bauwerke.`}</p>
<h2>${T`Was ihr zusammen macht`}</h2>
${kit.notes([
      T`${link('events/boss-dinos', T`Boss-Dinos`)} besiegt ihr nur mit einer gemeinsamen Rallye.`,
      T`Die ${link('events/dodo-jagd', T`Dodo-Jagd`)} startet eure Führung, sobald ihr ein Dodonest habt.`,
      T`Jeden Freitag kämpft ihr um die ${link('events/dino-hoehlen', T`Dino-Höhlen`)}, alle vier Wochen um den ${link('events/vulkan', T`Vulkan`)}.`,
      T`Mitglieder können einander nicht angreifen. Mehr dazu: ${link('angriffe', T`Angriffe`)}.`,
    ])}`,
  });

  // ------------------------------------------------------------ Forschung

  const research = `${root}/forschung`;
  kit.entry(T`Allianz-Forschung`, T`Erklärung`, research, rows[1].info, T`skillbaum skill forschungspunkte`);
  for (const s of ALLIANCE_SKILLS) kit.entry(s.name, T`Allianz-Forschung`, `${research}#${s.id.replace(/_/g, '-')}`, SKILL_EFFECTS[s.id](s.perLevelValue), 'allianz');
  kit.add(research, {
    title: T`Allianz-Forschung`, section: 'allianz', crumbs, lead: T`Alle Mitglieder spenden, die Führung startet, jeder hat etwas davon.`,
    body: `${kit.notes([
      T`Jedes Mitglied kann ${link('allianz#spenden', T`Rohstoffe spenden`)}, bis die Leiste voll ist.`,
      T`Dann startet der Anführer oder ein Vize-Anführer die Forschung. Die neue Stufe gilt, sobald die Zeit abgelaufen ist.`,
      T`Es läuft immer nur eine Forschung. Für die laufende könnt ihr nicht spenden, für alle anderen schon.`,
    ])}
${ALLIANCE_SKILL_BRANCHES.map((b) => `<h2>${esc(b.title)}</h2>
${ALLIANCE_SKILLS.filter((s) => s.branch === b.id).map((s) => `<h3 id="${s.id.replace(/_/g, '-')}">${esc(s.name)}</h3>
<p>${s.maxLevel > 1 && s.id !== 'territory_deadland' ? `${T`Je Stufe`}: ` : ''}${esc(SKILL_EFFECTS[s.id](s.perLevelValue))}.${s.prerequisite ? ` ${T`Voraussetzung`}: ${T`${esc(ALLIANCE_SKILL_MAP[s.prerequisite.skillId].name)} Stufe ${s.prerequisite.minLevel}`}.` : ''}</p>
${kit.table(T`Kosten: ${s.name}`, [T`Stufe`, T`Forschungspunkte`, T`Dauer`], range(s.maxLevel).map((l) => [String(l), num(getSkillXpRequiredForNextLevel(s.id, l - 1)), fmtTime(allianceResearchDurationMs(s.id, l - 1) / 1000)]))}`).join('\n')}`).join('\n')}`,
  });

  // ------------------------------------------------------------ Bauwerke

  const builds = `${root}/bauwerke`;
  const kinds: { kind: ConstructionKind; name: string; cost: Partial<Record<string, number>>; field: string }[] = [
    { kind: 'totem', name: T`Totempfahl`, cost: ALLIANCE_TOTEM_BUILD_COST, field: `${ALLIANCE_TOTEM_FIELD_SIZE} × ${ALLIANCE_TOTEM_FIELD_SIZE}` },
    { kind: 'nest', name: T`Dodonest`, cost: DODO_NEST_BUILD_COST, field: '–' },
    { kind: 'hq', name: T`Hauptstützpunkt`, cost: ALLIANCE_HQ_BUILD_COST, field: `${ALLIANCE_HQ_FIELD_SIZE} × ${ALLIANCE_HQ_FIELD_SIZE}` },
    { kind: 'hq2', name: T`Zweites Hauptquartier`, cost: ALLIANCE_HQ2_BUILD_COST, field: `${ALLIANCE_HQ_FIELD_SIZE} × ${ALLIANCE_HQ_FIELD_SIZE}` },
  ];
  const crew = 10_000;
  kit.entry(T`Allianz-Bauwerke`, T`Erklärung`, builds, rows[2].info, T`hauptstuetzpunkt hq hauptquartier totem totempfahl dodonest gebiet sammelstelle bauen`);
  kit.add(builds, {
    title: T`Allianz-Bauwerke`, section: 'allianz', crumbs, lead: T`Damit bekommt eure Allianz ein eigenes Gebiet auf der Weltkarte.`,
    body: `<p>${T`Bezahlt wird aus dem Allianz-Lager. Bauen dürfen der Anführer und die Vize-Anführer, und immer nur ein Bauwerk zur selben Zeit.`}</p>
${kit.table(T`Baukosten`, [T`Bauwerk`, ...RES().map(([, l]) => l), T`Gebiet in Feldern`], kinds.map((k) => [k.name, ...RES().map(([r]) => num(k.cost[r] ?? 0)), k.field]))}
<h2>${T`So wird gebaut`}</h2>
${kit.notes([
      T`Das Bauwerk steht sofort als Baustelle da. Fertig wird es erst, wenn Mitglieder Soldaten hinschicken.`,
      T`Je mehr Soldaten arbeiten, desto schneller geht es. Helden bauen nicht mit, mit ihnen passen aber mehr Soldaten in den Trupp.`,
      T`Ist der Bau fertig, bleiben die Trupps als Besatzung und verteidigen das Bauwerk. Du kannst deinen Trupp jederzeit zurückrufen.`,
    ])}
${kit.table(T`Bauzeit und Haltbarkeit`, [T`Bauwerk`, T`Dauer mit ${num(crew)} Soldaten`, T`Haltbarkeit`], kinds.map((k) => [k.name, fmtTime(CONSTRUCTION_WORK[k.kind] / crew), num(structureHpMax(k.kind))]))}
<h2 id="hauptstuetzpunkt">${T`Hauptstützpunkt`}</h2>
${kit.notes([
      T`Er steht im Startgebiet. Ihr braucht ${ALLIANCE_HQ_MIN_MEMBERS} Mitglieder und die Forschung ${link('allianz/forschung#territory-hq', esc(ALLIANCE_SKILL_MAP.territory_hq.name))}.`,
      T`Das zweite Hauptquartier steht nur im ${link('start#karte', T`2. Gebiet`)}. Dafür braucht ihr ${ALLIANCE_HQ2_MIN_MEMBERS} Mitglieder und zusätzlich die Forschung ${link('allianz/forschung#territory-deadland', esc(ALLIANCE_SKILL_MAP.territory_deadland.name))}.`,
    ])}
<h2 id="totempfahl">${T`Totempfähle`}</h2>
${kit.notes([
      T`Sie vergrößern euer Gebiet. Wie viele ihr bauen dürft, bestimmen die Forschungen ${link('allianz/forschung#territory-totems', esc(ALLIANCE_SKILL_MAP.territory_totems.name))} und ${link('allianz/forschung#territory-ancestors', esc(ALLIANCE_SKILL_MAP.territory_ancestors.name))} und euer Level.`,
      T`Ihr Gebiet muss mit einem Hauptstützpunkt verbunden sein, direkt oder über andere Totempfähle. Reißt die Verbindung ab, ruhen sie.`,
      T`Allianz-Sammelstellen in eurem Gebiet füllen von selbst euer Lager.`,
      T`Im Gebiet einer fremden Allianz kannst du dein Dorf nicht aufstellen.`,
    ])}
<h2 id="dodonest">${T`Dodonest`}</h2>
<p>${T`Das Dodonest steht in eurem eigenen Gebiet und macht die ${link('events/dodo-jagd', T`Dodo-Jagd`)} möglich. Es hat ${DODO_NEST_MAX_LEVEL} Stufen. Mit jeder kann der Dodo zwei Stufen höher steigen, und ein höherer Dodo bringt mehr Beute.`}</p>
<p>${T`Der Anführer kann das Dodonest wieder abbauen, nur nicht während einer Dodo-Jagd. Ihr bekommt die halben Baukosten zurück. Die Stufe des Nests geht verloren, Pause und Dodo-Stufe bleiben.`}</p>
${kit.table(T`Ausbau des Dodonests`, [T`Auf Stufe`, ...RES().map(([, l]) => l)], range(DODO_NEST_MAX_LEVEL - 1).map((l) => { const c = dodoNestUpgradeCost(l)!; return [String(l + 1), ...RES().map(([r]) => num(c[r as 'meat']))]; }))}
<p>${T`Wie andere Allianzen eure Bauwerke angreifen können, steht unter ${link('angriffe#bauwerke', T`Angriffe auf Bauwerke`)}.`}</p>`,
  });
  return rows;
}

export function addAttacks(kit: Kit): void {
  const url = `${kit.root}/angriffe`;
  const link = (path: string, label: string): string => `<a href="${kit.root}/${path}">${label}</a>`;
  const levels = range(maxLevelOf('barricade')).filter((l) => l === 1 || l % 5 === 0);
  const rank = PVP_RANK;
  kit.entry(T`Angriffe`, T`Erklärung`, url, T`Angreifen, spähen und dein Dorf schützen`, T`pvp angriff siedlung dorf spaehen spaeher pluendern beute schutz schild feuerring rangliste verteidigung bauwerke belagerung`);
  kit.add(url, {
    title: T`Angriffe`, section: 'angriffe', lead: T`Andere Dörfer angreifen und das eigene schützen.`,
    body: `${kit.facts([
      [T`Möglich`, T`Ab Signalfeuer ${PVP_MIN_BONFIRE}, für beide Seiten`], [T`Beute`, T`Bis zu ${pct(PVP_LOOT_SHARE)} der ungeschützten Vorräte`],
      [T`Spähen`, T`Kostet ${PVP_SCOUT_COST} Fleisch`], [T`Nach einer Niederlage`, T`${num(PVP_DEFEAT_SHIELD_MS / 60_000)} Minuten Schutz`],
    ])}
<h2>${T`Angreifen`}</h2>
${kit.notes([
      T`Tippe auf der Weltkarte ein fremdes Dorf an und wähle Helden und Soldaten. Mitglieder deiner Allianz kannst du nicht angreifen.`,
      T`Ein Angriff zählt zu deinen ${MAX_HUNT_MARCHES} Trupps. Marsch-Tempo-Items wirken auf Hin- und Rückweg.`,
      T`Bis zur Ankunft kannst du einen Angriff zurückrufen: Tippe deinen Trupp auf der Weltkarte an. Das kostet ein Rückruf-Horn oder, wenn du keins hast, ${RECALL_SAPPHIRES} Saphire.`,
      T`Bekommt das Ziel unterwegs einen Feuerring oder zieht es um, kehrt dein Trupp ohne Kampf zurück.`,
      T`Ein Teil deiner Verluste stirbt. Bei gleich starken Gegnern ist es die Hälfte, je klarer du überlegen bist, desto weniger. Ab ${num(PVP_NO_DEAD_RATIO)}-facher Stärke stirbt niemand. Die übrigen kommen ins ${kit.buildingLink('infirmary', T`Krankenzelt`)}.`,
      T`Als Sieger nimmst du ${pct(PVP_LOOT_SHARE)} der Vorräte mit, die Tresor und Barrikade nicht schützen, höchstens aber so viel, wie dein Trupp tragen kann. Wie viel das ist, steht hier: ${link('truppen', T`Truppen`)}.`,
    ])}
<h2 id="spaehen">${T`Spähen`}</h2>
<p>${T`Schick vorher einen Spähtrupp. Er ist schneller als ein Heer, kostet ${PVP_SCOUT_COST} Fleisch und zeigt dir Soldaten, Helden, Verteidigung und mögliche Beute. Auch beim Spähen erlischt dein eigener Feuerring. Das andere Dorf wird gewarnt.`}</p>
<h2>${T`Dein Dorf schützen`}</h2>
${kit.notes([
      T`Es verteidigen alle Soldaten, die zu Hause sind, und deine drei besten freien Helden. Das gilt auch, wenn du nicht im Spiel bist.`,
      T`Als Verteidiger verlierst du keine Soldaten für immer. Sie werden nur verwundet.`,
      T`Blinkt der Rand des Bildschirms gelb, wirst du ausgespäht. Blinkt er rot, ist ein Angriff unterwegs.`,
      T`Nach einer Niederlage bist du ${num(PVP_DEFEAT_SHIELD_MS / 60_000)} Minuten geschützt.`,
    ])}
${kit.table(T`Barrikade`, [T`Stufe`, T`Verteidigung`, T`Weniger Beute`, T`Weniger Verluste`], levels.map((l) => { const b = pvpBarricade(l); return [String(l), `+${num(b.pct)} %`, `${num(b.lootCutPct)} %`, `${num(b.lossCutPct)} %`]; }))}
${kit.table(T`So viel schützt das Tresorlager`, [T`Stufe`, ...RES().map(([, l]) => l)], levels.map((l) => { const c = calcWarehouseSafeCaps(l); return [String(l), ...RES().map(([k]) => num(c[k as 'meat']))]; }))}
<p>${T`Alle Stufen stehen bei ${kit.buildingLink('barricade')} und ${kit.buildingLink('warehouse')}.`}</p>
<h2 id="feuerring">${T`Feuerring`}</h2>
<p>${T`Solange der Feuerring brennt, kann dich niemand angreifen oder ausspähen. Greifst du selbst an, erlischt er, und du kannst ${num(SHIELD_LOCK_MS / 60_000)} Minuten lang keinen neuen anzünden. Im Bereich des Vulkans wirkt er nicht.`}</p>
${kit.table(T`Feuerringe`, [T`Item`, T`Dauer`, T`Saphire`], Object.entries(SHIELD_ITEMS).map(([id, s]) => [kit.itemLink(id), fmtTime(s.seconds), num(s.sapphires)]))}
<h2 id="bauwerke">${T`Angriffe auf Bauwerke`}</h2>
${kit.notes([
      T`Mit einer Allianz kannst du ab Signalfeuer ${PVP_MIN_BONFIRE} auch ${link('allianz/bauwerke', T`Bauwerke`)} anderer Allianzen angreifen. Euer eigenes Gebiet muss an das Bauwerk grenzen.`,
      T`Ein Sieg senkt die Haltbarkeit um ${pct(SIEGE_DAMAGE_PER_POWER)} der Kampfkraft deines Trupps nach dem Kampf. Bei null ist das Bauwerk zerstört. Beute gibt es nicht.`,
      T`Soldaten in der Besatzung reparieren ihr Bauwerk von selbst: 1.000 Soldaten schaffen einen Punkt je Sekunde.`,
    ])}
<h2 id="rangliste">${T`Die Monatsrangliste`}</h2>
${kit.notes([
      T`Ein Sieg gegen einen gleich starken Spieler bringt ${rank.attackPoints} Punkte, eine gelungene Verteidigung ${rank.defencePoints}. Stärkere Gegner bringen mehr, höchstens ${rank.maxRatio}-mal so viel.`,
      T`Hat der Gegner weniger als ${pct(rank.minRatio)} deiner Kampfkraft, gibt es nichts.`,
      T`Derselbe Gegner zählt einmal in ${num(rank.pairCooldownMs / HOUR)} Stunden und jedes Mal weniger: ${rank.pairShares.map(pct).join(', ')}, danach nichts mehr.`,
      T`Höchstens ${rank.maxPerDay} Siege am Tag zählen. Ein Sieg zählt nur, wenn mindestens ${pct(rank.minHomeShare)} der Soldaten des Gegners zu Hause waren.`,
      T`Jeden Monat beginnt die Rangliste neu. Eine Belohnung gibt es zurzeit nicht, die besten drei des Vormonats bleiben sichtbar.`,
    ])}`,
  });
}
