import { defineConfig, type Plugin } from 'vite';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const pkg = JSON.parse(readFileSync(resolve(__dirname, 'package.json'), 'utf8'));

/** Self-updating service worker for the web build: network-first HTML, cache-first hashed assets. */
function serviceWorker(): Plugin {
  return {
    name: 'sw-71',
    apply: 'build',
    writeBundle(opts, bundle) {
      const files = Object.keys(bundle).filter((f) => /\.(js|css|woff2|webp|png)$/.test(f) && !f.includes('download'));
      const pre = ['./', 'manifest.webmanifest', ...files, ...['egg', 'baby', 'young', 'adult', 'legendary', 'face-happy', 'face-excited', 'face-sleeping', 'face-eating'].map((n) => `creature/${n}.webp`)];
      const sw = `// 71 service worker v${pkg.version}
const V = '71-${pkg.version}';
const PRE = ${JSON.stringify(pre)};
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(V).then((c) => c.addAll(PRE)).catch(() => undefined)); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V && k.startsWith('71-')).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (e.request.mode === 'navigate' || u.pathname.endsWith('/') || u.pathname.endsWith('.html') || u.pathname.endsWith('version.json') || u.pathname.endsWith('.webmanifest')) {
    e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); caches.open(V).then((ca) => ca.put(e.request, c)); } return r; })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('./'))));
    return;
  }
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => { if (r.ok && r.status === 200) { const c = r.clone(); caches.open(V).then((ca) => ca.put(e.request, c)); } return r; })));
});
`;
      writeFileSync(resolve(opts.dir!, 'sw.js'), sw);
      writeFileSync(resolve(opts.dir!, 'version.json'), JSON.stringify({ version: pkg.version }));
    },
  };
}

export default defineConfig(({ mode }) => {
  const define = { __APP_VERSION__: JSON.stringify(pkg.version) };
  if (mode === 'app') {
    // Electron + Capacitor: the game only, relative paths
    return {
      base: './',
      define,
      build: { outDir: 'dist-app', emptyOutDir: true, target: 'es2020' },
    };
  }
  return {
    base: '/71/',
    define,
    plugins: [serviceWorker()],
    server: { port: 4371 },
    preview: { port: 4371 },
    build: {
      outDir: 'dist', target: 'es2020',
      rollupOptions: { input: { index: resolve(__dirname, 'index.html'), download: resolve(__dirname, 'download/index.html') } },
    },
  };
});
