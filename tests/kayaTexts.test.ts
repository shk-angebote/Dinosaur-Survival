import test from 'node:test';
import assert from 'node:assert/strict';
import { getHeroDisplayName, getHeroSkillDisplay, setLanguage, t } from '../src/shared/i18n.ts';
import { OFFER_PACKAGES, formatOfferRewardSummaryLines } from '../src/shared/offersCatalog.ts';

const LANGS = ['de', 'en', 'tr', 'fr', 'pl', 'nl', 'ko', 'zh'];
const SKILLS = ['ky_pvp1', 'ky_pvp2', 'ky_pvp3', 'ky_pve1', 'ky_pve2', 'ky_pve3'];

test('Kaya: Name und alle sechs Fähigkeiten sind in 8 Sprachen übersetzt', () => {
  const names = new Set<string>();
  for (const lang of LANGS) {
    setLanguage(lang as never);
    const name = getHeroDisplayName({ id: 'kaya', name: 'FALLBACK' });
    assert.notEqual(name, 'FALLBACK', lang);
    names.add(name);
    for (const id of SKILLS) {
      const s = getHeroSkillDisplay({ id, name: 'FALLBACK', desc: () => 'FALLBACK' }, 3);
      assert.ok(s.name && s.name !== 'FALLBACK', `${lang}:${id}`);
      assert.ok(s.desc && s.desc !== 'FALLBACK' && !/\$\{|undefined|NaN/.test(s.desc), `${lang}:${id} ${s.desc}`);
    }
  }
  assert.equal(names.size, 8);
});

test('Rudelführerin-Text nennt den echten Wert (Stufe 1 = 5 %, Stufe 6 = 20 %)', () => {
  setLanguage('de' as never);
  const sk = { id: 'ky_pvp1', name: 'x', desc: () => 'x' };
  assert.match(getHeroSkillDisplay(sk, 1).desc, /\+5%/);
  assert.match(getHeroSkillDisplay(sk, 6).desc, /\+20%/);
});

test('Shop: Kaya-Pakete haben in allen Sprachen Titel und zeigen ihre Splitter', () => {
  const ids = ['special_kaya_awakening', 'special_kaya_shards_s', 'special_kaya_shards_m', 'special_kaya_shards_l'];
  const titles = new Set<string>();
  for (const lang of LANGS) {
    setLanguage(lang as never);
    for (const id of ids) {
      const p = OFFER_PACKAGES.find((x) => x.id === id)!;
      assert.ok(p.title && p.subtitle && p.limitLabel);
      titles.add(`${lang}:${p.title}`);
      assert.ok(formatOfferRewardSummaryLines(p).some((l) => /^(10|40|120)×/.test(l) && !l.includes('{hero}')), `${lang}:${id}`);
    }
    assert.equal(t('offers.heroShards', { hero: 'Kaya' }).includes('{hero}'), false);
  }
  assert.equal(titles.size, 32);
});
