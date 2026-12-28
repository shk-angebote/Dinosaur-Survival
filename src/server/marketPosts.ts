/**
 * Handelsposten auf dem Server (18.12.2026): reine Funktionen auf der Angebotsliste.
 * Die angebotene Ware wird beim Einstellen hinterlegt (der Aufrufer bucht sie ab) und beim Zurückziehen
 * oder Verfallen zurückgegeben. Der Aufrufer bucht auch die Gutschriften; hier steht nur, wer was bekommt.
 */
import type { MarketPostDTO, ResourceKey } from '../shared/apiTypes.ts';
import { MARKET_POST_RULES as R, isFairRatio } from '../shared/marketRules.ts';
import { OWN_CHARACTER_TRADE, isSameAccount } from '../shared/characterRules.ts';

export type ResourceAmounts = Partial<Record<ResourceKey, number>>;
export type MarketFail = { ok: false; status: number; code: string; error: string };

const RESOURCES: readonly string[] = ['meat', 'wood', 'stone', 'fur'];
const fail = (status: number, code: string, error: string): MarketFail => ({ ok: false, status, code, error });

export interface NewPostRequest { offerResource: unknown; offerAmount: unknown; requestResource: unknown; requestAmount: unknown }

/** Neues Angebot prüfen und anlegen (Ware abbuchen muss der Aufrufer, wenn `ok`). Hängt es vorne an die Liste. */
export function createMarketPost(
  posts: MarketPostDTO[],
  creator: { uid: string; tribeName: string },
  req: NewPostRequest,
  nowMs: number,
  postId: string
): { ok: true; post: MarketPostDTO } | MarketFail {
  const offerResource = String(req.offerResource);
  const requestResource = String(req.requestResource);
  if (!RESOURCES.includes(offerResource) || !RESOURCES.includes(requestResource)) return fail(400, 'invalid_resource', 'Ungültige Ressource gewählt.');
  if (offerResource === requestResource) return fail(400, 'same_resource', 'Angebotene und gewünschte Ressource müssen sich unterscheiden.');
  const offerAmount = Math.floor(Number(req.offerAmount));
  const requestAmount = Math.floor(Number(req.requestAmount));
  const inRange = (n: number) => Number.isFinite(n) && n >= R.minAmount && n <= R.maxAmount;
  if (!inRange(offerAmount) || !inRange(requestAmount)) {
    return fail(400, 'invalid_amount', `Die Mengen müssen zwischen ${R.minAmount} und ${R.maxAmount} liegen.`);
  }
  if (!isFairRatio(offerAmount, requestAmount)) {
    return fail(400, 'unfair_ratio', 'Das Tauschverhältnis ist zu unausgeglichen (erlaubt: von 1:2 bis 2:1).');
  }
  const open = posts.filter((p) => p.status === 'open' && p.expiresAt > nowMs);
  if (open.filter((p) => p.creatorUid === creator.uid).length >= R.maxOpenPerPlayer) {
    return fail(409, 'too_many_own', `Du hast schon ${R.maxOpenPerPlayer} offene Angebote. Ziehe zuerst eines zurück.`);
  }
  if (open.length >= R.maxOpenTotal) return fail(409, 'market_full', 'Der Handelsposten ist voll. Versuche es später noch einmal.');
  const post: MarketPostDTO = {
    postId, creatorUid: creator.uid, creatorTribeName: creator.tribeName,
    offerResource: offerResource as ResourceKey, offerAmount, requestResource: requestResource as ResourceKey, requestAmount,
    status: 'open', createdAt: nowMs, expiresAt: nowMs + R.lifetimeMs,
  };
  posts.unshift(post);
  return { ok: true, post };
}

export type AcceptResult =
  | { ok: true; post: MarketPostDTO; charge: ResourceAmounts; creditAcceptor: ResourceAmounts; creditCreator: ResourceAmounts }
  | MarketFail;

/** Angebot annehmen: markiert es als abgeschlossen. Der Aufrufer zieht dem Annehmenden `charge` ab (vorher prüfen: `peekAccept`). */
export function peekAccept(posts: MarketPostDTO[], postId: string, acceptorUid: string, nowMs: number): AcceptResult {
  const post = posts.find((p) => p.postId === postId);
  if (!post) return fail(404, 'not_found', 'Angebot nicht gefunden.');
  if (post.status !== 'open' || post.expiresAt <= nowMs) return fail(409, 'closed', 'Dieses Angebot ist nicht mehr offen.');
  if (post.creatorUid === acceptorUid) return fail(409, 'own_post', 'Das eigene Angebot kannst du nicht annehmen.');
  if (isSameAccount(post.creatorUid, acceptorUid)) return fail(409, 'own_character', OWN_CHARACTER_TRADE);
  return {
    ok: true, post,
    charge: { [post.requestResource]: post.requestAmount },
    creditAcceptor: { [post.offerResource]: post.offerAmount },
    creditCreator: { [post.requestResource]: post.requestAmount },
  };
}

