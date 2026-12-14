import type { View } from '../game/logic';

export interface SyncInfo { code: string; live: boolean; last?: number }
export interface Game {
  mode: 'phone' | 'client';
  view(): View;
  feed(): Promise<number>;
  rename(name: string): Promise<void>;
  setAura(id: string): Promise<void>;
  refresh(): Promise<void>;
  sync(): SyncInfo;
  onChange(fn: () => void): void;
}

/** Tiny listener list. */
export class Emitter {
  private fns: (() => void)[] = [];
  on(fn: () => void) { this.fns.push(fn); }
  emit() { for (const f of this.fns) try { f(); } catch (e) { console.error(e); } }
}
