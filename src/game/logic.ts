// Pure game rules for 71. No DOM, no platform code — everything here is unit-tested.
// Golden rule: nothing ever goes down. Days are merged with max(), claims with max(), badges with union.

/** One day of fitness data (local date). */
export interface Day {
  s: number; // steps
  p: number; // protein grams
  k: number; // strength workouts
  w: number; // exercise sessions of any kind (strength, rides, runs...)
  z: number; // sleep minutes (nights that ended on this date)
  c: number; // cycling km
  m: number; // longest single ride km
}
/** Points per stat: e=אנרגיה, p=כוח, r=מנוחה, s=סיבולת */
export interface Pts { e: number; p: number; r: number; s: number }
export interface Stamped<T> { v: T; ts: number }

export interface GameState {
  v: 1;
  install: string; // YYYY-MM-DD, first day that counts (in full)
  name: Stamped<string>;
  aura: Stamped<string>;
  hatched: boolean;
  code: string; // pairing code XXXX-XXXX-XXXX
  days: Record<string, Day>;
  claimed: Record<string, Pts>;
  badges: Record<string, string>; // badge id -> date unlocked
  since: number; // ntfy: unix seconds of the newest message already applied
}

/** What every screen renders. The phone builds it from GameState; PCs receive it (encrypted) through ntfy. */
export interface View {
  t: 'state';
  v: 1;
  at: number; // ms
  install: string;
  name: string;
  aura: string;
  hatched: boolean;
  xp: number;
  totals: Pts;
  today: string;
  day: Day;
  cl: Pts; // already claimed today
  badges: Record<string, string>;
}

export const DEFAULT_NAME = 'זולאר';
export const EMPTY_DAY: Day = { s: 0, p: 0, k: 0, w: 0, z: 0, c: 0, m: 0 };
export const ZERO: Pts = { e: 0, p: 0, r: 0, s: 0 };
const DAY_KEYS: (keyof Day)[] = ['s', 'p', 'k', 'w', 'z', 'c', 'm'];
const PTS_KEYS: (keyof Pts)[] = ['e', 'p', 'r', 's'];

// ---------- dates ----------
export function dateKey(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}
/** Sunday of the week containing key (Israeli week). */
export function weekStart(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return addDays(key, -dow);
}

// ---------- points ----------
const num = (x: unknown) => (typeof x === 'number' && isFinite(x) && x > 0 ? x : 0);
export function cleanDay(d: Partial<Day> | undefined): Day {
  const o = { ...EMPTY_DAY };
  if (d) for (const k of DAY_KEYS) o[k] = num(d[k]);
  return o;
}
/** Exact rules: steps/100, protein/2 + 30 per strength workout, sleep hours*10 (max 90), cycling km*5. */
export function points(d: Day): Pts {
  return {
    e: Math.floor(num(d.s) / 100),
    p: Math.floor(num(d.p) / 2) + 30 * Math.floor(num(d.k)),
    r: Math.min(90, Math.floor((num(d.z) / 60) * 10 + 1e-9)),
    s: Math.floor(num(d.c) * 5 + 1e-9),
  };
}
export const sumPts = (p: Pts) => p.e + p.p + p.r + p.s;
export const maxPts = (a: Pts | undefined, b: Pts | undefined): Pts => {
  const o = { ...ZERO };
  for (const k of PTS_KEYS) o[k] = Math.max(num(a?.[k]), num(b?.[k]));
  return o;
};
export const addPts = (a: Pts, b: Pts): Pts => ({ e: a.e + b.e, p: a.p + b.p, r: a.r + b.r, s: a.s + b.s });
export const subPts = (a: Pts, b: Pts): Pts => ({ e: Math.max(0, a.e - b.e), p: Math.max(0, a.p - b.p), r: Math.max(0, a.r - b.r), s: Math.max(0, a.s - b.s) });

export function totals(claimed: Record<string, Pts>): Pts {
  let t = { ...ZERO };
  for (const k of Object.keys(claimed)) t = addPts(t, maxPts(claimed[k], ZERO));
  return t;
}
export const totalXp = (s: GameState) => sumPts(totals(s.claimed));

