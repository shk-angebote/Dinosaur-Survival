/**
 * Kampfberichte zu einer umkämpften Sammelstelle, einer für den Angreifer und einer für den Besetzer. Beide zeigen dieselben
 * Zahlen aus dem Server-Buch; nichts wird geschätzt oder erfunden. Übersetzt wird beim Anzeigen (src/shared/mailI18n.ts).
 */
import { companionReport } from '../shared/companionReport.ts';
import type { CombatSideSummary, MailEntry } from '../shared/mailboxStore.ts';
import { TROOP_TYPES } from '../shared/troopRules.ts';
import { WORLD_GRID_COLS, WORLD_GRID_ROWS } from '../shared/worldDinos.ts';
import { nodeNameDe } from '../shared/worldNodes.ts';
import { addTroops, battleFighter, battleTiers } from './battleFighters.ts';
import { battleFor, type BattleReport, type BattleSide } from '../shared/battleReport.ts';
import type { NodeFight, NodeFightSide } from './nodeArrivals.ts';
import { mailHeroes, mailTroops } from './reportParts.ts';

export interface FightParty {
  name: string;
  tag?: string;
  /** Lage des Dorfs. */
  tile: { x: number; y: number };
}

const RES_DE = { meat: 'Fleisch', wood: 'Holz', stone: 'Stein', fur: 'Fell' } as const;
const fmt = (n: number) => n.toLocaleString('de-DE');

function sideSummary({ ledger, job }: NodeFightSide, who: FightParty): CombatSideSummary {
  const c = job.contest!;
  const sent = { ...job.troops };
  for (const t of TROOP_TYPES) sent[t] += c.lost[t];
  const squadTotal = sent.slinger + sent.clubman + sent.dinorider;
  const injured = c.lost.slinger + c.lost.clubman + c.lost.dinorider;
  const companion = companionReport(job.companion);
  return {
    name: who.name,
    allianceTag: who.tag ?? null,
    coordinates: who.tile,
    power: c.ownPower,
    powerLost: Math.max(0, c.ownPower - job.squadPower),
    squadTotal,
    fallen: 0,
    injured,
    lightlyInjured: 0,
    survivors: squadTotal - injured,
    heroes: mailHeroes(ledger, job.heroIds),
    troops: mailTroops(ledger, sent),
    statBonuses: [],
    ...(companion ? { companion } : {}),
  };
}

/** Dieselben Zahlen für die neue Ansicht, mit Helden, Ausrüstung und Boni. */
function battleSide(s: NodeFightSide, who: FightParty): BattleSide {
  const c = s.job.contest!;
  const troops = addTroops(s.job.troops, c.lost);
  const lethality = s.job.companion?.bonus.lethality ?? 0;
  return {
    name: who.name,
    ...(who.tag ? { tag: who.tag } : {}),
    uid: s.uid,
    ...who.tile,
    power: c.ownPower,
    powerLost: Math.max(0, c.ownPower - s.job.squadPower),
    fallen: 0,
    injured: c.lost.slinger + c.lost.clubman + c.lost.dinorider,
    troops,
    tiers: battleTiers([{ ledger: s.ledger, troops }]),
    fighters: [battleFighter(s.ledger, { uid: s.uid, name: who.name, tag: who.tag, heroIds: s.job.heroIds, troops, companion: s.job.companion }, 'field', lethality > 0 ? { extra: { lethality } } : {})],
  };
}

export function gatherFightMails(fight: NodeFight, who: (uid: string) => FightParty): Array<{ uid: string; mail: MailEntry }> {
  const { node, atMs } = fight;
  const attacker = sideSummary(fight.attacker, who(fight.attacker.uid));
  const defender = sideSummary(fight.defender, who(fight.defender.uid));
  const attackerWon = fight.attacker.job.contest!.won;
  const place = nodeNameDe(node.resource, node.level);
  const coordinates = { x: Math.round((node.xPct / 100) * WORLD_GRID_COLS), y: Math.round((node.yPct / 100) * WORLD_GRID_ROWS), label: place };
  const ruleSummary = `Sammelstellen-Regel: Beim Kampf um „${place}“ entstehen ausschließlich Verletzte (Angreifer: ${attacker.injured}, Verteidiger: ${defender.injured}) und KEINE Verluste (0 Gefallene).`;

  const battle: BattleReport = {
    role: 'attacker', attackerWon, x: coordinates.x, y: coordinates.y,
    attacker: battleSide(fight.attacker, who(fight.attacker.uid)), defender: battleSide(fight.defender, who(fight.defender.uid)),
  };

  return (['attacker', 'defender'] as const).map((role) => {
    const isAttacker = role === 'attacker';
    const { uid, job } = fight[role];
    const victory = isAttacker === attackerWon;
    const other = isAttacker ? defender.name : attacker.name;
    const title = `${isAttacker ? 'Angreifer' : 'Defensive'} ${victory ? 'Sieg' : 'Niederlage'}`;
    // Wer verliert, bringt nur mit, was er als Besetzer schon gesammelt hatte
    const kept = victory ? 0 : job.amount;
    const amount = `${fmt(job.amount)} ${RES_DE[job.resource]}`;
    const outcome = isAttacker
      ? victory ? `Sammelstelle „${place}“ erobert` : `Angriff auf „${place}“ abgewehrt`
      : victory ? `Sammelstelle „${place}“ erfolgreich verteidigt` : `Von Sammelstelle „${place}“ vertrieben`;
    const result = outcome + (kept > 0 ? `, +${amount}` : isAttacker && victory && job.amount > 0 ? ` (Trupp sammelt ${amount})` : '');
    const summary = isAttacker
      ? victory ? `Du hast ${other} besiegt!` : `Du wurdest von ${other} besiegt!`
      : victory ? `Du hast den Angriff von ${other} abgewehrt!` : `${other} hat deine Schwadron bei ${place} besiegt!`;
    const mail: MailEntry = {
      id: `srv_gather_${atMs}_${fight.attacker.job.id}_${role}`,
      category: 'combat',
      combatRole: role,
      title,
      sender: 'Kriegsrat',
      summary,
      body: `${summary}\n\n${ruleSummary}\n\nErgebnis / Beute: ${result}.`,
      createdAt: atMs,
      read: false,
      starred: false,
      outcome: victory ? 'victory' : 'defeat',
      coordinates,
      battle: battleFor(battle, uid, role),
      combatDetail: {
        battleType: 'resource_node',
        role,
        victory,
        coordinates,
        attacker,
        defender,
        ...(kept > 0 ? { lootResources: { [job.resource]: kept } } : {}),
        ruleSummary,
        roundLogs: [
          `Aufmarsch bei [X:${coordinates.x} Y:${coordinates.y}] (${place}): ${attacker.name} (${fmt(attacker.power)} KK) trifft auf ${defender.name} (${fmt(defender.power)} KK).`,
          `Gefecht im offenen Gelände um „${place}“.`,
          ruleSummary,
          `Kampfausgang: ${title} · Ergebnis/Beute: ${result}.`,
        ],
      },
    };
    return { uid, mail };
  });
}
