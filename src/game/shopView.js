/* eslint-disable */
/**
 * Laden: HTML für den Reiter „Laden“ (Wanderhändler, VIP-Laden, Saphir-Laden, Roulette).
 * Reine Funktionen; Befehle an den Server und Klicks stehen in gameRuntime.js.
 */
import { gameIcon } from './hudIcons';
import { SHIELD_ITEMS } from '../shared/shieldRules';
import { VIP_SAPPHIRE_PACKAGES } from '../shared/vipRules';
import { SAPPHIRE_GOODS, VIP_GOODS, vipDiscount, vipGoodLeft, vipShopEndsAt } from '../shared/shopGoods';
import { ROULETTE, ROULETTE_FIELDS, ROULETTE_RESERVE, RULER_GOODS, rouletteSpinsLeft, rouletteStakeable, rulerGoodLeft, rulerShopEndsAt } from '../shared/rouletteRules';
import { OBSIDIAN_AURA, ownsObsidianVolcano } from '../shared/skinRules';
import { traderFreeLeft, traderRefreshCost, traderUnit } from '../shared/traderRules';

export const SHOP_TABS = [
  { id: 'trader', label: 'Wanderhändler' },
  { id: 'vip', label: 'VIP-Laden' },
  { id: 'sapphires', label: 'Saphir-Laden' },
  { id: 'roulette', label: 'Roulette' },
];

/** Der Reiter erscheint ab VIP 10. Ist das Rad abgeschaltet, nur noch für alle, die etwas einzulösen haben. */
export function showsRoulette(ctx) {
  const s = ctx.roulette;
  return Boolean(s && ctx.vipLevel >= ROULETTE.minVip && (!s.off || s.points || s.fragments));
}

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Restzeit als 09:58:26, ab einem Tag als 3d 09:58:26. */
export function shopClock(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const days = Math.floor(s / 86_400);
  return (days ? `${days}d ` : '') + [Math.floor((s % 86_400) / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, '0')).join(':');
}

/** Der Wanderhändler: Kapuze aus einem Saurierschädel, Fellkragen, Laterne mit Glut. */
const TRADER_ART = `<svg class="shop-art" viewBox="0 0 360 170" preserveAspectRatio="xMinYMax slice" aria-hidden="true">
  <defs>
    <radialGradient id="shopGlow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ff9a3c" stop-opacity=".75"/><stop offset="1" stop-color="#ff7a1a" stop-opacity="0"/></radialGradient>
    <linearGradient id="shopSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1713"/><stop offset="1" stop-color="#5a2a16"/></linearGradient>
  </defs>
  <rect width="360" height="170" fill="url(#shopSky)"/>
  <path d="M150 132 214 62l22 8 20-14 26 30 78 46v38H150Z" fill="#3a1d14"/>
  <path d="m214 62 9 20 13-12 9 18 11-32 8 9-10 40-19-12-17 9-14-24Z" fill="#7c3216"/>
  <circle cx="176" cy="58" r="66" fill="url(#shopGlow)"/>
  <g stroke="#2a1608" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">
    <path d="M18 170c0-44 26-62 66-62s68 18 68 62Z" fill="#6f3c22"/>
    <path d="M70 116h30l-5 54H75Z" fill="#a85a2a"/>
    <path d="M26 128c2-20 26-28 58-28s58 8 60 28c-10 12-20 2-28 10-10-10-20 4-32 4s-22-14-32-4c-8-8-16 2-26-10Z" fill="#e6cfa4"/>
    <path d="M56 70c0-22 12-32 28-32s28 10 28 32c0 20-12 36-28 36S56 90 56 70Z" fill="#d79a6a"/>
    <path d="M58 78c6 6 14 2 26 2s20 4 26-2c2 22-10 42-26 42S56 100 58 78Z" fill="#8a4a26"/>
    <path d="M74 88c6 4 14 4 20 0" fill="none" stroke="#f3d9b0"/>
    <path d="M80 66c-1 6-2 10 4 11" fill="none"/>
    <path d="M44 66C40 30 58 10 86 10c30 0 44 22 38 56-8-8-12-16-16-16-6 0-6 10-12 10s-6-9-12-9-6 9-12 9-6-10-12-10c-4 0-10 8-16 16Z" fill="#efe2c2"/>
    <path d="M58 22 40 6M110 20l16-16" fill="none" stroke-width="6" stroke="#efe2c2"/>
    <ellipse cx="68" cy="36" rx="8" ry="6" fill="#3a1d14"/><ellipse cx="102" cy="36" rx="8" ry="6" fill="#3a1d14"/>
    <path d="M140 150c10-14 20-34 30-60" fill="none" stroke="#6f3c22" stroke-width="16"/>
    <path d="M176 26v12M164 38h24l4 34h-32Z" fill="#4a2a18"/>
    <path d="M169 44h14l2 22h-18Z" fill="#ffb648"/>
    <path d="M160 92c0-10 6-16 12-16s12 6 10 14-14 14-22 2Z" fill="#d79a6a"/>
  </g>
  <circle cx="70" cy="66" r="2.8" fill="#2a1608"/><circle cx="98" cy="66" r="2.8" fill="#2a1608"/>
  <circle cx="68" cy="37" r="2.4" fill="#ff9a3c"/><circle cx="102" cy="37" r="2.4" fill="#ff9a3c"/>
</svg>`;

