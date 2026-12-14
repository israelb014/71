import { levelInfo, points, stageIndex, sumPts, viewPending } from '../game/logic';
import { faceArt } from '../ui/art';
import { $$, fmt, fmt1, h, plus, sleep, toast } from '../ui/dom';
import { stageArt } from '../ui/art';
import { sparks } from '../ui/fx';
import { I } from '../ui/icons';
import { ring } from '../ui/ring';
import { STATS, type Ctx } from './common';

export function renderFeed(ctx: Ctx): HTMLElement {
  const v = ctx.game.view();
  const p = points(v.day);
  const pend = viewPending(v);
  const total = sumPts(pend);
  const d = v.day;
  const egg = stageIndex(levelInfo(v.xp).level) === 0;
  const S = Object.fromEntries(STATS.map((s) => [s.k, s]));
  const src = (k: 'e' | 'p' | 'r' | 's', icon: string, frac: number, title: string, pts: number, zero = false) => `
    <div class="card src ${zero ? 'zero' : ''}" data-k="${k}">
      <div class="txt grow"><b>${title}<span class="arr">←</span></b><span style="color:${S[k].color}">${plus(pts)} ${S[k].name}</span></div>
      <div class="ico">${ring(frac, S[k].color, { color2: S[k].color2 })}<div class="ic" style="color:${S[k].color}">${icon}</div></div>
    </div>`;
  const hours = d.z / 60;
  const proteinPts = Math.floor(d.p / 2);
  const el = h(`<div class="screen feed">
    <div class="title">הזנת היצור</div>
    <div class="subtitle">נתוני הכושר היומיים שלך שהומרו לאנרגיה</div>
    <div class="feed-face ${egg ? 'egg' : ''}"><img src="${egg ? stageArt(0) : faceArt(total > 0 ? 'happy' : 'excited')}" alt=""></div>
    <div class="stack">
      ${src('e', I.steps, p.e / 100, `${fmt(d.s)} צעדים`, p.e, d.s === 0)}
      ${src('p', I.dumbbell, proteinPts / 60, `${fmt(d.p)} גרם חלבון`, proteinPts, d.p === 0)}
      ${d.k > 0 ? src('p', I.dumbbell, 1, `${fmt(d.k)} ${d.k === 1 ? 'אימון כוח' : 'אימוני כוח'}`, 30 * d.k) : ''}
      ${src('r', I.moon, p.r / 90, `${fmt1(hours)} שעות שינה`, p.r, d.z === 0)}
      ${src('s', I.bike, p.s / 100, d.c > 0 ? `רכיבה ${fmt1(d.c)} ק״מ` : 'אין רכיבה היום', p.s, d.c === 0)}
    </div>
    <div class="feed-total">${total > 0 ? `מחכות להאכלה: <b class="en">${fmt(total)} XP</b>` : sumPts(v.cl) > 0 ? `היצור כבר אכל היום <b class="en">${fmt(sumPts(v.cl))} XP</b>. כל פעילות נוספת תצטרף.` : 'עוד אין נתונים להיום. כל צעד נספר.'}</div>
    <button class="btn gold" ${total > 0 ? '' : 'disabled'}>${I.bowl} האכל את היצור</button>
  </div>`);
  const btn = el.querySelector<HTMLButtonElement>('.btn.gold')!;
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    const face = el.querySelector<HTMLImageElement>('.feed-face img')!;
    if (!egg) face.src = faceArt('eating'); else face.classList.add('shake');
    const cards = $$('.src:not(.zero)', el);
    try {
      const anim = sparks(cards, face, `+${fmt(total)} XP`);
      const gained = ctx.game.feed();
      await Promise.all([anim, gained]);
      if (!egg) face.src = faceArt('excited'); else face.classList.remove('shake');
      face.parentElement!.classList.add('bounce');
      await sleep(1500);
    } catch {
      if (!egg) face.src = faceArt('happy');
      toast('אין חיבור כרגע. נסה שוב עוד רגע.');
      btn.disabled = false;
      return;
    }
    await ctx.moments({ skipAuto: true });
    ctx.rerender();
  });
  return el;
}
