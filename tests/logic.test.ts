import { describe, expect, it } from 'vitest';
import {
  addDays, autoClaim, cleanDay, earnedBadges, EMPTY_DAY, feed, isRestDay, levelInfo, mergeDays, mergeState, newState,
  pending, points, stageIndex, STAGES, sumPts, totalXp, toView, updateBadges, viewAfterFeed, weekStart, xpForLevel, xpToNextStage,
  type Day, type GameState,
} from '../src/game/logic';

const day = (d: Partial<Day>): Day => cleanDay(d);
const game = (install = '2026-12-01') => newState(install, 'ABCD-EFGH-JKLM', 'זולאר', 1000);

describe('points', () => {
  it('follows the exact rules from the mockup', () => {
    expect(points(day({ s: 8420 })).e).toBe(84);
    expect(points(day({ p: 112 })).p).toBe(56);
    expect(points(day({ p: 112, k: 1 })).p).toBe(86);
    expect(points(day({ z: 7 * 60 })).r).toBe(70);
    expect(points(day({ c: 18 })).s).toBe(90);
  });
  it('caps rest at 90 per night', () => {
    expect(points(day({ z: 11 * 60 })).r).toBe(90);
    expect(points(day({ z: 9 * 60 })).r).toBe(90);
    expect(points(day({ z: 8 * 60 + 59 })).r).toBe(89);
  });
  it('missing nutrition / strength data counts as 0', () => {
    expect(points(day({ s: 5000 }))).toEqual({ e: 50, p: 0, r: 0, s: 0 });
    expect(points(cleanDay({ s: NaN as unknown as number, p: -4 }))).toEqual({ e: 0, p: 0, r: 0, s: 0 });
  });
});

describe('levels', () => {
  it('level N -> N+1 needs 200 + 50N', () => {
    expect(levelInfo(0)).toEqual({ level: 1, into: 0, need: 250 });
    expect(levelInfo(249).level).toBe(1);
    expect(levelInfo(250).level).toBe(2);
    expect(levelInfo(250 + 300).level).toBe(3);
    expect(xpForLevel(4)).toBe(250 + 300 + 350);
    for (let l = 1; l < 120; l++) expect(xpForLevel(l + 1) - xpForLevel(l)).toBe(200 + 50 * l);
  });
  it('evolution stages', () => {
    const at = (lvl: number) => STAGES[stageIndex(lvl)].id;
    expect([1, 2].map(at)).toEqual(['egg', 'egg']);
    expect([3, 9].map(at)).toEqual(['baby', 'baby']);
    expect([10, 24].map(at)).toEqual(['young', 'young']);
    expect([25, 49].map(at)).toEqual(['adult', 'adult']);
    expect([50, 100].map(at)).toEqual(['legendary', 'legendary']);
    expect(xpToNextStage(0)).toBe(xpForLevel(3));
    expect(xpToNextStage(xpForLevel(50))).toBe(0);
  });
});

describe('feeding and claims', () => {
  it('feeding adds today, and only the new part when fed again', () => {
    const s = game();
    mergeDays(s, { '2026-12-05': { s: 8420, p: 112, z: 420, c: 18 } });
    expect(sumPts(pending(s, '2026-12-05'))).toBe(84 + 56 + 70 + 90);
    expect(feed(s, '2026-12-05')).toBe(300);
    expect(feed(s, '2026-12-05')).toBe(0);
    mergeDays(s, { '2026-12-05': { s: 10000 } });
    expect(feed(s, '2026-12-05')).toBe(16);
    expect(totalXp(s)).toBe(316);
  });
  it('unclaimed past days are claimed automatically, today is left for the button', () => {
    const s = game();
    mergeDays(s, { '2026-12-02': { s: 3000 }, '2026-12-03': { s: 4000 }, '2026-12-04': { s: 5000 } });
    expect(autoClaim(s, '2026-12-04')).toBe(70);
    expect(sumPts(pending(s, '2026-12-04'))).toBe(50);
    expect(autoClaim(s, '2026-12-04')).toBe(0);
  });
  it('ignores days before install, counts the install day in full', () => {
    const s = game('2026-12-10');
    mergeDays(s, { '2026-12-09': { s: 9000 }, '2026-12-10': { s: 1000 } });
    expect(s.days['2026-12-09']).toBeUndefined();
    autoClaim(s, '2026-12-11');
    expect(totalXp(s)).toBe(10);
  });
});

describe('no loss, no punishment', () => {
  it('data that shrinks later never lowers stats or XP', () => {
    const s = game();
    mergeDays(s, { '2026-12-02': { s: 9000, z: 480 } });
    autoClaim(s, '2026-12-05');
    const xp = totalXp(s);
    mergeDays(s, { '2026-12-02': { s: 100, z: 0 } });
    autoClaim(s, '2026-12-05');
    expect(totalXp(s)).toBe(xp);
    expect(s.days['2026-12-02'].s).toBe(9000);
  });
  it('merging an older copy never loses anything', () => {
    const a = game();
    mergeDays(a, { '2026-12-02': { s: 6000 } });
    const old: GameState = JSON.parse(JSON.stringify(a));
    autoClaim(a, '2026-12-03');
    updateBadges(a, '2026-12-03');
    a.name = { v: 'ניצוץ', ts: 5000 };
    const m1 = mergeState(old, a), m2 = mergeState(a, old);
    for (const m of [m1, m2]) {
      expect(totalXp(m)).toBe(totalXp(a));
      expect(m.badges['first-steps']).toBe('2026-12-03');
      expect(m.name.v).toBe('ניצוץ');
    }
  });
  it('a long lazy stretch changes nothing that was earned', () => {
    const s = game();
    mergeDays(s, { '2026-12-02': { s: 30000 } });
    autoClaim(s, '2026-12-03');
    updateBadges(s, '2026-12-03');
    const xp = totalXp(s), badges = { ...s.badges };
    for (let i = 0; i < 60; i++) mergeDays(s, { [addDays('2026-12-03', i)]: {} });
    autoClaim(s, '2027-03-01');
    updateBadges(s, '2027-03-01');
    expect(totalXp(s)).toBe(xp);
    expect(s.badges).toEqual(badges);
  });
  it('rest day is calm: low steps and no exercise', () => {
    expect(isRestDay(day({ s: 1999 }))).toBe(true);
    expect(isRestDay(day({ s: 2000 }))).toBe(false);
    expect(isRestDay(day({ s: 500, w: 1 }))).toBe(false);
    expect(isRestDay(day({ s: 500, c: 3 }))).toBe(false);
    expect(isRestDay(EMPTY_DAY)).toBe(true);
  });
});

