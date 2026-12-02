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
  dailyTimeLeft: number;
  dailyScore: number;
  dailyTitle: string;
  hasGhost: boolean;
  ghostPilot: string;
  gateNext?: number;
  gateTotal?: number;
  nextGateName?: string;
  grandTourBest?: number;
  iaRivals?: number;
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
  id: string;
  title: string;
  subtitle: string;
  level: string;
  lieu: string;
  craft: 'quad' | 'plane' | 'car';
  ambiance: string;
  targetScore: number;
  durationSec: number;
  spot?: { x: number; z: number; yOffset: number };
}

export interface DailyRun {
  pilotId?: string;
  pilotName: string;
  score: number;
  bestCombo: number;
  maxKmh: number;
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
  score: number;
  bestCombo: number;
  maxKmh: number;
  ghost: number[][];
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
    craft?: 'quad' | 'plane' | 'car';
    withRivals?: number | null;
    ambiance?: string;
    startNow?: boolean;
  }): Promise<void>;
  startDailyChallenge(dailyData: DailyResponse): Promise<void>;
  stopDailyChallenge(): void;
  finishDailyEarly(): void;
  flushPlayerSync(): void;
  exportPostcard(opts?: { title?: string; scoreText?: string }): void;
  openOriginalMenu(): void;
  resumePlay(): void;
}

declare global {
  interface Window {
    __tarpin?: TarpinBridge;
  }
}
