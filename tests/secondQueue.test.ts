import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SECOND_BUILD_QUEUE_DURATION_MS, SECOND_BUILD_QUEUE_SAPPHIRE_COST } from '../src/shared/buildingRules.ts';
import { OFFER_PACKAGES, SECOND_BUILD_QUEUE_OFFER_ID } from '../src/shared/offersCatalog.ts';
import { SUPPORTED_LANGUAGES, setLanguage, t } from '../src/shared/i18n.ts';

/** Der zweite Bauslot (28.12.2026): Das Fenster versprach 48 Stunden und „ab VIP 4 kostenlos“, das Spiel gibt 72 Stunden und kennt keinen VIP-Vorteil. */
const read = (p: string) => readFileSync(p, 'utf8');

test('Das Fenster nennt in jeder Sprache die Dauer und den Preis, die der Server wirklich bucht', () => {
  const hours = SECOND_BUILD_QUEUE_DURATION_MS / 3_600_000;
  const days = hours / 24;
  assert.deepEqual([hours, days, SECOND_BUILD_QUEUE_SAPPHIRE_COST], [72, 3, 1500]);
  for (const { code: lang } of SUPPORTED_LANGUAGES) {
    setLanguage(lang);
    assert.match(t('queue2.rent2dTitle', { days }), /3/, `${lang} Titel`);
    assert.match(t('queue2.rent2dDesc', { hours }), /72/, `${lang} Text`);
    assert.match(t('queue2.rentBtn', { cost: '1.500' }), /1\.500/, `${lang} Knopf`);
  }
  setLanguage('de');
});

test('Beim dauerhaften Slot steht, was im Paket ist, und kein erfundener VIP-Vorteil', () => {
  const pkg = OFFER_PACKAGES.find((p) => p.id === SECOND_BUILD_QUEUE_OFFER_ID)!;
  assert.deepEqual(pkg.items!.map((i) => [i.id, i.quantity]), [['speedup_build_1h', 2]]);
  for (const { code: lang } of SUPPORTED_LANGUAGES) {
    setLanguage(lang);
    const text = t('queue2.permDesc', { count: 2, item: 'GEGENSTAND' });
    assert.match(text, /2.*GEGENSTAND/, lang);
    assert.doesNotMatch(text, /VIP/, lang);
  }
  setLanguage('de');
});

test('Browser, Server und Fenster lesen Dauer und Preis an derselben Stelle', () => {
  for (const file of ['src/server/economyCommands.ts', 'src/game/gameRuntime.js', 'src/components/SecondBuildQueueModal.tsx']) {
    assert.doesNotMatch(read(file), /SECOND_BUILD_QUEUE_(SAPPHIRE_COST|DURATION_MS) =/, file);
    assert.match(read(file), /SECOND_BUILD_QUEUE_DURATION_MS/, file);
  }
  // Im Fenster steht keine der Zahlen noch einmal fest im Text
  assert.doesNotMatch(read('src/components/SecondBuildQueueModal.tsx'), /72h|1\.?500|3,49/);
});
