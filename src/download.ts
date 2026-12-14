import '@fontsource/heebo/400.css';
import '@fontsource/heebo/700.css';
import '@fontsource/heebo/900.css';
import './ui/style.css';
import './download.css';
import { REPO } from './platform/env';
import { stageArt } from './ui/art';
import { $, h } from './ui/dom';
import { I } from './ui/icons';

declare const __APP_VERSION__: string;
const DL = `https://github.com/${REPO}/releases/latest/download/`;
const base = import.meta.env.BASE_URL;
const ua = navigator.userAgent;
const guess = /Android/i.test(ua) ? 'android' : /Windows/i.test(ua) ? 'windows' : /Linux|X11/i.test(ua) ? 'linux' : '';

const items = [
  { id: 'android', icon: I.android, title: 'Android', sub: 'הבית של היצור: קורא את Health Connect', href: DL + '71.apk', label: 'הורד APK' },
  { id: 'windows', icon: I.windows, title: 'Windows', sub: 'מתקין, מתעדכן לבד', href: DL + '71-Setup.exe', label: 'הורד למחשב' },
  { id: 'linux', icon: I.linux, title: 'Linux', sub: 'AppImage, מתעדכן לבד', href: DL + '71.AppImage', label: 'הורד AppImage' },
  { id: 'web', icon: I.globe, title: 'דפדפן', sub: 'בלי התקנה, אפשר גם להתקין כאפליקציה', href: base, label: 'פתח בדפדפן' },
];

$('#app').replaceChildren(h(`<div class="screen no-nav dl">
  <div class="dl-hero">
    <img class="dl-icon" src="${base}icons/icon-512.png" alt="">
    <h1>71</h1>
    <p>יצור זוהר שגדל מהצעדים, השינה, החלבון והרכיבות שלך.<br>בלי עונשים, בלי חשבונות, שום דבר לא הולך לאיבוד.</p>
  </div>
  <div class="dl-strip">${[0, 1, 2, 3, 4].map((i) => `<img src="${stageArt(i)}" alt="">`).join('')}</div>
  <div class="stack">${items.map((it) => `
    <a class="card dl-item ${guess === it.id ? 'rec' : ''}" href="${it.href}" ${it.id === 'web' ? '' : 'rel="noopener"'}>
      <div class="dl-ic">${it.icon}</div>
      <div class="grow"><b>${it.title}</b><span>${it.sub}</span></div>
      <span class="btn small ${guess === it.id || it.id === 'android' ? 'teal' : ''}">${it.id === 'web' ? I.globe : I.download} ${it.label}</span>
    </a>`).join('')}</div>
  <div class="card dl-how">
    <h3>איך זה עובד</h3>
    <ol>
      <li>מתקינים בטלפון Android ומחברים את Health Connect.</li>
      <li>צעדים, שינה ורכיבות מ-Garmin, חלבון ואימוני כוח מהאפליקציה 70.</li>
      <li>במחשב או בדפדפן מקלידים את קוד הזיווג מההגדרות בטלפון.</li>
    </ol>
  </div>
  <div class="foot">גרסה <span class="en" id="ver">${__APP_VERSION__}</span> · <a href="https://github.com/${REPO}/releases/latest" style="color:var(--muted)">כל הגרסאות</a></div>
</div>`));

fetch(`https://api.github.com/repos/${REPO}/releases/latest`).then((r) => r.ok ? r.json() : null).then((j) => {
  if (j?.tag_name) $('#ver').textContent = String(j.tag_name).replace(/^v/, '');
}).catch(() => undefined);
