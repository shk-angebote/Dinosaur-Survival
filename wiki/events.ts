/** Wiki: Events. Zeiten, Stärken und Belohnungen kommen aus den Spielregeln. */
import { BOSS_MARCH_BASE_MS, BOSS_MARCH_MS_PER_TILE, BOSS_RESPAWN_MS, BOSS_SCHEDULE } from '../src/shared/bossRules.ts';
import { CAVE_BATTLE, caveGuardianPower } from '../src/shared/caveBattle.ts';
import { CAVE_SPOTS } from '../src/shared/caveSpots.ts';
import { RALLY_SUPPLY_DAILY, RALLY_SUPPLY_MIN_TROOPS } from '../src/shared/companionRules.ts';
import { CHAMBER_COUNT, chamberAt, chamberLoot, chamberPower, DELVE } from '../src/shared/dinoCaves.ts';
import { DODO_CONFIG, DODO_REWARD, dodoMaxLevel, dodoPersonalReward } from '../src/shared/dodoEvent.ts';
import { DODO_PLAN } from '../src/shared/dodoPlan.ts';
import { DODO_NEST_MAX_LEVEL } from '../src/shared/dodoNest.ts';
import { ALLIANCE_EP_SOURCES } from '../src/shared/allianceLevel.ts';
import { FIRE_RAIN } from '../src/shared/fireRain.ts';
import { HERO_NAMES } from '../src/shared/heroRules.ts';
import { DINO_HUNT_STAMINA_COST } from '../src/shared/huntRules.ts';
import { getHeroDisplayName } from '../src/shared/i18n.ts';
import { getDinoSpeciesDisplayMeta } from '../src/shared/i18nWorldAndCombat.ts';
import { RALLY_BASE } from '../src/shared/marchSize.ts';
import { RALLY_AUTO_MS } from '../src/shared/rallyAuto.ts';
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
import { FULL_RALLY } from './army.ts';
import { fmtTime } from './buildings.ts';
import { both, num, T, tr } from './i18n.ts';
import { esc, range, RES, resText, slug, type Kit, type ListRow } from './kit.ts';

const DAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const HOUR = 3_600_000;
/** Weltzeit (UTC) in deutscher Winterzeit; der Test prüft die Uhrzeiten. */
const clock = (utcHour: number): string => T`${(utcHour + 1) % 24} Uhr`;
const minutes = (ms: number): string => T`${num(ms / 60_000)} Minuten`;
const pct = (share: number): string => `${num(share * 100)} %`;
const summer = (): string => T`Alle Uhrzeiten gelten für die deutsche Winterzeit. In der Sommerzeit ist alles eine Stunde später.`;
const dinoName = (id: string): string => getDinoSpeciesDisplayMeta(id).name;

/** Richtwert: Signalfeuer, bei dem 2 bis 5 ähnlich starke Spieler den Boss schaffen (gerechnet für 0.32.0, tests/bossStrength.test.ts). Bei neuen Boss-Stärken anpassen. */
export const BOSS_GUIDE: Record<string, number> = { boss_alpha_raptor: 10, boss_obsidian_stego: 15, boss_magma_ankylo: 20, titan_spino_caldera: 25, titan_ash_rex: 25 };