describe('badges', () => {
  const ids = (s: GameState, t: string) => earnedBadges(s, t).sort();
  it('steps badges', () => {
    const s = game();
    mergeDays(s, { '2026-12-01': { s: 4999 } });
    expect(ids(s, '2026-12-01')).toEqual([]);
    mergeDays(s, { '2026-12-02': { s: 20000 } });
    expect(ids(s, '2026-12-02')).toEqual(['first-steps', 'step-marathon']);
    for (let i = 0; i < 24; i++) mergeDays(s, { [addDays('2026-12-03', i)]: { s: 19000 } });
    expect(ids(s, '2026-12-28')).not.toContain('steel-steps');
    mergeDays(s, { '2026-12-27': { s: 19001 } });
    expect(ids(s, '2026-12-28')).toContain('steel-steps');
  });
  it('sleep badges', () => {
    const s = game();
    for (let i = 0; i < 6; i++) mergeDays(s, { [addDays('2026-12-01', i)]: { z: 430 } });
    expect(ids(s, '2026-12-10')).not.toContain('angel-sleep');
    mergeDays(s, { '2026-12-07': { z: 420 } });
    expect(ids(s, '2026-12-10')).toContain('angel-sleep');
    const t = game();
    for (let i = 0; i < 100; i++) mergeDays(t, { [addDays('2026-12-01', i * 2)]: { z: 60 } });
    expect(ids(t, '2027-08-01')).toContain('sleepy');
    expect(ids(t, '2027-08-01')).not.toContain('angel-sleep');
  });
  it('cycling badges', () => {
    const s = game();
    mergeDays(s, { '2026-12-01': { c: 50, m: 49 }, '2026-12-02': { c: 50, m: 30 } });
    expect(ids(s, '2026-12-02')).toEqual(['gold-ride']);
    mergeDays(s, { '2026-12-03': { c: 50, m: 50 } });
    expect(ids(s, '2026-12-03')).toContain('iron-rider');
    for (let i = 0; i < 20; i++) mergeDays(s, { [addDays('2026-12-04', i)]: { c: 45, m: 45 } });
    expect(ids(s, '2026-12-30')).toContain('thousand-km');
  });
  it('protein and strength week (Sunday-start weeks)', () => {
    const s = game();
    expect(weekStart('2026-12-17')).toBe('2026-12-13');
    mergeDays(s, { '2026-12-10': { p: 100, k: 2 }, '2026-12-12': { k: 1 }, '2026-12-13': { k: 1 } });
    expect(ids(s, '2026-12-14')).toEqual(['full-protein']);
    mergeDays(s, { '2026-12-11': { k: 1 } });
    expect(ids(s, '2026-12-14')).toContain('power-week');
  });
  it('streaks use XP actually given (over 200 a day)', () => {
    const s = game();
    for (let i = 0; i < 7; i++) mergeDays(s, { [addDays('2026-12-01', i)]: { s: 20100 } });
    autoClaim(s, '2026-12-10');
    expect(ids(s, '2026-12-10')).toContain('streak-7');
    const t = game();
    for (let i = 0; i < 7; i++) mergeDays(t, { [addDays('2026-12-01', i)]: { s: 20000 } });
    autoClaim(t, '2026-12-10');
    expect(ids(t, '2026-12-10')).not.toContain('streak-7');
  });
  it('stage and level badges', () => {
    const s = game();
    s.claimed['2026-12-01'] = { e: xpForLevel(100), p: 0, r: 0, s: 0 };
    const b = ids(s, '2026-12-01');
    expect(b).toEqual(expect.arrayContaining(['crystal-horn', 'fire-wings', 'legend', 'level-100']));
  });
  it('badges are sticky with their first date', () => {
    const s = game();
    mergeDays(s, { '2026-12-02': { s: 6000 } });
    expect(updateBadges(s, '2026-12-02')).toEqual(['first-steps']);
    expect(updateBadges(s, '2026-12-05')).toEqual([]);
    expect(s.badges['first-steps']).toBe('2026-12-02');
  });
});

describe('view (what PCs receive)', () => {
  it('optimistic feed on a PC matches the phone', () => {
    const s = game();
    mergeDays(s, { '2026-12-05': { s: 8420, p: 112 } });
    const v = toView(s, '2026-12-05', 1);
    const after = viewAfterFeed(v);
    feed(s, '2026-12-05');
    expect(after.xp).toBe(totalXp(s));
    expect(after.totals).toEqual(toView(s, '2026-12-05').totals);
    expect(JSON.stringify(v).length).toBeLessThan(1500);
  });
});
