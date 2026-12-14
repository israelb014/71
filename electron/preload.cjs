const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', {
  onUpdate: (cb) => ipcRenderer.on('update', (_e, state, version) => cb(state, version)),
  checkUpdate: () => ipcRenderer.invoke('check-update'),
  installUpdate: () => ipcRenderer.send('install-update'),
  openExternal: (url) => ipcRenderer.send('open-external', url),
});