// ---------- levels & evolution ----------
/** XP needed to go from level L to L+1. */
export const needFor = (level: number) => 200 + 50 * level;
/** Total XP needed to reach a level (level 1 = 0). */
export function xpForLevel(level: number): number {
  const n = level - 1; // sum_{i=1..n} (200 + 50 i)
  return n <= 0 ? 0 : 200 * n + 25 * n * (n + 1);
}
export function levelInfo(xp: number): { level: number; into: number; need: number } {
  let level = 1;
  while (xp >= xpForLevel(level + 1)) level++;
  return { level, into: xp - xpForLevel(level), need: needFor(level) };
}

export const STAGES = [
  { id: 'egg', name: 'ביצה', from: 1 },
  { id: 'baby', name: 'תינוק', from: 3 },
  { id: 'young', name: 'צעיר', from: 10 },
  { id: 'adult', name: 'בוגר', from: 25 },
  { id: 'legendary', name: 'אגדי', from: 50 },
] as const;
export type StageId = (typeof STAGES)[number]['id'];
export function stageIndex(level: number): number {
  let i = 0;
  for (let j = 0; j < STAGES.length; j++) if (level >= STAGES[j].from) i = j;
  return i;
}
/** XP still missing until the next evolution (0 when legendary). */
export function xpToNextStage(xp: number): number {
  const i = stageIndex(levelInfo(xp).level);
  if (i >= STAGES.length - 1) return 0;
  return xpForLevel(STAGES[i + 1].from) - xp;
}

// ---------- rest day ----------
export const isRestDay = (d: Day) => d.s < 2000 && d.w === 0 && d.k === 0 && d.c === 0;

// ---------- state ops ----------
export function newState(install: string, code: string, name = DEFAULT_NAME, now = Date.now()): GameState {
  return { v: 1, install, name: { v: name, ts: now }, aura: { v: 'teal', ts: 0 }, hatched: false, code, days: {}, claimed: {}, badges: {}, since: 0 };
}

/** Merge newly read days (max per field). Days before install are ignored. */
export function mergeDays(s: GameState, incoming: Record<string, Partial<Day>>): void {
  for (const [k, d] of Object.entries(incoming)) {
    if (k < s.install) continue;
    const old = s.days[k] ?? EMPTY_DAY;
    const n = cleanDay(d);
    const o = { ...EMPTY_DAY };
    for (const f of DAY_KEYS) o[f] = Math.max(old[f], n[f]);
    s.days[k] = o;
  }
}

/** Claim everything available on one day. Returns XP gained (never negative). */
export function claimDay(s: GameState, key: string): number {
  if (key < s.install) return 0;
  const before = s.claimed[key] ?? ZERO;
  const after = maxPts(before, points(s.days[key] ?? EMPTY_DAY));
  s.claimed[key] = after;
  return sumPts(after) - sumPts(before);
}
/** Past days are claimed automatically (nothing is lost). Today waits for the feed button. */
export function autoClaim(s: GameState, today: string): number {
  let gained = 0;
  for (const k of Object.keys(s.days)) if (k < today) gained += claimDay(s, k);
  return gained;
}
export const feed = (s: GameState, today: string) => claimDay(s, today);
export function pending(s: GameState, today: string): Pts {
  return subPts(points(s.days[today] ?? EMPTY_DAY), s.claimed[today] ?? ZERO);
}

/** Commutative, monotonic merge of two copies of the same game (phone storage vs memory, backups). */
export function mergeState(a: GameState, b: GameState): GameState {
  const o: GameState = JSON.parse(JSON.stringify(a));
  o.install = a.install < b.install ? a.install : b.install;
  o.name = b.name.ts > a.name.ts ? { ...b.name } : o.name;
  o.aura = b.aura.ts > a.aura.ts ? { ...b.aura } : o.aura;
  o.hatched = a.hatched || b.hatched;
  o.code = a.code || b.code;
  o.since = Math.max(a.since || 0, b.since || 0);
  for (const [k, d] of Object.entries(b.days)) {
    const x = o.days[k] ?? EMPTY_DAY;
    const y = cleanDay(d);
    const m = { ...EMPTY_DAY };
    for (const f of DAY_KEYS) m[f] = Math.max(x[f], y[f]);
    o.days[k] = m;
  }
  for (const [k, p] of Object.entries(b.claimed)) o.claimed[k] = maxPts(o.claimed[k], p);
  for (const [k, d] of Object.entries(b.badges)) if (!o.badges[k] || d < o.badges[k]) o.badges[k] = d;
  return o;
}

