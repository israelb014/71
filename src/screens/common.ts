import type { Game } from '../app/game';
import type { PhoneGame } from '../app/phone';
import type { Pts } from '../game/logic';
import { I } from '../ui/icons';

export type Route = 'home' | 'feed' | 'evo' | 'collection' | 'settings';
export interface Ctx {
  game: Game;
  phone: PhoneGame | null;
  go(r: Route): void;
  rerender(): void;
  /** Run the evolution / badge / auto-claim moments after something changed. */
  moments(opts?: { skipAuto?: boolean }): Promise<void>;
}

export const STATS: { k: keyof Pts; name: string; sub: string; icon: string; color: string; color2: string; daily: number }[] = [
  { k: 'e', name: 'אנרגיה', sub: 'צעדים', icon: I.steps, color: '#3fe0d0', color2: '#2bb8c8', daily: 100 },
  { k: 'p', name: 'כוח', sub: 'חלבון + אימונים', icon: I.dumbbell, color: '#ffd864', color2: '#ffaa1c', daily: 80 },
  { k: 'r', name: 'מנוחה', sub: 'שינה', icon: I.moon, color: '#8fd8ff', color2: '#3fa8e0', daily: 80 },
  { k: 's', name: 'סיבולת', sub: 'רכיבה', icon: I.bike, color: '#ffc06a', color2: '#ff8a2e', daily: 100 },
];
