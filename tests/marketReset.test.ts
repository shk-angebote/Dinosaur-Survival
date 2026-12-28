/**
 * Marktplatz: Die Händler liefern um 0 und 12 Uhr Weltzeit. Server und Browser rechnen dasselbe, egal, in welcher
 * Zeitzone der Rechner steht. Angezeigt wird die Ortszeit des Spielers. Vorher galten 0 und 12 Uhr der jeweiligen
 * Rechneruhr: Außerhalb der deutschen Zeitzone stimmte die Anzeige nicht mit dem Server überein.
 */
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import {
  DINO_HUNT_STAMINA_COST, MARKET_STAMINA_REWARD, STAMINA_HARD_CAP, STAMINA_REGEN_CAP,
  getNextMarketResetInfo, getNextMarketResetTimestamp as browserReset, isMarketStaminaClaimReady,
} from '../src/game/staminaAndResources.js';
import { SUPPORTED_LANGUAGES } from '../src/shared/i18n.ts';
import { claimMarketStamina, getNextMarketResetTimestamp as serverReset } from '../src/shared/huntRules.ts';
import { tm } from '../src/shared/mailI18n.ts';
import { visibleTexts } from './fixtures/domTexts.ts';
import { cut, fn } from './fixtures/gameRuntime.ts';

const HOME = process.env.TZ;
const HOUR = 3_600_000;
const NOON = Date.UTC(2026, 11, 28, 12);
/** Ortszeiten der beiden Lieferungen (Mitternacht und Mittag Weltzeit) im Winter. */
const ZONES: Record<string, { midnight: string; noon: string }> = {
  'Europe/Berlin': { midnight: '01:00', noon: '13:00' }, UTC: { midnight: '00:00', noon: '12:00' }, 'Europe/Istanbul': { midnight: '03:00', noon: '15:00' },
  'America/New_York': { midnight: '19:00', noon: '07:00' }, 'Asia/Seoul': { midnight: '09:00', noon: '21:00' }, 'Asia/Kolkata': { midnight: '05:30', noon: '17:30' },
};
afterEach(() => {
  if (HOME === undefined) delete process.env.TZ;
  else process.env.TZ = HOME;
});

test('Die nächste Lieferung ist überall auf der Welt derselbe Zeitpunkt', () => {
  for (const zone of Object.keys(ZONES)) {
    process.env.TZ = zone;
    for (const reset of [serverReset, browserReset]) {
      assert.equal(reset(NOON - 1), NOON, zone);
      assert.equal(reset(NOON - 11 * HOUR), NOON, zone);
      assert.equal(reset(NOON), NOON + 12 * HOUR, `${zone}: genau zur Lieferung zählt schon die nächste`);
      assert.equal(reset(NOON + 12 * HOUR - 1), NOON + 12 * HOUR, zone);
    }
  }
});

test('Eine Lieferung je Fenster, die nächste genau zur Lieferzeit; Browser und Server sind sich einig', () => {
  for (const zone of Object.keys(ZONES)) {
    process.env.TZ = zone;
    const w = { stamina: 100, regenAt: NOON - HOUR, marketClaimAt: 0 };
    const ready = (now: number) => isMarketStaminaClaimReady({ buildings: { marketplace: { level: 1 } }, marketClaimAt: w.marketClaimAt }, now);
    assert.equal(ready(NOON - HOUR), true);
    assert.equal(claimMarketStamina(w, 1, NOON - HOUR).ok, true);
    for (const [now, ok] of [[NOON - 1, false], [NOON, true]] as const) {
      assert.equal(ready(now), ok, zone);
      assert.equal(claimMarketStamina({ ...w }, 1, now).ok, ok, zone);
    }
  }
});

test('Die Anzeige nennt beide Lieferzeiten in der Ortszeit des Spielers', () => {
  for (const [zone, { midnight, noon }] of Object.entries(ZONES)) {
    process.env.TZ = zone;
    const info = getNextMarketResetInfo(NOON - 2 * HOUR);
    assert.deepEqual(info.resetTimes, [midnight, noon].sort(), `${zone}: die frühere zuerst`);
    assert.equal(info.nextResetLabel, `${noon} Uhr`, zone);
    assert.equal(info.remainingSec, 7200);
    assert.deepEqual(getNextMarketResetInfo(NOON + HOUR).resetTimes, info.resetTimes, zone);
    assert.equal(getNextMarketResetInfo(NOON + HOUR).nextResetLabel, `${midnight} Uhr`, zone);
  }
});

function marketWindow(level: number, now: number): string {
  const env: Record<string, unknown> = {
    state: { buildings: { marketplace: { level } }, stamina: 120, marketClaimAt: serverReset(now) },
    gameNow: () => now, tickStaminaRegen: () => {}, isMarketStaminaClaimReady, getNextMarketResetInfo, getStaminaRegenIntervalMs: () => 100_000,
    MARKET_STAMINA_REWARD, DINO_HUNT_STAMINA_COST, STAMINA_REGEN_CAP, STAMINA_HARD_CAP, fmtClock: () => '02:00:00', fmtDuration: () => '1 Min. 40 Sek.',
  };
  return new Function(...Object.keys(env), `${fn('buildMarketplaceHTML')}\nreturn buildMarketplaceHTML();`)(...Object.values(env));
}

test('Das Marktplatz-Fenster zeigt die Ortszeiten, auch vor dem Bau, in allen Sprachen', () => {
  process.env.TZ = 'America/New_York';
  for (const level of [0, 3]) {
    const html = marketWindow(level, NOON - 2 * HOUR);
    const text = html.replace(/<[^>]*>/g, ' ');
    assert.ok(text.includes('07:00') && text.includes('19:00'), text);
    assert.doesNotMatch(text, /00:00 Uhr|12:00|undefined/);
    for (const part of visibleTexts(html)) {
      for (const { code } of SUPPORTED_LANGUAGES) if (code !== 'de') assert.notEqual(tm(part, code), part, `${code}: ${part}`);
    }
  }
});

test('Auch die Kurzfassung in der Gebäudeansicht zeigt die Ortszeiten', () => {
  const card = cut("    } else if (buildingId === 'marketplace') {\n              const marketReady", "stat2Label = 'Ausdauer-Regen-Bonus'");
  process.env.TZ = 'Asia/Kolkata';
  const now = NOON - 2 * HOUR;
  const body = card.slice(card.indexOf('const marketReady'), card.indexOf('stat2Label'));
  const [label, value] = new Function('isMarketStaminaClaimReady', 'getNextMarketResetInfo', 'state', 'now', 'fmtClock', 'MARKET_STAMINA_REWARD',
    `let stat1Label, stat1Val;\n${body}\nreturn [stat1Label, stat1Val];`)(() => false, getNextMarketResetInfo, {}, now, () => '02:00:00', MARKET_STAMINA_REWARD);
  assert.equal(label, 'Gratis-Ausdauer (05:30 / 17:30)');
  assert.ok(value.includes('17:30 Uhr') && value.includes('02:00:00'), value);
  for (const text of [label, value]) assert.notEqual(tm(text, 'fr'), text, text);
});
