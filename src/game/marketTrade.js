/**
 * Handel im Marktplatz (18.12.2026): Reiter „Allianz“ (Handelsforum der Allianz) und „Spieler suchen“ (direkter Tausch).
 * Zahlen und Regeln prüft der Server. Hier steht nur die Oberfläche; Hilfsfunktionen in tradeView.ts.
 */
import { isSameAccount } from '../shared/characterRules';
import { checkOffer, isTradeUnlocked, marketListFor, openTradesFor, searchPlayers, timeLeft, DIRECT_AMOUNT, FORUM_AMOUNT, MARKET_POST_RULES, TRADE_MIN_BONFIRE } from './tradeView';

const RES = ['meat', 'wood', 'stone', 'fur'];

export function createMarketTrade(env) {
  const ui = {
    tab: 'alliance',
    query: '',
    target: null, // uid des gewählten Spielers
    busy: false,
    forum: { giveRes: 'wood', giveAmt: '1000', wantRes: 'stone', wantAmt: '1000' },
    direct: { giveRes: 'wood', giveAmt: '1000', wantRes: 'stone', wantAmt: '1000' },
    market: { giveRes: 'wood', giveAmt: '1000', wantRes: 'stone', wantAmt: '1000' },
    posts: null, // Handelsposten vom Server (null = noch nicht geladen)
    postsError: '',
    postsAt: 0,
    loading: false,
    note: null, // letzte Meldung ({ text, tone }), steht oben im Fenster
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
  /** Ergebnis oder Grund einer Ablehnung oben im Fenster zeigen. */
  const say = (text, tone) => {
    ui.note = { text, tone };
    env.showToast(T(text), tone);
    env.rerender();
  };
  /** Ware des eigenen anderen Charakters: Der Server lässt den Tausch nicht zu, also gibt es auch keinen Knopf. */
  const twinHint = () => `<span class="mt-state">${T('Dein anderer Charakter')}</span>`;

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
                : isSameAccount(p.creatorUid, me) ? twinHint()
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

  /** Handelsposten vom Server holen und neu zeichnen. */
  async function loadPosts() {
    const m = mp();
    if (!m || typeof m.fetchMarketPosts !== 'function' || ui.loading) return;
    ui.loading = true;
    try {
      const res = await m.fetchMarketPosts();
      if (res && res.ok) { ui.posts = res.posts || []; ui.postsError = ''; } else { ui.postsError = (res && res.error) || 'Der Spielserver ist nicht erreichbar.'; }
    } catch (err) {
      ui.postsError = 'Der Spielserver ist nicht erreichbar.';
    }
    ui.postsAt = Date.now();
    ui.loading = false;
    if (ui.tab === 'market') env.rerender();
  }
  function leftLabel(expiresAt) {
    const t = timeLeft(expiresAt, env.now());
    return T(t.unit === 'd' ? `noch ${t.n} Tg.` : t.unit === 'h' ? `noch ${t.n} Std.` : `noch ${t.n} Min.`);
  }

  function marketHTML() {
    if (ui.posts === null) {
      return `<p class="mt-empty">${T(ui.postsError ? ui.postsError : 'Handelsposten wird geladen …')}</p>${ui.postsError ? `<button type="button" class="mt-btn" data-trade-do="market-refresh">${T('Erneut versuchen')}</button>` : ''}`;
    }
    const me = myUid();
    const { others, mine } = marketListFor(ui.posts, me);
    const row = (p, own) => {
      const can = stock(p.requestResource) >= p.requestAmount;
      return `
        <div class="mt-row ${own ? 'is-picked' : ''}">
          <div class="mt-row-main">
            <strong>${env.esc(p.creatorTribeName)}</strong>
            <span><span>${T('bietet')}</span> <b class="mono">${num(p.offerAmount)}</b> <span>${name(p.offerResource)}</span> · <span>${T('will')}</span> <b class="mono">${num(p.requestAmount)}</b> <span>${name(p.requestResource)}</span></span>
            <span class="mt-state">${leftLabel(p.expiresAt)}</span>
          </div>
          ${own
            ? `<button type="button" class="mt-btn" data-trade-do="market-cancel" data-id="${env.esc(p.postId)}" ${ui.busy ? 'disabled' : ''}>${T('Zurückziehen')}</button>`
            : isSameAccount(p.creatorUid, me) ? twinHint()
            : `<button type="button" class="mt-btn mt-btn-go" data-trade-do="market-accept" data-id="${env.esc(p.postId)}" ${can && !ui.busy ? '' : 'disabled'}>${T(can ? 'Annehmen' : 'Zu wenig')}</button>`}
        </div>`;
    };
    const othersHTML = others.length ? others.map((p) => row(p, false)).join('') : `<p class="mt-empty">${T('Am Handelsposten liegt gerade kein Angebot.')}</p>`;
    const mineHTML = mine.length ? `<p class="sheet-section-title">${T('Deine Angebote')}</p><div class="mt-list">${mine.map((p) => row(p, true)).join('')}</div>` : '';
    return `
      <p class="sheet-section-title">${T('Angebote aller Spieler')}</p>
      <div class="mt-list">${othersHTML}</div>
      ${mineHTML}
      <p class="sheet-section-title">${T('Neues Angebot einstellen')}</p>
      ${offerForm('market', T('Angebot einstellen'), 'market-post')}
      <p class="mt-hint">${T('Deine Ware wird beim Einstellen hinterlegt. Läuft das Angebot nach drei Tagen ab oder ziehst du es zurück, bekommst du sie wieder.')}</p>
      <p class="mt-hint">${T(`Mengen von ${num(MARKET_POST_RULES.minAmount)} bis ${num(MARKET_POST_RULES.maxAmount)}. Das Verhältnis darf höchstens doppelt so groß sein. Höchstens drei offene Angebote.`)}</p>
      <button type="button" class="mt-btn" data-trade-do="market-refresh" ${ui.loading ? 'disabled' : ''}>${T('Aktualisieren')}</button>`;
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
    const tabs = [['alliance', T('Allianz')], ['players', T('Spieler suchen')], ['market', T('Handelsposten')]];
    return `
      <div class="mt-root">
        <div class="mt-tabs" role="tablist">${tabs.map(([id, label]) => `<button type="button" role="tab" class="mt-tab ${ui.tab === id ? 'active' : ''}" data-trade-tab="${id}">${label}</button>`).join('')}</div>
        ${ui.note ? `<p class="mt-note is-${ui.note.tone}" role="status">${env.esc(T(ui.note.text))}</p>` : ''}
        ${ui.tab === 'players' ? playersHTML() : ui.tab === 'market' ? marketHTML() : allianceHTML()}
      </div>`;
  }

  async function run(fn, okText) {
    if (ui.busy) return;
    ui.busy = true;
    ui.note = null;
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
      ui.note = null;
      env.rerender();
      if (ui.tab === 'market') loadPosts();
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
      case 'market-refresh': loadPosts(); break;
      case 'market-post': {
        const f = ui.market;
        const chk = checkOffer('market', f.giveRes, f.giveAmt, f.wantRes, f.wantAmt, stock(f.giveRes));
        if (!chk.ok) { say(chk.error, 'warn'); break; }
        run(async () => {
          const res = await m.createMarketPost({ offerResource: f.giveRes, offerAmount: chk.give, requestResource: f.wantRes, requestAmount: chk.want });
          await loadPosts();
          return res;
        }, 'Angebot eingestellt.');
        break;
      }
      case 'market-accept': run(async () => { const res = await m.acceptMarketPost(id); await loadPosts(); return res; }, 'Getauscht!'); break;
      case 'market-cancel': run(async () => { const res = await m.cancelMarketPost(id); await loadPosts(); return res; }, 'Angebot zurückgezogen.'); break;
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
    if (ui.tab === 'market') {
      if (Date.now() - ui.postsAt > 10000) loadPosts();
      return;
    }
    env.rerender();
  }

  return { html, onClick, onInput, onWorldChange };
}
