import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {ASSET_VERSIONS_FILE, hashAssets} from './src/server/assetHashes';

/** Neueste Version aus patchnotes/, steht in Absturzmeldungen. */
const gameVersion = fs
  .readdirSync(path.resolve(__dirname, 'patchnotes'))
  .filter((f) => /^\d+\.\d+\.\d+\.json$/.test(f))
  .map((f) => f.slice(0, -5))
  .sort((a, b) => a.localeCompare(b, undefined, {numeric: true}))
  .at(-1);

export default defineConfig(({command}) => {
  // Nur im fertigen Build: Geräte behalten Modelle, bis sich ihr Inhalt ändert (src/shared/assetVersions.ts)
  const assetVersions = command === 'build' ? hashAssets(path.resolve(__dirname, 'public')) : {};
  return {
    define: {__GAME_VERSION__: JSON.stringify(gameVersion ?? ''), __ASSET_VERSIONS__: JSON.stringify(assetVersions)},
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir)) {
            fs.writeFileSync(path.join(distDir, ASSET_VERSIONS_FILE), JSON.stringify(assetVersions));
          }
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
