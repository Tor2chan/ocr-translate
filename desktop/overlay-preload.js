const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('overlay', {
  onImage: (callback) =>
    ipcRenderer.on('overlay:image', (_event, dataUrl) => callback(dataUrl)),
  select: (rect) => ipcRenderer.send('overlay:selected', rect),
  cancel: () => ipcRenderer.send('overlay:cancelled'),
});
