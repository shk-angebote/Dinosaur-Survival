import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hqMinMembers } from '../src/server/allianceTest.ts';

test('Mindestmitglieder für den Hauptstützpunkt: Standard 10, im Testbetrieb per Schalter änderbar, im Livebetrieb nie', () => {
  assert.equal(hqMinMembers('hq', {}), 10);
  assert.equal(hqMinMembers('hq', { ALLIANCE_TEST_MIN_MEMBERS: '1' }), 1);
  assert.equal(hqMinMembers('hq', { ALLIANCE_TEST_MIN_MEMBERS: '3' }), 3);
  assert.equal(hqMinMembers('hq', { ALLIANCE_TEST_MIN_MEMBERS: '0' }), 10, 'Null oder Unsinn zählt nicht');
  assert.equal(hqMinMembers('hq', { ALLIANCE_TEST_MIN_MEMBERS: 'abc' }), 10);
  assert.equal(hqMinMembers('hq', { ALLIANCE_TEST_MIN_MEMBERS: '1', NODE_ENV: 'production' }), 10);
});
