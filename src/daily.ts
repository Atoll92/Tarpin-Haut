/* The daily challenge, shared by the home screen (src/App.tsx) and the scores server (server.ts): the same theme for everyone on a given
   day, the day being the one of Marseille (Europe/Paris), and a number for each day (« Défi n° 37 »). A sprint on weekdays, the two big
   courses at the weekend, and the sky turns on a cycle of its own, so two days running never look alike. Kept free of browser and Node APIs: both sides import it. */

export const DAILY_THEMES = [
  {
    id: 'corniche-velodrome-cma',
    title: 'Chrono IA · La Corniche (Vélodrome → CMA CGM)',
    subtitle: 'Décollage du Vélodrome, crête du Roucas-Blanc, la Corniche Kennedy au ras du parapet, le Vallon des Auffes, la Porte de l’Orient, le Pharo, le Vieux-Port et la tour CMA CGM avant 00:00 !',
    level: 'global',
    lieu: 'velodrome',
    courseId: 'corniche-velodrome-cma' as const,
    mode: 'race' as const,
    rivals: 2,
    craft: 'quad' as const,
    ambiance: 'doree',
    targetScore: 5000,
    durationSec: 380,
    km: 10.5,
    gatesCount: 26,
    spot: { x: 372.8, z: 767.2, yOffset: 10 },
  },
  {
    id: 'grand-tour-chrono-ia',
    title: 'Chrono IA · Grand Tour de Marseille',
    subtitle: '24 portes de l’Ombrière à la Bonne Mère, Longchamp et l’arche de la Porte d’Aix contre le meilleur chrono IA !',
    level: 'global',
    lieu: 'vieux-port',
    courseId: 'grand-tour-marseille' as const,
    mode: 'race' as const,
    rivals: 2,
    craft: 'quad' as const,
    ambiance: 'mistral',
    targetScore: 5000,
    durationSec: 365,
    km: 11.1,
    gatesCount: 24,
    spot: { x: -81.5, z: 93.6, yOffset: 10 },
  },
];

/* Weekdays (Monday to Friday, in Marseille) are a sprint of about a minute, in turn; Saturday is La Corniche, Sunday the Grand Tour
   (3 December 2026). durationSec: the strong AI rival's time on each (k65), as for the two big courses. */
export const DAILY_SPRINTS = [
  {
    id: 'sprint-bonne-mere',
    title: 'Sprint · Descente de la Bonne Mère',
    subtitle: 'Du parvis de Notre-Dame de la Garde au quai des Belges : la pente, l’abbaye Saint-Victor, le bassin de Carénage et le Vieux-Port, en une minute.',
    level: 'global',
    lieu: 'bonne-mere',
    courseId: 'sprint-bonne-mere' as const,
    mode: 'race' as const,
    rivals: 2,
    craft: 'quad' as const,
    ambiance: 'doree',
    targetScore: 5000,
    durationSec: 66,
    km: 1.9,
    gatesCount: 7,
    spot: { x: -140, z: 372, yOffset: 4 },
  },
  {
    id: 'sprint-panier-major',
    title: 'Sprint · Slalom du Panier',
    subtitle: 'Du quai du Port aux toits du Panier, la place du Refuge, La Major, le J4 et le fort Saint-Jean, en une minute.',
    level: 'global',
    lieu: 'vieux-port',
    courseId: 'sprint-panier-major' as const,
    mode: 'race' as const,
    rivals: 2,
    craft: 'quad' as const,
    ambiance: 'doree',
    targetScore: 5000,
    durationSec: 64,
    km: 1.5,
    gatesCount: 9,
    spot: { x: -160, z: 55, yOffset: 4 },
  },
  {
    id: 'sprint-auffes-pharo',
    title: 'Sprint · Vallon des Auffes → Pharo',
    subtitle: 'Le port du Vallon des Auffes, sous le viaduc, la Porte de l’Orient, la Corniche, les Catalans et le Pharo jusqu’à la passe du Vieux-Port.',
    level: 'global',
    lieu: 'vallon-des-auffes',
    courseId: 'sprint-auffes-pharo' as const,
    mode: 'race' as const,
    rivals: 2,
    craft: 'quad' as const,
    ambiance: 'doree',
    targetScore: 5000,
    durationSec: 73,
    km: 1.9,
    gatesCount: 9,
    spot: { x: -500, z: 355, yOffset: 4 },
  },
  {
    id: 'sprint-goudes-callelongue',
    title: 'Sprint · Les Goudes → Callelongue → Maïre',
    subtitle: 'Du quai des Goudes par le col jusqu’au port de Callelongue, puis au ras de l’eau sous les falaises jusqu’à l’île Maïre et la passe des Croisettes.',
    level: 'global',
    lieu: 'goudes',
    courseId: 'sprint-goudes-callelongue' as const,
    mode: 'race' as const,
    rivals: 2,
    craft: 'quad' as const,
    ambiance: 'doree',
    targetScore: 5000,
    durationSec: 74,
    km: 2.1,
    gatesCount: 7,
    spot: { x: -613, z: 2288, yOffset: 4 },
  },
];

/* the skies of the challenge, in turn (ids of AMB_ORDER in game-src/15-ambiance.js) */
const DAILY_SKIES = ['doree', 'mistral', 'jour', 'aube'];
/* challenge n° 1 was the day of Marseille that began on 1 December 2026 */
const DAILY_EPOCH = Date.UTC(2026, 11, 1);

/* today's date in Marseille, YYYY-MM-DD (the challenge changes at midnight there, not at midnight UTC) */
export function parisDayKey(at: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
  } catch {
    return at.toISOString().slice(0, 10);
  }
}

/* the number of the challenge of a day: 1 on 1 December 2026, then one more each day */
export function dailyNumber(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  const n = Math.round((Date.UTC(y, (m || 1) - 1, d || 1) - DAILY_EPOCH) / 86400000) + 1;
  return Number.isFinite(n) ? n : 1;
}

/* the challenge of a day: its theme and sky turn with its number, everything else is the theme's */
export function dailyChallengeFor(day: string = parisDayKey()) {
  const number = dailyNumber(day);
  const mod = (n: number, k: number) => ((n % k) + k) % k;
  const [y, m, d] = day.split('-').map(Number);
  const wd = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1)).getUTCDay();         // 0 Sunday … 6 Saturday
  const theme = wd === 6 ? DAILY_THEMES[0] : wd === 0 ? DAILY_THEMES[1] : DAILY_SPRINTS[mod(number - 1, DAILY_SPRINTS.length)];
  const sky = DAILY_SKIES[mod(number - 1, DAILY_SKIES.length)];
  return { date: day, number, ...theme, ambiance: sky };
}
