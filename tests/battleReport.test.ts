/** Ausführlicher Kampfbericht: was der Server hineinschreibt, wie groß er wird und was beim Anzeigen geprüft wird. */
import test from 'node:test';
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import { battleFighter, bossRallyBattle, fortressBattle, withBattle } from '../src/server/battleFighters.ts';
import { garrisonContribution } from '../src/server/economyCombat.ts';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import { startPvpAttack, tickPvp, pvpReservation, type PvpContext } from '../src/server/pvpAttacks.ts';
import { cleanBattleReport, trimBattle, battleTroopSum, type BattleReport } from '../src/shared/battleReport.ts';
import { HERO_ROSTER, createInitialHeroState } from '../src/shared/heroRules.ts';
import { COMPANION_IDS } from '../src/shared/companionRules.ts';
import { troopBonusPct } from '../src/server/economyCombat.ts';
import type { MailEntry } from '../src/shared/mailboxStore.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const res = (n: number) => ({ meat: n, wood: n, stone: n, fur: n });
function ledger(slinger: number, heroId?: string): any {
  const r: any = reconcileEconomy(undefined, {
    resources: res(10_000), ember: 50, morale: 90, pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 8, workers: 0 }, warehouse: { level: 1, workers: 0 } },
    economyInputs: structuredClone(NEUTRAL_INPUTS), inventory: {}, sapphires: 0,
    troopTiers: { slinger: { 1: slinger }, clubman: {}, dinorider: {} },
  } as any, [], 'x', T0, { authoritative: true });
  assert.ok(r.ok);
  if (heroId) {
    r.ledger.gear = { g1: { id: 'g1', slot: 'waffe', rarity: 'purple', name: 'Axt', plus: 30, mastery: 4 } };
    r.ledger.heroes = { ...r.ledger.heroes, [heroId]: { ...createInitialHeroState(), unlocked: true, level: 12, stars: 2, equipped: { waffe: 'g1' } } };
  }
  return r.ledger;
}
const HERO = 'aurelia';

test('Siedlung: beide Seiten bekommen denselben Kampf, jede aus ihrer Sicht, mit Helden und Ausrüstung', () => {
  const ledgers = new Map<string, any>([['a', ledger(300, HERO)], ['b', ledger(100)]]);
  const tiles: any = { a: { tileX: 10, tileY: 11, tribeName: 'Angreifer' }, b: { tileX: 20, tileY: 21, tribeName: 'Opfer' } };
  const mails: [string, MailEntry][] = [];
  const ctx: PvpContext = {
    attacks: new Map(), ledger: (u) => ledgers.get(u), putLedger: (u, l) => void ledgers.set(u, l), settlement: (u) => tiles[u],
    sameAlliance: () => false, allianceTag: (u) => (u === 'a' ? 'ZOO' : undefined), reserved: (u) => pvpReservation(ctx.attacks.values(), u),
    travelSec: () => 60, mail: (u, m) => void mails.push([u, m]), rand: () => 0.5,
  };
  const sent = startPvpAttack(ctx, { attackerUid: 'a', targetUid: 'b', heroIds: [HERO], troops: { slinger: 300, clubman: 0, dinorider: 0 } }, T0);
  assert.ok(sent.ok, JSON.stringify(sent));
  tickPvp(ctx, T0 + 60_000);
  const atk = mails.find(([u]) => u === 'a')![1].battle!;
  const def = mails.find(([u]) => u === 'b')![1].battle!;
  assert.equal(atk.role, 'attacker');
  assert.equal(def.role, 'defender');
  assert.deepEqual(atk.attacker, def.attacker);
  assert.deepEqual([atk.attacker.name, atk.attacker.tag, atk.attacker.x, atk.attacker.y], ['Angreifer', 'ZOO', 10, 11]);
  assert.deepEqual([atk.x, atk.y], [20, 21]);
  assert.deepEqual(atk.attacker.fighters[0].heroes, [{ id: HERO, level: 12, stars: 2, gear: [{ slot: 'waffe', rarity: 'purple', plus: 30, mastery: 4 }] }]);
  assert.equal(atk.attacker.troops.slinger, 300);
  assert.equal(atk.attacker.tiers.slinger, 1);
  const lost = atk.attacker.fallen + atk.attacker.injured;
  assert.ok(lost > 0 && lost < 300);
  assert.ok(atk.attacker.powerLost! > 0 && atk.attacker.powerLost! < atk.attacker.power);
  assert.deepEqual(cleanBattleReport(JSON.parse(JSON.stringify(atk))), JSON.parse(JSON.stringify(atk)), 'echte Berichte kommen unverändert durch die Prüfung');
});

