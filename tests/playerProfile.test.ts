import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { sanitizeLedger } from '../src/server/economyAuthority.ts';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { buildPlayerProfile, profileHeroOf } from '../src/server/playerProfile.ts';
import { HERO_FIGURE_IDS } from '../src/services/heroFigures.ts';
import { sanitizeCompanions } from '../src/shared/companionRules.ts';
import { createInitialHeroState, HERO_ROSTER } from '../src/shared/heroRules.ts';
import { playerPower } from '../src/shared/powerRules.ts';

const NOW = Date.UTC(2027, 0, 10, 12);
const hero = (over = {}) => ({ ...createInitialHeroState(), unlocked: true, ...over });
const ledger = (over: Record<string, unknown> = {}): any => ({
  atMs: NOW, resources: { meat: 0, wood: 0, stone: 0, fur: 0 }, ember: 80, morale: 100, pop: { total: 5, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
  buildings: { bonfire: { level: 16, workers: 0 }, stable: { level: 1, workers: 0 } }, usage: {}, seenClaimIds: [], build: { slots: {} }, sapphires: 0, inventory: {},
  heroes: { torv: hero({ level: 20 }), mira: hero(), zara: createInitialHeroState() },
  companions: sanitizeCompanions({ active: 'wolf', pets: { wolf: { unlocked: true, level: 12, stars: 3, skin: 'ash', fragments: 7 } } }),
  ...over,
});
const base = { uid: 'u1', name: 'Mammutjäger', fallback: { power: 77, bonfireLevel: 2 }, world: 'Welt 1' };

test('Profilheld: gewählt, sonst der stärkste, nie ein gesperrter', () => {
  assert.equal(profileHeroOf(ledger()), 'torv');
  assert.equal(profileHeroOf(ledger({ profileHero: 'mira' })), 'mira');
  assert.equal(profileHeroOf(ledger({ profileHero: 'zara' })), 'torv');
  assert.equal(profileHeroOf(ledger({ heroes: {} })), null);
});

test('Befehl profile_hero: nur freigeschaltete Helden, alles andere bleibt', () => {
  const run = (l: any, heroId: unknown): any => executeEconomyCommand(l, 'u1', { type: 'profile_hero', heroId } as any, {} as any, NOW);
  const ok = run(ledger(), 'mira');
  assert.equal(ok.response.ok, true);
  assert.equal(ok.ledger.profileHero, 'mira');
  assert.equal(sanitizeLedger(ok.ledger)?.profileHero, 'mira');
  for (const [id, code] of [['zara', 'hero_locked'], ['niemand', 'unknown_hero'], ['constructor', 'invalid_id'], [undefined, 'unknown_hero']] as const) {
    const r = run(ledger(), id);
    assert.equal(r.response.code, code);
    assert.equal(r.ledger.profileHero, undefined);
  }
  assert.equal(sanitizeLedger({ ...ledger(), profileHero: 'constructor' })?.profileHero, undefined);
});

test('Profil für andere: Werte vom Server, vom Begleiter nur Art und Fell', () => {
  const l = ledger();
  const p = buildPlayerProfile({ ...base, ledger: l, alliance: { tag: 'ZOO', name: 'Zoo', geheim: 1 } as any });
  assert.deepEqual(p, {
    uid: 'u1', name: 'Mammutjäger', power: playerPower(l).total, bonfireLevel: 16, alliance: { tag: 'ZOO', name: 'Zoo' }, avatar: null,
    heroId: 'torv', companion: { id: 'wolf', skin: 'ash' }, world: 'Welt 1',
  });
});

test('Profil ohne Buch, ohne Stall oder ohne Begleiter', () => {
  const none = buildPlayerProfile(base);
  assert.deepEqual([none.power, none.bonfireLevel, none.heroId, none.companion, none.alliance], [77, 2, null, null, null]);
  assert.equal(buildPlayerProfile({ ...base, ledger: ledger({ buildings: { stable: { level: 0 } } }) }).companion, null);
  assert.equal(buildPlayerProfile({ ...base, ledger: ledger({ companions: undefined }) }).companion, null);
});

test('Schnittstelle: nur mit Anmeldung und mit Anfragelimit', () => {
  const s = fs.readFileSync('server.ts', 'utf8');
  assert.match(s, /app\.use\('\/api\/v1\/profile', createRateLimiter/);
  const route = s.slice(s.indexOf("app.get('/api/v1/profile'"), s.indexOf("app.get('/api/v1/avatars/chat'"));
  assert.ok(route.indexOf('status(401)') > 0 && route.indexOf('status(401)') < route.indexOf('buildPlayerProfile'));
  assert.match(s, /'profile_hero',/);
});

test('Jeder Held hat eine 3D-Figur', () => {
  assert.deepEqual([...HERO_FIGURE_IDS].sort(), Object.keys(HERO_ROSTER).sort());
});

test('3D-Prüfung: höchstens einmal, und die Prüffläche wird freigegeben (sonst wird das Dorf schwarz)', async () => {
  let opened = 0;
  let released = 0;
  const gl = { getExtension: (n: string) => (n === 'WEBGL_lose_context' ? { loseContext: () => void released++ } : null), getParameter: () => '' };
  (globalThis as any).document = { createElement: () => ({ getContext: () => (opened++, gl) }) };
  try {
    const { hasWebGL, isSoftwareWebGL } = await import('../src/services/heroModelViewer.ts');
    for (let i = 0; i < 5; i++) assert.deepEqual([hasWebGL(), isSoftwareWebGL()], [true, false]);
    assert.deepEqual([opened, released], [1, 1]);
  } finally {
    delete (globalThis as any).document;
  }
});
