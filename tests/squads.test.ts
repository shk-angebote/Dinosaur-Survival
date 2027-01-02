import test from 'node:test';
import assert from 'node:assert/strict';
import { arrowPath, pickSquad, squadBadge, squadPos, squadSheetHtml, type Squad } from '../src/game/squads.ts';
import { RECALL_SAPPHIRES } from '../src/shared/marchRecall.ts';

const squad = (over: Partial<Squad> = {}): Squad => ({
  id: 'pvp_1', own: true, title: 'Angriff', name: 'Chef', tag: 'BOB', fromName: 'Meine Siedlung', toName: 'Feind',
  from: { wx: 100, wy: 200 }, to: { wx: 200, wy: 300 }, startedAt: 1000, endsAt: 11_000, back: false, color: '#4ade80', ...over,
});

test('Der Trupp steht dort, wo die Uhr ihn hat', () => {
  assert.deepEqual(squadPos(squad(), 3500), { wx: 125, wy: 225 });
  assert.deepEqual(squadPos(squad(), 99_999), { wx: 200, wy: 300 });
  assert.deepEqual(squadPos(squad(), 0), { wx: 100, wy: 200 });
});

test('Pfeile liegen auf der Linie und zeigen in Laufrichtung', () => {
  const tips = (d: string) => [...d.matchAll(/M[^L]+L([-\d.]+) ([-\d.]+)L/g)].map((m) => [Number(m[1]), Number(m[2])]);
  const right = tips(arrowPath(0, 50, 100, 50, 20, 5));
  assert.ok(right.length >= 4);
  assert.ok(right.every(([x, y]) => x >= 0 && x <= 100 && y === 50));
  assert.match(arrowPath(0, 50, 100, 50, 20, 5), /^M5\.0 45\.0L10\.0 50\.0L5\.0 55\.0/);
  assert.match(arrowPath(100, 50, 0, 50, 20, 5), /^M95\.0 55\.0L90\.0 50\.0L95\.0 45\.0/);
  assert.equal(arrowPath(0, 0, 3, 0, 20, 5), '');
  assert.ok(tips(arrowPath(0, 0, 100_000, 0, 20, 5)).length <= 200, 'auch eine endlose Linie bleibt zeichenbar');
});

test('Antippen trifft den nächsten Trupp, daneben keinen', () => {
  const pts = [{ id: 'a', sx: 100, sy: 100 }, { id: 'b', sx: 120, sy: 100 }];
  assert.equal(pickSquad(pts, 104, 100), 'a');
  assert.equal(pickSquad(pts, 117, 102), 'b');
  assert.equal(pickSquad(pts, 100, 130), 'a', 'auch auf der Uhr unter dem Trupp');
  assert.equal(pickSquad(pts, 200, 200), null);
});

test('Schild am Trupp: Name mit Kürzel und Uhr, von weitem nur die Uhr', () => {
  const near = squadBadge(squad({ name: '<b>x' }), 10, 20, 65, true);
  assert.match(near, /\[BOB\] &lt;b&gt;x/);
  assert.match(near, /data-no-i18n/);
  assert.match(near, /01:05/);
  assert.doesNotMatch(squadBadge(squad(), 10, 20, 65, false), /Chef/);
});

test('Fenster: fremder Trupp zeigt nur Weg und Verfolgen, eigener auch Truppen und Rückruf', () => {
  const foreign = squadSheetHtml(squad({ own: false }), { horns: 3, sapphires: 999, boosts: '' });
  assert.match(foreign, /data-squad-go="from"/);
  assert.match(foreign, /data-squad-go="to"/);
  assert.match(foreign, /data-squad-follow/);
  assert.doesNotMatch(foreign, /data-squad-recall|data-wm-recall|Soldaten/);
  const own = (over: Partial<Squad>, horns = 0, sapphires = 0) => squadSheetHtml(squad({ troops: { slinger: 5, clubman: 0, dinorider: 0 }, ...over }), { horns, sapphires, boosts: '' });
  const byHorn = own({ recall: 'paid' }, 2);
  assert.match(byHorn, /data-squad-recall="item"/);
  assert.match(byHorn, /Rückruf-Horn/);
  const byStone = own({ recall: 'paid' }, 0, RECALL_SAPPHIRES);
  assert.match(byStone, /data-squad-recall="sapphires"/);
  assert.match(byStone, new RegExp(String(RECALL_SAPPHIRES)));
  assert.match(own({ recall: 'paid' }, 0, RECALL_SAPPHIRES - 1), /data-squad-recall="sapphires"[^>]* disabled/);
  assert.match(own({ recall: 'free' }), /data-wm-recall="pvp_1"/);
  assert.match(own({ recall: 'build', buildTarget: 'nest' }), /data-con-recall="nest"/);
  assert.doesNotMatch(own({ back: true }), /recall/);
});