test('Boni: nur was größer als null ist, Vulkan zählt Verteidigungsfähigkeiten nicht', () => {
  const plain = battleFighter(ledger(10), { uid: 'a', name: 'A', heroIds: [], troops: { slinger: 10, clubman: 0, dinorider: 0 } }, 'attack');
  assert.ok(Object.values(plain.bonuses).every((n) => n! > 0));
  assert.equal(plain.bonuses.hero, undefined);
  const l = ledger(10);
  assert.equal(battleFighter(l, { uid: 'a', name: 'A', heroIds: [], troops: { slinger: 1, clubman: 0, dinorider: 0 } }, 'field').bonuses.vip ?? 0, troopBonusPct(l));
});

const contribution = (uid: string, l: any, n: number) => garrisonContribution(l, { uid, name: uid.toUpperCase(), heroIds: [], heroNames: [], troops: { slinger: n, clubman: 0, dinorider: 0 } }, n * 10, false);

test('Festung: alle Spieler einer Seite stehen im Bericht, der Starter zuerst, Verluste zusammengezählt', () => {
  const ledgers: any = { a: ledger(10), b: ledger(90), c: ledger(50) };
  const look = { ledger: (u: string) => ledgers[u], tag: () => 'ZOO', fallenOf: (t: any) => ({ slinger: Math.round(t.slinger * 0.05), clubman: 0, dinorider: 0 }) };
  const lost = (n: number) => ({ slinger: n, clubman: 0, dinorider: 0 });
  const r = fortressBattle(look, { won: false, attackerPower: 900, defenderPower: 1200, defenderUid: 'c', defenderName: 'C', attackerLost: { a: lost(0), b: lost(40) }, defenderLost: { c: lost(5) } },
    [contribution('b', ledgers.b, 90), contribution('a', ledgers.a, 10)], [contribution('c', ledgers.c, 50)], { uid: 'a', name: 'A' }, { x: 5, y: 6 });
  assert.deepEqual(r.attacker.fighters.map((f) => f.uid), ['a', 'b']);
  assert.equal(battleTroopSum(r.attacker.troops), 100);
  assert.deepEqual([r.attacker.fallen, r.attacker.injured, r.defender.injured], [2, 38, 5]);
  const mine = withBattle({ id: 'x' } as MailEntry, r, 'b', 'attacker').battle!;
  assert.deepEqual(mine.attacker.fighters.map((f) => f.uid), ['b', 'a'], 'der Empfänger steht in seiner Seite vorn');
  const guard = fortressBattle(look, { won: true, attackerPower: 9, defenderPower: 9, defenderUid: null, defenderName: 'Vulkan-Wächter', attackerLost: {}, defenderLost: {} }, [], [], { uid: 'a', name: 'A' });
  assert.equal(guard.defender.uid, undefined);
});

test('Rallye ohne Kampf gegen einen Boss: kein ausführlicher Bericht', () => {
  const look = { ledger: () => undefined, tag: () => undefined };
  const base: any = { leaderId: 'a', target: { type: 'boss' }, participants: [] };
  assert.equal(bossRallyBattle({ ...base, battleResult: null }, look), undefined);
  assert.equal(bossRallyBattle({ ...base, battleResult: { missed: true } }, look), undefined);
  assert.equal(bossRallyBattle({ ...base, target: { type: 'dodo' }, battleResult: {} }, look), undefined);
});

