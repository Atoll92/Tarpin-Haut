/* The « Défi du jour »: the themes, and the challenge of a day, fixed the first time it is asked for (a theme changed later does not change
   a day already being flown). Themes, sky and number come from src/daily.ts, shared with the home screen; the day is Marseille's (Europe/Paris). */
import type { DB } from './db.ts';

import { DAILY_THEMES, dailyChallengeFor as themeOfDay, parisDayKey } from '../src/daily.ts';      // the same themes, rotation and numbering as the home screen

export { DAILY_THEMES, parisDayKey };
export type DailyChallenge = ReturnType<typeof themeOfDay>;

export function dailyChallengeFor(db: DB, day: string): DailyChallenge {
  const row = db.prepare('SELECT challenge FROM daily WHERE day = ?').get(day) as { challenge: string } | undefined;
  if (row) return JSON.parse(row.challenge) as DailyChallenge;
  const ch = themeOfDay(day);
  db.prepare('INSERT OR IGNORE INTO daily (day, challenge) VALUES (?, ?)').run(day, JSON.stringify(ch));
  return ch;
}

/** the score of a daily race, as the game computes it (finishDailyRace in game-src/41-viral.js), from checked values */
export function dailyRaceScore(won: boolean, timeLeft: number, gatesPassed: number, maxKmh: number): number {
  return won ? Math.max(1000, Math.round(5000 + timeLeft * 40 + maxKmh * 4)) : Math.max(100, Math.round(gatesPassed * 120 + maxKmh * 2));
}
