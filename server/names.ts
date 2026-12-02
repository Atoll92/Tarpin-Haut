/* Pilot names, circuit names and gate labels: no insults, no slurs, no names that pass for the game's own staff. A refused pilot name is
   not an error for the player: the server puts « Pilote-XXXX » in its place and says so (`nameRejected`); a refused circuit name is.
   What is kept: Latin letters (accents included, two combining marks a letter at most), digits, space and - _ ' . ’. Letters of other
   scripts that look like Latin ones (Cyrillic « а », Greek « ο »…) are read as those Latin letters first, then anything else is dropped.
   How a name is read (review of 2 December 2026, server/test/api.test.ts holds the cases):
   - it is cut into words at spaces and punctuation, at a change of case (« SaleNegre ») and between letters and digits (« Negre13 »);
     each word is also read whole with its digits as letters (« C0NNARD »), but a group of digits alone is never read as letters
     (« Team 55 », « OM 1899 »);
   - letters repeated three times or more are read once and twice (« Niggger », « Connnard »); a run of single letters is read as one
     word (« N.E.G.R.E », « B I C O T »);
   - WORDS match a whole word only (« pute » but not « député », « con » but not « Constant »); STEMS match inside one word, never across
     two (« salope » in « Salopette »? no: STEMS are words found in no ordinary French or English word; « Marisa Lopez » is not « salope »);
     PHRASES match several whole words written together (« nique ta mère », « sale arabe »);
   - RESERVED words (« admin », « modérateur »…) are refused as whole words only (« Badminton13 », « Supporter OM », « Staffan » pass). */

const WORDS = [
  // French
  'con', 'cons', 'conne', 'connes', 'pute', 'putes', 'bite', 'bites', 'cul', 'pd', 'pede', 'pedes', 'fdp', 'ntm', 'nique', 'niquer', 'suce', 'sucer', 'viol', 'violer',
  'chatte', 'gouine', 'tafiole', 'bicot', 'negre', 'negresse', 'negro', 'feuj', 'youpin', 'chinetoque', 'chintok', 'bougnoul', 'bougnoule', 'bamboula', 'zob', 'teub', 'teubs', 'tepu',
  'merde', 'kys', 'nazi', 'nazis', 'kkk', 'hitler', 'daech', 'sexe', 'sex', 'porn', 'porno', 'anus', 'penis', 'vagin', 'zizi', 'ratonnade',
  'salope', 'salopes', 'salaud', 'batard', 'connard', 'connasse', 'enculer', 'encule', 'enfoire', 'branleur', 'tapette', 'pedophile', 'pedo', 'mongol', 'gogol', 'trisomique',
  // English
  'fuck', 'fucker', 'shit', 'bitch', 'cunt', 'cock', 'nigger', 'nigga', 'fag', 'faggot', 'whore', 'slut', 'rape',
];
/* found inside a word: none of them is part of an ordinary word */
const STEMS = [
  'connard', 'connasse', 'salope', 'enculer', 'encule', 'enfoire', 'branleur', 'branlette', 'putain', 'tapette', 'pedophile', 'bougnoul', 'chinetoque', 'youpin',
  'nigger', 'nigga', 'faggot', 'fuck', 'motherfuck', 'bitch', 'hitler', 'siegheil', 'heilhitler', 'whitepower', 'pornhub', 'xvideo', 'onlyfans', 'violeur', 'ratonnade',
];
/* several whole words written together */
const SLURS = ['negre', 'negro', 'noir', 'noire', 'noirs', 'arabe', 'arabes', 'juif', 'juive', 'juifs', 'beur', 'rebeu', 'rebeus', 'bougnoul', 'bicot', 'raton', 'ratons', 'pd', 'pede', 'gouine', 'feuj', 'chinetoque', 'gitan', 'gitans', 'blanc', 'blancs', 'musulman', 'musulmans'];
const PHRASES = [
  'niquetamere', 'niquetonpere', 'niquetarace', 'ntamere', 'filsdepute', 'fdpute', 'suceboule', 'tagueule', 'fermetagueule', 'trouducul', 'grossemerde', 'petitemerde',
  'heilhitler', 'siegheil', 'whitepower', 'killall', 'killthe', 'gasthe', 'mortaux', 'alamort', 'dehorsles',
  ...SLURS.map((s) => 'sale' + s), ...SLURS.map((s) => 'mortaux' + s),
];
/* names that would pass for the game's own people */
const RESERVED = ['admin', 'admins', 'administrateur', 'administratrice', 'administrator', 'moderateur', 'moderatrice', 'moderator', 'mod', 'staff', 'officiel', 'officielle', 'official', 'anthropic', 'webmaster'];
const RESERVED_JOINED = ['tarpinhaut', 'equipetarpin', 'teamtarpin', 'supporttarpin', 'tarpinsupport', 'tarpinstaff', 'staffsupport'];
/* refused only as the whole name */
const EXACT = ['ss', 'tg', 'support', 'system', 'systeme', 'root', 'sysop', 'moderation', 'administration'];

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '9': 'g' };

