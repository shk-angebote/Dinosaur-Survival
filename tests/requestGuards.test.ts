import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ConnectionCounter,
  buildAllowedOrigins,
  createCorsMiddleware,
  createMessageBudget,
  createRateLimiter,
  getClientIpFromRaw,
  ipKey,
  onlyPost,
  parseTrustProxyHops,
  tokenOrIpKey,
} from '../src/server/requestGuards.ts';

function mockReq(o: any = {}): any {
  return { method: o.method || 'GET', headers: o.headers || {}, socket: { remoteAddress: o.ip || '1.1.1.1' } };
}
function mockRes(): any {
  const r: any = { code: 200, headers: {}, body: null };
  r.setHeader = (k: string, v: string) => { r.headers[k] = v; };
  r.status = (c: number) => { r.code = c; return r; };
  r.json = (b: any) => { r.body = b; return r; };
  r.end = () => r;
  return r;
}
function run(handler: any, req: any) {
  const res = mockRes();
  let nexted = false;
  handler(req, res, () => { nexted = true; });
  return { res, nexted };
}

test('Anfragelimit: erlaubt bis zum Limit, blockiert danach mit 429 und Wartezeit', () => {
  let now = 1_000_000;
  const limiter = createRateLimiter({ windowMs: 60_000, max: 3, keyFn: (r) => ipKey(r, 0), now: () => now });
  assert.deepEqual([1, 2, 3, 4].map(() => run(limiter, mockReq()).nexted), [true, true, true, false]);
  const blocked = run(limiter, mockReq());
  assert.equal(blocked.res.code, 429);
  assert.ok(Number(blocked.res.headers['Retry-After']) >= 1);
  assert.equal(blocked.res.body.ok, false);
  assert.equal(run(limiter, mockReq({ ip: '2.2.2.2' })).nexted, true);
  now += 61_000;
  assert.equal(run(limiter, mockReq()).nexted, true);
});

test('Nur POST: GET wird nie begrenzt', () => {
  const limiter = onlyPost(createRateLimiter({ windowMs: 60_000, max: 1, keyFn: () => 'k' }));
  run(limiter, mockReq({ method: 'POST' }));
  assert.equal(run(limiter, mockReq({ method: 'POST' })).res.code, 429);
  assert.equal(run(limiter, mockReq({ method: 'GET' })).nexted, true);
});

test('Schlüssel: pro Token oder Adresse', () => {
  const a = tokenOrIpKey(mockReq({ headers: { authorization: 'Bearer abcdefghijkl' } }), 0);
  const b = tokenOrIpKey(mockReq({ headers: { authorization: 'Bearer zzzzzzzzzzzz' } }), 0);
  assert.notEqual(a, b);
  assert.equal(tokenOrIpKey(mockReq(), 0), 'ip:1.1.1.1');
});

test('Adresse hinter Proxy: Header nur beachten, wenn Proxys konfiguriert sind', () => {
  assert.equal(getClientIpFromRaw('9.9.9.9', '6.6.6.6', 0), '9.9.9.9');
  assert.equal(getClientIpFromRaw('10.0.0.1', '6.6.6.6, 7.7.7.7', 1), '7.7.7.7');
  assert.equal(getClientIpFromRaw('10.0.0.1', '6.6.6.6, 7.7.7.7', 2), '6.6.6.6');
  assert.equal(getClientIpFromRaw('10.0.0.1', undefined, 1), '10.0.0.1');
  assert.equal(parseTrustProxyHops('abc'), 0);
  assert.equal(parseTrustProxyHops('99'), 0);
  assert.equal(parseTrustProxyHops('1'), 1);
});

test('CORS: nur bekannte Webseiten erhalten eine Freigabe', () => {
  const allowed = buildAllowedOrigins('https://test.example.com/, ');
  const cors = createCorsMiddleware(allowed);
  assert.equal(run(cors, mockReq({ headers: { origin: 'https://dinosurvival.dpdns.org' } })).res.headers['Access-Control-Allow-Origin'], 'https://dinosurvival.dpdns.org');
  assert.equal(run(cors, mockReq({ headers: { origin: 'https://boese-seite.example' } })).res.headers['Access-Control-Allow-Origin'], undefined);
  assert.equal(run(cors, mockReq({ method: 'OPTIONS', headers: { origin: 'https://boese-seite.example' } })).res.code, 403);
  assert.equal(run(cors, mockReq({ method: 'OPTIONS', headers: { origin: 'http://localhost:3000' } })).res.code, 204);
  assert.equal(run(cors, mockReq({ headers: { origin: 'https://test.example.com' } })).res.headers['Access-Control-Allow-Origin'], 'https://test.example.com');
  assert.equal(run(cors, mockReq()).nexted, true);
});

test('WebSocket: Verbindungsgrenze pro Adresse und Nachrichten pro Zeitfenster', () => {
  const cc = new ConnectionCounter();
  assert.deepEqual([1, 2, 3].map(() => cc.tryAcquire('x', 2)), [true, true, false]);
  cc.release('x');
  assert.equal(cc.tryAcquire('x', 2), true);

  let t = 0;
  const budget = createMessageBudget(3, 10_000, () => t);
  assert.deepEqual([budget(), budget(), budget(), budget()], [true, true, true, false]);
  t = 10_001;
  assert.equal(budget(), true);
});

test('Die Trupp-Befehle an Bauwerken haben ein eigenes Anfragelimit', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  assert.match(src, /app\.use\('\/api\/v1\/alliances\/construction',\s*onlyPost\(createRateLimiter\(/);
});
