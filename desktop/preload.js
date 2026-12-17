const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  isDesktop: true,
  captureScreen: () => ipcRenderer.invoke('capture-screen'),
});