export function addEvents(kit: Kit): ListRow[] {
  const root = `${kit.root}/events`;
  const link = (path: string, label: string): string => `<a href="${kit.root}/${path}">${label}</a>`;
  const items = (all: Partial<Record<string, number>>): string =>
    Object.entries(all).filter(([, n]) => n).map(([id, n]) => `${num(n!)} × ${kit.itemLink(id)}`).join(', ');
  const rows: ListRow[] = [];
  /** Legt eine Event-Seite an. `when`: Kurzfassung für die Übersicht. */
  const event = (id: string, title: string, when: string, lead: string, words: string, body: string): void => {
    const url = `${root}/${id}`;
    rows.push({ url, title, info: when });
    kit.entry(title, T`Event`, url, when, T`${words} event termin belohnung`);
    kit.add(url, { title, lead, section: 'events', crumbs: [[T`Events`, root]], body });
  };

  // ------------------------------------------------------------ Glutregen

  const rainTimes = both(FIRE_RAIN.startHoursUtc.map(clock));
  event('glutregen', T`Glutregen`, T`Täglich um ${rainTimes}`, T`Zweimal am Tag fallen Glutbrocken auf die Weltkarte. Wer zuerst losschickt, bekommt den Brocken.`, T`glutbrocken feuerregen vulkanasche`,
    `${kit.facts([
      [T`Beginn`, T`Täglich um ${rainTimes}`], [T`Dauer`, minutes(FIRE_RAIN.durationMs)],
      [T`Brocken je Spieler`, T`${FIRE_RAIN.chunksPerPlayerAndRain} je Regen`], [T`Aufladen`, minutes(FIRE_RAIN.salvageMs)],
    ])}
<p>${summer()}</p>
<h2>${T`So geht es`}</h2>
${kit.notes([
      T`Tippe auf der Weltkarte einen Glutbrocken an und schick einen Trupp mit mindestens einem Helden oder Soldaten los.`,
      T`Sobald dein Trupp unterwegs ist, gehört der Brocken dir. Niemand kann ihn dir wegnehmen, auch wenn der Regen vorher endet.`,
      T`Es fallen ${FIRE_RAIN.baseChunks} Brocken und dazu ${FIRE_RAIN.chunksPerPlayer} für jeden aktiven Spieler, höchstens ${FIRE_RAIN.maxChunks}.`,
    ])}
<h2>${T`Das steckt in einem Brocken`}</h2>
${kit.table(T`Inhalt eines Glutbrockens`, [T`Beute`, T`Chance`, T`Menge`], [
      [T`Stein`, T`immer`, T`so viel wie ${FIRE_RAIN.stoneMinutes} Minuten deiner Produktion, mindestens ${num(FIRE_RAIN.minStone)}`],
      ...Object.entries(FIRE_RAIN.items).map(([id, n]) => [kit.itemLink(id), T`immer`, num(n)]),
      ...Object.entries(FIRE_RAIN.chances).map(([id, c]) => [kit.itemLink(id), pct(c), '1']),
    ])}
<p>${T`Vulkanasche gibt es im Glutregen höchstens ${FIRE_RAIN.ashPerDay}-mal am Tag. Mit einem ${kit.buildingLink('stable', T`Stall`)} bekommst du zusätzlich ${kit.itemLink('companionEssence')}.`}</p>`);

  // ------------------------------------------------------------ Dino-Höhlen

  const caveTime = `${tr(DAYS[CAVE_BATTLE.weekday])}, ${clock(CAVE_BATTLE.startHourUtc)}`;
  const guardian = CAVE_BATTLE.guardian;
  event('dino-hoehlen', T`Dino-Höhlen`, T`Jeden ${caveTime}`, T`Die Allianzen kämpfen um vier Höhlen. Wer eine gewinnt, darf bis zum nächsten Kampf ihre Kammern räumen.`, T`hoehle hoehlenkampf kammern allianz freitag`,
    `${kit.facts([
      [T`Kampf`, T`Jeden ${caveTime}`], [T`Dauer`, minutes(CAVE_BATTLE.durationMs)],
      [T`Mitmachen`, T`Mit Allianz ab Signalfeuer ${CAVE_BATTLE.minBonfire}`], [T`Ort`, T`2. Gebiet der Weltkarte`],
    ])}
<p>${T`${summer()} Der erste Kampf kommt am ersten Freitag, nachdem sich das 2. Gebiet geöffnet hat, also frühestens ${SECOND_ZONE_AFTER_DAYS} Tage nach dem Start der Welt.`}</p>
<h2>${T`Der Kampf um die Höhle`}</h2>
${kit.notes([
      T`Am Anfang sitzen Wächter in jeder Höhle. Sie sind so stark wie ein ${kit.dinoLink(guardian.species)} Stufe ${guardian.level}: ${num(caveGuardianPower(false))} Kampfkraft.`,
      T`Du greifst allein an oder startest eine Rallye mit deiner Allianz. Sitzt deine Allianz schon drin, verstärkst du sie mit deinem Trupp.`,
      T`Die Uhr läuft, solange deine Allianz drin sitzt. Mehrere Zeiten an derselben Höhle zählen zusammen. Am Ende gewinnt die längste Zeit. Bei Gleichstand gewinnt, wer am Schluss drin sitzt.`,
      T`Eine Allianz darf eine Höhle besetzen. Zwei sind es nur, wenn ihr schon in der Vorwoche eine hattet.`,
      T`Kämpfst du mit, erlischt dein ${link('angriffe#feuerring', T`Feuerring`)}.`,
    ])}
<h2>${T`Die zehn Kammern`}</h2>
<p>${T`Hinein darf, wer beim Ende des Kampfs schon in der Siegerallianz war und noch dabei ist. Jedes Mitglied räumt seine eigenen Kammern, der Reihe nach und jede einmal bis zum nächsten Kampf.`}</p>
${kit.notes([
      T`Ein Zug kostet ${DINO_HUNT_STAMINA_COST} Ausdauer, egal wie viele Kammern du dir vornimmst. Jede Kammer dauert ${num(DELVE.chamberMs / 1000)} Sekunden.`,
      T`Ist dein Trupp mindestens so stark wie die Bewohner, gewinnst du sicher. Ab ${num((DELVE.unhurtRatio - 1) * 100)} % mehr wird niemand verletzt. Mit halber Stärke oder weniger hast du keine Chance.`,
      T`Verletzte helfen in der nächsten Kammer nicht mehr mit. Scheitert der Zug, kommen etwa ${pct(DELVE.failLoss)} des Trupps verwundet heim. Gefallene gibt es nicht, und die Beute der geschafften Kammern behältst du.`,
    ])}
${kit.table(T`Bewohner der Kammern`, [T`Kammer`, T`Gegner`, T`Kampfkraft`], range(CHAMBER_COUNT).map((n) => {
      const c = chamberAt(n);
      return [String(n), `${T`${esc(dinoName(c.species.id))}, Stufe ${c.level}`}${c.treasure ? ` (${T`Schatzkammer`})` : ''}`, num(chamberPower(n))];
    }), 1)}
<h2>${T`Beute je Höhle`}</h2>
<p>${T`Jede Höhle hat andere Schätze. Die Beute gibt es für jede Kammer einmal.`}</p>
${CAVE_SPOTS.map((cave) => `<h3>${esc(tr(cave.name))}</h3>
${kit.table(T`Beute: ${tr(cave.name)}`, [T`Kammer`, T`Beute`], range(CHAMBER_COUNT).map((n) => [String(n), items(chamberLoot(cave.id, n))]), 1)}`).join('\n')}`);

  // ------------------------------------------------------------ Weltboss

  const wb = WORLD_BOSS;
  const bossEnd = wb.startHour + wb.lengthMs / HOUR;
  const bossTime = `${tr(DAYS[wb.startDay])}, ${clock(wb.startHour)}`;
  const endTime = `${tr(DAYS[(wb.startDay + Math.floor(bossEnd / 24)) % 7])}, ${clock(bossEnd % 24)}`;
  let from = 1;
  const places = wb.places.map((p) => {
    const label = from === p.upTo ? T`Platz ${from}` : T`Platz ${from} bis ${p.upTo}`;
    const long = from <= wb.longSpeedupUpTo ? '1' : '–';
    from = p.upTo + 1;
    return [label, num(p.sapphires), p.goldenBones ? num(p.goldenBones) : '–', p.speedups ? num(p.speedups) : '–', long];
  });
  event('weltboss', T`Weltboss`, T`Jedes Wochenende ab ${bossTime}`, T`Am Wochenende kämpfen alle Spieler einer Welt gemeinsam gegen denselben T-Rex.`, T`t rex tyrannosaurus boss wochenende schaden rangliste`,
    `${kit.facts([
      [T`Beginn`, bossTime], [T`Ende`, endTime],
      [T`Mitmachen`, T`Ab Signalfeuer ${wb.minBonfire}`], [T`Angriffe`, T`${wb.attacksPerPlayer} je Spieler`],
    ])}
<p>${summer()}</p>
<h2>${T`So läuft der Kampf`}</h2>
${kit.notes([
      T`Der Marsch dauert für jeden ${minutes(wb.marchMs)} hin und ebenso lange zurück. Es ist also egal, wo dein Dorf steht.`,
      T`Je stärker dein Trupp, desto mehr Schaden macht er. Ist er viel stärker als der übliche Trupp der Welt, wächst der Schaden nur noch langsam. So bleibt der Kampf für alle spannend.`,
      T`Niemand stirbt. Je Angriff werden höchstens ${pct(wb.woundedShare)} deiner Soldaten verwundet, und nie mehr, als im ${kit.buildingLink('infirmary', T`Krankenzelt`)} Platz haben.`,
      T`Kein Spieler kann mehr als ${pct(wb.maxShare)} des Lebens allein abziehen. Beide Charaktere eines Kontos zählen dabei zusammen.`,
      T`Ist der Boss besiegt, geht der Kampf bis zum Ende weiter. Weitere Angriffe zählen noch für deine Belohnung.`,
    ])}
<h2>${T`Belohnung für deinen Schaden`}</h2>
<p>${T`Die Rohstoffe richten sich nach deiner eigenen Produktion. Die Menge gibt es von jeder Sorte, mindestens aber die angegebene Zahl.`}</p>
${kit.table(T`Schadensstufen`, [T`Stufe`, T`Ab Schaden`, T`Produktion`, T`Mindestens`, T`Goldene Knochen`, T`Splitter blau`, T`Splitter lila`, T`Splitter gold`], range(wb.personal.maxTier).map((tier) => {
      const it = worldBossItems({ tier, place: 0, goldenBones: Math.floor(tier / wb.personal.tiersPerBone), speedups: 0 }, 0);
      return [String(tier), num(wb.personal.base * 2 ** (tier - 1)), fmtTime(tier * wb.personal.minutesPerTier * 60), num(tier * wb.personal.minEachPerTier),
        ...['goldenBones', 'hero_shard_rare', 'hero_shard_epic', 'hero_shard_legendary'].map((id) => (it[id] ? num(it[id]) : '–'))];
    }))}
<h2>${T`Belohnung für deinen Platz`}</h2>
${kit.table(T`Platzbelohnungen`, [T`Platz`, T`Saphire`, T`Goldene Knochen`, T`Beschleuniger 1 Std.`, T`Beschleuniger 24 Std.`], places)}
<p>${T`Die Sorte des 24-Stunden-Beschleunigers wechselt jede Woche. Machen weniger als ${wb.halfPlacesBelow} Spieler mit, gibt es von Saphiren, Knochen und kurzen Beschleunigern die Hälfte.`}</p>
<h2>${T`Für Allianzen und für den Sieg`}</h2>
${kit.notes([
      T`Für die Allianz zählen die ${wb.alliance.fighters} besten Kämpfer, mindestens ${wb.alliance.minFighters} müssen es sein. Jeder Kämpfer der besten drei Allianzen bekommt Saphire, je nach Platz ${wb.alliance.places.map((p) => num(p.sapphires)).join(', ')}, auf Platz 1 dazu einen Goldenen Knochen.`,
      T`Wird der Boss besiegt, bekommt jeder mit mindestens ${wb.defeat.minAttacks} Angriffen zusätzlich ${num(wb.defeat.sapphires)} Saphire, ${num(wb.defeat.goldenBones)} Goldene Knochen und Rohstoffe für ${wb.defeat.minutes} Minuten Produktion.`,
      T`Mit einem ${kit.buildingLink('stable', T`Stall`)} gibt es außerdem Gegenstände für deine ${link('begleiter', T`Begleiter`)}.`,
    ])}`);

  // ------------------------------------------------------------ Vulkan

  const weeks = num(VOLCANO_CYCLE_INTERVAL_MS / (7 * 24 * HOUR));
  const guard = (place: keyof typeof VOLCANO_GUARDIANS): string => T`${num(volcanoGuardianPower(place))} Kampfkraft (wie ${dinoName(VOLCANO_GUARDIANS[place].species)}, Stufe ${VOLCANO_GUARDIANS[place].level})`;
  const top = VOLCANO_GARRISON_TIERS.at(-1)!;
  event('vulkan', T`Vulkan`, T`Alle ${weeks} Wochen am Samstag um ${clock(VOLCANO_BATTLE_HOUR_UTC)}`, T`Die große Schlacht um die Mitte der Karte. Der Sieger stellt den Feuerfürsten.`, T`vulkanschlacht feuerfuerst zitadelle caldera kaldera dinonest dinonester schwarm`,
    `${kit.facts([
      [T`Beginn`, T`Samstag, ${clock(VOLCANO_BATTLE_HOUR_UTC)}`], [T`Ende`, clock(VOLCANO_BATTLE_HOUR_UTC + VOLCANO_BATTLE_DURATION_MS / HOUR)],
      [T`Wie oft`, T`Alle ${weeks} Wochen`], [T`Zum ersten Mal`, T`Am ersten Samstag nach ${VOLCANO_FIRST_BATTLE_AFTER_DAYS} Tagen`],
    ])}
<p>${summer()}</p>
<h2>${T`So gewinnt ihr`}</h2>
${kit.notes([
      T`Zuerst müsst ihr die Wächter besiegen: ${esc(guard('volcano'))}. Dafür braucht es meist eine Rallye.`,
      T`Danach zählt die Zeit. Jede Minute, in der deine Seite im Vulkan sitzt, wird addiert. Deine Seite ist deine Allianz. Ohne Allianz kämpfst du für dich allein.`,
      T`Am Ende gewinnt die längste Zeit. Bei Gleichstand gewinnt, wer am Schluss drin sitzt.`,
      T`Mitglieder der Allianz greifen die eigene Besatzung nicht an, sondern füllen sie auf. Verluste treffen alle in der Besatzung im gleichen Verhältnis.`,
      T`Nach der Schlacht gehen alle Truppen heim.`,
      T`Für jeden gewonnenen Angriff auf den Vulkan gibt es ${resText(VOLCANO_LOOT.resources)}, dazu ${items(VOLCANO_LOOT.items)}.`,
    ])}
<h2>${T`Die vier Dinonester`}</h2>
<p>${T`Rund um den Vulkan liegen vier Dinonester. Ihr könnt sie während der Schlacht ebenso einnehmen. Die Wächter dort haben ${esc(guard('nest'))}.`}</p>
<p>${T`Gehört ein Nest einer anderen Seite als der Vulkan, schickt es alle ${SWARM_INTERVAL_MS / 1000} Sekunden einen Dinoschwarm. Jeder Schwarm verwundet einen Soldaten je ${num(1 / SWARM_SHARE)} Plätze der Besatzung. Haltet deshalb auch die Nester.`}</p>
<h2 id="feuerfuerst">${T`Der Feuerfürst`}</h2>
${kit.notes([
      T`Gewinnt eine Allianz, wählt ihr Anführer einmal ein Mitglied zum Feuerfürsten. Bis dahin trägt er den Titel selbst. Gewinnt ein Spieler ohne Allianz, wird er es selbst.`,
      T`Der Feuerfürst hat 15 % mehr Kampfkraft am Vulkan, bis die nächste Schlacht vorbei ist.`,
      T`Er kann seinen Trupp als Magmadrachen zeigen. Das gibt ihm überall ${num(FIRE_LORD_SKIN_LETHALITY_PCT)} % mehr Kampfkraft. Sein Dorf kann er als Lava-Zitadelle zeigen, das ist nur Schmuck.`,
    ])}
<h2>${T`Boni für die Siegerseite`}</h2>
<p>${T`Die Sieger bekommen bis zur nächsten Schlacht mehr Rohstoffe aus ihren Gebäuden und schnellere Märsche. Wie viel, hängt von den Soldaten und Helden ab, die im Vulkan saßen. Es zählt der beste Stand während der Schlacht. Mehr als ${VOLCANO_BUFF_CAPS.maxResourceProdPct} % Rohstoffe und ${VOLCANO_BUFF_CAPS.maxTroopSpeedPct} % Marschtempo sind nicht möglich.`}</p>
${kit.table(T`Bonus durch Soldaten im Vulkan`, [T`Soldaten`, T`Rohstoffe`, T`Marschtempo`], VOLCANO_GARRISON_TIERS.filter((t) => t.tier > 0).map((t) => [T`ab ${num(t.minTroops)}`, `+${t.resourceProdPct} %`, `+${t.troopSpeedPct} %`]))}
<p>${T`Dazu kommt ein kleiner Bonus je nach Truppenart. Mehr als ${num(top.minTroops)} Soldaten machen die Besatzung stärker, die Stufe steigt aber nicht weiter.`}</p>
${kit.table(T`Bonus durch Helden im Vulkan`, [T`Held`, T`Rohstoffe`, T`Marschtempo`], [
      ...VOLCANO_HERO_BUFF_PROFILES.map((h) => [link(`helden/${slug(HERO_NAMES[h.heroId])}`, esc(getHeroDisplayName({ id: h.heroId }))), h.resourceProdPct ? `+${h.resourceProdPct} %` : '–', h.troopSpeedPct ? `+${h.troopSpeedPct} %` : '–']),
    ])}`);

  // ------------------------------------------------------------ Boss-Dinos

  const bosses = BOSS_SCHEDULE.map((b) => ({ ...b, target: WORLD_RALLY_TARGETS.find((t) => t.targetId === b.typeId)! }));
  event('boss-dinos', T`Boss-Dinos`, T`Immer auf der Karte, nur mit einer Allianz-Rallye`, T`Fünf besonders starke Dinos, die du nur gemeinsam mit deiner Allianz besiegen kannst.`, T`rallye rally titan ${bosses.map((b) => tr(b.target.targetName)).join(' ')}`,
    `<h2>${T`Alle Bosse`}</h2>
${kit.table(T`Boss-Dinos`, [T`Boss`, T`Stufe`, T`Kampfkraft`, T`Etwa ab Signalfeuer`, T`Auf der Karte`, T`Ab Tag`], bosses.map((b) => [esc(tr(b.target.targetName)), String(b.target.level), num(b.target.power), String(BOSS_GUIDE[b.typeId] ?? '–'), num(b.count), num(b.unlockDay)]))}
<p>${T`„Ab Tag“ zählt ab dem Start der Welt. Ein besiegter Boss taucht nach ${minutes(BOSS_RESPAWN_MS)} an einer anderen Stelle wieder auf.`}</p>
<p>${T`„Etwa ab Signalfeuer“ ist ein Richtwert für die ganze Gruppe. Allein ist der passende Boss zu stark, mit zwei bis fünf ähnlich starken Spielern ist er zu schaffen.`}</p>
<h2>${T`Beute`}</h2>
<p>${T`Das ist die Beute für die ganze Rallye. Sie wird danach aufgeteilt, wie stark der Trupp jedes Teilnehmers ist.`}</p>
${kit.table(T`Beute der Boss-Dinos`, [T`Boss`, ...RES().map(([, l]) => l)], bosses.map((b) => [esc(tr(b.target.targetName)), ...RES().map(([k]) => num(b.target.rewardResources[k as 'meat']))]))}
<p>${T`Mit einem ${kit.buildingLink('stable', T`Stall`)} bekommst du für bis zu ${RALLY_SUPPLY_DAILY} Siege am Tag auch Material für deine Begleiter, wenn du mindestens ${RALLY_SUPPLY_MIN_TROOPS} Soldaten mitschickst. Die Allianz bekommt ${num(ALLIANCE_EP_SOURCES.boss.unitEp)} ${link('allianz#level', T`Allianz-EP`)}.`}</p>
<h2 id="rallye">${T`So geht eine Rallye`}</h2>
${kit.notes([
      T`Ein Mitglied startet die Rallye und wählt, wie lange gesammelt wird: 1, 3 oder 5 Minuten.`,
      T`Die anderen treten bei. Ihre Trupps laufen erst zum Dorf des Starters. Wer nicht rechtzeitig ankommt, läuft wieder heim und bekommt nichts.`,
      T`Es müssen mindestens zwei mitmachen. Bleibt der Starter allein, findet kein Kampf statt.`,
      T`In eine Rallye passen ${num(RALLY_BASE)} Soldaten. Taverne und Forschung des Starters erhöhen das auf bis zu ${num(FULL_RALLY)}.`,
      T`Mit dem Autobeitritt gehen deine Trupps ${num(RALLY_AUTO_MS / HOUR)} Stunden lang von allein zu Rallyes gegen Boss-Dinos und den Dodo, auch wenn das Spiel geschlossen ist. Du wählst, wie viele Trupps gehen, ob Helden mitgehen und wie viele Soldaten zu Hause bleiben.`,
      T`Gegen Boss-Dinos geht ein Trupp nur dann automatisch mit, wenn die Rallye stark genug ist.`,
      T`Der Starter und alle R4 und R5 können Mitglieder entfernen, solange gesammelt wird. Wer entfernt wurde, kommt ohne Verluste heim, kann dieser Rallye aber nicht noch einmal beitreten.`,
      T`Der gemeinsame Marsch dauert ${BOSS_MARCH_BASE_MS / 1000} Sekunden und dazu ${num(BOSS_MARCH_MS_PER_TILE / 1000)} Sekunden je Feld Entfernung.`,
      T`Mit dem Item Rallye-Tempo verkürzt der Starter den Rest des gemeinsamen Marschs um 25 oder 50 %, einmal auf dem Hinweg und einmal auf dem Heimweg.`,
      T`Vom Starter zählen alle passenden Fähigkeiten seiner drei Helden. Von den vier Mitstreitern mit den stärksten ersten Helden zählt je eine Fähigkeit.`,
      T`Greifen mehrere Rallyes denselben Boss an, bekommt ihn die erste, die siegt. Die anderen drehen ohne Kampf um.`,
      T`Ihr gewinnt, wenn ihr mindestens so stark seid wie der Boss. Bei einem Sieg fallen 5 bis 15 % der Soldaten aus, bei einer Niederlage 35 bis 60 %. Davon sterben etwa 30 %, die übrigen kommen ins Krankenzelt.`,
    ])}`);

  // ------------------------------------------------------------ Dodo-Jagd

  const reward = DODO_REWARD;
  const [half, quarter, tenth] = reward.fade;
  event('dodo-jagd', T`Dodo-Jagd`, T`Startet die Allianz selbst, danach ${num(DODO_CONFIG.cooldownMs / HOUR)} Stunden Pause`, T`Ein Event für die ganze Allianz: In 30 Minuten macht ihr dem Dodo so viel Schaden wie möglich.`, T`dodo dodonest allianz runenstein schaden`,
    `${kit.facts([
      [T`Start`, T`Anführer oder Vize-Anführer`], [T`Dauer`, minutes(DODO_CONFIG.durationMs)],
      [T`Pause danach`, T`${num(DODO_CONFIG.cooldownMs / HOUR)} Stunden`], [T`Voraussetzung`, link('allianz/bauwerke#dodonest', T`Dodonest`)],
    ])}
<h2>${T`So geht es`}</h2>
${kit.notes([
      T`Die Führung kann den Start auch vorher festlegen, schon während der Pause und höchstens ${DODO_PLAN.maxAheadMs / (24 * HOUR)} Tage im Voraus. Die Jagd beginnt dann von selbst, auch wenn niemand online ist. Auf Wunsch wiederholt sie sich alle ${DODO_PLAN.repeatMs / HOUR} Stunden zur gleichen Uhrzeit.`,
      T`Jedes Mitglied kann immer eine eigene ${link('events/boss-dinos#rallye', T`Rallye`)} laufen haben. Sobald der eigene Trupp zurück ist, darf es die nächste starten. Beitreten kann es beliebig vielen anderen, solange es Trupps frei hat.`,
      T`Jeder Trupp macht so viel Schaden, wie er Kampfkraft hat. Der Dodo lässt sich nicht endgültig besiegen, es zählt nur der Schaden.`,
      T`Deine Soldaten können verwundet werden, sterben aber nicht.`,
      T`Macht ihr zusammen mindestens ${num(reward.alliance.minTotalDamage)} Schaden, steigt der Dodo eine Stufe. Höher als ${DODO_CONFIG.maxLevelPerNestLevel}-mal die Stufe eures Dodonests geht es nicht, also bis Stufe ${dodoMaxLevel(DODO_NEST_MAX_LEVEL)}.`,
    ])}
<h2>${T`Deine Belohnung`}</h2>
<p>${T`Je ${num(reward.stepDamage)} Schaden erreichst du eine Schadensstufe. Die Tabelle gilt für Dodo-Stufe 1. Jede Dodo-Stufe darüber bringt ${reward.levelBonusPct} % mehr Rohstoffe und Helden-XP.`}</p>
${kit.table(T`Belohnung nach Schaden`, [T`Dein Schaden`, ...RES().map(([, l]) => l), T`Helden-XP`, T`Goldene Knochen`, T`Runensteine`], [1, 5, 10, 20, 30, 60, 100].map((tier) => {
      const damage = tier * reward.stepDamage;
      const r = dodoPersonalReward(damage, 1);
      return [num(damage), ...RES().map(([k]) => num(r.resources[k as 'meat'] ?? 0)), num(r.items.heroXp), num(r.items.goldenBones), num(r.items.dodoEssence)];
    }))}
<p>${T`Ab Schadensstufe ${half.fromTier} zählt jede weitere nur noch zu ${pct(half.share)}, ab Stufe ${quarter.fromTier} nur noch zu ${pct(quarter.share)}, ab Stufe ${tenth.fromTier} nur noch zu ${pct(tenth.share)}. Je Event gibt es höchstens ${reward.goldenBones.maxPerEvent} × ${kit.itemLink('goldenBones')} und ${reward.runestones.maxPerEvent} × ${kit.itemLink('dodoEssence')}.`}</p>
<h2>${T`Belohnung für die Allianz`}</h2>
<p>${T`Ab ${num(reward.alliance.minTotalDamage)} Schaden aller zusammen kommen je Dodo-Stufe ${resText(reward.alliance.resourcesPerLevel)} ins Allianz-Lager, soweit Platz ist. Dazu gibt es ${num(ALLIANCE_EP_SOURCES.dodo.unitEp)} ${link('allianz#level', T`Allianz-EP`)}.`}</p>`);

  // ------------------------------------------------------------ Wochenziele

  const none = { meat: 0, wood: 0, stone: 0, fur: 0 };
  event('wochenziele', T`Wochenziele`, T`Jede Woche neu, ab Montag um ${clock(0)}`, T`Sechs Ziele für jede Woche. Je mehr du schaffst, desto besser die Belohnung.`, T`woche aufgaben ziele quest`,
    `<p>${T`Eine neue Woche beginnt jeden Montag um ${clock(0)}. Dann fangen alle Ziele bei null an. Hol deine Belohnungen vorher ab.`} ${T`Die Uhrzeit gilt für die deutsche Winterzeit. In der Sommerzeit ist es eine Stunde später.`}</p>
<h2>${T`Die Ziele`}</h2>
${kit.table(T`Wochenziele`, [T`Ziel`, T`Anzahl`], WEEKLY_GOALS.map((g) => [esc(tr(g.text)), num(g.target)]))}
<h2>${T`Die Belohnungen`}</h2>
<p>${T`Die Rohstoffe richten sich nach deiner eigenen Produktion. Die Menge gibt es von jeder Sorte, mindestens aber die angegebene Zahl.`}</p>
${kit.table(T`Belohnungen der Wochenziele`, [T`Erledigte Ziele`, T`Produktion`, T`Mindestens`, T`Saphire`, T`Items`], WEEKLY_TIERS.map((t, i) => {
      const { [`speedup_general_8h`]: weekly, ...fixed } = weeklyReward(i, none, WEEK_OF_GENERAL)!.items;
      return [num(t.points), fmtTime(t.minutes * 60), num(t.minEach), t.sapphires ? num(t.sapphires) : '–', `${items(fixed)}${weekly ? T`, 1 × Beschleuniger (8 Std.), jede Woche eine andere Sorte` : ''}`];
    }), 4)}
<p>${T`Mit einem ${kit.buildingLink('stable', T`Stall`)} bekommst du zusätzlich Gegenstände für deine ${link('begleiter', T`Begleiter`)}. Ziel 6 geht nur mit einer ${link('allianz', T`Allianz`)}, für die letzte Belohnung brauchst du also eine.`}</p>`);

  // ------------------------------------------------------------ Übersicht

  const order = ['glutregen', 'wochenziele', 'weltboss', 'dino-hoehlen', 'boss-dinos', 'dodo-jagd', 'vulkan'];
  const place = (r: ListRow): number => order.indexOf(r.url.split('/').at(-1)!);
  rows.sort((a, b) => place(a) - place(b));
  kit.entry(T`Events`, T`Übersicht`, root, T`Alle Events und ihre Zeiten`, T`kalender termine zeiten uhrzeit`);
  kit.add(root, {
    title: T`Events`, section: 'events', lead: T`Was wann los ist und was es zu holen gibt.`,
    body: `${kit.list(rows)}
<p>${T`${summer()} Im Spiel zeigt dir der Kalender im Events-Fenster die nächsten Termine mit Restzeit. Verschieben wir einmal einen Termin, steht es dort.`}</p>
<p>${T`Einige Events finden in Gebieten statt, die sich erst später öffnen. Mehr dazu: ${link('start#karte', T`Die Gebiete der Weltkarte`)}.`}</p>`,
  });
  return rows;
}

/** Eine Woche, in der der Beschleuniger der Wochenziele der allgemeine ist. */
const WEEK_OF_GENERAL = range(5).find((w) => weeklyReward(1, { meat: 0, wood: 0, stone: 0, fur: 0 }, w)!.items.speedup_general_8h)!;
