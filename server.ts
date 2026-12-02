import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assembleEngineCss, assembleEngineJs } from './scripts/build-game.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isProd = process.env.NODE_ENV === 'production';

const DAILY_THEMES = [
  {
    id: 'vieux-port-ombriere',
    title: 'Slalom du Vieux-Port',
    subtitle: 'Passez sous l’Ombrière et filez au ras des mâts à pleine vitesse',
    level: 'global',
    lieu: 'vieux-port',
    craft: 'quad',
    ambiance: 'doree',
    targetScore: 1200,
    durationSec: 60,
    spot: { x: -83, z: 75.8, yOffset: 10 },
  },
  {
    id: 'plongeon-bonne-mere',
    title: 'Plongeon de la Bonne Mère',
    subtitle: 'Décollez de la colline de Vauban et enchaînez les plongeons vers le port',
    level: 'global',
    lieu: 'bonne-mere',
    craft: 'quad',
    ambiance: 'crepuscule',
    targetScore: 1500,
    durationSec: 60,
    spot: { x: -140.6, z: 389, yOffset: 24 },
  },
  {
    id: 'soiree-velodrome',
    title: 'Nuit au Vélodrome',
    subtitle: 'Plongez dans l’arène illuminée et frôlez la couverture du stade',
    level: 'global',
    lieu: 'velodrome',
    craft: 'quad',
    ambiance: 'match',
    targetScore: 1400,
    durationSec: 60,
    spot: { x: 337.5, z: 747.1, yOffset: 18 },
  },
  {
    id: 'rues-panier-major',
    title: 'Rues du Panier & Major',
    subtitle: 'Enchaînez les passages étroits entre les façades historiques',
    level: 'global',
    lieu: 'panier',
    craft: 'quad',
    ambiance: 'matin',
    targetScore: 1300,
    durationSec: 60,
    spot: { x: -230.9, z: -49, yOffset: 12 },
  },
  {
    id: 'arches-vallon',
    title: 'Arches du Vallon des Auffes',
    subtitle: 'Passez sous le viaduc et rasez les flots de la Corniche',
    level: 'global',
    lieu: 'vallon-des-auffes',
    craft: 'quad',
    ambiance: 'mistral',
    targetScore: 1600,
    durationSec: 60,
    spot: { x: -560, z: 357, yOffset: 14 },
  },
  {
    id: 'rue-italie-express',
    title: "Sprint Rue d'Italie",
    subtitle: 'Accès rapide : rase-mottes et frôlements au cœur du 6e arrondissement',
    level: 'marseille',
    lieu: 'rue-italie',
    craft: 'quad',
    ambiance: 'doree',
    targetScore: 1000,
    durationSec: 60,
    spot: { x: 0, z: 0, yOffset: 8 },
  },
];

interface PlayerStat {
  pilotId: string;
  pilotName: string;
  km: number;
  eur: number;
  sard: number;
  style: number;
  bestCombo: number;
  maxKmh: number;
  updatedAt: string;
}

interface DailyRun {
  pilotId: string;
  pilotName: string;
  score: number;
  bestCombo: number;
  maxKmh: number;
  createdAt: string;
}

interface ViralStore {
  players: Record<string, PlayerStat>;
  daily: Record<string, { runs: DailyRun[]; ghost: number[][] | null; ghostPilot: string }>;
}

const STORE_PATH = path.join(__dirname, 'data', 'viral-store.json');

function createEmptyStore(): ViralStore {
  return { players: {}, daily: {} };
}

function loadStore(): ViralStore {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')) as Partial<ViralStore>;
      const base = createEmptyStore();
      if (parsed.players && typeof parsed.players === 'object') {
        for (const [id, p] of Object.entries(parsed.players)) {
          if (!p || !id) continue;
          base.players[id] = {
            pilotId: id.slice(0, 64),
            pilotName: (typeof p.pilotName === 'string' ? p.pilotName : 'Minot').slice(0, 24) || 'Minot',
            km: Number(p.km) || 0,
            eur: Number(p.eur) || 0,
            sard: Math.round(Number(p.sard) || 0),
            style: Math.round(Number(p.style) || 0),
            bestCombo: Math.max(1, Math.round(Number(p.bestCombo) || 1)),
            maxKmh: Math.max(0, Math.round(Number(p.maxKmh) || 0)),
            updatedAt: typeof p.updatedAt === 'string' ? p.updatedAt : new Date().toISOString(),
          };
        }
      }
      if (parsed.daily && typeof parsed.daily === 'object') {
        base.daily = parsed.daily;
      }
      return base;
    }
  } catch (err) {
    console.warn('[store] Failed to read viral-store.json, resetting:', err);
  }
  return createEmptyStore();
}