const goodsIcon = (key) => gameIcon(key === 'sapphires' ? 'sapphire' : key === 'fur' ? 'pelt' : key);

/**
 * Eine Kachel. `left` ist die Zeile „Übrig“, `off` der Rabatt, `closed` steht statt des Preises
 * (gekauft, ausverkauft, VIP-Stufe fehlt) und sperrt den Knopf.
 */
const tile = ({ attr, icon, accent, n, name, left, off, price, pay = 'sapphires', short, closed, locked }, ctx) => `<button type="button" class="shop-ware${closed ? (locked ? ' is-locked' : ' is-sold') : ''}" ${attr} ${closed || ctx.busy ? 'disabled' : ''}>
    ${off ? `<span class="shop-off mono">-${off}%</span>` : ''}
    <span class="shop-ware-icon" style="--ware:${accent}">${icon}${n ? `<b class="mono">${ctx.fmtInt(n)}</b>` : ''}</span>
    <span class="shop-ware-name">${esc(name)}</span>
    ${left ? `<span class="shop-left">${left}</span>` : ''}
    ${closed ? `<span class="shop-price is-sold">${closed}</span>` : `<span class="shop-price mono${short ? ' is-short' : ''}">${goodsIcon(pay)}${ctx.fmtNum(price)}</span>`}
  </button>`;

const goodsLook = (g, ctx) => (g.res
  ? { icon: goodsIcon(g.res), accent: '#a8794a', name: ctx.resourceLabels[g.res] }
  : { icon: ctx.itemIcon(g.item), accent: ctx.itemAccent(g.item), name: ctx.itemName(g.item) });

const offerTile = (o, i, ctx) => tile({
  ...goodsLook(o, ctx), attr: `data-trader-buy="${i}"`, n: o.n, off: o.sold ? 0 : o.off, price: o.price, pay: o.pay,
  short: o.pay === 'sapphires' ? ctx.sapphires < o.price : (ctx.resources[o.pay] || 0) < o.price, closed: o.sold ? 'Gekauft' : ''
}, ctx);

