// Screenshot tour of every screen (web build, mock phone data). Usage: node scripts/shots.mjs [outDir] [scale]
// Needs `npx vite preview` running on 4371 (or BASE=...).
import { mkdirSync } from 'node:fs';
import { launch } from './browser.mjs';

const BASE = process.env.BASE || 'http://localhost:4371/71/';
const out = process.argv[2] || 'shots/tour';
const scale = Number(process.argv[3] || 1);
mkdirSync(out, { recursive: true });
const browser = await launch();
const errors = [];

async function page(w = 390, h = 844) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale, locale: 'he-IL', serviceWorkers: 'block' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error' && !/ntfy|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  return p;
}
const shot = (p, name, full = false) => p.screenshot({ path: `${out}/${name}.png`, fullPage: full });
const nav = async (p, label) => { await p.click(`.nav button[aria-label="${label}"]`); await p.waitForTimeout(500); };

// 1. onboarding (fresh phone)
{
  const p = await page();
  await p.goto(BASE + '?mock=new');
  await p.waitForSelector('#nm');
  await p.waitForTimeout(600);
  await shot(p, '01-onboarding-name');
  await p.click('#next');
  await p.waitForTimeout(500);
  await shot(p, '02-onboarding-health');
  await p.click('#connect');
  await p.waitForSelector('.nav');
  await p.waitForTimeout(1200);
  await shot(p, '03-home-egg');
  await nav(p, 'האכלה');
  await shot(p, '04-feed-egg');
  await p.click('.btn.gold');
  await p.waitForTimeout(700);
  await shot(p, '05-feeding-anim');
  await p.waitForTimeout(3500);
  await shot(p, '06-after-feed');
  await p.close();
}
// 2. each stage
for (const v of ['adult', 'young', 'baby', 'legendary']) {
  const p = await page();
  await p.goto(BASE + `?mock=${v}`);
  await p.waitForSelector('.nav');
  await p.waitForTimeout(1500);
  await shot(p, `10-home-${v}`);
  if (v === 'adult') {
    await nav(p, 'האכלה'); await shot(p, '11-feed');
    await nav(p, 'התפתחות'); await shot(p, '12-evolution');
    await nav(p, 'אוסף'); await shot(p, '13-collection'); await shot(p, '13b-collection-full', true);
    await nav(p, 'בית'); await p.click('[data-go="settings"]'); await p.waitForTimeout(800);
    await shot(p, '14-settings'); await shot(p, '14b-settings-full', true);
  }
  await p.close();
}
// 3. rest day
{
  const p = await page();
  await p.goto(BASE + '?mock=rest');
  await p.waitForSelector('.nav');
  await p.waitForTimeout(1500);
  await shot(p, '20-rest-day');
  await p.close();
}
// 4. evolution + badges moments (history claimed with fx)
{
  const p = await page();
  await p.goto(BASE + '?mock=baby&fx=1');
  await p.waitForSelector('.overlay');
  await p.waitForTimeout(1200);
  await shot(p, '30-autoclaim');
  await p.click('.overlay');
  await p.waitForTimeout(2600);
  await shot(p, '31-hatch-crack');
  await p.waitForTimeout(2400);
  await shot(p, '32-hatched');
  await p.click('.overlay .btn');
  await p.waitForTimeout(900);
  await shot(p, '33-badge');
  await p.close();
}
// 5. PC pairing screen + desktop layout
{
  const p = await page(1440, 900);
  await p.goto(BASE);
  await p.waitForSelector('#code');
  await p.waitForTimeout(600);
  await shot(p, '40-pc-pair');
  await p.goto(BASE + '?mock=adult');
  await p.waitForSelector('.nav');
  await p.waitForTimeout(1500);
  await shot(p, '41-desktop-home');
  await p.goto(BASE + 'download/');
  await p.waitForTimeout(1200);
  await shot(p, '42-download-desktop');
  await p.close();
  const q = await page();
  await q.goto(BASE + 'download/');
  await q.waitForTimeout(1200);
  await shot(q, '43-download-phone', true);
  await q.close();
}
await browser.close();
if (errors.length) { console.error('PAGE ERRORS:\n' + errors.join('\n')); process.exit(1); }
console.log('shots in', out);
