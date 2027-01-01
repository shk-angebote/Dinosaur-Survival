import test from 'node:test';
import assert from 'node:assert/strict';
import { patchList } from '../src/game/patchList.ts';

/** Kleinster Ersatz für ein Seitenelement: Kinder in Reihenfolge, zählt neu eingehängte. */
class Box {
  kids: Item[] = [];
  moves = 0;
  get firstElementChild() {
    return this.kids[0] ?? null;
  }
  insertBefore(node: Item, before: Item | null) {
    this.kids = this.kids.filter((k) => k !== node);
    const at = before ? this.kids.indexOf(before) : this.kids.length;
    this.kids.splice(at, 0, node);
    node.box = this;
    this.moves += 1;
    return node;
  }
}
class Item {
  box: Box | null = null;
  html: string;
  constructor(html: string) {
    this.html = html;
  }
  get nextElementSibling() {
    return this.box!.kids[this.box!.kids.indexOf(this) + 1] ?? null;
  }
  remove() {
    this.box!.kids = this.box!.kids.filter((k) => k !== this);
  }
}

const setup = () => {
  const box = new Box();
  let made = 0;
  const show = (parts: string[]) => {
    made = 0;
    box.moves = 0;
    patchList(box as unknown as Element, parts, (html) => (made++, new Item(html) as unknown as Element));
    assert.deepEqual(box.kids.map((k) => k.html), parts);
    return { made, moves: box.moves };
  };
  return { box, show };
};

test('tickt nur ein Schild, bleiben alle anderen stehen und werden nicht einmal verschoben', () => {
  const { box, show } = setup();
  show(['vulkan 10', 'dorf', 'dino']);
  const [, dorf, dino] = box.kids;
  assert.deepEqual(show(['vulkan 9', 'dorf', 'dino']), { made: 1, moves: 1 });
  assert.equal(box.kids[1], dorf);
  assert.equal(box.kids[2], dino);
  assert.deepEqual(show(['vulkan 9', 'dorf', 'dino']), { made: 0, moves: 0 });
});

test('Weglassen, Einfügen, Umsortieren und doppelte Einträge ergeben immer die gewünschte Reihenfolge', () => {
  const { show } = setup();
  show(['a', 'b', 'c']);
  assert.equal(show(['a', 'c']).made, 0);
  assert.equal(show(['c', 'x', 'a']).made, 1);
  assert.equal(show(['x', 'x', 'a']).made, 1);
  show([]);
  assert.equal(show(['a']).made, 1);
});
