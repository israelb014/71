import { isRestDay, levelInfo, points, stageIndex, sumPts, viewPending, type View } from '../game/logic';
import { faceArt, stageArt } from '../ui/art';
import { esc, fmt, h, plus } from '../ui/dom';
import { I } from '../ui/icons';
import { ring } from '../ui/ring';
import { STATS, type Ctx } from './common';

export function header(v: View, ctx: Ctx, gear = true): string {
  const L = levelInfo(v.xp);
  return `<div class="home-head">
    <div class="grow">
      <div class="label">רמת היצור</div>
      <h1>${esc(v.name)} • רמה ${L.level}</h1>
      <div class="xpbar"><span class="en">XP</span><div class="bar"><i style="width:${(100 * L.into) / L.need}%"></i></div><span class="en">${fmt(L.into)}/${fmt(L.need)}</span></div>
    </div>
    ${gear ? `<button class="iconbtn" data-go="settings" aria-label="הגדרות">${I.gear}</button>` : ''}
  </div>`;
  void ctx;
}

export function ringsRow(v: View): string {
  const today = points(v.day);
  return `<div class="rings">${STATS.map((s) => `<div class="ring">
    <div class="r">${ring(today[s.k] / s.daily, s.color, { color2: s.color2 })}<div class="ic" style="color:${s.color}">${s.icon}</div></div>
    <b>${s.name}</b><span class="tot en">${fmt(v.totals[s.k])}</span><span>היום ${plus(today[s.k])}</span></div>`).join('')}</div>`;
}

const cloud = `<svg class="cloud" viewBox="0 0 290 90" aria-hidden="true"><defs><radialGradient id="cl" cx="50%" cy="30%" r="70%"><stop offset="0" stop-color="#e8f0ff" stop-opacity=".95"/><stop offset="1" stop-color="#7d93c8" stop-opacity=".55"/></radialGradient>
<filter id="clb"><feGaussianBlur stdDeviation="2"/></filter></defs>
<path filter="url(#clb)" fill="url(#cl)" d="M30 70c-18 0-24-22-8-30 0-16 22-24 34-12 8-20 40-24 52-6 12-14 40-12 46 6 16-10 40 0 38 18 18-4 34 8 28 22 14 2 18 22-4 24Z"/></svg>`;

export function renderHome(ctx: Ctx): HTMLElement {
  const v = ctx.game.view();
  const st = stageIndex(levelInfo(v.xp).level);
  const L = levelInfo(v.xp);
  const pend = sumPts(viewPending(v));
  const todayGot = sumPts(v.cl);
  const rest = isRestDay(v.day);
  let body: string;
  if (rest) {
    body = `<div class="rest-art"><span class="zz">z</span><span class="zz">Z</span>${cloud}
        <div class="creature ${st > 0 ? 'face' : ''}"><img src="${st > 0 ? faceArt('sleeping') : stageArt(0)}" alt="${esc(v.name)} ישן"></div></div>
      <div class="rest-title">היום יום מנוחה.</div>
      <div class="rest-sub">היצור ישן ואוסף כוחות.</div>
      <div class="card row"><div class="grow"><h3>התאוששות והתחדשות פעילה</h3><p class="muted small">מנוחה מהשינה: ${plus(points(v.day).r)}</p></div>
        <div style="width:54px;height:54px">${ring(points(v.day).r / 90, '#8fd8ff', { color2: '#3fa8e0' })}</div></div>`;
  } else {
    body = `<div class="stage">
        <div class="xpring">${ring(L.into / L.need, 'var(--aura)', { size: 200, stroke: 3, track: 'rgba(255,255,255,.05)', color2: '#ffc83d' })}</div>
        <div class="glow"></div>
        <div class="creature"><img src="${stageArt(st)}" alt="${esc(v.name)}"></div>
      </div>`;
  }
  const el = h(`<div class="screen home">
    ${header(v, ctx)}
    ${body}
    ${ringsRow(v)}
    <div class="card today">
      <img class="face" src="${faceArt(pend > 0 ? 'excited' : 'happy')}" alt="">
      <div class="grow"><h3>מה קיבלת היום</h3>
        <p>${pend > 0 ? `<span class="gold">${fmt(pend)} נק׳</span> מחכות להאכלה` : todayGot > 0 ? `היצור קיבל היום <span class="gold">${fmt(todayGot)} נק׳</span> ומרוצה` : 'כל צעד, שינה ורכיבה הופכים לאנרגיה'}</p></div>
      ${pend > 0 ? `<button class="btn small" data-go="feed" style="color:var(--gold)">${I.bowl} להאכלה</button>` : ''}
    </div>
  </div>`);
  return el;
}
