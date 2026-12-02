/* The durable store: one SQLite file (WAL), its migrations, the import of the first server's JSON store, and the retention rules. */
import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type DB = Database.Database;

/* Each migration runs once, in order, inside a transaction; `PRAGMA user_version` says how many have run. Never edit one that shipped: add another. */
const MIGRATIONS: string[] = [
  `
  CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);

  -- a pilot is a device: a random id made by the game (tarpin-pilot-id) and, from the first sync of a game that has one, the hash of a
  -- second random value that never leaves that device except to this server (tarpin-device-key): whoever holds it may rename the pilot,
  -- add to its tallies, submit its runs, export or delete its data. No e-mail, no address, no cookie.
  CREATE TABLE players (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    key_hash    TEXT,
    quartier    TEXT,
    km          REAL    NOT NULL DEFAULT 0,
    eur         REAL    NOT NULL DEFAULT 0,
    sard        INTEGER NOT NULL DEFAULT 0,
    style       INTEGER NOT NULL DEFAULT 0,
    best_combo  INTEGER NOT NULL DEFAULT 1,
    max_kmh     INTEGER NOT NULL DEFAULT 0,
    banned      INTEGER NOT NULL DEFAULT 0,
    last_sync   INTEGER NOT NULL DEFAULT 0,          -- ms, to bound what one sync may add
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL
  );
  CREATE INDEX players_updated ON players(updated_at);

  -- every run submitted: the daily challenge (board 'daily:YYYY-MM-DD') and the official courses (board 'course:<id>')
  CREATE TABLE runs (
    id           INTEGER PRIMARY KEY,
    player_id    TEXT REFERENCES players(id) ON DELETE CASCADE,
    pilot_name   TEXT NOT NULL,
    board        TEXT NOT NULL,
    course_id    TEXT,
    mode         TEXT NOT NULL,                       -- 'race' | 'style'
    craft        TEXT NOT NULL DEFAULT 'quad',
    score        INTEGER NOT NULL,
    time_sec     REAL,
    time_left    REAL,
    gates_passed INTEGER,
    won          INTEGER,
    best_combo   INTEGER NOT NULL DEFAULT 1,
    max_kmh      INTEGER NOT NULL DEFAULT 0,
    status       TEXT NOT NULL,                       -- 'ok' | 'suspect' | 'rejected'
    reasons      TEXT,                                -- JSON list of what the checks found
    proof        INTEGER NOT NULL DEFAULT 0,          -- 1: a replay sample came with it and passed
    created_at   TEXT NOT NULL
  );
  CREATE INDEX runs_board ON runs(board, status, score DESC);
  CREATE INDEX runs_player ON runs(player_id);
  CREATE INDEX runs_created ON runs(created_at);

  -- the ghost of a board's best run (daily challenge), as the game plays it back
  CREATE TABLE ghosts (
    board      TEXT PRIMARY KEY,
    run_id     INTEGER REFERENCES runs(id) ON DELETE CASCADE,
    pilot_name TEXT NOT NULL,
    frames     TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  -- the challenge of each day, fixed the first time the day is asked for
  CREATE TABLE daily (day TEXT PRIMARY KEY, challenge TEXT NOT NULL);

  -- « la guerre des quartiers »: what each pilot flew for each quarter (deleted with the pilot)
  CREATE TABLE quartier_tallies (
    quartier  TEXT NOT NULL,
    player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    km        REAL    NOT NULL DEFAULT 0,
    eur       REAL    NOT NULL DEFAULT 0,
    sard      INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (quartier, player_id)
  );

  -- counts a day, nothing per person
  CREATE TABLE counters (day TEXT NOT NULL, key TEXT NOT NULL, n REAL NOT NULL DEFAULT 0, PRIMARY KEY (day, key));
  `,
];

export function openDb(file: string): DB {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  migrate(db);
  return db;
}

export function migrate(db: DB): number {
  const v = db.pragma('user_version', { simple: true }) as number;
  for (let i = v; i < MIGRATIONS.length; i++) {
    db.transaction(() => {
      db.exec(MIGRATIONS[i]);
      db.pragma(`user_version = ${i + 1}`);
    })();
  }
  return MIGRATIONS.length;
}

export const nowIso = () => new Date().toISOString();
export const dayKey = (d = new Date()) => d.toISOString().slice(0, 10);
export const hashKey = (k: string) => crypto.createHash('sha256').update('tarpin-haut:' + k).digest('hex');

export function bump(db: DB, key: string, by = 1, day = dayKey()): void {
  db.prepare('INSERT INTO counters (day, key, n) VALUES (?, ?, ?) ON CONFLICT(day, key) DO UPDATE SET n = n + excluded.n').run(day, key, by);
}

/* ------------------------------------------------------------------ the first server's data/viral-store.json */
interface LegacyStore {
  players?: Record<string, { pilotName?: unknown; km?: unknown; eur?: unknown; sard?: unknown; style?: unknown; bestCombo?: unknown; maxKmh?: unknown; updatedAt?: unknown }>;
  daily?: Record<string, { runs?: Record<string, unknown>[]; ghost?: unknown; ghostPilot?: unknown }>;
}

const n0 = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const cleanId = (v: string) => v.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);

