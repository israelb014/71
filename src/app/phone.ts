// The phone is the source of truth: reads Health Connect, keeps GameState, publishes the View to ntfy.
import {
  addDays, autoClaim, claimDay, dateKey, feed, isGameState, mergeDays, mergeState, newState, toView, updateBadges,
  type GameState, type View,
} from '../game/logic';
import { genCode } from '../sync/crypto';
import { follow, poll, publish, type Cmd } from '../sync/ntfy';
import { mockInstall } from '../platform/health';
import { health } from '../platform/health';
import { mockMode, platform } from '../platform/env';
import { Health71 } from '../platform/native';
import { Emitter, type Game, type SyncInfo } from './game';

const key = () => `71-state${mockMode() ? '-mock-' + mockMode() : ''}`;
const CURSOR = () => key() + '-read';

export async function loadStored(): Promise<GameState | null> {
  let a: GameState | null = null, b: GameState | null = null;
  try { const x = JSON.parse(localStorage.getItem(key()) || 'null'); if (isGameState(x)) a = x; } catch { /* empty */ }
  if (platform() === 'android' && !mockMode()) {
    try { const r = await Health71.loadState(); const x = r.json ? JSON.parse(r.json) : null; if (isGameState(x)) b = x; } catch { /* empty */ }
  }
  if (a && b) return mergeState(a, b);
  return a ?? b;
}

export function createState(name: string): GameState {
  const m = mockMode();
  return newState(m ? mockInstall(m) : dateKey(), genCode(), name);
}

export class PhoneGame implements Game {
  readonly mode = 'phone' as const;
  private ev = new Emitter();
  private live = false;
  private lastPub = 0;
  private pubTimer = 0;
  private stop?: () => void;
  constructor(public s: GameState) {}

  private get publishing() { return !mockMode() || new URLSearchParams(location.search).has('sync'); }
  view(): View { return toView(this.s, dateKey()); }
  onChange(fn: () => void) { this.ev.on(fn); }
  sync(): SyncInfo { return { code: this.s.code, live: this.live, last: this.lastPub || undefined }; }

  async save(): Promise<void> {
    // merge with what is stored (the background job may have written meanwhile) — never lose anything
    const stored = await loadStored();
    if (stored) this.s = mergeState(this.s, stored);
    const json = JSON.stringify(this.s);
    localStorage.setItem(key(), json);
    if (platform() === 'android' && !mockMode()) await Health71.saveState({ json }).catch(() => undefined);
  }

  /** Re-read Health Connect, claim past days, update badges, save and publish. */
  async refresh(): Promise<void> {
    const today = dateKey();
    try {
      const cur = localStorage.getItem(CURSOR());
      const from = cur && cur > this.s.install ? addDays(cur, -2) : this.s.install;
      const st = await health().status();
      if (st.available === 'available' && st.granted.length) {
        mergeDays(this.s, await health().read(from < this.s.install ? this.s.install : from));
        localStorage.setItem(CURSOR(), today);
      }
    } catch (e) { console.warn('health read', e); }
    autoClaim(this.s, today);
    updateBadges(this.s, today);
    await this.applyRemote();
    await this.save();
    this.ev.emit();
    this.schedulePublish(0);
  }

  async feed(): Promise<number> {
    const today = dateKey();
    const g = feed(this.s, today);
    updateBadges(this.s, today);
    await this.save();
    this.ev.emit();
    this.schedulePublish(0);
    return g;
  }
  async rename(name: string) { this.s.name = { v: name.trim().slice(0, 24) || this.s.name.v, ts: Date.now() }; await this.commit(); }
  async setAura(id: string) { this.s.aura = { v: id, ts: Date.now() }; await this.commit(); }
  async hatch() { this.s.hatched = true; await this.commit(); }
  async importBackup(other: GameState) { this.s = mergeState(this.s, other); updateBadges(this.s, dateKey()); await this.commit(); }
  private async commit() { await this.save(); this.ev.emit(); this.schedulePublish(0); }

  private schedulePublish(ms: number) {
    if (!this.publishing) return;
    clearTimeout(this.pubTimer);
    this.pubTimer = window.setTimeout(async () => {
      if (await publish(this.s.code, this.view())) { this.lastPub = Date.now(); this.ev.emit(); }
    }, ms);
  }

  private applyCmd(c: Cmd, time: number): boolean {
    let changed = false;
    if (c.c === 'claim' && c.d && /^\d{4}-\d\d-\d\d$/.test(c.d) && c.d <= dateKey()) changed = claimDay(this.s, c.d) > 0;
    if (c.c === 'name' && c.v && c.ts > this.s.name.ts) { this.s.name = { v: String(c.v).slice(0, 24), ts: c.ts }; changed = true; }
    if (c.c === 'aura' && c.v && c.ts > this.s.aura.ts) { this.s.aura = { v: String(c.v), ts: c.ts }; changed = true; }
    this.s.since = Math.max(this.s.since, time);
    return changed;
  }
  /** Apply feeding / rename / aura commands sent by the PCs. Claims are idempotent, so re-reading is safe. */
  private async applyRemote(): Promise<boolean> {
    if (!this.publishing) return false;
    let changed = false;
    try {
      for (const m of await poll<Cmd>(this.s.code, this.s.since ? this.s.since - 60 : 0)) {
        if ((m.data as { t?: string }).t === 'cmd') changed = this.applyCmd(m.data, m.time) || changed;
      }
    } catch { /* offline */ }
    if (changed) updateBadges(this.s, dateKey());
    return changed;
  }

  /** While the app is open, listen for PC commands live. */
  startLive(): void {
    if (!this.publishing || this.stop) return;
    this.stop = follow<Cmd>(this.s.code, async (m) => {
      if ((m.data as { t?: string }).t !== 'cmd') return;
      if (this.applyCmd(m.data, m.time)) { updateBadges(this.s, dateKey()); await this.commit(); }
    }, (ok) => { this.live = ok; this.ev.emit(); });
  }
  stopLive(): void { this.stop?.(); this.stop = undefined; this.live = false; }
}
