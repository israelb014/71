// PC side test: pair with a code, wait for the phone's creature, optionally feed / rename. node scripts/pc-client.mjs CODE [feed|rename:NAME]
import { launch } from './browser.mjs';
const [code, action] = process.argv.slice(2);
const BASE = process.env.BASE || 'http://localhost:4371/71/';
const b = await launch();
const p = await (await b.newContext({ viewport: { width: 1280, height: 860 }, serviceWorkers: 'block' })).newPage();
p.on('pageerror', (e) => console.log('pageerror', e));
await p.goto(BASE);
await p.fill('#code', code.toLowerCase().replace(/-/g, ' '));
await p.click('#go');
await p.waitForSelector('.nav', { timeout: 30000 });
await p.waitForTimeout(1500);
const title = await p.textContent('.home-head h1');
console.log('PC shows:', title);
await p.screenshot({ path: 'shots/emu/pc-home.png' });
if (action === 'feed') {
  await p.click('.nav button[aria-label="האכלה"]');
  await p.waitForTimeout(500);
  console.log('pending:', await p.textContent('.feed-total'));
  await p.click('.btn.gold');
  await p.waitForTimeout(4000);
  await p.screenshot({ path: 'shots/emu/pc-fed.png' });
}
if (action?.startsWith('rename:')) {
  await p.click('[data-go="settings"]');
  await p.fill('#name', action.slice(7));
  await p.click('#rename');
  await p.waitForTimeout(1500);
}
await b.close();
