import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeWorldPath, startRedirectTarget, worldPathFromLocation } from '../src/services/lastWorld.ts';

test('Welt-Pfad aus der Adresse: Welt 1 ist leer, andere Welten /w/<name>', () => {
  assert.equal(worldPathFromLocation('/'), '');
  assert.equal(worldPathFromLocation('/index.html'), '');
  assert.equal(worldPathFromLocation('/w/2/'), '/w/2');
  assert.equal(worldPathFromLocation('/w/2'), '/w/2');
  assert.equal(worldPathFromLocation('/w/test_3/irgendwas'), '/w/test_3');
  assert.equal(worldPathFromLocation('/wx/2/'), '');
});

test('Pfade aus der Welt-Liste werden vereinheitlicht und Fremdes abgelehnt', () => {
  assert.equal(normalizeWorldPath('/'), '');
  assert.equal(normalizeWorldPath(''), '');
  assert.equal(normalizeWorldPath('/w/2'), '/w/2');
  assert.equal(normalizeWorldPath('/w/2/'), '/w/2');
  for (const bad of ['//evil.com', 'https://evil.com', '/w/../x', '/w/2?x=1', null, 5, '/W/2']) assert.equal(normalizeWorldPath(bad), null, String(bad));
});

test('Start: auf Welt 1 wird in die zuletzt gespielte Welt weitergeleitet, aber nur einmal und nie in Schleifen', () => {
  const go = (o: Partial<Parameters<typeof startRedirectTarget>[0]>) => startRedirectTarget({ pathname: '/', search: '', stored: '/w/2', alreadyRedirected: false, ...o });
  assert.equal(go({}), '/w/2/');
  assert.equal(go({ stored: '' }), null);
  assert.equal(go({ stored: null }), null);
  assert.equal(go({ pathname: '/w/2/' }), null);
  assert.equal(go({ pathname: '/w/3/', stored: '/w/2' }), null);
  assert.equal(go({ alreadyRedirected: true }), null);
  assert.equal(go({ search: '?welt=1' }), null);
  assert.equal(go({ stored: '//evil.com' }), null);
});