const gear = (['waffe', 'ruestung', 'helm', 'amulett'] as const).map((slot) => ({ slot, rarity: 'gold' as const, plus: 100, mastery: 20 }));
const full = (n: number): BattleReport => {
  const side = (s: string) => ({
    name: 'M'.repeat(28), tag: 'WWWW', uid: 'u'.repeat(40), x: 1199, y: 1199, power: 123456789, powerLost: 12345678, fallen: 100000, injured: 100000,
    troops: { slinger: 600000, clubman: 600000, dinorider: 600000 }, tiers: { slinger: 8, clubman: 8, dinorider: 8 },
    fighters: Array.from({ length: n }, (_, i) => ({
      uid: `${s}${i}`.padEnd(40, 'u'), name: 'M'.repeat(28), tag: 'WWWW',
      heroes: Object.keys(HERO_ROSTER).slice(0, 3).map((id) => ({ id, level: 100, stars: 5, gear })),
      companion: { id: COMPANION_IDS[0], skin: 'natural', level: 100, stars: 5, ability: 10, gear: [] } as any,
      bonuses: { clubman: 123.4, dinorider: 123.4, slinger: 123.4, hero: 123.4, skills: 123.4, vip: 12.3, companion: 12.3, barricade: 12, structure: 12, lethality: 12, lossCut: 12 },
    })),
  });
  return { role: 'attacker', attackerWon: true, x: 1, y: 1, attacker: side('a'), defender: side('d') };
};

test('Größe: auch ein voller Kampf passt in einen Brief und gekürzt in den Chat', () => {
  const r = trimBattle(full(15));
  assert.equal(r.attacker.fighters.length, 6);
  assert.equal(r.attacker.more, 9);
  assert.ok(JSON.stringify(r).length < 26_000, String(JSON.stringify(r).length));
  assert.ok(JSON.stringify(trimBattle(full(15), 3)).length < 13_500, String(JSON.stringify(trimBattle(full(15), 3)).length));
});

test('Prüfung: fremde Angaben werden gekürzt oder fallen weg, Unsinn ergibt keinen Bericht', () => {
  assert.equal(cleanBattleReport(null), undefined);
  assert.equal(cleanBattleReport({ role: 'x', attackerWon: true }), undefined);
  const r = cleanBattleReport({
    role: 'attacker', attackerWon: true,
    attacker: { name: { bad: 1 }, power: -5, troops: { slinger: '1e99' }, fighters: [{ heroes: [{ id: '__proto__' }, { id: HERO, gear: [{ slot: 'x' }, null] }], bonuses: { vip: Infinity, hero: 5, hack: 9 } }, 7] },
  })!;
  assert.equal(r.attacker.name, '');
  assert.equal(r.attacker.power, 0);
  assert.equal(r.attacker.troops.slinger, 1e12);
  assert.deepEqual(r.attacker.fighters[0].heroes, [{ id: HERO, level: 0, stars: 0, gear: [] }]);
  assert.deepEqual(r.attacker.fighters[0].bonuses, { hero: 5 });
  assert.deepEqual(r.defender.fighters, []);
});

test('Ansicht: der Empfänger steht links, geteilt bleibt der Bericht im Chat vollständig', async () => {
  // Bilder braucht der Test nicht
  registerHooks({ load: (url, ctx, next) => (/\.(jpg|png)$/.test(url) ? { format: 'module', source: 'export default ""', shortCircuit: true } : next(url, ctx)) });
  const { createElement } = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { BattleReportView } = await import('../src/components/BattleReportView.tsx');
  const r = full(2);
  r.attacker.name = 'Anna';
  r.defender.name = 'Bert';
  const mail = { id: 'srv_x', category: 'combat', title: 'Angreifer Sieg', body: '', sender: 'Kriegsrat', summary: '', createdAt: 1, read: false } as MailEntry;
  const html = (role: 'attacker' | 'defender') => renderToStaticMarkup(createElement(BattleReportView, { mail, report: cleanBattleReport({ ...r, role })! }));
  const names = (h: string) => [...h.matchAll(/class="(is-own|is-foe)">.*?<b data-no-i18n="true">(\w+)/g)].map((m) => `${m[1]} ${m[2]}`);
  assert.deepEqual(names(html('attacker')), ['is-own Anna', 'is-foe Bert']);
  assert.deepEqual(names(html('defender')), ['is-own Bert', 'is-foe Anna']);
  assert.match(html('attacker'), /is-won/);
  assert.match(html('defender'), /is-lost/);
  for (const h of ['Bonusquelle', 'Begleitervergleich', 'Heldenvergleich', 'Truppenkraft-Vergleich', 'Stat-Boni']) assert.ok(html('attacker').includes(h), h);
  const { buildSharedReportPayload } = await import('../src/shared/mailboxStore.ts');
  const { limitSharedReport } = await import('../src/server/abuseLimits.ts');
  const shared: any = limitSharedReport(buildSharedReportPayload({ ...mail, battle: full(15), combatDetail: {} as any }));
  assert.equal(shared.battle.attacker.fighters.length, 3);
});