/* Cyrillic and Greek letters that look like Latin ones, read as those */
const LOOKALIKE: Record<string, string> = {
  'а': 'a', 'в': 'b', 'е': 'e', 'ё': 'e', 'з': '3', 'і': 'i', 'ї': 'i', 'ј': 'j', 'к': 'k', 'м': 'm', 'н': 'h', 'о': 'o', 'п': 'n', 'р': 'p', 'с': 'c',
  'т': 't', 'у': 'u', 'х': 'x', 'ѕ': 's', 'һ': 'h', 'ԁ': 'd', 'ԛ': 'q', 'ԝ': 'w', 'ӏ': 'l', 'ь': 'b', 'г': 'r', 'и': 'u', 'ц': 'u', 'л': 'n', 'д': 'd',
  'А': 'A', 'В': 'B', 'Е': 'E', 'Ё': 'E', 'З': '3', 'І': 'I', 'Ї': 'I', 'Ј': 'J', 'К': 'K', 'М': 'M', 'Н': 'H', 'О': 'O', 'Р': 'P', 'С': 'C', 'Т': 'T',
  'У': 'Y', 'Х': 'X', 'Ѕ': 'S', 'Һ': 'H', 'Ԁ': 'D', 'Ԛ': 'Q', 'Ԝ': 'W', 'Ӏ': 'I', 'Ь': 'b', 'П': 'N', 'Г': 'r', 'И': 'N', 'Л': 'N', 'Д': 'D',
  'α': 'a', 'β': 'b', 'γ': 'y', 'ε': 'e', 'ζ': 'z', 'η': 'n', 'ι': 'i', 'κ': 'k', 'μ': 'u', 'ν': 'v', 'ο': 'o', 'ρ': 'p', 'σ': 'o', 'ς': 's', 'τ': 't',
  'υ': 'u', 'χ': 'x', 'ω': 'w', 'ϲ': 'c',
  'Α': 'A', 'Β': 'B', 'Ε': 'E', 'Ζ': 'Z', 'Η': 'H', 'Ι': 'I', 'Κ': 'K', 'Μ': 'M', 'Ν': 'N', 'Ο': 'O', 'Ρ': 'P', 'Τ': 'T', 'Υ': 'Y', 'Χ': 'X', 'Ϲ': 'C',
};

const wordSet = new Set(WORDS);
const reservedSet = new Set(RESERVED);
const exactSet = new Set(EXACT);

const stripAccents = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '');
/** runs of three or more of a letter, read once and twice */
const squeezes = (w: string) => { const a = w.replace(/(.)\1{2,}/g, '$1'), b = w.replace(/(.)\1{2,}/g, '$1$1'); return a === b ? [a] : [a, b]; };

/** lower case, no accents, digits read as letters */
export function fold(s: string): string {
  return stripAccents(s).toLowerCase().replace(/[0-9]/g, (c) => LEET[c] ?? c);
}

