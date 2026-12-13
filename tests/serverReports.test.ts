import test from 'node:test';
import assert from 'node:assert/strict';
import { volcanoDefenseMail } from '../src/server/serverReports.ts';
import { sanitizeMail } from '../src/shared/mailSync.ts';

const battle = (over: Record<string, unknown> = {}) =>
  ({
    battleId: 'volc_1', attackerTribeName: 'Feuerklan', attackerPower: 5000, defenderPower: 3000, attackerWon: true,
    defenderWounded: { slinger: 3, clubman: 2, dinorider: 1 }, timestamp: 777, ...over,
  }) as any;

test('Bericht bei Vertreibung: Angreifer, Kampfkraft, betroffene Soldaten', () => {
  const m = volcanoDefenseMail(battle());
  assert.equal(sanitizeMail(m)?.id, 'srv_volc_1');
  assert.equal(m.category, 'combat');
  assert.equal(m.outcome, 'defeat');
  assert.equal(m.createdAt, 777);
  assert.equal(m.read, false);
  for (const part of ['Feuerklan', '5.000', '3.000', '6 ']) assert.ok(m.body.includes(part), part);
  assert.equal(m.rewards, undefined);
});

test('Bericht bei abgewehrtem Angriff', () => {
  const m = volcanoDefenseMail(battle({ attackerWon: false }));
  assert.equal(m.outcome, 'victory');
  assert.match(m.title, /abgewehrt/);
  assert.match(m.body, /Krankenzelt/);
});
