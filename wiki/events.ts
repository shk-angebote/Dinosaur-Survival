/** Wiki: Events. Zeiten, Stärken und Belohnungen kommen aus den Spielregeln. */
import { BOSS_MARCH_BASE_MS, BOSS_MARCH_MS_PER_TILE, BOSS_RESPAWN_MS, BOSS_SCHEDULE } from '../src/shared/bossRules.ts';
import { CAVE_BATTLE, caveGuardianPower } from '../src/shared/caveBattle.ts';
import { CAVE_SPOTS } from '../src/shared/caveSpots.ts';
import { RALLY_SUPPLY_DAILY, RALLY_SUPPLY_MIN_TROOPS } from '../src/shared/companionRules.ts';
import { CHAMBER_COUNT, chamberAt, chamberLoot, chamberPower, DELVE } from '../src/shared/dinoCaves.ts';
import { DODO_CONFIG, DODO_REWARD, dodoMaxLevel, dodoPersonalReward } from '../src/shared/dodoEvent.ts';
import { DODO_NEST_MAX_LEVEL } from '../src/shared/dodoNest.ts';
import { ALLIANCE_EP_SOURCES } from '../src/shared/allianceLevel.ts';
import { FIRE_RAIN } from '../src/shared/fireRain.ts';
import { HERO_NAMES } from '../src/shared/heroRules.ts';
import { DINO_HUNT_STAMINA_COST } from '../src/shared/huntRules.ts';
import { getDinoSpeciesDisplayMeta } from '../src/shared/i18nWorldAndCombat.ts';
import { RALLY_BASE } from '../src/shared/marchSize.ts';
import { WORLD_RALLY_TARGETS } from '../src/shared/rallyEngine.ts';
import { VOLCANO_BUFF_CAPS, VOLCANO_GARRISON_TIERS, VOLCANO_HERO_BUFF_PROFILES } from '../src/shared/volcanoBuffs.ts';
import { VOLCANO_GUARDIANS, volcanoGuardianPower } from '../src/shared/volcanoGuardians.ts';
import { FIRE_LORD_SKIN_LETHALITY_PCT } from '../src/shared/volcanoLord.ts';
import {
  VOLCANO_BATTLE_DURATION_MS, VOLCANO_BATTLE_HOUR_UTC, VOLCANO_CYCLE_INTERVAL_MS, VOLCANO_FIRST_BATTLE_AFTER_DAYS,
} from '../src/shared/volcanoSchedule.ts';
import { WEEKLY_GOALS, WEEKLY_TIERS, weeklyReward } from '../src/shared/weeklyRules.ts';
import { WORLD_BOSS, worldBossItems } from '../src/shared/worldBossRules.ts';
import { SECOND_ZONE_AFTER_DAYS } from '../src/shared/worldZones.ts';
import { VOLCANO_LOOT } from '../src/server/economyVolcano.ts';
import { SWARM_INTERVAL_MS, SWARM_SHARE } from '../src/server/swarms.ts';
import { fmtTime, num } from './buildings.ts';
import { esc, range, RES, resText, slug, type Kit, type ListRow } from './kit.ts';

const DAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const HOUR = 3_600_000;
/** Weltzeit (UTC) in deutscher Winterzeit; der Test prüft die Uhrzeiten. */
const clock = (utcHour: number): string => `${(utcHour + 1) % 24} Uhr`;
const minutes = (ms: number): string => `${num(ms / 60_000)} Minuten`;
const pct = (share: number): string => `${num(share * 100)} %`;
const SUMMER = 'Alle Uhrzeiten gelten für die deutsche Winterzeit. In der Sommerzeit ist alles eine Stunde später.';
const dinoName = (id: string): string => getDinoSpeciesDisplayMeta(id).name;