/** imports a JSON store once (by its content's hash); returns what was imported, or null when it was done before or there is no file */
export function importLegacyJson(db: DB, file: string): { players: number; runs: number; ghosts: number } | null {
  if (!fs.existsSync(file)) return null;
  const raw = fs.readFileSync(file, 'utf8');
  const h = crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16);
  const done = db.prepare("SELECT value FROM meta WHERE key = 'legacy_import'").get() as { value: string } | undefined;
  if (done && done.value.split(',').includes(h)) return null;
  const data = JSON.parse(raw) as LegacyStore;
  const out = { players: 0, runs: 0, ghosts: 0 };
  const insP = db.prepare(`INSERT INTO players (id, name, km, eur, sard, style, best_combo, max_kmh, created_at, updated_at)
    VALUES (@id, @name, @km, @eur, @sard, @style, @best_combo, @max_kmh, @at, @at)
    ON CONFLICT(id) DO UPDATE SET km = max(km, excluded.km), eur = max(eur, excluded.eur), sard = max(sard, excluded.sard), style = max(style, excluded.style),
      best_combo = max(best_combo, excluded.best_combo), max_kmh = max(max_kmh, excluded.max_kmh)`);
  const insR = db.prepare(`INSERT INTO runs (player_id, pilot_name, board, course_id, mode, score, time_sec, time_left, gates_passed, won, best_combo, max_kmh, status, reasons, created_at)
    VALUES (@player_id, @pilot_name, @board, @course_id, @mode, @score, @time_sec, @time_left, @gates_passed, @won, @best_combo, @max_kmh, 'ok', '["importé"]', @created_at)`);
  const insG = db.prepare('INSERT OR REPLACE INTO ghosts (board, run_id, pilot_name, frames, created_at) VALUES (?, ?, ?, ?, ?)');
  db.transaction(() => {
    for (const [rid, p] of Object.entries(data.players || {})) {
      const id = cleanId(rid);
      if (!id || !p) continue;
      const name = typeof p.pilotName === 'string' && p.pilotName.trim() ? p.pilotName.trim().slice(0, 24) : `Pilote-${id.slice(-4).toUpperCase()}`;
      insP.run({ id, name, km: Math.min(n0(p.km), 1e5), eur: Math.min(n0(p.eur), 1e7), sard: Math.round(Math.min(n0(p.sard), 1e6)), style: Math.round(Math.min(n0(p.style), 1e9)),
        best_combo: Math.max(1, Math.min(99, Math.round(n0(p.bestCombo) || 1))), max_kmh: Math.max(0, Math.min(400, Math.round(n0(p.maxKmh)))),
        at: typeof p.updatedAt === 'string' ? p.updatedAt : nowIso() });
      out.players++;
    }
    for (const [day, bucket] of Object.entries(data.daily || {})) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !bucket) continue;
      const board = 'daily:' + day;
      let topId: number | null = null, topScore = -1;
      for (const r of Array.isArray(bucket.runs) ? bucket.runs : []) {
        let pid = typeof r.pilotId === 'string' ? cleanId(r.pilotId) : '';
        if (pid && !db.prepare('SELECT 1 FROM players WHERE id = ?').get(pid)) pid = '';
        const score = Math.max(0, Math.min(500000, Math.round(n0(r.score))));
        const info = insR.run({ player_id: pid || null, pilot_name: typeof r.pilotName === 'string' ? r.pilotName.slice(0, 24) : 'Minot', board, course_id: null,
          mode: Number.isFinite(Number(r.timeSec)) ? 'race' : 'style', score, time_sec: Number.isFinite(Number(r.timeSec)) ? Number(r.timeSec) : null,
          time_left: Number.isFinite(Number(r.timeLeft)) ? Number(r.timeLeft) : null, gates_passed: Number.isFinite(Number(r.gatesPassed)) ? Math.round(Number(r.gatesPassed)) : null,
          won: typeof r.won === 'boolean' ? (r.won ? 1 : 0) : null, best_combo: Math.max(1, Math.round(n0(r.bestCombo) || 1)), max_kmh: Math.round(n0(r.maxKmh)),
          created_at: typeof r.createdAt === 'string' ? r.createdAt : day + 'T12:00:00.000Z' });
        out.runs++;
        if (score > topScore) { topScore = score; topId = Number(info.lastInsertRowid); }
      }
      if (Array.isArray(bucket.ghost) && bucket.ghost.length >= 10 && topId !== null) {
        insG.run(board, topId, typeof bucket.ghostPilot === 'string' ? bucket.ghostPilot.slice(0, 24) : '', JSON.stringify(bucket.ghost.slice(0, 900)), nowIso());
        out.ghosts++;
      }
    }
    const prev = done ? done.value + ',' : '';
    db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('legacy_import', ?)").run(prev + h);
  })();
  return out;
}

/* ------------------------------------------------------------------ retention (run at start and every six hours) */
export interface Retention { retentionDays: number; dailyKeepDays: number; rejectedKeepDays: number }

export function applyRetention(db: DB, r: Retention, now = Date.now()): Record<string, number> {
  const ago = (d: number) => new Date(now - d * 86400_000).toISOString();
  const out: Record<string, number> = {};
  db.transaction(() => {
    out.players = db.prepare('DELETE FROM players WHERE updated_at < ?').run(ago(r.retentionDays)).changes;               // a pilot not seen for two years, with all it sent
    out.rejected = db.prepare("DELETE FROM runs WHERE status = 'rejected' AND created_at < ?").run(ago(r.rejectedKeepDays)).changes;
    out.daily = db.prepare("DELETE FROM runs WHERE board LIKE 'daily:%' AND created_at < ?").run(ago(r.dailyKeepDays)).changes;
    out.dailyDays = db.prepare('DELETE FROM daily WHERE day < ?').run(ago(r.dailyKeepDays).slice(0, 10)).changes;
    out.ghosts = db.prepare("DELETE FROM ghosts WHERE board LIKE 'daily:%' AND created_at < ?").run(ago(30)).changes;   // a day's ghost is only flown that day
    out.counters = db.prepare('DELETE FROM counters WHERE day < ?').run(ago(3 * 365).slice(0, 10)).changes;
  })();
  return out;
}
