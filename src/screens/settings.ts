import QRCode from 'qrcode';
import { forgetPairing, type ClientGame } from '../app/client';
import { BADGES, DEFAULT_AURA, dateKey, isGameState } from '../game/logic';
import { platform, SITE, VERSION } from '../platform/env';
import { health } from '../platform/health';
import { Health71 } from '../platform/native';
import { checkNow } from '../platform/update';
import { ago, esc, h, toast } from '../ui/dom';
import { I } from '../ui/icons';
import type { Ctx } from './common';

async function exportBackup(name: string, text: string): Promise<void> {
  if (platform() === 'android') {
    const r = await Health71.exportFile({ name, text }).catch(() => ({ saved: false }));
    toast(r.saved ? 'הגיבוי נשמר' : 'הגיבוי לא נשמר');
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export function renderSettings(ctx: Ctx): HTMLElement {
  const v = ctx.game.view();
  const sync = ctx.game.sync();
  const phone = ctx.phone;
  const auras = [{ id: DEFAULT_AURA.id, color: DEFAULT_AURA.color, name: DEFAULT_AURA.name, on: true },
    ...BADGES.map((b) => ({ id: b.id, color: b.color, name: `${b.aura} (${b.name})`, on: !!v.badges[b.id] }))];
  const el = h(`<div class="screen settings">
    <button class="iconbtn back" data-go="home" aria-label="חזרה">${I.close}</button>
    <div class="title">הגדרות וסנכרון</div>
    <div class="subtitle">&nbsp;</div>
    ${phone ? `
    <div class="card set-row" id="hc"><div class="ok off">${I.heart}</div><div class="grow"><h3>חיבור ל-Health Connect</h3><p>בודק...</p></div></div>
    <div class="card"><h3>סנכרון למחשב</h3>
      <div class="row" style="margin-top:10px"><div class="grow"><p class="muted small">קוד זיווג:</p><div class="code">${esc(sync.code)}</div>
        <p class="muted small" style="margin-top:6px">במחשב: פותחים את <span class="en">israelb014.github.io/71</span> ומקלידים את הקוד או סורקים.</p>
        <p class="muted small">${sync.last ? `נשלח ${ago(sync.last)}` : 'עוד לא נשלח'}${sync.live ? ' · מחובר' : ''}</p></div>
        <div class="qr" aria-label="קוד QR"></div></div></div>`
    : `
    <div class="card set-row"><div class="ok ${sync.live ? '' : 'off'}">${I.phone}</div><div class="grow"><h3>מחובר לטלפון</h3>
      <p>קוד <span class="en">${esc(sync.code)}</span> · עודכן ${sync.last ? ago(sync.last) : 'עוד לא'}</p></div>
      <button class="btn small" id="unpair">נתק</button></div>
    <div class="card"><p class="muted small">הנתונים מגיעים מהטלפון (Health Connect). האכלה, שם והילה שמשנים כאן נשלחים לטלפון.</p></div>`}
    <div class="card"><h3>צבע הילה</h3><p class="muted small">כל תג שנפתח באוסף פותח צבע חדש</p>
      <div class="auras">${auras.map((a) => `<button class="aura ${a.on ? '' : 'lock'} ${v.aura === a.id || (!auras.some((x) => x.id === v.aura) && a.id === 'teal') ? 'on' : ''}" data-aura="${a.id}" ${a.on ? '' : 'disabled'} title="${esc(a.name)}" aria-label="${esc(a.name)}"><i style="background:${a.color};box-shadow:0 0 12px ${a.color}"></i>${a.on ? '' : I.lock}</button>`).join('')}</div></div>
    <div class="card"><h3>שם היצור</h3>
      <div class="row" style="margin-top:10px"><input class="field grow" id="name" maxlength="24" value="${esc(v.name)}" aria-label="שם היצור"><button class="btn" id="rename">${I.pencil} שמור</button></div></div>
    <div class="card"><h3>גיבוי</h3><p class="muted small">${phone ? 'קובץ JSON עם כל ההתקדמות. ייבוא רק מוסיף, אף פעם לא מוחק.' : 'שמירת העותק האחרון שהתקבל מהטלפון.'}</p>
      <div class="btns"><button class="btn small" id="export">${I.download} ייצוא גיבוי</button>
      ${phone ? `<label class="btn small">${I.upload} ייבוא גיבוי<input type="file" id="import" accept="application/json,.json" hidden></label>` : ''}</div></div>
    <div class="card set-row"><div class="grow"><h3>גרסה <span class="en">${VERSION}</span></h3><p>${platform() === 'web' ? 'האתר מתעדכן לבד' : 'עדכונים מגיעים מ-GitHub'}</p></div>
      <button class="btn small" id="upd">${I.refresh} בדוק עדכונים</button></div>
    ${phone ? '' : `<div class="card set-row"><div class="grow"><h3>הורדת האפליקציה</h3><p>Android, Windows, Linux</p></div><a class="btn small" href="${SITE}download/" target="_blank" rel="noopener">${I.download} להורדה</a></div>`}
    <div class="foot">71 · יצור שגדל מהכושר שלך · ללא חשבונות וללא שרתים</div>
  </div>`);

  if (phone) {
    QRCode.toString(sync.code, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#0a1228', light: '#ffffff' } })
      .then((svg) => { el.querySelector('.qr')!.innerHTML = svg; }).catch(() => undefined);
    const hc = el.querySelector('#hc')!;
    const paint = async () => {
      try {
        const s = await health().status();
        const ok = s.available === 'available' && s.granted.length > 0;
        hc.querySelector('.ok')!.classList.toggle('off', !ok);
        hc.querySelector('.ok')!.innerHTML = ok ? I.check : I.heart;
        hc.querySelector('p')!.textContent = s.available !== 'available' ? 'Health Connect לא זמין במכשיר' : ok ? (s.all ? 'מחובר וסונכרן' : 'מחובר חלקית') + (s.background ? ' · ברקע כל 4 שעות' : '') : 'לא מחובר';
        hc.querySelector('.btn')?.remove();
        const b = h(`<button class="btn small">${ok && s.all ? 'הרשאות' : 'התחבר'}</button>`);
        b.addEventListener('click', async () => {
          if (ok && s.all) await health().openSettings().catch(() => undefined);
          else { await health().request().catch(() => undefined); await phone.refresh(); }
          void paint();
        });
        hc.append(b);
      } catch { hc.querySelector('p')!.textContent = 'לא זמין'; }
    };
    void paint();
  } else {
    el.querySelector('#unpair')!.addEventListener('click', () => {
      if (!confirm('לנתק את המחשב מהטלפון? אפשר להתחבר שוב עם אותו קוד.')) return;
      (ctx.game as ClientGame).stopLive();
      forgetPairing();
      location.reload();
    });
  }

  el.querySelectorAll<HTMLButtonElement>('[data-aura]').forEach((b) => b.addEventListener('click', async () => {
    try { await ctx.game.setAura(b.dataset.aura!); ctx.rerender(); } catch { toast('אין חיבור כרגע'); }
  }));
  el.querySelector('#rename')!.addEventListener('click', async () => {
    const n = (el.querySelector('#name') as HTMLInputElement).value.trim();
    if (!n) return;
    try { await ctx.game.rename(n); toast('השם נשמר'); } catch { toast('אין חיבור כרגע'); }
  });
  el.querySelector('#export')!.addEventListener('click', () => {
    const data = phone ? phone.s : v;
    void exportBackup(`71-backup-${dateKey()}.json`, JSON.stringify(data, null, 1));
  });
  el.querySelector<HTMLInputElement>('#import')?.addEventListener('change', async (e) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f || !phone) return;
    try {
      const x = JSON.parse(await f.text());
      if (!isGameState(x)) throw new Error('bad');
      await phone.importBackup(x);
      toast('הגיבוי מוזג. שום דבר לא נמחק.');
      await ctx.moments();
      ctx.rerender();
    } catch { toast('הקובץ אינו גיבוי של 71'); }
  });
  el.querySelector('#upd')!.addEventListener('click', () => void checkNow());
  return el;
}
