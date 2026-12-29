/** Ausfallmeldung (29.12.2026): „alles gut“ geht nur hinaus, wenn wirklich beide Welten antworten. */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { adresseLesen, sicherungMelden } from '../deploy/sicherung/sicherung.mjs';
import { wache } from '../deploy/wache/wache.mjs';

const W1 = 'https://spiel.test/api/v1/health';
const W2 = 'https://spiel.test/w/2/api/v1/health';
const MELDEN = 'https://melden.test/kennung';
const gut = () => Response.json({ ok: true, service: 'dinosaur-survival-server' });

function lab(antworten: Record<string, () => Response> = {}) {
  const rufe: string[] = [];
  const abruf = async (url: string) => { rufe.push(url); return (antworten[url] ?? gut)(); };
  return { rufe, los: () => wache({ welten: [W1, W2], melden: MELDEN, abruf }) };
}

test('Beide Welten antworten: es wird gemeldet', async () => {
  const l = lab();
  assert.deepEqual(await l.los(), []);
  assert.deepEqual(l.rufe, [W1, W2, MELDEN]);
});

test('Fällt eine Welt aus, bleibt die Meldung aus', async () => {
  const kaputt: Array<() => Response> = [
    () => new Response('', { status: 502 }),
    () => Response.json({ ok: true, service: 'dinosaur-survival-server' }, { status: 503 }),
    () => { throw new Error('nicht erreichbar'); },
    () => new Response('<html>Wartung</html>'),
    () => Response.json({ ok: false, service: 'dinosaur-survival-server' }),
    () => Response.json({ ok: true, service: 'etwas-anderes' }),
  ];
  for (const welt of [W1, W2]) for (const antwort of kaputt) {
    const l = lab({ [welt]: antwort });
    const fehler = await l.los();
    assert.equal(fehler.length, 1);
    assert.ok(fehler[0].startsWith(welt), 'der Grund nennt die Welt');
    assert.ok(!l.rufe.includes(MELDEN));
  }
});

test('Ohne Einstellungen gibt es einen Fehler statt einer falschen Entwarnung', async () => {
  await assert.rejects(wache({ welten: [], melden: MELDEN, abruf: async () => gut() }));
  await assert.rejects(wache({ welten: [W1], melden: '', abruf: async () => gut() }));
});

test('Sicherung auf dem PC: nur eine frische, geprüfte Sicherung wird gemeldet', async (t) => {
  const ordner = mkdtempSync(path.join(tmpdir(), 'wache-'));
  t.after(() => rmSync(ordner, { recursive: true, force: true }));
  const rufe: string[] = [];
  const abruf = async (url: string) => { rufe.push(url); return new Response('OK'); };
  assert.equal(adresseLesen(ordner), '', 'ohne Datei wird einfach nichts gemeldet');
  assert.equal(await sicherungMelden({ ordner, veraltet: false, abruf }), '');
  writeFileSync(path.join(ordner, 'meldeadresse.txt'), `\uFEFF${MELDEN}\r\n`);
  assert.equal(await sicherungMelden({ ordner, veraltet: true, abruf }), '');
  assert.deepEqual(rufe, []);
  assert.equal(await sicherungMelden({ ordner, veraltet: false, abruf }), '');
  assert.deepEqual(rufe, [MELDEN]);
  const weg = await sicherungMelden({ ordner, veraltet: false, abruf: async () => { throw new Error('kein Netz'); } });
  assert.match(weg, /kein Netz/, 'die Sicherung selbst bleibt trotzdem gültig');
});
