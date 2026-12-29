/** Start der Verwaltungs-Webseite: `npm run panel`. Anleitung: docs/verwaltung.md */
import http from 'node:http';
import path from 'node:path';
import { MIN_PANEL_TOKEN_LENGTH, PANEL_API_DEFAULT_PORT, panelApiToken } from '../src/server/panelApi.ts';
import { parseTrustProxyHops } from '../src/server/requestGuards.ts';
import { askWorld, createPanel, fetchWorld, parsePanelWorlds } from './server.ts';

const isProd = process.env.NODE_ENV === 'production';
// Teststart ohne Handy-Code: eigener Ordner, damit so ein Konto nie in die echte Verwaltung gerät
const skipCode = process.argv.includes('--ohne-code');
const port = Number(process.env.PANEL_PORT || 3010);
const worlds = parsePanelWorlds(process.env.PANEL_WORLDS || `Lokale Welt=http://127.0.0.1:${PANEL_API_DEFAULT_PORT}`);
const token = panelApiToken(process.env, isProd, path.resolve('data', '.panel-key'));
if (token.length < MIN_PANEL_TOKEN_LENGTH) throw new Error(`PANEL_API_TOKEN fehlt oder ist kürzer als ${MIN_PANEL_TOKEN_LENGTH} Zeichen.`);

const { app, setupCode } = createPanel({
  dir: path.resolve(process.env.PANEL_DATA_DIR || path.join('data', skipCode ? 'panel-test' : 'panel')),
  secure: isProd,
  skipCode,
  trustProxyHops: parseTrustProxyHops(process.env.TRUST_PROXY),
  worlds: () => Promise.all(worlds.map((w) => fetchWorld(w, token))),
  worldNames: worlds.map((w) => w.name),
  ask: (i, route, body) => askWorld(worlds[i], token, route, body),
});
const server = http.createServer(app);
server.on('error', (err) => {
  console.error('[Panel] Nicht gestartet:', err.message);
  process.exit(1);
});
server.listen(port, '127.0.0.1', () => {
  console.log(`[Panel] Verwaltung läuft auf http://localhost:${port}`);
  if (skipCode) console.log('[Panel] TESTSTART: Anmeldung ohne Handy-Code.');
  if (setupCode) console.log(`[Panel] Noch kein Konto. Einrichtungscode: ${setupCode}`);
});
