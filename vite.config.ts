import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

// the version written by scripts/build-game.mjs (public/version.json): the page carries it, to notice when the site has a newer one
function readBuildVersion(): { id: string; commit: string; date: string } {
  try {
    const v = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'public/version.json'), 'utf8'));
    if (v && typeof v.id === 'string') return { id: v.id, commit: String(v.commit || ''), date: String(v.date || '') };
  } catch { /* not built yet: development */ }
  return { id: 'dev', commit: '', date: '' };
}

export default defineConfig(() => {
  const assetsBase = String(process.env.VITE_ASSETS_BASE || '').trim().replace(/\/+$/, '');
  const validAssetsBase = /^https?:\/\/[^/\s]+(\/[^\s?#]*)?$/i.test(assetsBase) ? assetsBase : '';
  return {
    base: './',
    define: { __TARPIN_BUILD__: JSON.stringify(readBuildVersion()) },
    build: { rollupOptions: { input: { play: path.resolve(__dirname, 'play.html') } } },      // the game; the landing page is public/index.html, copied as it is
    plugins: [
      react(),
      tailwindcss(),
      // Optional CDN base URL for heavy static packs (levels/, data/): set VITE_ASSETS_BASE=https://cdn.<domain> at build time (deploy/LISEZ-MOI.md § 12).
      // Empty by default: dist/play.html is untouched and assets stay same-origin.
      {
        name: 'inject-assets-base',
        transformIndexHtml() {
          if (!validAssetsBase) return [];
          const origin = new URL(validAssetsBase).origin;
          return [
            { tag: 'link', attrs: { rel: 'preconnect', href: origin, crossorigin: '' }, injectTo: 'head-prepend' },
            { tag: 'script', children: `window.__TARPIN_ASSETS_BASE=${JSON.stringify(validAssetsBase)};`, injectTo: 'head-prepend' },
          ];
        },
      },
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
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          if (process.env.GITHUB_PAGES === 'true' && fs.existsSync(distDir)) {
            for (const dir of ['levels', 'vendor', 'data', 'landing']) {
              const srcDir = path.resolve(__dirname, dir);
              const dstDir = path.resolve(distDir, dir);
              if (fs.existsSync(srcDir)) {
                fs.cpSync(srcDir, dstDir, {recursive: true, force: true});
              }
            }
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