let storeData: ViralStore = loadStore();

function saveStore() {
  try {
    fs.mkdirSync(path.dirname(STORE_PATH), { recursive: true });
    const tmp = STORE_PATH + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(storeData), 'utf8');
    fs.renameSync(tmp, STORE_PATH);
  } catch (err) {
    console.warn('[store] Failed to save viral-store.json:', err);
  }
}

function playerScore(p: PlayerStat): number {
  return Math.round(p.style + p.km * 120 + p.eur * 15 + p.sard * 40);
}

function getRankedPlayers() {
  return Object.values(storeData.players)
    .map((p) => ({ ...p, score: playerScore(p) }))
    .sort((a, b) => b.score - a.score || b.maxKmh - a.maxKmh || a.pilotName.localeCompare(b.pilotName, 'fr'))
    .slice(0, 50);
}

function utcDayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function dailyChallengeFor(dateStr: string) {
  let hash = 0;
  for (let i = 0; i < dateStr.length; i++) {
    hash = (hash * 31 + dateStr.charCodeAt(i)) | 0;
  }
  const idx = Math.abs(hash) % DAILY_THEMES.length;
  return { date: dateStr, ...DAILY_THEMES[idx] };
}

function sanitizePilotId(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

function sanitizePilotName(raw: unknown, fallbackId: string): string {
  const cleaned = (typeof raw === 'string' ? raw.trim() : '').slice(0, 24);
  if (cleaned) return cleaned;
  return fallbackId ? `Pilote-${fallbackId.slice(-4).toUpperCase()}` : 'Minot Anonyme';
}

let cachedRues: unknown = null;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  // Static game assets (served before Vite so 400MB levels aren't duplicated)
  const staticOpts = { maxAge: isProd ? '1d' : '0', fallthrough: true };
  app.use('/levels', express.static(path.join(__dirname, 'levels'), staticOpts));
  app.use('/vendor', express.static(path.join(__dirname, 'vendor'), staticOpts));
  app.use('/data', express.static(path.join(__dirname, 'data'), staticOpts));
  app.use('/landing', express.static(path.join(__dirname, 'landing'), staticOpts));

  if (!isProd) {
    app.get('/tarpin-engine.js', (_req, res) => {
      res.type('application/javascript; charset=utf-8');
      res.send(assembleEngineJs());
    });
    app.get('/tarpin-engine.css', (_req, res) => {
      res.type('text/css; charset=utf-8');
      res.send(assembleEngineCss());
    });
  }

  // API: Street index for instant Quick-Drop street search
  app.get('/api/rues', (_req, res) => {
    try {
      if (!cachedRues) {
        const p = path.join(__dirname, 'levels', 'maps', 'global-rues.json');
        cachedRues = JSON.parse(fs.readFileSync(p, 'utf8'));
      }
      res.json(cachedRues);
    } catch {
      res.status(404).json({ error: 'Rues non disponibles' });
    }
  });

  // API: Per-player persistent leaderboard
  app.get('/api/players', (_req, res) => {
    res.json({ players: getRankedPlayers() });
  });

  app.post('/api/players/sync', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const pilotId = sanitizePilotId(body.pilotId);
    if (!pilotId) {
      return res.status(400).json({ error: 'pilotId requis' });
    }

    const clampNum = (v: unknown, max: number) => {
      const n = Number(v);
      return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0;
    };

    const km = clampNum(body.km, 50);
    const eur = clampNum(body.eur, 2000);
    const sard = Math.round(clampNum(body.sard, 200));
    const style = Math.round(clampNum(body.style, 50000));
    const maxKmh = Math.min(400, Math.round(clampNum(body.maxKmh, 400)));
    const bestCombo = Math.max(1, Math.min(99, Math.round(Number(body.bestCombo) || 1)));
    const rawName = typeof body.pilotName === 'string' ? body.pilotName.trim().slice(0, 24) : '';

    const existing = storeData.players[pilotId] || {
      pilotId,
      pilotName: sanitizePilotName(rawName, pilotId),
      km: 0,
      eur: 0,
      sard: 0,
      style: 0,
      bestCombo: 1,
      maxKmh: 0,
      updatedAt: new Date().toISOString(),
    };

    if (rawName) existing.pilotName = rawName;
    existing.km = +(existing.km + km).toFixed(3);
    existing.eur = +(existing.eur + eur).toFixed(2);
    existing.sard += sard;
    existing.style += style;
    if (bestCombo > existing.bestCombo) existing.bestCombo = bestCombo;
    if (maxKmh > existing.maxKmh) existing.maxKmh = maxKmh;
    existing.updatedAt = new Date().toISOString();

    storeData.players[pilotId] = existing;
    saveStore();

    const players = getRankedPlayers();
    const rank = players.findIndex((p) => p.pilotId === pilotId) + 1;
    res.json({ players, rank, score: playerScore(existing) });
  });

  // API: Daily Marseille Challenge + #1 Ghost Drone
  app.get('/api/daily', (_req, res) => {
    const day = utcDayKey();
    const challenge = dailyChallengeFor(day);
    const entry = storeData.daily[day] || { runs: [], ghost: null, ghostPilot: '' };
    res.json({
      challenge,
      leaderboard: entry.runs.slice(0, 10),
      ghost: entry.ghost,
      ghostPilot: entry.ghostPilot,
    });
  });

  app.post('/api/daily/submit', (req, res) => {
    const day = utcDayKey();
    const body = req.body as Record<string, unknown>;
    const pilotId = sanitizePilotId(body.pilotId);
    const pilotName = sanitizePilotName(body.pilotName, pilotId);
    const score = Math.max(0, Math.min(500000, Math.round(Number(body.score) || 0)));
    const bestCombo = Math.max(1, Math.min(99, Math.round(Number(body.bestCombo) || 1)));
    const maxKmh = Math.max(0, Math.min(400, Math.round(Number(body.maxKmh) || 0)));

    if (score <= 0) {
      return res.status(400).json({ error: 'Score invalide' });
    }

    if (!storeData.daily[day]) {
      storeData.daily[day] = { runs: [], ghost: null, ghostPilot: '' };
    }
    const bucket = storeData.daily[day];
    const prevTop = bucket.runs[0]?.score ?? 0;

    bucket.runs.push({
      pilotId,
      pilotName,
      score,
      bestCombo,
      maxKmh,
      createdAt: new Date().toISOString(),
    });
    bucket.runs.sort((a, b) => b.score - a.score || b.bestCombo - a.bestCombo);
    bucket.runs = bucket.runs.slice(0, 25);

    let isNewRecord = false;
    if (score > prevTop && Array.isArray(body.ghost) && body.ghost.length >= 10) {
      const sanitized: number[][] = [];
      for (const f of body.ghost.slice(0, 900)) {
        if (Array.isArray(f) && f.length === 8 && f.every((n) => typeof n === 'number' && Number.isFinite(n))) {
          sanitized.push(f.map((n) => Math.round(n * 1000) / 1000));
        }
      }
      if (sanitized.length >= 10) {
        bucket.ghost = sanitized;
        bucket.ghostPilot = pilotName;
        isNewRecord = true;
      }
    }

    if (pilotId) {
      const existing = storeData.players[pilotId] || {
        pilotId,
        pilotName,
        km: 0,
        eur: 0,
        sard: 0,
        style: 0,
        bestCombo: 1,
        maxKmh: 0,
        updatedAt: new Date().toISOString(),
      };
      existing.pilotName = pilotName;
      existing.style += Math.min(score, 50000);
      if (bestCombo > existing.bestCombo) existing.bestCombo = bestCombo;
      if (maxKmh > existing.maxKmh) existing.maxKmh = maxKmh;
      existing.updatedAt = new Date().toISOString();
      storeData.players[pilotId] = existing;
    }

    saveStore();
    res.json({
      isNewRecord,
      leaderboard: bucket.runs.slice(0, 10),
      ghostPilot: bucket.ghostPilot,
    });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(3000, '0.0.0.0', () => {
    console.log('Tarpin Haut server listening on http://0.0.0.0:3000');
  });
}

startServer();
