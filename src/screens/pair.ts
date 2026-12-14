// PC / web first screen: enter (or scan) the phone's pairing code.
import { normalizeCode } from '../sync/crypto';
import { SITE } from '../platform/env';
import { stageArt } from '../ui/art';
import { h } from '../ui/dom';
import { I } from '../ui/icons';

export function pairScreen(root: HTMLElement, error = ''): Promise<string> {
  return new Promise((done) => {
    const el = h(`<div class="onb screen no-nav">
      <div class="stage" style="aspect-ratio:auto;height:200px"><div class="glow"></div><div class="creature small" style="width:42%"><img src="${stageArt(1)}" alt=""></div></div>
      <h1>חיבור לטלפון</h1>
      <p>היצור חי בטלפון. בטלפון: הגדרות ← סנכרון למחשב, ושם מופיע קוד בן 12 תווים.</p>
      <input class="field en" id="code" placeholder="XXXX-XXXX-XXXX" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="קוד זיווג">
      <button class="btn teal wide" id="go">${I.link} התחבר</button>
      <button class="btn wide" id="scan" hidden>${I.camera} סרוק QR במצלמה</button>
      <div class="scan" hidden><video playsinline muted></video></div>
      <div class="err">${error}</div>
      <p class="small">אין לך עדיין את האפליקציה? <a href="${SITE}download/" style="color:var(--teal)">להורדה</a></p>
    </div>`);
    root.replaceChildren(el);
    const input = el.querySelector<HTMLInputElement>('#code')!;
    const err = el.querySelector('.err')!;
    let stream: MediaStream | null = null;
    const finish = (code: string) => { stream?.getTracks().forEach((t) => t.stop()); done(code); };
    const tryCode = () => {
      const c = normalizeCode(input.value);
      if (!c) { err.textContent = 'הקוד צריך להיות 12 תווים, כמו בטלפון'; return; }
      finish(c);
    };
    el.querySelector('#go')!.addEventListener('click', tryCode);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') tryCode(); });
    input.addEventListener('input', () => { err.textContent = ''; });

    const scanBtn = el.querySelector<HTMLButtonElement>('#scan')!;
    navigator.mediaDevices?.enumerateDevices?.().then((d) => { if (d.some((x) => x.kind === 'videoinput')) scanBtn.hidden = false; }).catch(() => undefined);
    scanBtn.addEventListener('click', async () => {
      try {
        const { default: jsQR } = await import('jsqr');
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        const box = el.querySelector<HTMLElement>('.scan')!;
        box.hidden = false;
        scanBtn.hidden = true;
        const video = box.querySelector('video')!;
        video.srcObject = stream;
        await video.play();
        const cv = document.createElement('canvas');
        const g = cv.getContext('2d', { willReadFrequently: true })!;
        const tick = () => {
          if (!stream) return;
          if (video.videoWidth) {
            cv.width = video.videoWidth; cv.height = video.videoHeight;
            g.drawImage(video, 0, 0);
            const r = jsQR(g.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height);
            const c = r && normalizeCode(r.data);
            if (c) { finish(c); return; }
          }
          requestAnimationFrame(tick);
        };
        tick();
      } catch { err.textContent = 'אין גישה למצלמה. אפשר להקליד את הקוד.'; }
    });
  });
}

export function waitingScreen(root: HTMLElement, code: string, onCancel: () => void): void {
  const el = h(`<div class="onb screen no-nav">
    <div class="stage" style="aspect-ratio:auto;height:200px"><div class="glow"></div><div class="creature small" style="width:40%"><img src="${stageArt(0)}" alt=""></div></div>
    <h1>מחכה לטלפון...</h1>
    <p>הקוד <b class="en">${code}</b> נשמר. פתח את 71 בטלפון והיצור יופיע כאן תוך שניות.</p>
    <button class="btn wide" id="cancel">קוד אחר</button></div>`);
  el.querySelector('#cancel')!.addEventListener('click', onCancel);
  root.replaceChildren(el);
}