function traderHTML(ctx) {
  const s = ctx.trader;
  const cost = traderRefreshCost(s, ctx.now);
  const free = traderFreeLeft(s, ctx.now);
  const wares = s && s.until > ctx.now ? s.offers : null;
  return `<div class="shop-banner">${TRADER_ART}
      <div class="shop-banner-side">
        <span class="shop-banner-label">Neue Waren in</span>
        <strong class="mono" id="shopTraderClock">${wares ? shopClock(s.until - ctx.now) : '--:--:--'}</strong>
        <button type="button" class="shop-refresh${cost ? ' is-paid' : ''}" data-trader-refresh="${cost}" ${!wares || ctx.busy ? 'disabled' : ''}>${cost ? `<span>Aktualisieren</span><b class="mono">${gameIcon('sapphire')}${cost}</b>` : '<span>Gratis aktualisieren</span>'}</button>
        <span class="shop-banner-note">${free ? `Heute noch ${free}× gratis` : 'Morgen wieder gratis'}</span>
      </div>
    </div>
    ${wares ? `<div class="shop-wares">${wares.map((o, i) => offerTile(o, i, ctx)).join('')}</div>
    <p class="shop-note">Jede Ware gibt es nur einmal. Beim Aktualisieren bringt der Händler sechs neue.</p>` : '<p class="shop-note">Der Händler packt gerade seine Waren aus.</p>'}`;
}

function vipHTML(ctx) {
  const tiles = VIP_GOODS.map((g) => {
    const left = vipGoodLeft(g, ctx.vipShop, ctx.now);
    const locked = ctx.vipLevel < g.minVip;
    return tile({
      ...goodsLook(g, ctx), attr: `data-shop-vipgood="${g.id}"`, n: g.res ? traderUnit(ctx.bonfire) : g.n, off: vipDiscount(g), price: g.price,
      short: ctx.sapphires < g.price, left: locked || !left ? '' : `Übrig: ${left}`, locked, closed: locked ? `Ab VIP ${g.minVip}` : left ? '' : 'Ausverkauft'
    }, ctx);
  });
  return `<div class="shop-week"><span>Neue Waren in</span><strong class="mono" id="shopVipClock">${shopClock(vipShopEndsAt(ctx.now) - ctx.now)}</strong></div>
    <div class="shop-wares">${tiles.join('')}</div>
    <p class="shop-note">Der Rabatt gilt gegenüber dem Saphir-Laden. Rohstoffpakete werden mit deinem Signalfeuer größer.</p>`;
}

function sapphiresHTML(ctx) {
  const tiles = [
    ...SAPPHIRE_GOODS.map((g) => ({ ...goodsLook(g, ctx), attr: `data-shop-good="${g.item}"`, n: g.n, price: g.price })),
    ...Object.entries(SHIELD_ITEMS).map(([id, s]) => ({ icon: gameIcon('fire'), accent: '#ea7a1f', name: ctx.itemName(id), attr: `data-shop-ring="${id}"`, n: 1, price: s.sapphires })),
    ...Object.entries(VIP_SAPPHIRE_PACKAGES).map(([pts, price]) => ({ icon: gameIcon('vip'), accent: '#d99a1c', name: 'VIP-Punkte', attr: `data-shop-vip="${pts}"`, n: Number(pts), price })),
  ];
  return `<div class="shop-wares">${tiles.map((x) => tile({ ...x, short: ctx.sapphires < x.price }, ctx)).join('')}</div>`;
}

const FIELD_DEG = 360 / ROULETTE_FIELDS.length;
/** Drehwinkel, bei dem das Feld oben unter dem Zeiger steht: mindestens vier ganze Runden weiter als `from`. */
export const wheelAngleFor = (field, from) => {
  const target = (360 - field * FIELD_DEG) % 360;
  return from + 4 * 360 + ((((target - from) % 360) + 360) % 360);
};

