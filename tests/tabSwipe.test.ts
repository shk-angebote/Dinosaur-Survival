import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { useTabSwipe } from '../src/hooks/useTabSwipe.ts';

test('Wischen zwischen Reitern verschluckt keine Klicks (Maus am Touch-Laptop, verwackelter Finger)', () => {
  let handlers: Record<string, unknown> = {};
  const Probe = () => {
    handlers = useTabSwipe({ tabs: ['a', 'b'], activeId: 'a', onSelect: () => {} }).bind() as Record<string, unknown>;
    return null;
  };
  renderToStaticMarkup(createElement(Probe));
  // Mit „filterTaps“ hängt die Bibliothek einen Klick-Filter ein, der alles verwirft, was sie nicht als Fingertipp erkannt hat
  assert.deepEqual(Object.keys(handlers).filter((name) => /click/i.test(name)), []);
  assert.ok(Object.keys(handlers).length > 0, 'gewischt werden kann weiterhin');
});
