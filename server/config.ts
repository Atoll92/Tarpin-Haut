/* Settings of the server, all from the environment (a `.env` beside server.ts is read in production by systemd's EnvironmentFile,
   in development by dotenv). Every value has a default that works on a developer's machine. */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const env = process.env;
const num = (v: string | undefined, d: number) => (v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : d);
const list = (v: string | undefined) => (v || '').split(',').map((s) => s.trim()).filter(Boolean);

export interface Config {
  isProd: boolean;
  port: number;
  host: string;
  dbPath: string;
  /** where levels/, vendor/, data/, landing/ are read from (the repository's root unless told otherwise) */
  assetsDir: string;
  /** the built site (dist/): served when it exists and SERVE_APP is not 0 */
  distDir: string;
  serveApp: boolean;
  /** serve levels/, vendor/, data/, landing/ (also behind nginx, which can serve them itself: see deploy/nginx) */
  serveAssets: boolean;
  corsOrigins: string[];
  trustProxy: string;
  adminToken: string;
  /** a JSON store of the first server, imported once into an empty database */
  legacyJson: string;
  retentionDays: number;
  dailyKeepDays: number;
  rejectedKeepDays: number;
  /** a won race sent without a proof: 'suspect' (kept, hidden until approved) or 'reject' */
  proofMissing: 'suspect' | 'reject';
  backupDir: string;
  backupKeep: number;
  /** community circuits: a new one enters the public lists only once the admin approves it (CIRCUITS_PREMODERATION=0 to show them at once) */
  circuitsPremoderation: boolean;
  /** community circuits published an hour, for the whole server */
  circuitsPerHour: number;
  /** new pilots an hour, for the whole server */
  newPilotsPerHour: number;
}

export function loadConfig(over: Partial<Config> = {}): Config {
  const isProd = env.NODE_ENV === 'production';
  const cfg: Config = {
    isProd,
    port: num(env.PORT, 3000),
    host: env.HOST || (isProd ? '127.0.0.1' : '0.0.0.0'),
    dbPath: env.DB_PATH || path.join(ROOT, 'var', 'tarpin.sqlite'),
    assetsDir: env.ASSETS_DIR || ROOT,
    distDir: env.DIST_DIR || path.join(ROOT, 'dist'),
    serveApp: env.SERVE_APP !== '0',
    serveAssets: env.SERVE_ASSETS !== '0',
    corsOrigins: [...(env.CORS_ORIGINS !== undefined ? list(env.CORS_ORIGINS) : ['https://atoll92.github.io']), ...(env.DOMAIN ? ['https://' + env.DOMAIN] : [])],   // DOMAIN: the site's own name (it may change: one variable)
    trustProxy: env.TRUST_PROXY || 'loopback, linklocal, uniquelocal',
    adminToken: env.ADMIN_TOKEN || '',
    legacyJson: env.LEGACY_JSON || path.join(ROOT, 'data', 'viral-store.json'),
    retentionDays: num(env.RETENTION_DAYS, 730),
    dailyKeepDays: num(env.DAILY_KEEP_DAYS, 400),
    rejectedKeepDays: num(env.REJECTED_KEEP_DAYS, 30),
    proofMissing: env.PROOF_MISSING === 'reject' ? 'reject' : 'suspect',
    backupDir: env.BACKUP_DIR || path.join(ROOT, 'var', 'backups'),
    backupKeep: num(env.BACKUP_KEEP, 14),
    circuitsPremoderation: env.CIRCUITS_PREMODERATION !== '0',
    circuitsPerHour: num(env.CIRCUITS_PER_HOUR, 60),
    newPilotsPerHour: num(env.NEW_PILOTS_PER_HOUR, 600),
  };
  return { ...cfg, ...over };
}
