import { test } from 'node:test';
import assert from 'node:assert/strict';
import { injectWorldIntoHtml, parseWorldsRegistry, readWorldConfig } from '../src/server/worldConfig.ts';

test('Welt-Einstellungen: ohne Angaben gilt Welt 1 mit dem bisherigen Datenordner', () => {
  const c = readWorldConfig({}, '/app/data');
  assert.deepEqual(c, { id: 'caldera_s1', name: 'Caldera 1', basePath: '', dataDir: '/app/data' });
});

test('Welt-Einstellungen: zweite Welt mit eigenem Ordner, Namen und Pfad', () => {
  const c = readWorldConfig({ WORLD_ID: 'caldera_s2', WORLD_NAME: 'Caldera 2', WORLD_BASE_PATH: '/w/2/', DATA_DIR: '/srv/w2' }, '/app/data');
  assert.equal(c.id, 'caldera_s2');
  assert.equal(c.name, 'Caldera 2');
  assert.equal(c.basePath, '/w/2');
  assert.ok(c.dataDir.replace(/\\/g, '/').endsWith('/srv/w2'));
});

test('Welt-Einstellungen: ungültige Angaben werden abgelehnt statt still übernommen', () => {
  assert.throws(() => readWorldConfig({ WORLD_ID: 'Böse ID!' }, '/d'), /WORLD_ID/);
  assert.throws(() => readWorldConfig({ WORLD_BASE_PATH: '/w/<x>' }, '/d'), /WORLD_BASE_PATH/);
  assert.throws(() => readWorldConfig({ WORLD_BASE_PATH: 'w/2' }, '/d'), /WORLD_BASE_PATH/);
  assert.throws(() => readWorldConfig({ WORLD_NAME: 'x'.repeat(60) }, '/d'), /WORLD_NAME/);
});

test('Welten-Liste: nur gültige Einträge, doppelte Kennungen und Fremdes fliegen raus', () => {
  const list = parseWorldsRegistry([
    { id: 'caldera_s1', name: 'Caldera 1', path: '/' },
    { id: 'caldera_s2', name: 'Caldera 2', path: '/w/2' },
    { id: 'caldera_s2', name: 'Doppelt', path: '/w/3' },
    { id: 'x y', name: 'Kaputt', path: '/w/9' },
    { id: 'ok3', name: 'Böse', path: 'https://evil.example/' },
    { id: 'ok4', name: '', path: '/w/4' },
    'text', null,
  ]);
  assert.deepEqual(list.map((w) => [w.id, w.path]), [['caldera_s1', ''], ['caldera_s2', '/w/2']]);
  assert.deepEqual(parseWorldsRegistry('kaputt'), []);
  assert.equal(parseWorldsRegistry(Array.from({ length: 50 }, (_, i) => ({ id: `w${i}`, name: `W${i}`, path: `/w/${i}` }))).length, 20);
});

test('Seite: Welt-Pfad und Kennung werden vor </head> eingesetzt', () => {
  const html = '<html><head><title>T</title></head><body></body></html>';
  const out = injectWorldIntoHtml(html, { id: 'caldera_s2', name: 'Caldera 2', basePath: '/w/2', dataDir: '' });
  assert.match(out, /window\.__GAME_API_BASE__="\/w\/2"/);
  assert.match(out, /window\.__WORLD_ID__="caldera_s2"/);
  assert.ok(out.indexOf('__WORLD_ID__') < out.indexOf('</head>'));
  const first = injectWorldIntoHtml(html, { id: 'caldera_s1', name: 'Caldera 1', basePath: '', dataDir: '' });
  assert.doesNotMatch(first, /__GAME_API_BASE__/, 'Welt 1 braucht keinen Pfad');
  assert.match(first, /__WORLD_ID__="caldera_s1"/);
  assert.equal(injectWorldIntoHtml('<html>ohne kopf</html>', { id: 'a1', name: 'A', basePath: '', dataDir: '' }), '<html>ohne kopf</html>');
});