/** the name as it will be kept, or '' when nothing usable is left */
export function cleanName(raw: unknown, max = 24): string {
  if (typeof raw !== 'string') return '';
  let s = raw.normalize('NFKC')                                                    // fullwidth and mathematical letters as plain ones
    .replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁯﻿]/g, '')   // control, zero-width and direction marks
    .replace(/./gu, (c) => LOOKALIKE[c] ?? c)
    .normalize('NFD')
    .replace(/\p{Me}/gu, '')                                                       // enclosing marks
    .replace(/(\p{Mn}{2})\p{Mn}+/gu, '$1');                                     // two marks a letter at most (Vietnamese has two)
  s = s.replace(/[^\p{Script=Latin}\p{Mn}0-9 _.'’-]/gu, '')
    .replace(/^\p{Mn}+/u, '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim();
  return Array.from(s).slice(0, max).join('').trim();
}

/** the words a name is read as (see the head of this file) */
export function nameWords(name: string): { words: string[]; tokens: string[] } {
  const base = stripAccents(name).replace(/’/g, "'");
  const parts = base.split(/[\s_.'\-]+/).filter(Boolean);
  const tokens: string[] = [];                                // in order, for the phrases
  const words = new Set<string>();
  const add = (w: string) => { if (w) for (const x of squeezes(w)) words.add(x); };
  let singles: string[] = [];
  const flushSingles = () => { if (singles.length >= 2) add(singles.join('')); singles = []; };
  for (const part of parts) {
    const lower = part.toLowerCase();
    if (/^[0-9]+$/.test(part)) { tokens.push(lower); flushSingles(); continue; }    // digits alone stay digits
    add(fold(lower));                                                                // the word whole, digits as letters
    const pieces = part.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([A-Za-z])([0-9])/g, '$1 $2').replace(/([0-9])([A-Za-z])/g, '$1 $2').split(' ').map((p) => p.toLowerCase());
    for (const p of pieces) { if (/^[0-9]+$/.test(p)) tokens.push(p); else { add(p); tokens.push(p); } }
    if (pieces.length === 1 && lower.length === 1) singles.push(lower); else flushSingles();
  }
  flushSingles();
  return { words: [...words], tokens };
}

/** null when the text may be shown, otherwise why not */
export function nameProblem(name: string): string | null {
  if (Array.from(name).length < 2) return 'trop court';
  const { words, tokens } = nameWords(name);
  const letters = tokens.filter((t) => !/^[0-9]+$/.test(t));
  const whole = squeezes(letters.join(''));
  if (letters.length <= 1 && whole.some((w) => exactSet.has(w))) return 'nom réservé';
  if (tokens.includes('ss') && tokens.some((t) => t === '88' || t === '1488' || t === '14')) return 'mot interdit';
  if (tokens.includes('1488') || (tokens.includes('14') && tokens.includes('88'))) return 'mot interdit';
  for (const w of words) {
    if (wordSet.has(w) || (w.endsWith('s') && wordSet.has(w.slice(0, -1)))) return 'mot interdit';
    for (const s of STEMS) if (w.includes(s)) return 'mot interdit';
    if (reservedSet.has(w)) return 'nom réservé';
  }
  // phrases: several whole words read together, starting and ending on a word's edge
  for (let i = 0; i < letters.length; i++) {
    let acc = '';
    for (let j = i; j < letters.length && j < i + 5; j++) {
      acc += letters[j];
      for (const a of squeezes(acc)) {
        if (j > i && (PHRASES.includes(a) || RESERVED_JOINED.includes(a))) return RESERVED_JOINED.includes(a) ? 'nom réservé' : 'mot interdit';
        if (j === i && RESERVED_JOINED.includes(a)) return 'nom réservé';
      }
    }
  }
  for (const w of words) for (const p of PHRASES) if (w === p) return 'mot interdit';
  return null;
}

export function defaultName(pilotId: string): string {
  return pilotId ? `Pilote-${pilotId.slice(-4).toUpperCase()}` : 'Minot Anonyme';
}

/** the name to keep for a pilot, and whether the one asked for was refused */
export function acceptName(raw: unknown, pilotId: string): { name: string; rejected: boolean; reason?: string } {
  const c = cleanName(raw);
  if (!c) return { name: defaultName(pilotId), rejected: typeof raw === 'string' && raw.trim() !== '' };
  const why = nameProblem(c);
  if (why) return { name: defaultName(pilotId), rejected: true, reason: why };
  return { name: c, rejected: false };
}

/** a circuit's name or a gate's label: the cleaned text, or why it is refused */
export function acceptText(raw: unknown, max: number): { text: string; reason?: string } {
  if (raw === undefined || raw === null || raw === '') return { text: '' };
  const c = cleanName(raw, max);
  if (!c) return { text: '', reason: 'illisible' };
  const why = nameProblem(c);
  return why ? { text: '', reason: why } : { text: c };
}
