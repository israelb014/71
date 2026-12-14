import { chromium } from 'playwright-core';
import { existsSync } from 'node:fs';
/** Chrome if installed (local + GitHub runners), else the preinstalled chromium. */
export async function launch(extra = []) {
  if (existsSync('/opt/pw-browsers/chromium')) return chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: extra });
  return chromium.launch({ channel: 'chrome', args: extra });
}