export function isGameState(x: unknown): x is GameState {
  const s = x as GameState;
  return !!s && s.v === 1 && typeof s.install === 'string' && /^\d{4}-\d\d-\d\d$/.test(s.install) && typeof s.days === 'object' && typeof s.claimed === 'object' && !!s.name && !!s.aura;
}

// ---------- badges ----------
export interface Badge { id: string; name: string; desc: string; aura: string; color: string; icon: string }
export const BADGES: Badge[] = [
  { id: 'first-steps', name: 'צעד ראשון', desc: 'יום ראשון עם 5,000 צעדים', aura: 'מנטה', color: '#5BF0C0', icon: 'steps' },
  { id: 'step-marathon', name: 'מרתון צעדים', desc: '20,000 צעדים ביום אחד', aura: 'טורקיז', color: '#2FD8E8', icon: 'steps' },
  { id: 'steel-steps', name: 'צעדי פלדה', desc: '500,000 צעדים בסך הכל', aura: 'כסף', color: '#C9D6E8', icon: 'boot' },
  { id: 'angel-sleep', name: 'שינת מלאכים', desc: '7 שעות שינה ויותר, 7 לילות ברצף', aura: 'ירח', color: '#9DB4FF', icon: 'moon' },
  { id: 'sleepy', name: 'ישנוני', desc: '100 לילות שינה נרשמו', aura: 'לילך', color: '#B794FF', icon: 'moon' },
  { id: 'gold-ride', name: 'רכיבת זהב', desc: '100 ק״מ רכיבה בסך הכל', aura: 'זהב', color: '#FFC83D', icon: 'bike' },
  { id: 'iron-rider', name: 'רוכב ברזל', desc: '50 ק״מ ברכיבה אחת', aura: 'נחושת', color: '#E8955A', icon: 'bike' },
  { id: 'thousand-km', name: 'אלף קילומטר', desc: '1,000 ק״מ רכיבה בסך הכל', aura: 'ענבר', color: '#FFA92E', icon: 'road' },
  { id: 'full-protein', name: 'חלבון מלא', desc: '100 גרם חלבון ביום אחד', aura: 'אלמוג', color: '#FF8A7A', icon: 'dumbbell' },
  { id: 'power-week', name: 'שבוע של כוח', desc: '4 אימוני כוח בשבוע אחד', aura: 'אודם', color: '#FF5C7A', icon: 'dumbbell' },
  { id: 'crystal-horn', name: 'קרן קריסטל', desc: 'היצור הגיע לשלב צעיר', aura: 'קריסטל', color: '#7FF3FF', icon: 'horn' },
  { id: 'fire-wings', name: 'כנפי אש', desc: 'היצור הגיע לשלב בוגר', aura: 'אש', color: '#FF7A2E', icon: 'wings' },
  { id: 'legend', name: 'אגדה', desc: 'היצור הגיע לשלב אגדי', aura: 'שמש', color: '#FFE27A', icon: 'crown' },
  { id: 'streak-7', name: 'רצף 7', desc: '7 ימים ברצף עם יותר מ-200 XP', aura: 'ירוק זוהר', color: '#7CFF6B', icon: 'flame' },
  { id: 'streak-30', name: 'רצף 30', desc: '30 ימים ברצף עם יותר מ-200 XP', aura: 'ורוד ניאון', color: '#FF6BD6', icon: 'flame' },
  { id: 'level-100', name: 'רמה 100', desc: 'הגעת לרמה 100', aura: 'קשת', color: '#FFFFFF', icon: 'star' },
];
export const DEFAULT_AURA = { id: 'teal', name: 'טורקיז רך', color: '#3FE0D0' };
export function auraColor(id: string): string {
  return BADGES.find((b) => b.id === id)?.color ?? DEFAULT_AURA.color;
}

