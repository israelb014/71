// Health Connect access. Android = native plugin (Health71). Browser ?mock= = fake data for tests and screenshots.
import { addDays, cleanDay, dateKey, type Day } from '../game/logic';
import { mockMode, platform } from './env';
import { Health71, type HcStatus } from './native';

export interface HealthApi {
  status(): Promise<HcStatus>;
  request(): Promise<HcStatus>;
  read(from: string): Promise<Record<string, Day>>;
  openSettings(): Promise<void>;
}

const nativeHealth: HealthApi = {
  status: () => Health71.status(),
  request: () => Health71.request(),
  read: async (from) => (await Health71.read({ from })).days ?? {},
  openSettings: () => Health71.openSettings(),
};

// ---- mock ----
function rnd(key: string, salt: number): number {
  let h = 2166136261 ^ salt;
  for (const ch of key) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 10000) / 10000;
}
export function mockDay(key: string, today: string, variant: string): Day {
  if (key === today) {
    if (variant === 'rest') return cleanDay({ s: 1240, z: 470 });
    return cleanDay({ s: 8420, p: 112, k: 0, w: 1, z: 420, c: 18, m: 18 });
  }
  const r = (n: number) => rnd(key, n);
  const ride = r(4) > 0.55;
  const km = ride ? Math.round(10 + r(5) * 45) : 0;
  const strength = r(6) > 0.6 ? 1 : 0;
  return cleanDay({ s: Math.round(3000 + r(1) * 14000), p: Math.round(70 + r(2) * 80), k: strength, w: strength + (ride ? 1 : 0), z: Math.round(330 + r(3) * 180), c: km, m: km });
}
const MOCK_BACK: Record<string, number> = { egg: 0, new: 0, baby: 4, young: 30, adult: 75, legendary: 260, rest: 30, '1': 30 };
export const mockInstall = (variant: string) => addDays(dateKey(), -(MOCK_BACK[variant] ?? 30));

function mockHealth(variant: string): HealthApi {
  const k = `71-mock-hc-${variant}`;
  const st = (): HcStatus => {
    const ok = localStorage.getItem(k) === '1';
    return { available: 'available', granted: ok ? ['all'] : [], all: ok, background: ok };
  };
  return {
    status: async () => st(),
    request: async () => { localStorage.setItem(k, '1'); return st(); },
    read: async (from) => {
      const today = dateKey();
      const out: Record<string, Day> = {};
      for (let d = from; d <= today; d = addDays(d, 1)) out[d] = mockDay(d, today, variant);
      return out;
    },
    openSettings: async () => undefined,
  };
}

export function health(): HealthApi {
  const m = mockMode();
  if (m) return mockHealth(m);
  if (platform() === 'android') return nativeHealth;
  throw new Error('no health source');
}
