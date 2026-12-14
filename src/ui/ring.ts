let gid = 0;
/** SVG progress ring. frac 0..1. */
export function ring(frac: number, color: string, opts: { size?: number; stroke?: number; track?: string; color2?: string } = {}): string {
  const size = opts.size ?? 100, sw = opts.stroke ?? 9;
  const r = (size - sw) / 2 - 2, c = 2 * Math.PI * r;
  const f = Math.max(0, Math.min(1, frac || 0));
  const id = `rg${++gid}`;
  const c2 = opts.color2 ?? color;
  return `<svg class="ringsvg" viewBox="0 0 ${size} ${size}" aria-hidden="true">
  <defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="${c2}"/></linearGradient>
  <filter id="${id}g" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
  <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="rgba(6,12,28,.6)" stroke="${opts.track ?? 'rgba(255,255,255,.08)'}" stroke-width="${sw}"/>
  <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="url(#${id})" stroke-width="${sw}" stroke-linecap="round"
    stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - f)}" transform="rotate(-90 ${size / 2} ${size / 2})" filter="url(#${id}g)" style="transition: stroke-dashoffset 1s ease"/>
</svg>`;
}