function longestRun(keys: string[], ok: (k: string) => boolean): number {
  let best = 0, run = 0, prev = '';
  for (const k of keys) {
    if (ok(k)) {
      run = prev && addDays(prev, 1) === k ? run + 1 : 1;
      prev = k;
      best = Math.max(best, run);
    } else { run = 0; prev = ''; }
  }
  return best;
}
/** Contiguous list of date keys from install through last (inclusive). */
function allKeys(s: GameState, last: string): string[] {
  const out: string[] = [];
  for (let k = s.install; k <= last && out.length < 20000; k = addDays(k, 1)) out.push(k);
  return out;
}

/** Badges earned from levels only (PCs can compute these from the XP they receive). */
export function levelBadges(xp: number): string[] {
  const lvl = levelInfo(xp).level;
  const out: string[] = [];
  if (lvl >= 10) out.push('crystal-horn');
  if (lvl >= 25) out.push('fire-wings');
  if (lvl >= 50) out.push('legend');
  if (lvl >= 100) out.push('level-100');
  return out;
}

export function earnedBadges(s: GameState, today: string): string[] {
  const keys = allKeys(s, today);
  const day = (k: string) => s.days[k] ?? EMPTY_DAY;
  const out = new Set<string>(levelBadges(totalXp(s)));
  let steps = 0, km = 0, nights = 0;
  const weeks: Record<string, number> = {};
  for (const k of keys) {
    const d = day(k);
    steps += d.s; km += d.c; if (d.z > 0) nights++;
    if (d.s >= 5000) out.add('first-steps');
    if (d.s >= 20000) out.add('step-marathon');
    if (d.m >= 50) out.add('iron-rider');
    if (d.p >= 100) out.add('full-protein');
    const w = weekStart(k);
    weeks[w] = (weeks[w] ?? 0) + d.k;
    if (weeks[w] >= 4) out.add('power-week');
  }
  if (steps >= 500000) out.add('steel-steps');
  if (km >= 100) out.add('gold-ride');
  if (km >= 1000) out.add('thousand-km');
  if (nights >= 100) out.add('sleepy');
  if (longestRun(keys, (k) => day(k).z >= 420) >= 7) out.add('angel-sleep');
  const streak = longestRun(keys, (k) => sumPts(s.claimed[k] ?? ZERO) > 200);
  if (streak >= 7) out.add('streak-7');
  if (streak >= 30) out.add('streak-30');
  return [...out];
}
/** Adds newly earned badges (sticky). Returns the new ones. */
export function updateBadges(s: GameState, today: string): string[] {
  const fresh: string[] = [];
  for (const id of earnedBadges(s, today)) if (!s.badges[id]) { s.badges[id] = today; fresh.push(id); }
  return fresh;
}
export const unlockedAuras = (badges: Record<string, string>) => BADGES.filter((b) => badges[b.id]).map((b) => b.id);

// ---------- view ----------
export function toView(s: GameState, today: string, now = Date.now()): View {
  const badges = { ...s.badges };
  for (const id of levelBadges(totalXp(s))) if (!badges[id]) badges[id] = today;
  return {
    t: 'state', v: 1, at: now, install: s.install, name: s.name.v, aura: s.aura.v, hatched: s.hatched,
    xp: totalXp(s), totals: totals(s.claimed), today, day: s.days[today] ?? { ...EMPTY_DAY }, cl: s.claimed[today] ?? { ...ZERO }, badges,
  };
}
export function isView(x: unknown): x is View {
  const v = x as View;
  return !!v && v.t === 'state' && v.v === 1 && typeof v.xp === 'number' && typeof v.name === 'string' && !!v.day && !!v.totals;
}
/** PC side: show a claim immediately, before the phone confirms it. */
export function viewAfterFeed(v: View): View {
  const cl = maxPts(v.cl, points(v.day));
  const gained = sumPts(cl) - sumPts(v.cl);
  const o: View = { ...v, cl, xp: v.xp + gained, totals: addPts(v.totals, subPts(cl, v.cl)), badges: { ...v.badges } };
  for (const id of levelBadges(o.xp)) if (!o.badges[id]) o.badges[id] = v.today;
  return o;
}
export const viewPending = (v: View) => subPts(points(v.day), v.cl);
/** Never show less than before: keep the newer view, but never lower XP. */
export function newerView(old: View | null, inc: View): View {
  if (!old) return inc;
  if (inc.at < old.at && inc.xp <= old.xp) return old;
  return inc;
}
