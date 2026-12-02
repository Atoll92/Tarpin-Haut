/* A copy of the database while it runs (SQLite's online backup, the same as `sqlite3 … .backup`), gzipped, the last BACKUP_KEEP kept.
   Run by the systemd timer tarpin-haut-backup.timer every night (deploy/systemd/), or by hand: `npm run backup`.
   With BACKUP_RSYNC set (e.g. u123456@u123456.your-storagebox.de:tarpin/), each copy is also sent there by rsync over SSH, with a key the
   owner sets up himself (deploy/LISEZ-MOI.md § 7): the key and the known hosts live in BACKUP_SSH_DIR (default var/ssh beside the
   database, the only place the service may write), the Storage Box's host key is accepted the first time and checked afterwards. */
import 'dotenv/config';
import Database from 'better-sqlite3';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { loadConfig } from './config.ts';

export async function backupOnce(dbPath: string, dir: string, keep: number): Promise<string> {
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 23);
  const raw = path.join(dir, `tarpin-${stamp}.sqlite`);
  const db = new Database(dbPath, { readonly: true, fileMustExist: true });
  try { await db.backup(raw); } finally { db.close(); }
  const check = new Database(raw);
  check.pragma('journal_mode = DELETE');                    // one self-contained file
  const ok = (check.pragma('integrity_check', { simple: true }) as string) === 'ok';
  check.close();
  for (const x of ['-wal', '-shm']) fs.rmSync(raw + x, { force: true });
  if (!ok) { fs.renameSync(raw, raw + '.corrupt'); throw new Error('integrity check failed: ' + raw); }
  fs.writeFileSync(raw + '.gz', zlib.gzipSync(fs.readFileSync(raw), { level: 9 }));
  fs.unlinkSync(raw);
  const all = fs.readdirSync(dir).filter((f) => /^tarpin-.*\.sqlite\.gz$/.test(f)).sort();
  for (const f of all.slice(0, Math.max(0, all.length - keep))) fs.unlinkSync(path.join(dir, f));
  const bad = fs.readdirSync(dir).filter((f) => /^tarpin-.*\.sqlite\.corrupt$/.test(f)).sort();       // kept for a look, three at most
  for (const f of bad.slice(0, Math.max(0, bad.length - 3))) fs.unlinkSync(path.join(dir, f));
  return raw + '.gz';
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const cfg = loadConfig();
  backupOnce(cfg.dbPath, cfg.backupDir, cfg.backupKeep).then((file) => {
    console.log('[backup]', file, fs.statSync(file).size, 'bytes');
    const dest = process.env.BACKUP_RSYNC;
    if (dest) {
      const sshDir = process.env.BACKUP_SSH_DIR || path.join(path.dirname(cfg.dbPath), 'ssh');
      const idFile = path.join(sshDir, 'id_ed25519');
      const ssh = ['ssh', '-p', process.env.BACKUP_SSH_PORT || '23', '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=accept-new',
        '-o', `UserKnownHostsFile=${path.join(sshDir, 'known_hosts')}`, ...(fs.existsSync(idFile) ? ['-o', 'IdentitiesOnly=yes', '-i', idFile] : [])].join(' ');
      execFileSync('rsync', ['-a', '--delete', '--include', 'tarpin-*.sqlite.gz', '--exclude', '*', '-e', ssh, cfg.backupDir + '/', dest], { stdio: 'inherit' });
      console.log('[backup] sent to', dest);
    }
  }).catch((err) => { console.error('[backup] failed', err); process.exit(1); });
}
