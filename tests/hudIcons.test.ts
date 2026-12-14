import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HUD_ICONS, gameIcon } from '../src/game/hudIcons.ts';

const read = (p: string) => readFileSync(p, 'utf8');

const PLACES: Record<string, string[]> = {
  'src/game/gameShellMarkup.ts': ['meat', 'wood', 'stone', 'pelt', 'sapphire', 'villager', 'power', 'vip',
    'map', 'heroes', 'bag', 'wild', 'alliance', 'fire'],
  'src/game/gameRuntime.js': ['map', 'village'],
  'src/components/VolcanoStatusWidget.tsx': ['events'],
  'src/components/OffersShopWidget.tsx': ['offers'],
  'src/components/RankingWidget.tsx': ['ranking'],
  'src/components/MailboxDrawer.tsx': ['mail'],
};

test('Jeder Platz im Hauptbildschirm benutzt sein eigenes Symbol', () => {
  for (const [file, names] of Object.entries(PLACES)) {
    const code = read(file);
    for (const name of names) assert.match(code, new RegExp(`(gameIcon\\('${name}'|HUD_ICONS\\.${name}\\b)`), `${file}: ${name}`);
  }
});

test('Die Symbole sind gültige, farbige Zeichnungen ohne doppelte Kennungen', () => {
  const names = Object.keys(HUD_ICONS);
  assert.ok(names.length >= 16);
  assert.equal(new Set(Object.values(HUD_ICONS)).size, names.length);
  for (const [name, art] of Object.entries(HUD_ICONS)) {
    assert.match(art, /fill="#[0-9a-f]{6}"/, name);
    assert.doesNotMatch(art, /\sid=|<script|url\(/, name);
    const tags = art.match(/<[^>]+>/g)!;
    assert.equal(tags.join(''), art, name);
    for (const t of tags) assert.match(t, /^<(path|circle|ellipse|rect|polygon|line) [^<>]*\/>$/, `${name}: ${t}`);
  }
  assert.match(gameIcon('meat', 'res-icon'), /^<svg class="res-icon gi" viewBox="0 0 24 24" aria-hidden="true">.+<\/svg>$/);
});