const WHEEL_COLORS = { red: '#b8351d', black: '#201716', green: '#2f8f3f' };
const wheelSVG = (angle) => {
  const at = (deg, rad) => `${(100 + rad * Math.sin((deg * Math.PI) / 180)).toFixed(2)} ${(100 - rad * Math.cos((deg * Math.PI) / 180)).toFixed(2)}`;
  const fields = ROULETTE_FIELDS.map((c, i) => `<path d="M100 100 L${at((i - 0.5) * FIELD_DEG, 88)} A88 88 0 0 1 ${at((i + 0.5) * FIELD_DEG, 88)} Z" fill="${WHEEL_COLORS[c]}"/>`).join('');
  const pegs = ROULETTE_FIELDS.map((_, i) => `<circle cx="${at((i + 0.5) * FIELD_DEG, 88).replace(' ', '" cy="')}" r="3.2" fill="#f6d9a0"/>`).join('');
  return `<div class="roulette-wheel"><svg viewBox="0 0 200 200" aria-hidden="true">
      <circle cx="100" cy="100" r="98" fill="#6b3a1c" stroke="#2a1608" stroke-width="3"/>
      <g id="rouletteWheel" style="transform:rotate(${angle}deg)" stroke="#e6b765" stroke-width="1.5">${fields}<g stroke="none">${pegs}</g>
        <path d="M${at(0, 60)} l7 9 -5 12 -7 -4 -2 -9Z" fill="#54466a" stroke="#ffb27a"/></g>
      <circle cx="100" cy="100" r="25" fill="#8a4a20" stroke="#2a1608" stroke-width="3"/>
      <path d="M100 82c10 9 14 15 14 21a14 14 0 0 1-28 0c0-5 3-8 6-11 1 4 3 5 4 5 2-4 2-9 4-15Z" fill="#ffb648" stroke="#2a1608" stroke-width="2"/>
      <path d="M100 22 90 1h20Z" fill="#fff0cf" stroke="#2a1608" stroke-width="2.5" stroke-linejoin="round"/>
    </svg></div>`;
};

const BETS = [['red', 'Rot'], ['black', 'Schwarz'], ['green', 'Grün']];
const skinRow = (icon, title, sub, share, button) => `<div class="shop-row">${gameIcon(icon, 'shop-row-icon')}<div class="shop-row-text"><strong>${title}</strong><span>${sub}</span><i class="shop-bar"><i style="width:${Math.min(100, Math.floor(share * 100))}%"></i></i></div>${button || ''}</div>`;
const skinButton = (attr, label, busy) => `<button type="button" class="shop-row-button" ${attr} ${busy ? 'disabled' : ''}>${label}</button>`;
const wearButton = (on, id, off, busy) => skinButton(`data-earned-skin="${on ? off : id}"`, on ? 'Ablegen' : 'Anlegen', busy);

