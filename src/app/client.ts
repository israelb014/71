// Web / Windows / Linux: shows the phone's creature (received through ntfy), can feed via a "claim" command.
import { dateKey, isView, newerView, viewAfterFeed, type View } from '../game/logic';
import { follow, poll, publish, type Cmd } from '../sync/ntfy';
import { Emitter, type Game, type SyncInfo } from './game';

const K_CODE = '71-pair-code';
const K_VIEW = '71-client-view';

export const savedCode = () => localStorage.getItem(K_CODE);
export function forgetPairing() { localStorage.removeItem(K_CODE); localStorage.removeItem(K_VIEW); }

export class ClientGame implements Game {
  readonly mode = 'client' as const;
  private ev = new Emitter();
  private v: View | null;
  private live = false;
  private last = 0;
  private stop?: () => void;
  constructor(public code: string) {
    localStorage.setItem(K_CODE, code);
    let v: View | null = null;
    try { const x = JSON.parse(localStorage.getItem(K_VIEW) || 'null'); if (isView(x)) v = x; } catch { /* empty */ }
    this.v = v;
    this.last = v?.at ?? 0;
  }
  hasView() { return !!this.v; }
  view(): View { return this.v!; }
  onChange(fn: () => void) { this.ev.on(fn); }
  sync(): SyncInfo { return { code: this.code, live: this.live, last: this.last || undefined }; }

  private take(v: View) {
    const next = newerView(this.v, v);
    if (next === this.v) return;
    this.v = next;
    this.last = Math.max(this.last, next.at);
    localStorage.setItem(K_VIEW, JSON.stringify(next));
    this.ev.emit();
  }

  /** Read whatever ntfy still has cached. Returns true if a state was found. */
  async refresh(): Promise<void> {
    const msgs = await poll<View | Cmd>(this.code, 0);
    let best: View | null = null;
    for (const m of msgs) if (isView(m.data) && (!best || m.data.at > best.at)) best = m.data;
    if (best) this.take(best);
  }

  start(): void {
    if (this.stop) return;
    this.stop = follow<View | Cmd>(this.code, (m) => { if (isView(m.data)) this.take(m.data); }, (ok) => { this.live = ok; this.ev.emit(); });
  }
  stopLive() { this.stop?.(); this.stop = undefined; }

  private async send(c: Omit<Cmd, 't' | 'ts'>) { return publish(this.code, { t: 'cmd', ts: Date.now(), ...c }); }

  async feed(): Promise<number> {
    if (!this.v) return 0;
    const before = this.v.xp;
    const ok = await this.send({ c: 'claim', d: this.v.today || dateKey() });
    if (!ok) throw new Error('offline');
    this.v = { ...viewAfterFeed(this.v), at: Date.now() };
    localStorage.setItem(K_VIEW, JSON.stringify(this.v));
    this.ev.emit();
    return this.v.xp - before;
  }
  async rename(name: string) {
    if (!(await this.send({ c: 'name', v: name }))) throw new Error('offline');
    if (this.v) { this.v = { ...this.v, name, at: Date.now() }; localStorage.setItem(K_VIEW, JSON.stringify(this.v)); this.ev.emit(); }
  }
  async setAura(id: string) {
    if (!(await this.send({ c: 'aura', v: id }))) throw new Error('offline');
    if (this.v) { this.v = { ...this.v, aura: id, at: Date.now() }; localStorage.setItem(K_VIEW, JSON.stringify(this.v)); this.ev.emit(); }
  }
}
