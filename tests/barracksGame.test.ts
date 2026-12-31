/** Kasernen-Fenster, Reiter „Aufwerten“: Es zählen nur Soldaten, die im Dorf sind. Der Code kommt aus gameRuntime.js. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as TroopRules from '../src/shared/troopRules.ts';
import { calcAvailableTroopCount } from '../src/game/worldHuntAndCombat.js';
import { upgradeSources } from '../src/game/barracksView.ts';
import { tm } from '../src/shared/mailI18n.ts';
import { fn } from './fixtures/gameRuntime.ts';

const FNS = ['getSelectedUpgradeFromTier', 'getUpgradeableCount', 'getMaxUpgradeSliderCount', 'getSelectedUpgradeCount', 'getTroopUpgradeBatchLimit', 'getTroopUpgradeCost',
  'getTroopUpgradeDurationSec', 'getMaxAffordableUpgradeCount', 'getUpgradeHint', 'getUpgradeButtonLabel', 'renderBarracksUpgradeTab', 'getBarracksTrainRenderSignature'];

/** 100 Schleuderer St. 1 und 40 St. 2 in einer Kaserne Stufe 8 (bildet St. 3 aus), `away` davon auf der Jagd. */
function barracks(away: number, over: Record<string, unknown> = {}) {
  const tiers = { slinger: { 1: 100, 2: 40 } as Record<number, number>, clubman: {}, dinorider: {} };
  const state = {
    buildings: { slinger: { level: 8 } }, completedTechs: [], resources: { meat: 1e6, wood: 1e6, stone: 1e6, fur: 1e6 },
    troops: { slinger: 140, clubman: 0, dinorider: 0 },
    worldMarches: away ? [{ id: 'm', type: 'hunt', status: 'marching', heroes: [], troops: { slinger: away } }] : [],
    ...over,
  };
  const env: Record<string, unknown> = {
    state, TroopRules, upgradeSources, barracksTab: 'upgrade', upgradeFromTierDraft: {}, upgradeAmountDraft: {},
    TROOP_DEFS: { slinger: { name: 'Schleuderer' } }, TROOP_TIER_MAP: { 3: { title: 'Jäger' } },
    ensureTroopTiers: () => tiers, getMaxUnlockedTroopTier: TroopRules.getMaxUnlockedTroopTier, getTroopTierUnitPower: (_: string, t: number) => t * 10,
    getAvailableTroopCount: (t: string) => calcAvailableTroopCount(state, t), getAllianceEconomyBonus: () => ({ trainingPct: 0 }), getAuraPct: () => 0, getActiveTraining: () => null,
    canAfford: (cost: Record<string, number>) => Object.entries(cost).every(([k, v]) => (state.resources as Record<string, number>)[k] >= v),
    fmtNum: String, fmtDuration: String, gameIcon: () => '', renderBarracksCostRow: () => '',
  };
  return new Function(...Object.keys(env), `${FNS.map(fn).join('\n')}\nreturn { ${FNS.join(', ')} };`)(...Object.values(env)) as Record<string, (...a: unknown[]) => any>;
}
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('Aufwerten: Regler und Hinweis nennen nur Soldaten im Dorf', () => {
  assert.equal(barracks(0).getMaxUpgradeSliderCount('slinger', 1, 8), 100);
  const g = barracks(110);
  assert.equal(g.getMaxUpgradeSliderCount('slinger', 1, 8), 30);
  assert.equal(g.getMaxUpgradeSliderCount('slinger', 2, 8), 30);
  assert.equal(barracks(70).getMaxUpgradeSliderCount('slinger', 2, 8), 40, 'nicht mehr, als auf der Stufe stehen');
  const html = g.renderBarracksUpgradeTab('slinger', 8, 3);
  assert.match(html, /max="30"/);
  assert.match(text(html), /St\. 1 100× .*Im Dorf: 30× St\. 1 · Max\. pro Schub: 30×/);
  assert.match(html, /data-upgrade-troop="slinger" >30× St\. 1 → St\. 3 aufwerten/);
});

test('Aufwerten: Sind alle unterwegs, steht das da, und der Knopf ist gesperrt', () => {
  const g = barracks(140);
  assert.equal(g.getMaxUpgradeSliderCount('slinger', 1, 8), 0);
  const html = g.renderBarracksUpgradeTab('slinger', 8, 3);
  assert.match(html, /data-upgrade-limit-hint>Diese Soldaten sind gerade unterwegs</);
  assert.match(html, /data-upgrade-troop="slinger" disabled>Diese Soldaten sind gerade unterwegs</);
  for (const s of ['Diese Soldaten sind gerade unterwegs', 'Im Dorf: 30× St. 1 · Max. pro Schub: 30×']) assert.notEqual(tm(s, 'pl'), s, s);
});

test('Aufwerten: Kommt ein Trupp heim, zeichnet sich das Fenster neu', () => {
  assert.notEqual(barracks(110).getBarracksTrainRenderSignature('slinger'), barracks(0).getBarracksTrainRenderSignature('slinger'));
});
