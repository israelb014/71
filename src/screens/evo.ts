import { levelInfo, STAGES, stageIndex, xpForLevel, xpToNextStage } from '../game/logic';
import { stageArt } from '../ui/art';
import { fmt, h } from '../ui/dom';
import { I } from '../ui/icons';
import { ring } from '../ui/ring';
import type { Ctx } from './common';

export function renderEvo(ctx: Ctx): HTMLElement {
  const v = ctx.game.view();
  const L = levelInfo(v.xp);
  const cur = stageIndex(L.level);
  const left = xpToNextStage(v.xp);
  const startXp = xpForLevel(STAGES[cur].from);
  const endXp = cur < 4 ? xpForLevel(STAGES[cur + 1].from) : startXp + 1;
  const frac = cur < 4 ? (v.xp - startXp) / (endXp - startXp) : 1;
  const ranges = ['רמות 1–2', 'רמות 3–9', 'רמות 10–24', 'רמות 25–49', 'רמה 50 ומעלה'];
  const nodes = STAGES.map((s, i) => {
    const cls = i < cur ? 'done' : i === cur ? 'cur' : 'lock';
    const dot = i <= cur ? `<img src="${stageArt(i)}" alt="">` : I.lock;
    return `<div class="node ${cls}"><div class="lbl">${s.name}${i === cur ? '<small>שלב נוכחי</small>' : ''}</div>
      <div class="dot">${dot}</div><div class="lv">${ranges[i]}</div></div>`;
  }).join('');
  const el = h(`<div class="screen evo">
    <div class="title">נתיב ההתפתחות</div>
    <div class="subtitle">רמה ${L.level} · <span class="en">${fmt(v.xp)} XP</span></div>
    <div class="card evo-top">
      <div class="grow">${cur < 4
        ? `<h3>עוד <span class="gold">${fmt(left)}</span> נק׳<br>להתפתחות</h3><p class="muted small">השלב הבא: ${STAGES[cur + 1].name} (רמה ${STAGES[cur + 1].from})</p>`
        : `<h3>הגעת לשלב <span class="gold">האגדי</span></h3><p class="muted small">היצור בשיא הזוהר. ממשיכים לצבור רמות.</p>`}</div>
      <div class="xr">${ring(frac, '#ffd864', { color2: '#ffaa1c' })}<b class="en">XP</b></div>
    </div>
    <div class="path"><div class="fill" style="height:${Math.max(0, cur) * 86}px"></div>${nodes}</div>
  </div>`);
  return el;
}
