/**
 * Handel im Marktplatz (18.12.2026): Reiter „Allianz“ (Handelsforum der Allianz) und „Spieler suchen“ (direkter Tausch).
 * Zahlen und Regeln prüft der Server. Hier steht nur die Oberfläche; Hilfsfunktionen in tradeView.ts.
 */
import { checkOffer, isTradeUnlocked, openTradesFor, searchPlayers, DIRECT_AMOUNT, FORUM_AMOUNT, TRADE_MIN_BONFIRE } from './tradeView';

const RES = ['meat', 'wood', 'stone', 'fur'];

export function createMarketTrade(env) {
  const ui = {
    tab: 'alliance',
    query: '',
    target: null, // uid des gewählten Spielers
    busy: false,
    forum: { giveRes: 'wood', giveAmt: '1000', wantRes: 'stone', wantAmt: '1000' },
    direct: { giveRes: 'wood', giveAmt: '1000', wantRes: 'stone', wantAmt: '1000' },
  };
  const mp = () => (typeof window !== 'undefined' ? window.DinoMultiplayer : null);
  const world = () => {
    const m = mp();
    return m && typeof m.getWorldData === 'function' ? m.getWorldData() : null;
  };
  const myUid = () => {
    const m = mp();
    return m && typeof m.getSession === 'function' ? m.getSession().uid : '';
  };
  const stock = (res) => Math.floor((env.getState().resources && env.getState().resources[res]) || 0);
  const name = (res) => env.labels[res] || res;
  const num = (n) => env.fmtNum(n);
  const T = (text) => env.tm(text);
  const say = (text, tone) => env.showToast(T(text), tone);

  function resSelect(form, field) {
    return `<select class="mt-input" data-trade-in="${field}" data-trade-form="${form}">${RES.map(
      (r) => `<option value="${r}" ${ui[form][field] === r ? 'selected' : ''}>${name(r)}</option>`
    ).join('')}</select>`;
  }
  function amountInput(form, field) {
    return `<input class="mt-input mt-amount mono" type="number" inputmode="numeric" data-trade-in="${field}" data-trade-form="${form}" value="${env.esc(ui[form][field])}" />`;
  }
  function offerForm(form, buttonLabel, action) {
    return `
      <div class="mt-form">
        <label class="mt-field"><span>${T('Ich gebe')}</span><div class="mt-pair">${amountInput(form, 'giveAmt')}${resSelect(form, 'giveRes')}</div></label>
        <label class="mt-field"><span>${T('Ich möchte')}</span><div class="mt-pair">${amountInput(form, 'wantAmt')}${resSelect(form, 'wantRes')}</div></label>
        <button type="button" class="btn-primary" data-trade-do="${action}" ${ui.busy ? 'disabled' : ''}>${buttonLabel}</button>
      </div>`;
  }

  function allianceHTML() {
    const w = world();
    const ali = w && w.myAlliance;
    if (!ali) {
      return `<div class="gate-notice"><p class="gate-notice-title">${T('Keine Allianz')}</p><p class="gate-notice-desc">${T('Tritt einer Allianz bei, um mit ihren Mitgliedern im Handelsforum zu tauschen.')}</p></div>`;
    }
    const me = myUid();
    const posts = (ali.tradePosts || []).filter((p) => p.status === 'open');
    const rows = posts.length === 0
      ? `<p class="mt-empty">${T('Im Handelsforum liegt gerade keine Anfrage.')}</p>`
      : posts.map((p) => {
          const own = p.creatorUid === me;
          const can = stock(p.requestResource) >= p.requestAmount;
          return `
            <div class="mt-row">
              <div class="mt-row-main">
                <strong>${env.esc(p.creatorTribeName)}</strong>
                <span><span>${T('bietet')}</span> <b class="mono">${num(p.offerAmount)}</b> <span>${name(p.offerResource)}</span> · <span>${T('will')}</span> <b class="mono">${num(p.requestAmount)}</b> <span>${name(p.requestResource)}</span></span>
              </div>
              ${own
                ? `<button type="button" class="mt-btn" data-trade-do="forum-cancel" data-id="${env.esc(p.postId)}" ${ui.busy ? 'disabled' : ''}>${T('Zurückziehen')}</button>`
                : `<button type="button" class="mt-btn mt-btn-go" data-trade-do="forum-accept" data-id="${env.esc(p.postId)}" ${can && !ui.busy ? '' : 'disabled'}>${T(can ? 'Annehmen' : 'Zu wenig')}</button>`}
            </div>`;
        }).join('');
    return `
      <p class="sheet-section-title">${T('Offene Anfragen deiner Allianz')}</p>
      <div class="mt-list">${rows}</div>
      <p class="sheet-section-title">${T('Neue Anfrage stellen')}</p>
      ${offerForm('forum', T('Anfrage ins Forum stellen'), 'forum-post')}
      <p class="mt-hint">${T(`Deine Ware wird beim Stellen hinterlegt. Zieht du die Anfrage zurück, bekommst du sie wieder. Mengen von ${num(FORUM_AMOUNT.min)} bis ${num(FORUM_AMOUNT.max)}.`)}</p>`;
  }

  function resultsHTML() {
    const w = world();
    const me = myUid();
    const settlements = (w && w.settlements) || [];
    const mine = settlements.find((s) => s.uid === me);
    const home = mine ? { x: mine.tileX, y: mine.tileY } : { x: 0, y: 0 };
    const hits = searchPlayers(settlements, ui.query, me, home);
    if (hits.length === 0) return `<p class="mt-empty">${T('Kein Spieler gefunden.')}</p>`;
    return hits.map((h) => `
      <div class="mt-row ${ui.target === h.uid ? 'is-picked' : ''}">
        <div class="mt-row-main"><strong>${env.esc(h.tribeName)}</strong><span>${T(`Signalfeuer ${h.bonfireLevel} · ${num(h.power)} Kraft · ${num(h.distance)} Felder`)}</span></div>
        <button type="button" class="mt-btn ${ui.target === h.uid ? '' : 'mt-btn-go'}" data-trade-do="${ui.target === h.uid ? 'unpick' : 'pick'}" data-id="${env.esc(h.uid)}">${T(ui.target === h.uid ? 'Schließen' : 'Handeln')}</button>
      </div>
      ${ui.target === h.uid ? `<div class="mt-picked">${offerForm('direct', T('Angebot senden'), 'propose')}<p class="mt-hint">${T(`Ihr beide müsst bestätigen. Mengen von ${DIRECT_AMOUNT.min} bis ${num(DIRECT_AMOUNT.max)}.`)}</p></div>` : ''}
    `).join('');
  }

  function openOffersHTML() {
    const w = world();
    const me = myUid();
    const open = openTradesFor((w && w.trades) || [], me);
    if (open.length === 0) return `<p class="mt-empty">${T('Keine offenen Tauschangebote.')}</p>`;
    return open.map((t) => {
      const mineIsFrom = t.fromUid === me;
      const partner = mineIsFrom ? t.toTribeName : t.fromTribeName;
      const give = mineIsFrom ? [t.offerAmount, t.offerResource] : [t.requestAmount, t.requestResource];
      const get = mineIsFrom ? [t.requestAmount, t.requestResource] : [t.offerAmount, t.offerResource];
      return `
        <div class="mt-row ${t.waitingForMe ? 'is-waiting' : ''}">
          <div class="mt-row-main"><strong>${env.esc(partner)}</strong>
            <span><span>${T('Du gibst')}</span> <b class="mono">${num(give[0])}</b> <span>${name(give[1])}</span> · <span>${T('du bekommst')}</span> <b class="mono">${num(get[0])}</b> <span>${name(get[1])}</span></span>
            <span class="mt-state">${T(t.waitingForMe ? 'Wartet auf deine Bestätigung' : 'Wartet auf den anderen Spieler')}</span></div>
          <div class="mt-btns">
            ${t.waitingForMe ? `<button type="button" class="mt-btn mt-btn-go" data-trade-do="confirm" data-id="${env.esc(t.tradeId)}" ${ui.busy ? 'disabled' : ''}>${T('Bestätigen')}</button>` : ''}
            <button type="button" class="mt-btn" data-trade-do="cancel" data-id="${env.esc(t.tradeId)}" ${ui.busy ? 'disabled' : ''}>${T('Abbrechen')}</button>
          </div>
        </div>`;
    }).join('');
  }

  function playersHTML() {
    return `
      <p class="sheet-section-title">${T('Offene Tauschangebote')}</p>
      <div class="mt-list">${openOffersHTML()}</div>
      <p class="sheet-section-title">${T('Spieler suchen')}</p>
      <input class="mt-input mt-search" type="search" placeholder="${env.esc(T('Name des Stammes'))}" data-trade-in="query" value="${env.esc(ui.query)}" />
      <div class="mt-list" data-trade-results>${resultsHTML()}</div>`;
  }

  function html() {
    if (!isTradeUnlocked(env.getBonfireLevel())) {
      return `<div class="gate-notice"><p class="gate-notice-title">${T('Handel noch gesperrt')}</p><p class="gate-notice-desc">${T(`Der Handel wird mit den Allianzen freigeschaltet (Signalfeuer Stufe ${TRADE_MIN_BONFIRE}).`)}</p></div>`;
    }
    const tabs = [['alliance', T('Allianz')], ['players', T('Spieler suchen')]];
    return `
      <div class="mt-root">
        <div class="mt-tabs" role="tablist">${tabs.map(([id, label]) => `<button type="button" role="tab" class="mt-tab ${ui.tab === id ? 'active' : ''}" data-trade-tab="${id}">${label}</button>`).join('')}</div>
        ${ui.tab === 'players' ? playersHTML() : allianceHTML()}
      </div>`;
  }

  async function run(fn, okText) {
    if (ui.busy) return;
    ui.busy = true;
    env.rerender();
    try {
      const res = await fn();
      if (res && res.ok) {
        if (okText) say(okText, 'ok');
      } else {
        say((res && res.error) || 'Das hat nicht geklappt.', 'err');
      }
    } catch (err) {
      say('Der Spielserver ist nicht erreichbar.', 'err');
    }
    ui.busy = false;
    env.rerender();
  }

  /** Klick auf ein Element der Handels-Ansicht. true = behandelt. */
  function onClick(target) {
    const tab = target.closest('[data-trade-tab]');
    if (tab) {
      ui.tab = tab.dataset.tradeTab;
      env.rerender();
      return true;
    }
    const btn = target.closest('[data-trade-do]');
    if (!btn) return false;
    const m = mp();
    if (!m) return true;
    const id = btn.dataset.id;
    switch (btn.dataset.tradeDo) {
      case 'pick': ui.target = id; env.rerender(); break;
      case 'unpick': ui.target = null; env.rerender(); break;
      case 'forum-post': {
        const f = ui.forum;
        const chk = checkOffer('forum', f.giveRes, f.giveAmt, f.wantRes, f.wantAmt, stock(f.giveRes));
        if (!chk.ok) { say(chk.error, 'warn'); break; }
        run(() => m.createAllianceTradePost({ offerResource: f.giveRes, offerAmount: chk.give, requestResource: f.wantRes, requestAmount: chk.want }), 'Anfrage ins Forum gestellt.');
        break;
      }
      case 'forum-accept': run(() => m.acceptAllianceTradePost(id), 'Getauscht!'); break;
      case 'forum-cancel': run(() => m.cancelAllianceTradePost(id), 'Anfrage zurückgezogen.'); break;
      case 'propose': {
        const f = ui.direct;
        const chk = checkOffer('direct', f.giveRes, f.giveAmt, f.wantRes, f.wantAmt, stock(f.giveRes));
        if (!chk.ok) { say(chk.error, 'warn'); break; }
        const w = world();
        const s = ((w && w.settlements) || []).find((x) => x.uid === ui.target);
        if (!s) { say('Spieler nicht gefunden.', 'err'); break; }
        run(async () => {
          const res = await m.proposeTrade({ toUid: s.uid, toTribeName: s.tribeName, offerResource: f.giveRes, offerAmount: chk.give, requestResource: f.wantRes, requestAmount: chk.want });
          if (res.ok) ui.target = null;
          return res;
        }, 'Angebot gesendet. Ihr beide müsst bestätigen.');
        break;
      }
      case 'confirm': run(() => m.confirmTrade(id), 'Bestätigt.'); break;
      case 'cancel': run(() => m.cancelTrade(id), 'Angebot abgebrochen.'); break;
      default: return false;
    }
    return true;
  }

  /** Eingabe in einem Feld der Handels-Ansicht (merkt sich den Wert, ohne neu zu zeichnen). */
  function onInput(target) {
    const el = target.closest('[data-trade-in]');
    if (!el) return false;
    if (el.dataset.tradeIn === 'query') {
      ui.query = el.value;
      const box = document.querySelector('[data-trade-results]');
      if (box) box.innerHTML = resultsHTML();
      return true;
    }
    const form = ui[el.dataset.tradeForm];
    if (form) form[el.dataset.tradeIn] = el.value;
    return true;
  }

  /** Neue Daten vom Server: Ansicht auffrischen, aber nicht mitten in einer Eingabe. */
  function onWorldChange() {
    const active = typeof document !== 'undefined' ? document.activeElement : null;
    if (active && active.matches && active.matches('[data-trade-in]')) return;
    env.rerender();
  }

  return { html, onClick, onInput, onWorldChange };
}
