/** Fingerabdrücke aller Dateien unter `<dir>/assets`, beim Bauen berechnet (vite.config.ts). */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { AssetVersions } from '../shared/assetVersions.ts';

export const ASSET_VERSIONS_FILE = 'asset-versions.json';

export function hashAssets(dir: string): AssetVersions {
  const out: AssetVersions = {};
  const files = fs.readdirSync(path.join(dir, 'assets'), { recursive: true, withFileTypes: true }).filter((e) => e.isFile());
  for (const e of files) {
    const full = path.join(e.parentPath, e.name);
    out[path.relative(dir, full).replaceAll('\\', '/')] = createHash('sha256').update(fs.readFileSync(full)).digest('hex').slice(0, 8);
  }
  return out;
}

/** Liste aus dem fertigen Build; fehlt sie, wird nichts dauerhaft behalten. */
export function readAssetVersions(distDir: string): AssetVersions {
  try {
    return JSON.parse(fs.readFileSync(path.join(distDir, ASSET_VERSIONS_FILE), 'utf8')) as AssetVersions;
  } catch {
    return {};
  }
}