/** Nach erfolgreicher Abbuchung: Angebot abschließen. */
export function completeMarketPost(post: MarketPostDTO, acceptor: { uid: string; tribeName: string }, nowMs: number): MarketPostDTO {
  post.status = 'completed';
  post.acceptedByUid = acceptor.uid;
  post.acceptedByTribeName = acceptor.tribeName;
  post.completedAt = nowMs;
  return post;
}

/** Eigenes offenes Angebot zurückziehen. `refund` ist die hinterlegte Ware. */
export function cancelMarketPost(
  posts: MarketPostDTO[], postId: string, uid: string, nowMs: number
): { ok: true; post: MarketPostDTO; refund: ResourceAmounts } | MarketFail {
  const post = posts.find((p) => p.postId === postId);
  if (!post) return fail(404, 'not_found', 'Angebot nicht gefunden.');
  if (post.creatorUid !== uid) return fail(403, 'not_owner', 'Nur der Ersteller kann das Angebot zurückziehen.');
  if (post.status !== 'open') return fail(409, 'closed', 'Dieses Angebot ist nicht mehr offen.');
  post.status = 'cancelled';
  post.completedAt = nowMs;
  return { ok: true, post, refund: { [post.offerResource]: post.offerAmount } };
}

/** Abgelaufene Angebote schließen. Gibt zurück, wer welche Ware wiederbekommt. */
export function expireMarketPosts(posts: MarketPostDTO[], nowMs: number): Array<{ uid: string; refund: ResourceAmounts }> {
  const out: Array<{ uid: string; refund: ResourceAmounts }> = [];
  for (const post of posts) {
    if (post.status !== 'open' || post.expiresAt > nowMs) continue;
    post.status = 'expired';
    post.completedAt = nowMs;
    out.push({ uid: post.creatorUid, refund: { [post.offerResource]: post.offerAmount } });
  }
  return out;
}

/** Alte abgeschlossene Angebote entfernen (Dateigröße). Offene bleiben immer. */
export function pruneMarketPosts(posts: MarketPostDTO[], nowMs: number): MarketPostDTO[] {
  const open = posts.filter((p) => p.status === 'open');
  const closed = posts
    .filter((p) => p.status !== 'open' && nowMs - (p.completedAt ?? p.createdAt) <= R.closedKeepMs)
    .sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0))
    .slice(0, R.maxClosedKept);
  return [...open, ...closed].sort((a, b) => b.createdAt - a.createdAt);
}

/** Gespeicherte Liste laden: kaputte Einträge fallen weg. */
export function loadMarketPosts(raw: unknown): MarketPostDTO[] {
  if (!Array.isArray(raw)) return [];
  const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const out: MarketPostDTO[] = [];
  for (const r of raw.slice(0, 300)) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    if (typeof o.postId !== 'string' || typeof o.creatorUid !== 'string') continue;
    if (!RESOURCES.includes(String(o.offerResource)) || !RESOURCES.includes(String(o.requestResource))) continue;
    const status = ['open', 'completed', 'cancelled', 'expired'].includes(String(o.status)) ? (o.status as MarketPostDTO['status']) : null;
    if (!status || num(o.offerAmount) < 1 || num(o.requestAmount) < 1) continue;
    out.push({
      postId: o.postId.slice(0, 64), creatorUid: o.creatorUid.slice(0, 80), creatorTribeName: String(o.creatorTribeName ?? '').slice(0, 40),
      offerResource: o.offerResource as ResourceKey, offerAmount: Math.floor(num(o.offerAmount)),
      requestResource: o.requestResource as ResourceKey, requestAmount: Math.floor(num(o.requestAmount)),
      status, createdAt: num(o.createdAt), expiresAt: num(o.expiresAt),
      ...(typeof o.acceptedByUid === 'string' ? { acceptedByUid: o.acceptedByUid.slice(0, 80) } : {}),
      ...(typeof o.acceptedByTribeName === 'string' ? { acceptedByTribeName: o.acceptedByTribeName.slice(0, 40) } : {}),
      ...(o.completedAt !== undefined ? { completedAt: num(o.completedAt) } : {}),
    });
  }
  return out;
}

/** Gast-Konto wurde ein verifiziertes Konto: Angebote und Käufe mitnehmen. */
export function renameMarketPlayer(posts: MarketPostDTO[], from: string, to: string): void {
  for (const p of posts) {
    if (p.creatorUid === from) p.creatorUid = to;
    if (p.acceptedByUid === from) p.acceptedByUid = to;
  }
}
