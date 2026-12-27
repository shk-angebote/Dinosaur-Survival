import test from 'node:test';
import assert from 'node:assert/strict';
import { researchBonus, researchTreeOf } from '../src/shared/researchTree.ts';
import { RESEARCH_RULES } from '../src/shared/researchRules.ts';
import { researchText } from '../src/shared/i18nResearch.ts';
import { graveyardRevivePerTotem } from '../src/shared/healRules.ts';
import { resolveHunt } from '../src/shared/huntRules.ts';
import { DINO_SPECIES } from '../src/shared/dinoRules.ts';
import { EXPEDITION_RULES, rollExpeditionOutcome } from '../src/shared/expeditionRules.ts';

const all = (key: string) => [1, 2, 3, 4, 5].map((n) => `${key}_${n}`);
const bonus = (ids: string[]) => researchBonus((id) => ids.includes(id));

test('vier neue Stufenforschungen im richtigen Baum mit Werten bei Stufe 5', () => {
  const cases = [
    ['set_build', 'settlement', 'buildSpeed', 0.25],
    ['set_totem', 'settlement', 'revive', 0.5],
    ['war_tracker', 'battle', 'dinoLoot', 0.25],
    ['eco_scouts', 'economy', 'expeditionLoot', 0.3],
  ] as const;
  for (const [key, tree, effect, value] of cases) {
    assert.equal(researchTreeOf(`${key}_1`), tree);
    assert.equal(bonus(all(key))[effect], value);
    assert.equal(RESEARCH_RULES[`${key}_5`].reqWorkshop, 16);
    assert.ok(researchText(`${key}_1`, 'de')?.name);
    assert.ok(researchText(`${key}_1`, 'zh')?.effect);
  }
});

test('Totemkunde: mehr Wiederbelebte je Totem', () => {
  assert.equal(graveyardRevivePerTotem(2), 11);
  assert.equal(graveyardRevivePerTotem(2, 0.5), 16);
  assert.equal(graveyardRevivePerTotem(0, 0.5), 0);
});

test('Spurenleser: mehr Rohstoffe aus der Jagd, Gegenstände bleiben gleich', () => {
  const troops = { slinger: 100, clubman: 0, dinorider: 0 };
  const sum = (o: Partial<Record<string, number>>) => Object.values(o).reduce<number>((a, b) => a + (b || 0), 0);
  const base = resolveHunt(DINO_SPECIES[0] as any, 1, 200000, troops, () => 0.3);
  const more = resolveHunt(DINO_SPECIES[0] as any, 1, 200000, troops, () => 0.3, 1, () => 0.25);
  assert.ok(sum(base.resources) > 0);
  for (const [k, v] of Object.entries(base.resources)) assert.equal((more.resources as any)[k], Math.round(v! * 1.25));
  assert.deepEqual(more.items, base.items);
});

test('Kundschafter: mehr Rohstoffe aus Expeditionen', () => {
  const def = EXPEDITION_RULES.mammoth_grave;
  const base = rollExpeditionOutcome(def, false, () => 0.5);
  const more = rollExpeditionOutcome(def, false, () => 0.5, 0.3);
  for (const k of ['meat', 'wood', 'stone', 'fur'] as const) assert.equal(more.loot[k], Math.round(base.loot[k] * 1.3));
  assert.deepEqual(more.items, base.items);
});
