import { STAGES } from '../game/logic';
const base = import.meta.env.BASE_URL;
export const stageArt = (i: number) => `${base}creature/${STAGES[Math.max(0, Math.min(4, i))].id}.webp`;
export type Face = 'happy' | 'excited' | 'sleeping' | 'eating';
export const faceArt = (f: Face) => `${base}creature/face-${f}.webp`;
export function preloadArt(): void {
  for (let i = 0; i < 5; i++) new Image().src = stageArt(i);
  for (const f of ['happy', 'excited', 'sleeping', 'eating'] as Face[]) new Image().src = faceArt(f);
}
