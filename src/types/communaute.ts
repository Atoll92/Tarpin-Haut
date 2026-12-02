/* window.__tarpin.comm, written in game-src/42-communaute.js (the contract is at the head of that file and in deploy/LISEZ-MOI.md § 16, § 17) */
export type CommResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; reason: 'hors-ligne' | 'refus'; status?: number; code?: string; message: string; statut?: string; motif?: string; data?: Record<string, unknown> };

/** a gate: x, y, z (game units), yaw (radians), optional label */
export type CommGate = [number, number, number, number] | [number, number, number, number, string];
export type CommTri = 'selection' | 'recent' | 'populaires' | 'records';
export type CommRaison = 'injurieux' | 'vie-privee' | 'lieu-sensible' | 'autre';

export interface CommCircuitItem {
  id: number; slug: string; nom: string; auteur: string; niveau: string; sol: boolean; portes: number; km: number; plays: number; likes: number;
  bestSec: number | null; bestPilot: string | null; createdAt: string; selection: string | null;
}
export interface CommCircuit extends CommCircuitItem {
  gates: CommGate[]; spawn: [number, number] | null; authorSec: number | null; statut: string; replay?: unknown;
  sizes: number[] | null; iaSec: number | null; remixDe: number | null; lien: string;
  /** only for its author */
  moderation?: { statut: string; motif: string | null };
  runs: { pilotId: string; pilotName: string; timeSec: number; maxKmh: number; createdAt: string }[];
}
export interface CommIdentity { id: number; kind: 'device' | 'steam' | 'email'; createdAt: string; lastSeen: string; current: boolean }

export interface CommApi {
  online(): boolean;
  publish(c: { niveau?: string; nom: string; gates: CommGate[]; sol?: boolean; spawn?: [number, number]; km?: number; bestSec?: number; replay?: unknown;
    sizes?: number[]; iaSec?: number; remixDe?: number | string; remplace?: number | string }): Promise<CommResult<{ id: number; slug: string; statut: 'en-attente' | 'visible'; km: number; lien: string; remplace?: boolean }>>;
  list(o?: { niveau?: string; tri?: CommTri; page?: number }): Promise<CommResult<{ circuits: CommCircuitItem[]; page: number; suivant: boolean; tri: CommTri; niveau: string }>>;
  get(id: number | string): Promise<CommResult<CommCircuit>>;
  like(id: number | string): Promise<CommResult<{ likes: number; liked: boolean }>>;
  report(id: number | string, motif: CommRaison, detail?: string): Promise<CommResult<{ recu: boolean }>>;
  delete(id: number | string): Promise<CommResult<{ deleted: boolean }>>;
  mine(): Promise<CommResult<{ circuits: (CommCircuitItem & { statut: string; motif: string | null })[] }>>;
  race(c: CommCircuit): boolean;
  courseId(): string;
  raisons: CommRaison[];
  transfertCode(): Promise<CommResult<{ code: string; expiresAt: string; validSec: number; path: string; url: string }>>;
  voirCode(code: string): Promise<CommResult<{ pilotName: string; expiresInSec: number }>>;
  lier(code: string): Promise<CommResult<{ pilotId: string; pilotName: string; merged: Record<string, number> | null; message: string; already?: boolean }>>;
  identites(): Promise<CommResult<{ identites: CommIdentity[] }>>;
  retirerIdentite(id: number): Promise<CommResult<{ removed: boolean; current: boolean }>>;
  exporter(): Promise<CommResult<Record<string, unknown>>>;
  effacer(): Promise<CommResult<{ deleted: boolean }>>;
  adopt(id: string, name?: string): void;
  restoreSync(d: unknown): void;
}
