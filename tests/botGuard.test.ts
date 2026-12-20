import test from 'node:test';
import assert from 'node:assert/strict';
import { botSlotsLeft, botKeyValid, createBotGuard, isReservedBotName, resolveBotConfig } from '../src/server/botGuard.ts';

test('Reservierter Name: erkennt auch Tricks mit Leerzeichen, Groß-/Kleinschreibung und Vollbreite', () => {
  for (const n of ['[Bot] Fuchs', '[bot]Fuchs', '  [BOT] x', '［Bot］ x', '\u200b[Bot] x', '[ Bot ] x']) assert.ok(isReservedBotName(n), n);
  for (const n of ['Bot Fuchs', 'Mein [Bot]', 'Robot', '', 'Botschafter']) assert.ok(!isReservedBotName(n), n);
  assert.ok(!isReservedBotName(undefined) && !isReservedBotName(42));
});

test('Konfiguration: ohne Schlüssel sind Bots aus, Schlüssel muss lang genug sein, Obergrenze begrenzt', () => {
  assert.equal(resolveBotConfig({}).enabled, false);
  assert.equal(resolveBotConfig({ BOT_API_KEY: 'kurz' }).enabled, false);
  assert.equal(resolveBotConfig({ BOT_API_KEY: 'x'.repeat(24), BOTS_ENABLED: 'false' }).enabled, false);
  const c = resolveBotConfig({ BOT_API_KEY: 'x'.repeat(24) });
  assert.equal(c.enabled, true);
  assert.equal(c.max, 6);
  assert.equal(resolveBotConfig({ BOT_API_KEY: 'x'.repeat(24), BOTS_MAX: '999' }).max, 20);
  assert.equal(resolveBotConfig({ BOT_API_KEY: 'x'.repeat(24), BOTS_MAX: '-3' }).max, 6);
});

test('Schlüssel: nur der richtige, nur wenn Bots an sind', () => {
  const on = resolveBotConfig({ BOT_API_KEY: 'k'.repeat(24) });
  assert.ok(botKeyValid(on, 'k'.repeat(24)));
  assert.ok(!botKeyValid(on, 'k'.repeat(23)) && !botKeyValid(on, undefined) && !botKeyValid(on, ''));
  assert.ok(!botKeyValid(resolveBotConfig({}), 'k'.repeat(24)));
});

function run(cfg: ReturnType<typeof resolveBotConfig>, body: unknown, key?: string) {
  const mw = createBotGuard(cfg);
  let status = 0; let nexted = false; let json: any;
  const res: any = { status(s: number) { status = s; return res; }, json(j: unknown) { json = j; return res; } };
  mw({ method: 'POST', body, headers: key ? { 'x-bot-key': key } : {} } as any, res, () => { nexted = true; });
  return { status, nexted, json };
}

test('Wächter: echte Spieler können den Namen nicht benutzen, Bots mit Schlüssel schon', () => {
  const on = resolveBotConfig({ BOT_API_KEY: 'k'.repeat(24) });
  assert.equal(run(on, { tribeName: '[Bot] Falle' }).status, 403);
  assert.equal(run(on, { tribeName: '[Bot] Falle' }, 'falsch').status, 403);
  assert.ok(run(on, { tribeName: '[Bot] Echt' }, 'k'.repeat(24)).nexted);
  assert.ok(run(on, { tribeName: 'Normaler Stamm' }).nexted);
  assert.ok(run(on, undefined).nexted);
  // Bots aus: auch der richtige Schlüssel hilft nicht
  assert.equal(run(resolveBotConfig({}), { tribeName: '[Bot] x' }, 'k'.repeat(24)).status, 403);
});

test('Obergrenze: freie Plätze zählen nur Bot-Dörfer', () => {
  const cfg = resolveBotConfig({ BOT_API_KEY: 'k'.repeat(24), BOTS_MAX: '3' });
  const names = ['[Bot] A', 'Mensch', '[Bot] B'];
  assert.equal(botSlotsLeft(cfg, names), 1);
  assert.equal(botSlotsLeft(cfg, [...names, '[Bot] C']), 0);
  assert.equal(botSlotsLeft(cfg, [...names, '[Bot] C', '[Bot] D']), 0);
});

import { removableBotUids } from '../src/server/botGuard.ts';
test('Entfernen: nur Dörfer mit Bot-Namen, Müll und Menschen werden übergangen', () => {
  const names: Record<string, string> = { b1: '[Bot] A', h1: 'Mensch', b2: '[bot] B' };
  const f = (x: unknown) => removableBotUids(x, (u) => names[u]);
  assert.deepEqual(f(['b1', 'h1', 'b2', 'zzz', 5, '', null, 'b1']), ['b1', 'b2']);
  assert.deepEqual(f('b1'), []);
  assert.deepEqual(removableBotUids(['b1', 'b2'], (u) => names[u], 1), ['b1']);
});
