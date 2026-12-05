export type OfficialCourseId = 'grand-tour-marseille' | 'corniche-velodrome-cma' | 'sprint-bonne-mere' | 'sprint-panier-major' | 'sprint-auffes-pharo' | 'sprint-goudes-callelongue';

export interface TarpinState {
  state: 'menu' | 'play' | 'paused' | 'replay';
  city: boolean;
  cityId: string;
  craft: 'quad' | 'plane' | 'car';
  play?: 'libre' | 'course';
  mode: string;
  pilotId: string;
  pilotName: string;
  lieux: Array<[string, string, number, number]>;
  street: string;
  speedKmh: number;
  maxKmh: number;
  style: number;
  combo: number;
  bestCombo: number;
  km: number;
  eur: number;
  sard: number;
  dailyActive: boolean;
  dailyMode?: 'race' | 'style';
  dailyCourseId?: OfficialCourseId;
  dailyTimeLeft: number;
  dailyTargetSec?: number;
  dailyPaceDelta?: number;
  dailyStress?: number;
  dailyRunning?: boolean;
  dailyScore: number;
  dailyTitle: string;
  hasGhost: boolean;
  ghostPilot: string;
  gateNext?: number;
  gateTotal?: number;
  nextGateName?: string;
  activeCourseId?: OfficialCourseId;
  grandTourBest?: number;
  cornicheBest?: number;
  grandTourAiBest?: number;
  cornicheAiBest?: number;
  courses?: { id: OfficialCourseId; best: number; ai: number; gold: number; fort?: number | null; fortHeld?: number; gates: number; km: number; sprint: boolean }[];      // every official course (41-viral.js); fort: the hidden Tarpin Fort medal, null until gold is held there, fortHeld its best time (0: not won)
  iaRivals?: number;
  iaRank?: number;
  iaTotal?: number;
}

export interface PlayerRanked {
  pilotId: string;
  pilotName: string;
  km: number;
  eur: number;
  sard: number;
  style: number;
  bestCombo: number;
  maxKmh: number;
  score: number;
  updatedAt: string;
}

export interface DailyChallenge {
  date: string;
  number?: number;                                                         // « Défi n° 37 »: 1 on 1 December 2026 (src/daily.ts)
  id: string;
  title: string;
  subtitle: string;
  level: string;
  lieu: string;
  courseId?: OfficialCourseId;
  mode?: 'race' | 'style';
  rivals?: number;
  craft: 'quad' | 'plane' | 'car';
  ambiance: string;
  targetScore: number;
  durationSec: number;
  km?: number;
  gatesCount?: number;
  spot?: { x: number; z: number; yOffset: number };
}

export interface DailyRun {
  pilotId?: string;
  pilotName: string;
  score: number;
  bestCombo: number;
  maxKmh: number;
  timeSec?: number;
  timeLeft?: number;
  gatesPassed?: number;
  won?: boolean;
  flight?: string;                                                         // assist | mouse | manual | acro | trott (game-src/50-chrono.js)
  createdAt: string;
}

export interface DailyResponse {
  challenge: DailyChallenge;
  leaderboard: DailyRun[];
  ghost: number[][] | null;
  ghostPilot: string;
}

export interface DailyFinishPayload {
  challenge: DailyChallenge;
  mode?: 'race' | 'style';
  won?: boolean;
  timeSec?: number;
  targetSec?: number;
  timeLeft?: number;
  gatesPassed?: number;
  gatesTotal?: number;
  score: number;
  bestCombo: number;
  maxKmh: number;
  ghost: number[][];
  flight?: string;
}

export interface StreetEntry {
  n: string;
  k: string;
  x: number;
  z: number;
  district: string;
}

export interface TarpinBridge {
  getState(): TarpinState;
  setPilotName(name: string): void;
  launchSpot(opts?: {
    level?: string;
    lieu?: string;
    x?: number | null;
    z?: number | null;
    craft?: string;
    ambiance?: string;
    startNow?: boolean;
  }): Promise<void>;
  startDefaultRace(opts?: {
    courseId?: OfficialCourseId;
    craft?: 'quad' | 'plane' | 'car';
    withRivals?: number | null;
    ambiance?: string;
    startNow?: boolean;
    countdown?: boolean;
  }): Promise<void>;
  startDailyChallenge(dailyData: DailyResponse, opts?: { rivals?: number }): Promise<void>;
  startTutorial?(): Promise<void>;
  openCarnet?(tab?: string): void;                                          // « Carnet de vol »: achievements, medals, badge, districts (game-src/63-carnet.js)                                         // the first-flight tutorial (game-src/48-tuto.js)
  stopDailyChallenge(): void;
  finishDailyEarly(): void;
  flushPlayerSync(): void;
  exportPostcard(opts?: { title?: string; scoreText?: string }): void;
  openOriginalMenu(): void;
  resumePlay(): void;
  comm?: import('./communaute').CommApi;
  /** « Livraison Tarpin Chaud », the arcade delivery mode (game-src/71-arcade.js) */
  arcade?: {
    start(craft: 'quad' | 'car'): Promise<boolean>;
    stop(): void;
    /** the device's best run: s score in cents, n deliveries, best chain, tips in cents, t seconds */
    best(craft: 'quad' | 'car'): { s: number; n: number; best: number; tips: number; t: number; flight?: string; at?: string } | null;
  };
}

declare global {
  interface Window {
    __tarpin?: TarpinBridge;
  }
}
