// Drives the real Android app on the emulator through the WebView DevTools socket (raw CDP).
// Setup: adb forward tcp:9333 localabstract:webview_devtools_remote_<pid>
// Usage: node scripts/emu-e2e.mjs eval "<js expression, may be async>"   |   node scripts/emu-e2e.mjs shot <name>
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const [cmd, arg] = process.argv.slice(2);
const targets = await (await fetch('http://localhost:9333/json')).json();
const t = targets.find((x) => x.type === 'page') ?? targets[0];
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let id = 0;
const pending = new Map();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
});
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });

if (cmd === 'eval') {
  const r = await send('Runtime.evaluate', { expression: `(async () => { ${arg.includes('return') ? arg : 'return ' + arg} })()`, awaitPromise: true, returnByValue: true });
  const v = r.result?.result?.value;
  console.log(r.result?.exceptionDetails ? 'EXCEPTION ' + JSON.stringify(r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails) : typeof v === 'string' ? v : JSON.stringify(v, null, 1));
}
if (cmd === 'shot') {
  mkdirSync('shots/emu', { recursive: true });
  writeFileSync(`shots/emu/${arg}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 64 << 20 }));
  console.log('shots/emu/' + arg + '.png');
}
ws.close();
