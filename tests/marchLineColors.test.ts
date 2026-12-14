import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MARCH_LINE_COLORS, marchLineSide } from '../src/shared/marchLineColors';

const alliance = { memberUids: ['ben'], members: [{ uid: 'cem' }] };

test('Marschlinien: eigene grün, Allianz blau, andere rot', () => {
  const color = (uid: string) => MARCH_LINE_COLORS[marchLineSide({ uid, kind: 'hunt' }, 'anna', alliance)];
  assert.equal(color('anna'), '#4ade80');
  assert.equal(color('ben'), '#38bdf8');
  assert.equal(color('cem'), '#38bdf8');
  assert.equal(color('dora'), '#f87171');
});

test('Ohne Allianz sind alle Fremden rot, Schwärme bleiben lila', () => {
  assert.equal(marchLineSide({ uid: 'ben', kind: 'gather' }, 'anna', null), 'other');
  assert.equal(marchLineSide({ uid: 'ben' }, null, null), 'other');
  assert.equal(marchLineSide({ uid: 'swarm', kind: 'swarm' }, 'anna', alliance), 'swarm');
});
