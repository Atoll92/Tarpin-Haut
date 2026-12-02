/* Tarpin Haut's server: the API (server/app.ts) on a SQLite store (server/db.ts), the site from dist/ in production,
   Vite and the engine assembled on the fly in development. Settings: server/config.ts (environment variables). */
import 'dotenv/config';
import express from 'express';
import { loadConfig } from './server/config.ts';
import { applyRetention, importLegacyJson, openDb } from './server/db.ts';
import { loadGameData } from './server/gamedata.ts';
import { createApp } from './server/app.ts';

async function startServer() {
  const cfg = loadConfig();
  const db = openDb(cfg.dbPath);
  const imported = importLegacyJson(db, cfg.legacyJson);
  if (imported) console.log(`[store] imported ${cfg.legacyJson}: ${imported.players} pilots, ${imported.runs} runs, ${imported.ghosts} ghosts`);
  const retain = () => {
    try {
      const r = applyRetention(db, cfg);
      if (Object.values(r).some((n) => n > 0)) console.log('[store] retention', r);
    } catch (err) { console.warn('[store] retention failed', err); }
  };
  retain();
  setInterval(retain, 6 * 3600_000).unref();

  const game = loadGameData();
  const root = express();

  if (!cfg.isProd) {
    // the engine as it is in game-src/, assembled on each request
    const { assembleEngineCss, assembleEngineJs } = await import('./scripts/build-game.mjs');
    root.get('/tarpin-engine.js', (_req, res) => { res.type('application/javascript; charset=utf-8'); res.send(assembleEngineJs()); });
    root.get('/tarpin-engine.css', (_req, res) => { res.type('text/css; charset=utf-8'); res.send(assembleEngineCss()); });
  }

  root.use(createApp({ cfg: { ...cfg, serveApp: cfg.isProd && cfg.serveApp }, db, game }));

  if (!cfg.isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
    root.use(vite.middlewares);
  }

  const server = root.listen(cfg.port, cfg.host, () => {
    console.log(`Tarpin Haut server listening on http://${cfg.host}:${cfg.port} (${cfg.isProd ? 'production' : 'development'}, db ${cfg.dbPath})`);
  });
  const stop = () => { server.close(() => { db.close(); process.exit(0); }); setTimeout(() => process.exit(0), 5000).unref(); };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

startServer();
