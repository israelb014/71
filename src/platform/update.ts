// Updates: web = service worker (self-updating) + version.json check; Android = latest GitHub Release APK; desktop = electron-updater.
import { esc, h, toast } from '../ui/dom';
import { I } from '../ui/icons';
import { ApkUpdater } from './native';
import { platform, REPO, VERSION } from './env';

export const cmpVersion = (a: string, b: string) => {
  const p = (v: string) => String(v).replace(/^v/, '').split('.').map((x) => parseInt(x, 10) || 0);
  const x = p(a), y = p(b);
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
};

function banner(text: string, btn: string, act: () => void): void {
  document.querySelector('.update-bar')?.remove();
  const el = h(`<div class="card update-bar">${I.download}<b class="grow">${esc(text)}</b><button class="btn small teal">${esc(btn)}</button><button class="iconbtn" aria-label="סגור">${I.close}</button></div>`);
  el.querySelector('.btn')!.addEventListener('click', () => act());
  el.querySelector('.iconbtn')!.addEventListener('click', () => el.remove());
  document.body.append(el);
}

let swReg: ServiceWorkerRegistration | null = null;
export function startUpdates(): void {
  const p = platform();
  if (p === 'android') setTimeout(() => void androidCheck(false), 3000);
  else if (p === 'desktop') {
    window.desktop!.onUpdate((state, version) => {
      if (state === 'downloaded') banner(`גרסה ${version} מוכנה`, 'הפעל מחדש ועדכן', () => window.desktop!.installUpdate());
    });
  } else webUpdates();
}

function webUpdates(): void {
  const last = localStorage.getItem('71-version');
  if (last && cmpVersion(VERSION, last) > 0) setTimeout(() => toast(`עודכן לגרסה ${VERSION}`, 4000), 900);
  localStorage.setItem('71-version', VERSION);
  if (!('serviceWorker' in navigator) || import.meta.env.DEV || import.meta.env.MODE === 'app') return;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloading && last) { reloading = true; location.reload(); } });
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL }).then((reg) => {
    swReg = reg;
    reg.update().catch(() => undefined);
    setInterval(() => reg.update().catch(() => undefined), 30 * 60 * 1000);
  }).catch(() => undefined);
}

async function latest(): Promise<{ v: string; apk?: string } | null> {
  const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
  if (!r.ok) return null;
  const j = await r.json();
  const apk = (j.assets ?? []).find((a: { name: string }) => a.name === '71.apk');
  return { v: String(j.tag_name || '').replace(/^v/, ''), apk: apk?.browser_download_url };
}

async function androidCheck(manual: boolean): Promise<void> {
  try {
    const l = await latest();
    if (!l || !l.apk || cmpVersion(l.v, VERSION) <= 0) { if (manual) toast('יש לך את הגרסה האחרונה'); return; }
    banner(`יש גרסה חדשה (${l.v})`, 'עדכן', async () => {
      toast('מוריד את העדכון...', 8000);
      try { await ApkUpdater.downloadAndInstall({ url: l.apk! }); } catch { toast('ההורדה נכשלה. נסה שוב.'); }
    });
  } catch { if (manual) toast('אין חיבור לאינטרנט'); }
}

/** Settings → "בדוק עדכונים" */
export async function checkNow(): Promise<void> {
  const p = platform();
  if (p === 'android') return androidCheck(true);
  if (p === 'desktop') {
    const r = await window.desktop!.checkUpdate().catch(() => 'error');
    toast(r === 'none' ? 'יש לך את הגרסה האחרונה' : r === 'error' ? 'לא הצלחתי לבדוק עכשיו' : `מוריד גרסה ${r}...`);
    return;
  }
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}version.json?t=${Date.now()}`, { cache: 'no-store' });
    const j = await r.json();
    if (cmpVersion(j.version, VERSION) > 0) {
      await swReg?.update().catch(() => undefined);
      banner(`גרסה ${j.version} זמינה`, 'רענן', () => location.reload());
    } else toast('יש לך את הגרסה האחרונה');
  } catch { toast('יש לך את הגרסה האחרונה'); }
}
