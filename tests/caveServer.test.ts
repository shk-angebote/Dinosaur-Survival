/** Dino-Höhlen am Server: Meldungen im Ereignis-Chat und die Stellen in server.ts. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { caveEventTexts } from '../src/server/caveReports.ts';
import { CAVE_BATTLE } from '../src/shared/caveBattle.ts';
import { CAVE_SPOTS } from '../src/shared/caveSpots.ts';
import { tm } from '../src/shared/mailI18n.ts';
import { assertTranslated } from './fixtures/caveFight.ts';

const MIN = 60_000;
const NOW = Date.UTC(2027, 0, 1, 18, 50);
const nameOf = (allianceId: string) => ({ A: '[GLU] Ember', B: '[BAR] Bears' })[allianceId] ?? '?';

test('Ankündigung und Beginn nennen die Zeit, die wirklich noch bleibt', () => {
  const soon = (startsAt: number) => caveEventTexts({ type: 'soon', startsAt }, NOW, nameOf);
  assert.deepEqual(soon(NOW + 10 * MIN), ['🦴 Noch 10 Min. bis zum Kampf um die Dino-Höhlen! Mitmachen dürfen Allianzmitglieder ab Signalfeuer Stufe 6.']);
  assert.match(soon(NOW + 9 * MIN + 1)[0], /Noch 10 Min\./);
  assert.match(soon(NOW + 5_000)[0], /Noch 1 Min\./, 'der Server war kurz vor dem Beginn aus');
  const start = (endsAt: number) => caveEventTexts({ type: 'start', endsAt }, NOW, nameOf);
  assert.deepEqual(start(NOW + 30 * MIN), ['⚔️ Der Kampf um die Dino-Höhlen hat begonnen und dauert noch 30 Min.! Jede Höhle gewinnt die Allianz, die am längsten drin sitzt.']);
  assert.match(start(NOW + 12 * MIN)[0], /noch 12 Min\./, 'der Server ist erst mitten im Kampf angelaufen');
});

test('Ergebnis: eine Zeile je gewonnener Höhle, sonst eine für alle', () => {
  const result = (won: { caveId: string; allianceId: string; ms: number }[]) => caveEventTexts({ type: 'result', won }, NOW, nameOf);
  assert.deepEqual(result([{ caveId: 'cave_west', allianceId: 'A', ms: 12 * MIN + 5_900 }, { caveId: 'cave_north', allianceId: 'B', ms: 30 * MIN }]), [
    '🏆 [GLU] Ember gewinnt die Dino-Höhle West für eine Woche (Besetzungszeit 12:05).',
    '🏆 [BAR] Bears gewinnt die Dino-Höhle Nord für eine Woche (Besetzungszeit 30:00).',
  ]);
  assert.deepEqual(result([]), ['🦴 Der Kampf um die Dino-Höhlen ist vorbei. Keine Allianz hat eine Höhle gewonnen.']);
});

test('Alle Meldungen sind übersetzt und passen in den Chat', () => {
  const longest = '[WWWWW] ' + 'W'.repeat(40);
  const texts = [
    ...caveEventTexts({ type: 'soon', startsAt: NOW + MIN }, NOW, nameOf),
    ...caveEventTexts({ type: 'start', endsAt: NOW + MIN }, NOW, nameOf),
    ...caveEventTexts({ type: 'result', won: [] }, NOW, nameOf),
    ...['cave_north', 'cave_south', 'cave_west', 'cave_east'].flatMap((caveId) => caveEventTexts({ type: 'result', won: [{ caveId, allianceId: 'A', ms: MIN }] }, NOW, () => longest)),
  ];
  assert.equal(texts.length, 7);
  for (const text of texts) {
    assertTranslated(text);
    assert.ok(text.length <= 280, text);
  }
});

test('Eingesetzte Namen sind selbst übersetzt: Höhlen, Wächter und Absender', () => {
  for (const name of [...CAVE_SPOTS.map((s) => s.name), CAVE_BATTLE.guardian.name, 'Höhlen-Wache']) {
    for (const lang of ['en', 'tr', 'fr', 'pl', 'nl', 'ko', 'zh'] as const) assert.notEqual(tm(name, lang), name, `${name} (${lang})`);
  }
});

test('server.ts benutzt die Höhlen an allen nötigen Stellen', () => {
  const src = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  const uses = (what: string, code: RegExp) => assert.ok(code.test(src), what);
  uses('Alle 3 Sekunden, auch bei abgeschalteten Höhlen', /\n {2}setInterval\(\(\) => settleCavesAndBroadcast\(Date\.now\(\)\), 3000\);/);
  uses('Erst die Ankünfte, dann der Zeitplan', /const arrived = caveArrivals\(caveContext, nowMs, worldStore\.rallies\.values\(\)\);[\s\S]{0,500}const plan = worldStore\.settleCaveWorld\(nowMs\);/);
  uses('Weltstand', /fireRain: fireRainPayload\(nowMs\),\s+caves: worldStore\.cavesDTO\(nowMs\) \?\? undefined,/);
  uses('Besatzungen sind gebunden', /nestReservation\(worldStore\.caves\.caves, uid\)/);
  uses('Anfragelimit', /app\.use\('\/api\/v1\/world\/caves', createRateLimiter\(/);
  uses('Einzelangriff: erst abwickeln, dann prüfen', /settleCavesAndBroadcast\(nowMs\);\s+const result = startCaveAttack\(caveContext,/);
  uses('Rallye-Start: Höhlen kommen vor dem Vulkan-Zweig', /\} else if \(isCaveId\(body\.target\.targetId\)\) \{\s+settleCavesAndBroadcast\(nowMs\);\s+const goal = caveCheck\(caveContext, identity\.uid, body\.target\.targetId, nowMs\);[\s\S]{0,250}\} else if \(body\.target\.targetId === 'volcano'/);
  uses('Rallye-Start: zu spät', /isCaveId\(target\.targetId\) && gatherEndsAt \+ marchMs >= worldStore\.caves\.endsAt/);
  uses('Rallye-Beitritt', /if \(isCaveId\(rally\.target\.targetId\)\) \{\s+settleCavesAndBroadcast\(nowMs\);\s+const goal = caveCheck\(caveContext, identity\.uid, rally\.target\.targetId, nowMs\);/);
  uses('Rallye-Auswertung: nicht mit dem Vulkan', /rally\.target\.type === 'volcano' && !isCaveId\(rally\.target\.targetId\) && isRallyDueForResolution/);
  uses('Rallye-Auswertung auf Anfrage', /if \(isCaveId\(rally\.target\.targetId\)\) settleCavesAndBroadcast\(nowMs\);\s+else updateBossesAndBroadcast\(nowMs\);/);
  uses('Eigene Besatzungen in der Übersicht', /garrisons: caveGarrisonsOf\(worldStore\.caves, identity\.uid\)/);
  uses('Offene Höhlen in der Übersicht', /openCaves: openCaves\(caveContext, identity\.uid\)/);
  uses('Testschalter gilt auch für die Kammern', /easy: caveTest\.easy,\n {2}\};/);
  uses('Befehle für die Kammern', /'delve_start',\s+'delve_collect',[^\]]*\] as const;/);
  uses('Kammer nur als ganze Zahl', /depth: Number\.isInteger\(body\.depth\) \? Number\(body\.depth\) : undefined/);
  uses('Losschicken: fällige Kämpfe buchen Verluste, erst danach wird das Buch gelesen',
    /if \(type === 'delve_start'\) settleCavesAndBroadcast\(Date\.now\(\)\);\s+const ledger = worldStore\.getEconomyLedger\(identity\.uid\);/);
  uses('Losschicken: Weg und Nebel wie bei jedem Ziel', /: type === 'delve_start' \? cavePoint\(body\.targetId\)/);
  uses('Losschicken: Den Zugang prüft der Server', /cave: type === 'delve_start' \? caveAccess\(caveContext, identity\.uid, body\.targetId\) : undefined,/);
});

test('Im Spiel: Verwundete aus den Kammern liegen im Krankenzelt, aber nicht bei den Vulkan-Verwundeten', () => {
  const game = readFileSync(new URL('../src/game/gameRuntime.js', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  const from = game.indexOf('function applyServerCasualties(events) {');
  const code = game.slice(from, game.indexOf('\n        }\n', from) + 10);
  const book = (id: string) => {
    const state: any = { troopTiers: { slinger: { 1: 60, 2: 40 }, clubman: {}, dinorider: {} }, troops: { slinger: 100, clubman: 0, dinorider: 0 } };
    const toasts: string[] = [];
    const names = { slinger: 1, clubman: 1, dinorider: 1 };
    const run = new Function('state', 'TROOP_DEFS', 'ensureTroopTiers', 'getInfirmaryFreeBeds', 'showToast', 'fmtNum', `${code}; return applyServerCasualties;`);
    run(state, names, () => {}, () => 0, (text: string) => toasts.push(text), String)([{ id, mode: 'infirmary', byTier: { slinger: { 1: 7, 2: 5 } } }]);
    return [state.troops.slinger, state.injuredTroops.slinger, state.volcanoInjuredTroops.slinger, state.fallenTroops.slinger, toasts[0]];
  };
  assert.deepEqual(book('delve:1798837200000:cave_west'), [88, 12, 0, 0, 'Kampfverluste: 12 Verwundete im Krankenzelt, 0 Gefallene.']);
  assert.deepEqual(book('pvp_1_2:d'), [88, 12, 0, 0, 'Kampfverluste: 12 Verwundete im Krankenzelt, 0 Gefallene.']);
  assert.deepEqual(book('volcano_1').slice(0, 4), [88, 12, 12, 0]);
});
