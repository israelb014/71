import { Capacitor } from '@capacitor/core';

declare const __APP_VERSION__: string;
export const VERSION: string = __APP_VERSION__;
export const REPO = 'israelb014/71';
export const SITE = 'https://israelb014.github.io/71/';

export interface DesktopBridge {
  onUpdate(cb: (state: string, version?: string) => void): void;
  checkUpdate(): Promise<string>;
  installUpdate(): void;
  openExternal(url: string): void;
}
declare global { interface Window { desktop?: DesktopBridge } }

export type Platform = 'android' | 'desktop' | 'web';
export function platform(): Platform {
  if (Capacitor.getPlatform() === 'android') return 'android';
  if (window.desktop) return 'desktop';
  return 'web';
}
/** Browser test/demo mode that acts like the phone with fake Health Connect data: ?mock=1 (or ?mock=rest / ?mock=new). */
export const mockMode = (): string | null => new URLSearchParams(location.search).get('mock');
export const isPhone = () => platform() === 'android' || !!mockMode();