function rouletteHTML(ctx) {
  const s = ctx.roulette;
  const spare = rouletteStakeable(ctx.vipPoints);
  const spins = rouletteSpinsLeft(s, ctx.now);
  const many = Math.min(ROULETTE.maxCount, spins, Math.floor(spare / ROULETTE.stake));
  const spinButton = (n) => `<button type="button" class="shop-refresh" data-roulette-spin="${n}" ${many < n || ctx.busy ? 'disabled' : ''}><span>${n}× drehen</span><b class="mono">${ctx.fmtInt(ROULETTE.stake * n)} VIP</b></button>`;
  const wheel = s.off ? '<p class="shop-note">Das Roulette ist zurzeit geschlossen.</p>' : `<div class="roulette-box">
      <div class="roulette-info"><span>Einsetzbare VIP-Punkte</span><b class="mono">${ctx.fmtInt(spare)}</b><span>Drehungen heute</span><b class="mono">${spins}/${ROULETTE.dailySpins}</b></div>
      ${wheelSVG(ctx.wheelAngle)}
      ${ctx.lastSpins.length > 1 ? `<p class="roulette-hint">Deine ${ctx.lastSpins.length} Drehungen. Das Rad zeigt nur die letzte.</p>` : ''}
      <div class="roulette-last">${ctx.lastSpins.map((x) => `<span class="is-${ROULETTE_FIELDS[x.field]}">${x.fragments ? gameIcon('obsidian') : x.points ? `+${x.points}` : ''}</span>`).join('')}</div>
      <div class="roulette-bets" role="group" aria-label="Farbe wählen">${BETS.map(([id, label]) => `<button type="button" class="is-${id}${ctx.bet === id ? ' is-picked' : ''}" aria-pressed="${ctx.bet === id}" data-roulette-bet="${id}"><span>${label}</span><b class="mono">${gameIcon('ruler')}${ROULETTE.win[id]}</b></button>`).join('')}</div>
      <div class="roulette-go">${spinButton(1)}${spinButton(Math.max(2, many))}</div>
    </div>
    <p class="shop-note">Chancen: Rot 7 von 15, Schwarz 7 von 15, Grün 1 von 15. Landet das Rad auf Grün, bekommst du immer ein Obsidian-Fragment, egal was du gewählt hast.</p>
    <p class="shop-note">Die ersten ${ctx.fmtInt(ROULETTE_RESERVE)} VIP-Punkte kannst du nicht einsetzen. So behältst du VIP 10.</p>`;
  const goods = RULER_GOODS.map((g) => {
    const left = rulerGoodLeft(g, s, ctx.now);
    return tile({ ...goodsLook(g, ctx), attr: `data-ruler-good="${g.item}"`, n: g.n, price: g.price, pay: 'ruler', short: s.points < g.price, left: left ? `Übrig: ${left}` : '', closed: left ? '' : 'Ausverkauft' }, ctx);
  });
  return `${wheel}
    <div class="shop-week"><span>Herrscherpunkte</span><strong class="mono roulette-points">${gameIcon('ruler')}${ctx.fmtInt(s.points)}</strong></div>
    <div class="shop-week"><span>Neue Waren in</span><strong class="mono" id="shopRulerClock">${shopClock(rulerShopEndsAt(ctx.now) - ctx.now)}</strong></div>
    <div class="shop-wares">${goods.join('')}</div>
    ${skinRow('obsidian', 'Siedlungsskin Obsidianvulkan', `${s.fragments} von ${ROULETTE.fragments} Fragmenten`, s.fragments / ROULETTE.fragments, ownsObsidianVolcano(s) && wearButton(s.wearsVolcano, 'obsidian_volcano', 'settlement_off', ctx.busy))}
    <p class="shop-note">Der Obsidianvulkan hilft allen Siedlungen im Umkreis von ${OBSIDIAN_AURA.radius} Feldern: Ausbildung, Heilung und Marsch ${OBSIDIAN_AURA.pct} % schneller. Mehrere Obsidianvulkane zählen nicht mehrfach.</p>
    ${skinRow('ruler', 'Obsidian-Tyrann des Herrschers', s.ownsMarch ? 'Marschskin freigeschaltet' : `${ctx.fmtInt(ROULETTE.marchSkin)} Herrscherpunkte`, s.ownsMarch ? 1 : s.points / ROULETTE.marchSkin, s.ownsMarch ? wearButton(s.wearsMarch, 'ruler_march', 'march_off', ctx.busy) : skinButton('data-ruler-skin-buy="1"', 'Kaufen', ctx.busy))}`;
}

export function buildShopHTML(ctx) {
  const free = traderFreeLeft(ctx.trader, ctx.now);
  const body = ctx.tab === 'sapphires' ? sapphiresHTML(ctx) : ctx.tab === 'vip' ? vipHTML(ctx) : ctx.tab === 'roulette' && showsRoulette(ctx) ? rouletteHTML(ctx) : traderHTML(ctx);
  return `<div class="shop-tabs" role="tablist" aria-label="Laden">${SHOP_TABS.filter((t) => t.id !== 'roulette' || showsRoulette(ctx)).map((t) => `<button type="button" role="tab" aria-selected="${t.id === ctx.tab}" class="${t.id === ctx.tab ? 'is-active' : ''}" data-shop-tab="${t.id}">${t.label}${t.id === 'trader' && free ? '<i class="shop-tab-dot"></i>' : ''}</button>`).join('')}</div>
    ${ctx.notice ? `<p class="shop-notice${ctx.notice.ok ? '' : ' is-err'}" role="status">${esc(ctx.notice.text)}</p>` : ''}
    <div class="shop-body">${body}</div>`;
}
