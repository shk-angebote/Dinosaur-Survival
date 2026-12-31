/* eslint-disable */
/**
 * Laden: HTML für den Reiter „Laden“ (Wanderhändler, VIP-Laden, Saphir-Laden).
 * Reine Funktionen; Befehle an den Server und Klicks stehen in gameRuntime.js.
 */
import { gameIcon } from './hudIcons';
import { SHIELD_ITEMS } from '../shared/shieldRules';
import { VIP_SAPPHIRE_PACKAGES } from '../shared/vipRules';
import { SAPPHIRE_GOODS, VIP_GOODS, vipDiscount, vipGoodLeft, vipShopEndsAt } from '../shared/shopGoods';
import { traderFreeLeft, traderRefreshCost, traderUnit } from '../shared/traderRules';

export const SHOP_TABS = [
  { id: 'trader', label: 'Wanderhändler' },
  { id: 'vip', label: 'VIP-Laden' },
  { id: 'sapphires', label: 'Saphir-Laden' },
];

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

export function buildShopHTML(ctx) {
  const free = traderFreeLeft(ctx.trader, ctx.now);
  const body = ctx.tab === 'sapphires' ? sapphiresHTML(ctx) : ctx.tab === 'vip' ? vipHTML(ctx) : traderHTML(ctx);
  return `<div class="shop-tabs" role="tablist" aria-label="Laden">${SHOP_TABS.map((t) => `<button type="button" role="tab" aria-selected="${t.id === ctx.tab}" class="${t.id === ctx.tab ? 'is-active' : ''}" data-shop-tab="${t.id}">${t.label}${t.id === 'trader' && free ? '<i class="shop-tab-dot"></i>' : ''}</button>`).join('')}</div>
    ${ctx.notice ? `<p class="shop-notice${ctx.notice.ok ? '' : ' is-err'}" role="status">${esc(ctx.notice.text)}</p>` : ''}
    <div class="shop-body">${body}</div>`;
}
