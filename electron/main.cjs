// Desktop shell for 71 (Windows / Linux). Shows the paired phone's creature; updates through GitHub Releases.
const { app, BrowserWindow, ipcMain, shell, Menu, session } = require('electron');
const path = require('path');

let win = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1100, height: 860, minWidth: 380, minHeight: 600,
    title: '71', backgroundColor: '#070d1f', autoHideMenuBar: true,
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false },
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, '..', 'dist-app', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file://')) { e.preventDefault(); if (url.startsWith('https://')) shell.openExternal(url); }
  });
  win.on('closed', () => { win = null; });
}

// ---- auto update: electron-updater, GitHub provider (public repo, no token) ----
let updater = null;
function setupUpdates() {
  if (!app.isPackaged) return;
  try {
    updater = require('electron-updater').autoUpdater;
    updater.autoDownload = true;
    updater.autoInstallOnAppQuit = true;
    updater.on('update-downloaded', (info) => win && win.webContents.send('update', 'downloaded', info.version));
    updater.on('error', (err) => console.warn('update error', err && err.message));
    setTimeout(() => updater.checkForUpdates().catch(() => undefined), 5000);
    setInterval(() => updater.checkForUpdates().catch(() => undefined), 6 * 3600 * 1000);
  } catch (e) { console.warn('no updater', e); }
}
ipcMain.handle('check-update', async () => {
  if (!updater) return 'none';
  try {
    const r = await updater.checkForUpdates();
    const v = r && r.updateInfo && r.updateInfo.version;
    return v && v !== app.getVersion() ? v : 'none';
  } catch { return 'error'; }
});
ipcMain.on('install-update', () => { if (updater) updater.quitAndInstall(false, true); });
ipcMain.on('open-external', (_e, url) => { if (typeof url === 'string' && /^https:\/\//.test(url)) shell.openExternal(url); });

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    // webcam only, for scanning the pairing QR code
    session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(perm === 'media'));
    session.defaultSession.setPermissionCheckHandler((_wc, perm) => perm === 'media');
    createWindow();
    setupUpdates();
  });
  app.on('window-all-closed', () => app.quit());
}
