import { BADGES } from '../game/logic';
import { medal } from '../ui/badge';
import { esc, h } from '../ui/dom';
import type { Ctx } from './common';

export function renderCollection(ctx: Ctx): HTMLElement {
  const v = ctx.game.view();
  const n = BADGES.filter((b) => v.badges[b.id]).length;
  return h(`<div class="screen collection">
    <div class="title">האוסף וההישגים</div>
    <div class="subtitle">תגים, עיטורים והילות אנרגיה · ${n} מתוך ${BADGES.length}</div>
    <div class="badges">${BADGES.map((b) => {
      const on = !!v.badges[b.id];
      return `<div class="card badge ${on ? '' : 'locked'}" title="${esc(b.desc)}">${medal(b, on)}<b>${esc(b.name)}</b><small>${esc(b.desc)}</small></div>`;
    }).join('')}</div>
  </div>`);
}
