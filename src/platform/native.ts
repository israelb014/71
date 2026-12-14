import { registerPlugin } from '@capacitor/core';
import type { Day } from '../game/logic';

export interface HcStatus { available: 'available' | 'not_installed' | 'update_required'; granted: string[]; all: boolean; background: boolean }
export interface Health71Plugin {
  status(): Promise<HcStatus>;
  request(): Promise<HcStatus>;
  read(o: { from: string }): Promise<{ days: Record<string, Day> }>;
  openSettings(): Promise<void>;
  loadState(): Promise<{ json?: string }>;
  saveState(o: { json: string }): Promise<void>;
  schedule(): Promise<void>;
  syncNow(): Promise<void>;
  exportFile(o: { name: string; text: string }): Promise<{ saved: boolean }>;
}
export const Health71 = registerPlugin<Health71Plugin>('Health71');

export interface ApkUpdaterPlugin { downloadAndInstall(o: { url: string }): Promise<void> }
export const ApkUpdater = registerPlugin<ApkUpdaterPlugin>('ApkUpdater');
