// Full-screen moments: auto-claim, evolution, hatching, new badge. Each resolves when it is closed.
import { BADGES, STAGES } from '../game/logic';
import { stageArt } from './art';
import { medal } from './badge';
import { esc, fmt, h, sleep } from './dom';

function overlay(inner: string): HTMLElement {
  const el = h(`<div class="overlay" role="dialog" aria-modal="true">${inner}</div>`);
  document.body.append(el);
  return el;
}
async function close(el: HTMLElement) {
  el.classList.add('out');
  await sleep(380);
  el.remove();
}
function waitTap(el: HTMLElement, ms: number): Promise<void> {
  return new Promise((res) => {
    const t = setTimeout(res, ms);
    el.addEventListener('click', () => { clearTimeout(t); res(); }, { once: true });
  });
}
function countUp(el: HTMLElement, to: number, ms = 1200, prefix = '+') {
  const t0 = performance.now();
  const step = (t: number) => {
    const f = Math.min(1, (t - t0) / ms);
    el.textContent = prefix + fmt(to * (1 - Math.pow(1 - f, 3)));
    if (f < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

export async function autoClaimFx(gained: number): Promise<void> {
  const el = overlay(`<div class="ov-box">
    <h2>אספנו בשבילך</h2>
    <div class="big en">+0</div>
    <p>נקודות מהימים שלא האכלת. שום דבר לא הולך לאיבוד.</p></div>`);
  countUp(el.querySelector('.big')!, gained);
  await waitTap(el, 2800);
  await close(el);
}

export async function evolveFx(from: number, to: number, name: string): Promise<void> {
  const hatch = from === 0;
  const el = overlay(`<div class="ov-box">
    <div class="art"><div class="rays" hidden></div><img class="old ${hatch ? 'shake' : ''}" src="${stageArt(from)}" alt=""></div>
    <h2 class="msg" style="opacity:0">${hatch ? `${esc(name)} בקע!` : `${esc(name)} התפתח!`}</h2>
    <p class="msg2" style="opacity:0">${hatch ? 'ברוך הבא לעולם, תינוק קטן וזוהר.' : `שלב חדש: ${STAGES[to].name}`}</p>
    <button class="btn teal" style="opacity:0">איזה יופי</button></div>`);
  const img = el.querySelector<HTMLImageElement>('img')!;
  const flash = h('<div class="flash"></div>');
  document.body.append(flash);
  if (hatch) await sleep(1500);
  img.classList.remove('shake');
  img.classList.add(hatch ? 'crack' : 'evo-old');
  await sleep(hatch ? 700 : 1100);
  flash.classList.add('go');
  await sleep(450);
  img.src = stageArt(to);
  img.className = 'evo-new';
  (el.querySelector('.rays') as HTMLElement).hidden = false;
  await sleep(900);
  for (const s of ['.msg', '.msg2', '.btn']) (el.querySelector(s) as HTMLElement).style.cssText = 'opacity:1;transition:opacity .5s';
  await new Promise<void>((res) => el.querySelector('.btn')!.addEventListener('click', () => res(), { once: true }));
  flash.remove();
  await close(el);
}

export async function badgeFx(ids: string[]): Promise<void> {
  for (const id of ids) {
    const b = BADGES.find((x) => x.id === id);
    if (!b) continue;
    const el = overlay(`<div class="ov-box"><div style="width:150px;position:relative"><div class="rays"></div>${medal(b, true).replace('class="med"', 'class="med" style="width:150px;height:150px"')}</div>
      <h2>תג חדש: ${esc(b.name)}</h2><p>${esc(b.desc)}</p>
      <p>נפתחה הילה חדשה: <b style="color:${b.color}">${esc(b.aura)}</b></p></div>`);
    await waitTap(el, 3200);
    await close(el);
  }
}

/** Sparks flying from elements to a target, then a floating "+N". */
export async function sparks(from: Element[], to: Element, label: string): Promise<void> {
  const tr = to.getBoundingClientRect();
  const tx = tr.left + tr.width / 2, ty = tr.top + tr.height / 2;
  const all: Promise<void>[] = [];
  from.forEach((f, i) => {
    const r = f.getBoundingClientRect();
    for (let k = 0; k < 5; k++) {
      const s = h('<div class="spark"></div>');
      const x = r.left + r.width * (0.2 + Math.random() * 0.6), y = r.top + r.height / 2;
      s.style.left = `${x}px`; s.style.top = `${y}px`;
      document.body.append(s);
      const a = s.animate([
        { transform: 'translate(0,0) scale(1)', opacity: 1 },
        { transform: `translate(${(tx - x) * 0.5 + (Math.random() - 0.5) * 80}px, ${(ty - y) * 0.5 - 40}px) scale(1.3)`, opacity: 1 },
        { transform: `translate(${tx - x}px, ${ty - y}px) scale(.4)`, opacity: 0.2 },
      ], { duration: 900 + Math.random() * 300, delay: i * 140 + k * 60, easing: 'ease-in-out', fill: 'forwards' });
      all.push(a.finished.then(() => s.remove()));
    }
  });
  await Promise.all(all);
  const p = h(`<div class="plus en">${esc(label)}</div>`);
  p.style.left = `${tx}px`; p.style.top = `${tr.top}px`;
  document.body.append(p);
  setTimeout(() => p.remove(), 1500);
}
