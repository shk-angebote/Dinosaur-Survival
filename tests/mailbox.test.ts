import test from 'node:test';
import assert from 'node:assert/strict';

const KEY = 'glut_basalt_mailbox_v2';

/** Frisches Postfach-Modul mit eigenem Browser-Speicher (der Zwischenspeicher gilt pro Modul). */
async function openMailbox(stored: unknown[] | null, tag: string) {
  const data = new Map<string, string>(stored ? [[KEY, JSON.stringify(stored)]] : []);
  (globalThis as any).window = {
    localStorage: { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) },
  };
  const box = await import(`../src/shared/mailboxStore.ts?${tag}`);
  return box.getMailboxEntries() as Array<{ id: string }>;
}

test('Ein neues Postfach enthält keine erfundenen Berichte', async () => {
  assert.deepEqual(await openMailbox(null, 'neu'), []);
});

test('Alte Beispiel-Berichte verschwinden samt Belohnung, echte Briefe bleiben', async () => {
  const mail = (id: string, extra: object = {}) => ({ id, category: 'reward', title: id, body: 'x', createdAt: 1, ...extra });
  const entries = await openMailbox(
    [
      mail('sample_reward_caldera_milestone', { isSample: true, rewards: { resources: { meat: 450 }, claimed: false } }),
      mail('sample_scout_enemy_camp'),
      mail('echt_1'),
    ],
    'alt'
  );
  assert.deepEqual(entries.map((m) => m.id), ['echt_1']);
});
