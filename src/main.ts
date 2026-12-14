import '@fontsource/heebo/400.css';
import '@fontsource/heebo/500.css';
import '@fontsource/heebo/700.css';
import '@fontsource/heebo/800.css';
import '@fontsource/heebo/900.css';
import './ui/style.css';
import { App } from '@capacitor/app';
import { ClientGame, forgetPairing, savedCode } from './app/client';
import type { Game } from './app/game';
import { createState, loadStored, PhoneGame } from './app/phone';
import { auraColor, DEFAULT_NAME, levelInfo, stageIndex } from './game/logic';
import { isPhone, mockMode, platform } from './platform/env';
import { Health71 } from './platform/native';
import { startUpdates } from './platform/update';
import { preloadArt } from './ui/art';
import { $, h } from './ui/dom';
import { autoClaimFx, badgeFx, evolveFx } from './ui/fx';
import { I } from './ui/icons';
import { renderCollection } from './screens/collection';
import type { Ctx, Route } from './screens/common';
import { renderEvo } from './screens/evo';
import { renderFeed } from './screens/feed';
import { renderHome } from './screens/home';
import { onboarding } from './screens/onboarding';
import { pairScreen, waitingScreen } from './screens/pair';
import { renderSettings } from './screens/settings';

const root = $('#app');
let game!: Game;
let phone: PhoneGame | null = null;
let route: Route = 'home';
let busy = false;

// ---- "seen" = what the player has already watched (XP + badges), so new things get their moment once ----
interface Seen { xp: number; badges: string[] }
const seenKey = () => `71-seen-${isPhone() ? 'phone' : 'pc'}${mockMode() ? '-' + mockMode() : ''}`;
const getSeen = (): Seen | null => { try { return JSON.parse(localStorage.getItem(seenKey()) || 'null'); } catch { return null; } };
const setSeen = (s: Seen) => localStorage.setItem(seenKey(), JSON.stringify(s));

async function moments(opts: { skipAuto?: boolean } = {}): Promise<void> {
  if (busy) return;
  const v = game.view();
  const seen = getSeen();
  if (!seen) { setSeen({ xp: v.xp, badges: Object.keys(v.badges) }); return; }
  busy = true;
  try {
    if (!opts.skipAuto && v.xp > seen.xp) await autoClaimFx(v.xp - seen.xp);
    const from = stageIndex(levelInfo(seen.xp).level), to = stageIndex(levelInfo(v.xp).level);
    if (to > from) {
      await evolveFx(from, to, v.name);
      if (from === 0 && phone) await phone.hatch();
    }
    const fresh = Object.keys(v.badges).filter((b) => !seen.badges.includes(b));
    if (fresh.length) await badgeFx(fresh);
    setSeen({ xp: Math.max(seen.xp, v.xp), badges: [...new Set([...seen.badges, ...Object.keys(v.badges)])] });
  } finally { busy = false; }
  render();
}

const ctx: Ctx = {
  get game() { return game; },
  get phone() { return phone; },
  go: (r) => { route = r; render(); window.scrollTo(0, 0); },
  rerender: () => render(),
  moments,
};

const NAV: [Route, string, string][] = [['home', 'בית', I.home], ['feed', 'האכלה', I.bowl], ['evo', 'התפתחות', I.dna], ['collection', 'אוסף', I.box]];

function render(): void {
  const v = game.view();
  document.documentElement.style.setProperty('--aura', auraColor(v.aura));
  const screen = route === 'feed' ? renderFeed(ctx) : route === 'evo' ? renderEvo(ctx) : route === 'collection' ? renderCollection(ctx) : route === 'settings' ? renderSettings(ctx) : renderHome(ctx);
  const nav = h(`<nav class="nav">${NAV.map(([r, label, icon]) => `<button data-go="${r}" class="${route === r ? 'on' : ''}" aria-label="${label}">${icon}<span>${label}</span></button>`).join('')}</nav>`);
  root.replaceChildren(screen, nav);
}
root.addEventListener('click', (e) => {
  const t = (e.target as HTMLElement).closest<HTMLElement>('[data-go]');
  if (t) ctx.go(t.dataset.go as Route);
});

async function bootPhone(): Promise<void> {
  let s = await loadStored();
  const m = mockMode();
  if (!s && m && m !== 'new') {
    // browser demo/test: skip onboarding, history already "installed"
    localStorage.setItem(`71-mock-hc-${m}`, '1');
    s = createState(DEFAULT_NAME);
    if (new URLSearchParams(location.search).has('fx')) setSeen({ xp: 0, badges: [] });
  }
  if (!s) {
    const name = await onboarding(root);
    s = createState(name);
    setSeen({ xp: 0, badges: [] });
    phone = new PhoneGame(s);
    await phone.save();
  } else phone = new PhoneGame(s);
  game = phone;
  if (platform() === 'android') Health71.schedule().catch(() => undefined);
  render();
  await phone.refresh().catch((e) => console.warn(e));
  phone.startLive();
  if (platform() === 'android') {
    App.addListener('resume', async () => { await phone!.refresh().catch(() => undefined); phone!.startLive(); await moments(); }).catch(() => undefined);
    App.addListener('pause', () => phone!.stopLive()).catch(() => undefined);
  }
}

async function bootClient(): Promise<void> {
  let code = savedCode() ?? (await pairScreen(root));
  for (;;) {
    const c = new ClientGame(code);
    try { await c.refresh(); } catch { /* offline: keep the stored copy */ }
    c.start();
    if (!c.hasView()) {
      const ok = await new Promise<boolean>((res) => {
        waitingScreen(root, code, () => res(false));
        c.onChange(() => { if (c.hasView()) res(true); });
      });
      if (!ok) { c.stopLive(); forgetPairing(); code = await pairScreen(root); continue; }
    }
    game = c;
    return;
  }
}

async function boot(): Promise<void> {
  preloadArt();
  startUpdates();
  if (isPhone()) await bootPhone(); else await bootClient();
  game.onChange(() => { if (!busy) render(); });
  render();
  await moments();
  App.addListener('backButton', () => { if (route !== 'home') ctx.go('home'); else App.minimizeApp(); }).catch(() => undefined);
}
void boot();