export function addEvents(kit: Kit): ListRow[] {
  const root = `${kit.root}/events`;
  const link = (path: string, label: string): string => `<a href="${kit.root}/${path}">${label}</a>`;
  const items = (all: Partial<Record<string, number>>): string =>
    Object.entries(all).filter(([, n]) => n).map(([id, n]) => `${num(n!)} × ${kit.itemLink(id)}`).join(', ');
  const rows: ListRow[] = [];
  /** Legt eine Event-Seite an. `when`: Kurzfassung für die Übersicht. */
  const event = (title: string, when: string, lead: string, words: string, body: string): void => {
    const url = `${root}/${slug(title)}`;
    rows.push({ url, title, info: when });
    kit.entry(title, 'Event', url, when, `${words} event termin belohnung`);
    kit.add(url, { title, lead, section: 'events', crumbs: [['Events', root]], body });
  };

  // ------------------------------------------------------------ Glutregen

  const rainTimes = FIRE_RAIN.startHoursUtc.map(clock).join(' und ');
  event('Glutregen', `Täglich um ${rainTimes}`, 'Zweimal am Tag fallen Glutbrocken auf die Weltkarte. Wer zuerst losschickt, bekommt den Brocken.', 'glutbrocken feuerregen vulkanasche',
    `${kit.facts([
      ['Beginn', `Täglich um ${rainTimes}`], ['Dauer', minutes(FIRE_RAIN.durationMs)],
      ['Brocken je Spieler', `${FIRE_RAIN.chunksPerPlayerAndRain} je Regen`], ['Aufladen', minutes(FIRE_RAIN.salvageMs)],
    ])}
<p>${SUMMER}</p>
<h2>So geht es</h2>
${kit.notes([
      'Tippe auf der Weltkarte einen Glutbrocken an und schick einen Trupp mit mindestens einem Helden oder Soldaten los.',
      'Sobald dein Trupp unterwegs ist, gehört der Brocken dir. Niemand kann ihn dir wegnehmen, auch wenn der Regen vorher endet.',
      `Es fallen ${FIRE_RAIN.baseChunks} Brocken und dazu ${FIRE_RAIN.chunksPerPlayer} für jeden aktiven Spieler, höchstens ${FIRE_RAIN.maxChunks}.`,
    ])}
<h2>Das steckt in einem Brocken</h2>
${kit.table('Inhalt eines Glutbrockens', ['Beute', 'Chance', 'Menge'], [
      ['Stein', 'immer', `so viel wie ${FIRE_RAIN.stoneMinutes} Minuten deiner Produktion, mindestens ${num(FIRE_RAIN.minStone)}`],
      ...Object.entries(FIRE_RAIN.items).map(([id, n]) => [kit.itemLink(id), 'immer', num(n)]),
      ...Object.entries(FIRE_RAIN.chances).map(([id, c]) => [kit.itemLink(id), pct(c), '1']),
    ])}
<p>Vulkanasche gibt es im Glutregen höchstens ${FIRE_RAIN.ashPerDay}-mal am Tag. Mit einem ${kit.buildingLink('stable', 'Stall')} bekommst du zusätzlich ${kit.itemLink('companionEssence')}.</p>`);

  // ------------------------------------------------------------ Dino-Höhlen

  const caveTime = `${DAYS[CAVE_BATTLE.weekday]}, ${clock(CAVE_BATTLE.startHourUtc)}`;
  const guardian = CAVE_BATTLE.guardian;
  event('Dino-Höhlen', `Jeden ${caveTime}`, 'Die Allianzen kämpfen um vier Höhlen. Wer eine gewinnt, darf bis zum nächsten Kampf ihre Kammern räumen.', 'hoehle hoehlenkampf kammern allianz freitag',
    `${kit.facts([
      ['Kampf', `Jeden ${caveTime}`], ['Dauer', minutes(CAVE_BATTLE.durationMs)],
      ['Mitmachen', `Mit Allianz ab Signalfeuer ${CAVE_BATTLE.minBonfire}`], ['Ort', '2. Gebiet der Weltkarte'],
    ])}
<p>${SUMMER} Der erste Kampf kommt am ersten Freitag, nachdem sich das 2. Gebiet geöffnet hat, also frühestens ${SECOND_ZONE_AFTER_DAYS} Tage nach dem Start der Welt.</p>
<h2>Der Kampf um die Höhle</h2>
${kit.notes([
      `Am Anfang sitzen Wächter in jeder Höhle. Sie sind so stark wie ein ${link(`dinos/${slug(dinoName(guardian.species))}`, dinoName(guardian.species))} Stufe ${guardian.level}: ${num(caveGuardianPower(false))} Kampfkraft.`,
      'Du greifst allein an oder startest eine Rallye mit deiner Allianz. Sitzt deine Allianz schon drin, verstärkst du sie mit deinem Trupp.',
      'Die Uhr läuft, solange deine Allianz drin sitzt. Mehrere Zeiten an derselben Höhle zählen zusammen. Am Ende gewinnt die längste Zeit. Bei Gleichstand gewinnt, wer am Schluss drin sitzt.',
      `Eine Allianz darf ${CAVE_BATTLE.maxCaves === 1 ? 'eine Höhle' : `${CAVE_BATTLE.maxCaves} Höhlen`} besetzen. ${CAVE_BATTLE.maxCavesReigning === 2 ? 'Zwei' : CAVE_BATTLE.maxCavesReigning} sind es nur, wenn ihr schon in der Vorwoche eine hattet.`,
      `Kämpfst du mit, erlischt dein ${link('angriffe#feuerring', 'Feuerring')}.`,
    ])}
<h2>Die zehn Kammern</h2>
<p>Hinein darf, wer beim Ende des Kampfs schon in der Siegerallianz war und noch dabei ist. Jedes Mitglied räumt seine eigenen Kammern, der Reihe nach und jede einmal bis zum nächsten Kampf.</p>
${kit.notes([
      `Ein Zug kostet ${DINO_HUNT_STAMINA_COST} Ausdauer, egal wie viele Kammern du dir vornimmst. Jede Kammer dauert ${num(DELVE.chamberMs / 1000)} Sekunden.`,
      `Ist dein Trupp mindestens so stark wie die Bewohner, gewinnst du sicher. Ab ${num((DELVE.unhurtRatio - 1) * 100)} % mehr wird niemand verletzt. Mit halber Stärke oder weniger hast du keine Chance.`,
      `Verletzte helfen in der nächsten Kammer nicht mehr mit. Scheitert der Zug, kommt etwa ${DELVE.failLoss === 0.25 ? 'jeder vierte Soldat' : `${pct(DELVE.failLoss)} des Trupps`} verwundet heim. Gefallene gibt es nicht, und die Beute der geschafften Kammern behältst du.`,
    ])}
${kit.table('Bewohner der Kammern', ['Kammer', 'Bewohner', 'Kampfkraft'], range(CHAMBER_COUNT).map((n) => {
      const c = chamberAt(n);
      return [String(n), `${esc(dinoName(c.species.id))}, Stufe ${c.level}${c.treasure ? ' (Schatzkammer)' : ''}`, num(chamberPower(n))];
    }), 1)}
<h2>Beute je Höhle</h2>
<p>Jede Höhle hat andere Schätze. Die Beute gibt es für jede Kammer einmal.</p>
${CAVE_SPOTS.map((cave) => `<h3>${esc(cave.name)}</h3>
${kit.table(`Beute: ${cave.name}`, ['Kammer', 'Beute'], range(CHAMBER_COUNT).map((n) => [String(n), items(chamberLoot(cave.id, n))]), 1)}`).join('\n')}`);

  // ------------------------------------------------------------ Weltboss

  const wb = WORLD_BOSS;
  const bossEnd = wb.startHour + wb.lengthMs / HOUR;
  const bossTime = `${DAYS[wb.startDay]}, ${clock(wb.startHour)}`;
  const endTime = `${DAYS[(wb.startDay + Math.floor(bossEnd / 24)) % 7]}, ${clock(bossEnd % 24)}`;
  let from = 1;
  const places = wb.places.map((p) => {
    const label = from === p.upTo ? `Platz ${from}` : `Platz ${from} bis ${p.upTo}`;
    const long = from <= wb.longSpeedupUpTo ? '1' : '–';
    from = p.upTo + 1;
    return [label, num(p.sapphires), p.goldenBones ? num(p.goldenBones) : '–', p.speedups ? num(p.speedups) : '–', long];
  });
  event('Weltboss', `Jedes Wochenende ab ${bossTime}`, 'Am Wochenende kämpfen alle Spieler einer Welt gemeinsam gegen denselben T-Rex.', 't rex tyrannosaurus boss wochenende schaden rangliste',
    `${kit.facts([
      ['Beginn', bossTime], ['Ende', endTime],
      ['Mitmachen', `Ab Signalfeuer ${wb.minBonfire}`], ['Angriffe', `${wb.attacksPerPlayer} je Spieler`],
    ])}
<p>${SUMMER}</p>
<h2>So läuft der Kampf</h2>
${kit.notes([
      `Der Marsch dauert für jeden ${minutes(wb.marchMs)} hin und ebenso lange zurück. Es ist also egal, wo dein Dorf steht.`,
      'Je stärker dein Trupp, desto mehr Schaden macht er. Ist er viel stärker als der übliche Trupp der Welt, wächst der Schaden nur noch langsam. So bleibt der Kampf für alle spannend.',
      `Niemand stirbt. Je Angriff werden höchstens ${pct(wb.woundedShare)} deiner Soldaten verwundet, und nie mehr, als im ${kit.buildingLink('infirmary', 'Krankenzelt')} Platz haben.`,
      `Kein Spieler kann mehr als ${pct(wb.maxShare)} des Lebens allein abziehen. Beide Charaktere eines Kontos zählen dabei zusammen.`,
      'Ist der Boss besiegt, geht der Kampf bis zum Ende weiter. Weitere Angriffe zählen noch für deine Belohnung.',
    ])}
<h2>Belohnung für deinen Schaden</h2>
<p>Die Rohstoffe richten sich nach deiner eigenen Produktion. Die Menge gibt es von jeder Sorte, mindestens aber die angegebene Zahl.</p>
${kit.table('Schadensstufen', ['Stufe', 'Ab Schaden', 'Produktion', 'Mindestens', 'Goldene Knochen', 'Splitter blau', 'Splitter lila', 'Splitter gold'], range(wb.personal.maxTier).map((tier) => {
      const it = worldBossItems({ tier, place: 0, goldenBones: Math.floor(tier / wb.personal.tiersPerBone), speedups: 0 }, 0);
      return [String(tier), num(wb.personal.base * 2 ** (tier - 1)), fmtTime(tier * wb.personal.minutesPerTier * 60), num(tier * wb.personal.minEachPerTier),
        ...['goldenBones', 'hero_shard_rare', 'hero_shard_epic', 'hero_shard_legendary'].map((id) => (it[id] ? num(it[id]) : '–'))];
    }))}
<h2>Belohnung für deinen Platz</h2>
${kit.table('Platzbelohnungen', ['Platz', 'Saphire', 'Goldene Knochen', 'Beschleuniger 1 Std.', 'Beschleuniger 24 Std.'], places)}
<p>Die Sorte des 24-Stunden-Beschleunigers wechselt jede Woche. Machen weniger als ${wb.halfPlacesBelow} Spieler mit, gibt es von Saphiren, Knochen und kurzen Beschleunigern die Hälfte.</p>
<h2>Für Allianzen und für den Sieg</h2>
${kit.notes([
      `Für die Allianz zählen die ${wb.alliance.fighters} besten Kämpfer, mindestens ${wb.alliance.minFighters} müssen es sein. Jeder Kämpfer der besten drei Allianzen bekommt ${wb.alliance.places.map((p) => num(p.sapphires)).join(', ').replace(/, (\d+)$/, ' oder $1')} Saphire, auf Platz 1 dazu einen Goldenen Knochen.`,
      `Wird der Boss besiegt, bekommt jeder mit mindestens ${wb.defeat.minAttacks} Angriffen zusätzlich ${num(wb.defeat.sapphires)} Saphire, ${num(wb.defeat.goldenBones)} Goldene Knochen und Rohstoffe für ${wb.defeat.minutes} Minuten Produktion.`,
      `Mit einem ${kit.buildingLink('stable', 'Stall')} gibt es außerdem Gegenstände für deine ${link('begleiter', 'Begleiter')}.`,
    ])}`);

  // ------------------------------------------------------------ Vulkan

  const weeks = num(VOLCANO_CYCLE_INTERVAL_MS / (7 * 24 * HOUR));
  const guard = (place: keyof typeof VOLCANO_GUARDIANS): string => `${num(volcanoGuardianPower(place))} Kampfkraft (wie ${dinoName(VOLCANO_GUARDIANS[place].species)}, Stufe ${VOLCANO_GUARDIANS[place].level})`;
  const top = VOLCANO_GARRISON_TIERS.at(-1)!;
  event('Vulkan', `Alle ${weeks} Wochen am Samstag um ${clock(VOLCANO_BATTLE_HOUR_UTC)}`, 'Die große Schlacht um die Mitte der Karte. Der Sieger stellt den Feuerfürsten.', 'vulkanschlacht feuerfuerst zitadelle caldera kaldera dinonest dinonester schwarm',
    `${kit.facts([
      ['Beginn', `Samstag, ${clock(VOLCANO_BATTLE_HOUR_UTC)}`], ['Ende', clock(VOLCANO_BATTLE_HOUR_UTC + VOLCANO_BATTLE_DURATION_MS / HOUR)],
      ['Wie oft', `Alle ${weeks} Wochen`], ['Zum ersten Mal', `Am ersten Samstag nach ${VOLCANO_FIRST_BATTLE_AFTER_DAYS} Tagen`],
    ])}
<p>${SUMMER}</p>
<h2>So gewinnt ihr</h2>
${kit.notes([
      `Zuerst müsst ihr die Wächter besiegen: ${esc(guard('volcano'))}. Dafür braucht es meist eine Rallye.`,
      'Danach zählt die Zeit. Jede Minute, in der deine Seite im Vulkan sitzt, wird addiert. Deine Seite ist deine Allianz. Ohne Allianz kämpfst du für dich allein.',
      'Am Ende gewinnt die längste Zeit. Bei Gleichstand gewinnt, wer am Schluss drin sitzt.',
      'Mitglieder der Allianz greifen die eigene Besatzung nicht an, sondern füllen sie auf. Verluste treffen alle in der Besatzung im gleichen Verhältnis.',
      'Nach der Schlacht gehen alle Truppen heim.',
      `Für jeden gewonnenen Angriff auf den Vulkan gibt es ${resText(VOLCANO_LOOT.resources)}, dazu ${items(VOLCANO_LOOT.items)}.`,
    ])}
<h2>Die vier Dinonester</h2>
<p>Rund um den Vulkan liegen vier Dinonester. Ihr könnt sie während der Schlacht ebenso einnehmen. Die Wächter dort haben ${esc(guard('nest'))}.</p>
<p>Gehört ein Nest einer anderen Seite als der Vulkan, schickt es alle ${SWARM_INTERVAL_MS / 1000} Sekunden einen Dinoschwarm. Jeder Schwarm verwundet einen Soldaten je ${num(1 / SWARM_SHARE)} Plätze der Besatzung. Haltet deshalb auch die Nester.</p>
<h2 id="feuerfuerst">Der Feuerfürst</h2>
${kit.notes([
      'Gewinnt eine Allianz, wählt ihr Anführer einmal ein Mitglied zum Feuerfürsten. Bis dahin trägt er den Titel selbst. Gewinnt ein Spieler ohne Allianz, wird er es selbst.',
      'Der Feuerfürst hat 15 % mehr Kampfkraft am Vulkan, bis die nächste Schlacht vorbei ist.',
      `Er kann seinen Trupp als Magmadrachen zeigen. Das gibt ihm überall ${num(FIRE_LORD_SKIN_LETHALITY_PCT)} % mehr Kampfkraft. Sein Dorf kann er als Lava-Zitadelle zeigen, das ist nur Schmuck.`,
    ])}
<h2>Boni für die Siegerseite</h2>
<p>Die Sieger bekommen bis zur nächsten Schlacht mehr Rohstoffe aus ihren Gebäuden und schnellere Märsche. Wie viel, hängt von den Soldaten und Helden ab, die im Vulkan saßen. Es zählt der beste Stand während der Schlacht. Mehr als ${VOLCANO_BUFF_CAPS.maxResourceProdPct} % Rohstoffe und ${VOLCANO_BUFF_CAPS.maxTroopSpeedPct} % Marschtempo sind nicht möglich.</p>
${kit.table('Bonus durch Soldaten im Vulkan', ['Soldaten', 'Rohstoffe', 'Marschtempo'], VOLCANO_GARRISON_TIERS.filter((t) => t.tier > 0).map((t) => [`ab ${num(t.minTroops)}`, `+${t.resourceProdPct} %`, `+${t.troopSpeedPct} %`]))}
<p>Dazu kommt ein kleiner Bonus je nach Truppenart. Mehr als ${num(top.minTroops)} Soldaten machen die Besatzung stärker, die Stufe steigt aber nicht weiter.</p>
${kit.table('Bonus durch Helden im Vulkan', ['Held', 'Rohstoffe', 'Marschtempo'], [
      ...VOLCANO_HERO_BUFF_PROFILES.map((h) => [link(`helden/${slug(HERO_NAMES[h.heroId])}`, esc(HERO_NAMES[h.heroId])), h.resourceProdPct ? `+${h.resourceProdPct} %` : '–', h.troopSpeedPct ? `+${h.troopSpeedPct} %` : '–']),
    ])}`);

  // ------------------------------------------------------------ Boss-Dinos

  const bosses = BOSS_SCHEDULE.map((b) => ({ ...b, target: WORLD_RALLY_TARGETS.find((t) => t.targetId === b.typeId)! }));
  event('Boss-Dinos', 'Immer auf der Karte, nur mit einer Allianz-Rallye', 'Fünf besonders starke Dinos, die du nur gemeinsam mit deiner Allianz besiegen kannst.', `rallye rally titan ${bosses.map((b) => b.target.targetName).join(' ')}`,
    `<h2>Alle Bosse</h2>
${kit.table('Boss-Dinos', ['Boss', 'Stufe', 'Kampfkraft', 'Auf der Karte', 'Ab Tag'], bosses.map((b) => [esc(b.target.targetName), String(b.target.level), num(b.target.power), num(b.count), num(b.unlockDay)]))}
<p>„Ab Tag“ zählt ab dem Start der Welt. Ein besiegter Boss taucht nach ${minutes(BOSS_RESPAWN_MS)} an einer anderen Stelle wieder auf.</p>
<h2>Beute</h2>
<p>Das ist die Beute für die ganze Rallye. Sie wird danach aufgeteilt, wie stark der Trupp jedes Teilnehmers ist.</p>
${kit.table('Beute der Boss-Dinos', ['Boss', ...RES.map(([, l]) => l)], bosses.map((b) => [esc(b.target.targetName), ...RES.map(([k]) => num(b.target.rewardResources[k as 'meat']))]))}
<p>Mit einem ${kit.buildingLink('stable', 'Stall')} bekommst du für bis zu ${RALLY_SUPPLY_DAILY} Siege am Tag auch Material für deine Begleiter, wenn du mindestens ${RALLY_SUPPLY_MIN_TROOPS} Soldaten mitschickst. Die Allianz bekommt ${num(ALLIANCE_EP_SOURCES.boss.unitEp)} ${link('allianz#level', 'Allianz-EP')}.</p>
<h2 id="rallye">So geht eine Rallye</h2>
${kit.notes([
      'Ein Mitglied startet die Rallye und wählt, wie lange gesammelt wird: 1, 3 oder 5 Minuten.',
      'Die anderen treten bei. Ihre Trupps laufen erst zum Dorf des Starters. Wer nicht rechtzeitig ankommt, läuft wieder heim und bekommt nichts.',
      'Es müssen mindestens zwei mitmachen. Bleibt der Starter allein, findet kein Kampf statt.',
      `In eine Rallye passen ohne Forschung ${num(RALLY_BASE)} Soldaten.`,
      `Der gemeinsame Marsch dauert ${BOSS_MARCH_BASE_MS / 1000} Sekunden und dazu eine halbe Sekunde je Feld Entfernung.`.replace('eine halbe Sekunde', BOSS_MARCH_MS_PER_TILE === 500 ? 'eine halbe Sekunde' : `${BOSS_MARCH_MS_PER_TILE / 1000} Sekunden`),
      'Vom Starter zählen alle passenden Fähigkeiten seiner drei Helden. Von den vier Mitstreitern mit den stärksten ersten Helden zählt je eine Fähigkeit.',
      'Greifen mehrere Rallyes denselben Boss an, bekommt ihn die erste, die siegt. Die anderen drehen ohne Kampf um.',
      'Ihr gewinnt, wenn ihr mindestens so stark seid wie der Boss. Bei einem Sieg fallen 5 bis 15 % der Soldaten aus, bei einer Niederlage 35 bis 60 %. Davon sterben etwa 30 %, die übrigen kommen ins Krankenzelt.',
    ])}`);

  // ------------------------------------------------------------ Dodo-Jagd

  const reward = DODO_REWARD;
  const [half, quarter] = reward.fade;
  event('Dodo-Jagd', `Startet die Allianz selbst, danach ${num(DODO_CONFIG.cooldownMs / HOUR)} Stunden Pause`, 'Ein Event für die ganze Allianz: In 30 Minuten macht ihr dem Dodo so viel Schaden wie möglich.', 'dodo dodonest allianz runenstein schaden',
    `${kit.facts([
      ['Start', 'Anführer oder Vize-Anführer'], ['Dauer', minutes(DODO_CONFIG.durationMs)],
      ['Pause danach', `${num(DODO_CONFIG.cooldownMs / HOUR)} Stunden`], ['Voraussetzung', link('allianz/bauwerke#dodonest', 'Dodonest')],
    ])}
<h2>So geht es</h2>
${kit.notes([
      `Jedes Mitglied darf je Event eine eigene ${link('events/boss-dinos#rallye', 'Rallye')} starten und beliebig vielen anderen beitreten, solange es Trupps frei hat.`,
      'Jeder Trupp macht so viel Schaden, wie er Kampfkraft hat. Der Dodo lässt sich nicht endgültig besiegen, es zählt nur der Schaden.',
      'Deine Soldaten können verwundet werden, sterben aber nicht.',
      `Macht ihr zusammen mindestens ${num(reward.alliance.minTotalDamage)} Schaden, steigt der Dodo eine Stufe. Höchstens doppelt so hoch wie euer Dodonest, also bis Stufe ${dodoMaxLevel(DODO_NEST_MAX_LEVEL)}.`.replace('doppelt so hoch', DODO_CONFIG.maxLevelPerNestLevel === 2 ? 'doppelt so hoch' : `${DODO_CONFIG.maxLevelPerNestLevel}-mal so hoch`),
    ])}
<h2>Deine Belohnung</h2>
<p>Je ${num(reward.stepDamage)} Schaden erreichst du eine Schadensstufe. Die Tabelle gilt für Dodo-Stufe 1. Jede Dodo-Stufe darüber bringt ${reward.levelBonusPct} % mehr Rohstoffe und Helden-XP.</p>
${kit.table('Belohnung nach Schaden', ['Dein Schaden', ...RES.map(([, l]) => l), 'Helden-XP', 'Goldene Knochen', 'Runensteine'], [1, 5, 10, 20, 30, 60, 100].map((tier) => {
      const damage = tier * reward.stepDamage;
      const r = dodoPersonalReward(damage, 1);
      return [num(damage), ...RES.map(([k]) => num(r.resources[k as 'meat'] ?? 0)), num(r.items.heroXp), num(r.items.goldenBones), num(r.items.dodoEssence)];
    }))}
<p>Ab Schadensstufe ${half.fromTier} zählt jede weitere nur noch ${half.share === 0.5 ? 'halb' : `zu ${pct(half.share)}`}, ab Stufe ${quarter.fromTier} nur noch zu ${pct(quarter.share)}. Je Event gibt es höchstens ${reward.goldenBones.maxPerEvent} × ${kit.itemLink('goldenBones')} und ${reward.runestones.maxPerEvent} × ${kit.itemLink('dodoEssence')}.</p>
<h2>Belohnung für die Allianz</h2>
<p>Ab ${num(reward.alliance.minTotalDamage)} Schaden aller zusammen kommen je Dodo-Stufe ${resText(reward.alliance.resourcesPerLevel)} ins Allianz-Lager, soweit Platz ist. Dazu gibt es ${num(ALLIANCE_EP_SOURCES.dodo.unitEp)} ${link('allianz#level', 'Allianz-EP')}.</p>`);

  // ------------------------------------------------------------ Wochenziele

  const none = { meat: 0, wood: 0, stone: 0, fur: 0 };
  event('Wochenziele', `Jede Woche neu, ab Montag um ${clock(0)}`, 'Sechs Ziele für jede Woche. Je mehr du schaffst, desto besser die Belohnung.', 'woche aufgaben ziele quest',
    `<p>Eine neue Woche beginnt jeden Montag um ${clock(0)}. Dann fangen alle Ziele bei null an. Hol deine Belohnungen vorher ab. ${SUMMER.replace('Alle Uhrzeiten gelten', 'Die Uhrzeit gilt').replace('ist alles', 'ist es')}</p>
<h2>Die Ziele</h2>
${kit.table('Wochenziele', ['Ziel', 'Anzahl'], WEEKLY_GOALS.map((g) => [esc(g.text), num(g.target)]))}
<h2>Die Belohnungen</h2>
<p>Die Rohstoffe richten sich nach deiner eigenen Produktion. Die Menge gibt es von jeder Sorte, mindestens aber die angegebene Zahl.</p>
${kit.table('Belohnungen der Wochenziele', ['Erledigte Ziele', 'Produktion', 'Mindestens', 'Saphire', 'Items'], WEEKLY_TIERS.map((t, i) => {
      const { [`speedup_general_8h`]: weekly, ...fixed } = weeklyReward(i, none, WEEK_OF_GENERAL)!.items;
      return [num(t.points), fmtTime(t.minutes * 60), num(t.minEach), t.sapphires ? num(t.sapphires) : '–', `${items(fixed)}${weekly ? ', 1 × Beschleuniger (8 Std.), jede Woche eine andere Sorte' : ''}`];
    }), 4)}
<p>Mit einem ${kit.buildingLink('stable', 'Stall')} bekommst du zusätzlich Gegenstände für deine ${link('begleiter', 'Begleiter')}. Ziel 6 geht nur mit einer ${link('allianz', 'Allianz')}, für die letzte Belohnung brauchst du also eine.</p>`);

  // ------------------------------------------------------------ Übersicht

  const order = ['Glutregen', 'Wochenziele', 'Weltboss', 'Dino-Höhlen', 'Boss-Dinos', 'Dodo-Jagd', 'Vulkan'];
  rows.sort((a, b) => order.indexOf(a.title) - order.indexOf(b.title));
  kit.entry('Events', 'Übersicht', root, 'Alle Events und ihre Zeiten', 'kalender termine zeiten uhrzeit');
  kit.add(root, {
    title: 'Events', section: 'events', lead: 'Was wann los ist und was es zu holen gibt.',
    body: `${kit.list(rows)}
<p>${SUMMER} Im Spiel zeigt dir der Kalender im Events-Fenster die nächsten Termine mit Restzeit. Verschieben wir einmal einen Termin, steht es dort.</p>
<p>Einige Events finden in Gebieten statt, die sich erst später öffnen. Mehr dazu: ${link('start#karte', 'Die Gebiete der Weltkarte')}.</p>`,
  });
  return rows;
}

/** Eine Woche, in der der Beschleuniger der Wochenziele der allgemeine ist. */
const WEEK_OF_GENERAL = range(5).find((w) => weeklyReward(1, { meat: 0, wood: 0, stone: 0, fur: 0 }, w)!.items.speedup_general_8h)!;
