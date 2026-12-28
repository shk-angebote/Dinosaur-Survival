import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { fn, source } from './fixtures/gameRuntime.ts';

/** Erster Start (28.12.2026): Die Willkommenskarte lag über der offenen Tagesbelohnung. Jetzt kommt eins nach dem anderen. */
let stored: Record<string, string> = {};
let broken = false;
(globalThis as any).localStorage = {
  getItem: (k: string) => { if (broken) throw new Error('gesperrt'); return stored[k] ?? null; },
  setItem: (k: string, v: string) => { if (broken) throw new Error('gesperrt'); stored[k] = v; },
};
const fresh = async () => import(`../src/game/welcome.ts?${Math.random()}`);
beforeEach(() => { stored = {}; broken = false; });

test('Die Karten sind nur für einen neuen Stamm fällig, und nur einmal je Gerät', async () => {
  const { isWelcomeDue, finishWelcome } = await fresh();
  assert.equal(isWelcomeDue(0), true);
  assert.equal(isWelcomeDue(1), false);
  finishWelcome();
  assert.equal(isWelcomeDue(0), false);
  assert.equal((await fresh()).isWelcomeDue(0), false, 'auch nach dem Neuladen');
});

test('Erlaubt der Browser kein Speichern, sind die Karten trotzdem nach einmal Lesen erledigt', async () => {
  broken = true;
  const { isWelcomeDue, finishWelcome } = await fresh();
  assert.equal(isWelcomeDue(0), true);
  finishWelcome();
  assert.equal(isWelcomeDue(0), false);
});

/** Spielt den Start nach und gibt zurück, was wann aufgeht. */
function start(options: { due: () => boolean; claimable: boolean; report?: object | null }) {
  const opened: string[] = [];
  const timers: Array<() => void> = [];
  const open = new Function('deps', `
    const { isWelcomeDue, canClaimDailyLogin, openDailyLoginModal, showOfflineReport, setTimeout } = deps;
    const state = { buildings: { bonfire: { level: 0 } } };
    ${fn('openStartWindows')}
    return openStartWindows;
  `)({
    isWelcomeDue: options.due,
    canClaimDailyLogin: () => options.claimable,
    openDailyLoginModal: ({ onAfterClose }: { onAfterClose: (() => void) | null }) => { opened.push('Tagesbelohnung'); onAfterClose?.(); },
    showOfflineReport: () => opened.push('Bericht'),
    setTimeout: (run: () => void) => timers.push(run),
  });
  open(options.report ?? null);
  return { opened, tick: () => timers.splice(0).forEach((run) => run()) };
}

test('Die Tagesbelohnung wartet, bis die letzte Karte zu ist', () => {
  let due = true;
  const s = start({ due: () => due, claimable: true });
  s.tick();
  s.tick();
  assert.deepEqual(s.opened, []);
  due = false;
  s.tick();
  assert.deepEqual(s.opened, ['Tagesbelohnung']);
  s.tick();
  assert.equal(s.opened.length, 1);
});

test('Ohne Karten bleibt alles wie bisher: erst die Tagesbelohnung, dann der Bericht der Abwesenheit', () => {
  assert.deepEqual(start({ due: () => false, claimable: true, report: {} }).opened, ['Tagesbelohnung', 'Bericht']);
  assert.deepEqual(start({ due: () => false, claimable: false, report: {} }).opened, ['Bericht']);
  assert.deepEqual(start({ due: () => false, claimable: false }).opened, []);
});

test('Karten und schwebende Knöpfe erscheinen erst nach dem Startbildschirm', async () => {
  assert.match(source, /started: Boolean\(state\?\.started\) && !isOnTitleScreen\(\)/);
  const { WelcomeCards } = await import('../src/components/WelcomeCards.tsx');
  const html = (visible: boolean, bonfireLevel: number | undefined) => renderToStaticMarkup(createElement(WelcomeCards, { started: visible, bonfireLevel }));
  assert.match(html(true, 0), /Willkommen bei Ashvale Tribes/);
  assert.equal(html(false, 0), '');
  assert.equal(html(true, 3), '');
  assert.equal(html(true, undefined), '', 'der Spielstand ist noch nicht da');
});
