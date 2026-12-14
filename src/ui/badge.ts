import type { Badge } from '../game/logic';
import { I } from './icons';
/** Inner paths of a 24x24 icon, as a <g> (nested <svg> elements scale unreliably). */
const inner = (svg: string) => svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
const sized = (svg: string) => `<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner(svg)}</g>`;

/** Octagon medallion SVG, colored per badge; locked = dark with a lock. */
export function medal(b: Badge, unlocked: boolean): string {
  const pts = Array.from({ length: 8 }, (_, i) => {
    const a = (Math.PI / 8) * (2 * i + 1);
    return `${50 + 46 * Math.cos(a)},${50 + 46 * Math.sin(a)}`;
  }).join(' ');
  const inner = Array.from({ length: 8 }, (_, i) => {
    const a = (Math.PI / 8) * (2 * i + 1);
    return `${50 + 38 * Math.cos(a)},${50 + 38 * Math.sin(a)}`;
  }).join(' ');
  const id = 'm' + b.id;
  if (!unlocked) {
    return `<svg class="med" viewBox="0 0 100 100"><polygon points="${pts}" fill="#141d38" stroke="#2e3b63" stroke-width="2.5"/>
      <polygon points="${inner}" fill="none" stroke="#24304f" stroke-width="1.5"/>
      <g transform="translate(35 33) scale(1.25)" color="#5d6b93">${sized(I.lock)}</g></svg>`;
  }
  const icon = sized((I as Record<string, string>)[b.icon] ?? I.star);
  return `<svg class="med" viewBox="0 0 100 100"><defs>
    <radialGradient id="${id}" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".35" stop-color="${b.color}"/><stop offset="1" stop-color="#0b1430"/></radialGradient>
    <filter id="${id}f" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
    <polygon points="${pts}" fill="url(#${id})" stroke="${b.color}" stroke-width="3" filter="url(#${id}f)"/>
    <polygon points="${inner}" fill="rgba(5,10,25,.55)" stroke="rgba(255,255,255,.55)" stroke-width="1.2"/>
    <g transform="translate(32 32) scale(1.5)" color="${b.color}" style="filter: drop-shadow(0 0 3px ${b.color})">${icon}</g></svg>`;
}
