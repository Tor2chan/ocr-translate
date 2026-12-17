const { app, BrowserWindow, Menu, desktopCapturer, session, ipcMain, screen } = require('electron');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { startServer } = require('./server');

const distDir = app.isPackaged
  ? path.join(process.resourcesPath, 'webapp')
  : path.join(__dirname, '..', 'dist', 'manga-reader', 'browser');

let mainWindow = null;
let server = null;
let ocrSidecar = null;

const OCR_PORT = 8000;

function sidecarExecutable() {
  if (!app.isPackaged) return null;
  const base = path.join(process.resourcesPath, 'manga-ocr-service');
  const exe = process.platform === 'win32'
    ? path.join(base, 'manga-ocr-service.exe')
    : path.join(base, 'manga-ocr-service');
  return fs.existsSync(exe) ? exe : null;
}

function isOcrServiceUp() {
  return new Promise((resolve) => {
    const request = http.get(
      { host: '127.0.0.1', port: OCR_PORT, path: '/health', timeout: 1000 },
      (response) => {
        response.resume();
        resolve(response.statusCode === 200);
      }
    );
    request.on('error', () => resolve(false));
    request.on('timeout', () => {
      request.destroy();
      resolve(false);
    });
  });
}

// Start the bundled MangaOCR service (if it is packaged and not already running).
async function ensureOcrSidecar() {
  const executable = sidecarExecutable();
  if (!executable || ocrSidecar) return;
  if (await isOcrServiceUp()) return;

  ocrSidecar = spawn(executable, [], {
    windowsHide: true,
    stdio: 'ignore',
    env: {
      ...process.env,
      MANGA_OCR_HOST: '127.0.0.1',
      MANGA_OCR_PORT: String(OCR_PORT),
      HF_HUB_OFFLINE: '1',
      TRANSFORMERS_OFFLINE: '1',
    },
  });
  ocrSidecar.on('exit', () => {
    ocrSidecar = null;
  });
  ocrSidecar.on('error', () => {
    ocrSidecar = null;
  });
}

function stopOcrSidecar() {
  if (!ocrSidecar) return;
  ocrSidecar.kill();
  ocrSidecar = null;
}

// Full-screen snip overlay: the user drags a region directly on the screen,
// similar to the Windows Snipping Tool.
async function snipScreen() {
  const cursor = screen.getCursorScreenPoint();
  const display = screen.getDisplayNearestPoint(cursor);

  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: {
      width: Math.round(display.size.width * display.scaleFactor),
      height: Math.round(display.size.height * display.scaleFactor),
    },
  });

  const source =
    sources.find((item) => String(item.display_id) === String(display.id)) ?? sources[0];
  if (!source) return null;

  const image = source.thumbnail;

  return new Promise((resolve) => {
    const overlay = new BrowserWindow({
      x: display.bounds.x,
      y: display.bounds.y,
      width: display.bounds.width,
      height: display.bounds.height,
      frame: false,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      backgroundColor: '#020617',
      show: false,
      webPreferences: {
        preload: path.join(__dirname, 'overlay-preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    overlay.setAlwaysOnTop(true, 'screen-saver');
    overlay.loadFile(path.join(__dirname, 'overlay.html'));

    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      ipcMain.removeListener('overlay:selected', onSelected);
      ipcMain.removeListener('overlay:cancelled', onCancel);
      if (!overlay.isDestroyed()) overlay.close();
      resolve(result);
    };

    const onSelected = (_event, rect) => {
      const size = image.getSize();
      const scaleX = size.width / display.bounds.width;
      const scaleY = size.height / display.bounds.height;

      const x = Math.max(0, Math.round(rect.x * scaleX));
      const y = Math.max(0, Math.round(rect.y * scaleY));
      const width = Math.max(1, Math.min(size.width - x, Math.round(rect.width * scaleX)));
      const height = Math.max(1, Math.min(size.height - y, Math.round(rect.height * scaleY)));

      const cropped = image.crop({ x, y, width, height });
      finish({
        dataUrl: cropped.toDataURL(),
        rect: {
          x: rect.x + display.bounds.x,
          y: rect.y + display.bounds.y,
          width: rect.width,
          height: rect.height,
        },
      });
    };

    const onCancel = () => finish(null);

    ipcMain.on('overlay:selected', onSelected);
    ipcMain.on('overlay:cancelled', onCancel);
    overlay.on('closed', () => finish(null));

    overlay.webContents.once('did-finish-load', () => {
      overlay.webContents.send('overlay:image', image.toDataURL());
      setTimeout(() => {
        if (!overlay.isDestroyed()) overlay.show();
      }, 150);
    });
  });
}

ipcMain.handle('capture-screen', async () => {
  const window = BrowserWindow.getFocusedWindow() ?? mainWindow;
  const wasVisible = window?.isVisible() ?? false;

  if (wasVisible) {
    window.hide();
    await new Promise((resolve) => setTimeout(resolve, 300));
  }

  try {
    return await snipScreen();
  } finally {
    if (wasVisible && window && !window.isDestroyed()) {
      window.show();
      window.focus();
    }
  }
});

async function createWindow() {
  server = await startServer(distDir);
  const { port } = server.address();

  session.defaultSession.setDisplayMediaRequestHandler(
    (_request, callback) => {
      desktopCapturer.getSources({ types: ['screen', 'window'] }).then((sources) => {
        callback({ video: sources[0] });
      });
    },
    { useSystemPicker: false }
  );

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 900,
    minWidth: 900,
    minHeight: 640,
    backgroundColor: '#020617',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  Menu.setApplicationMenu(null);
  await mainWindow.loadURL(`http://127.0.0.1:${port}/`);
  void ensureOcrSidecar();
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(createWindow);

app.on('before-quit', () => {
  stopOcrSidecar();
});

app.on('window-all-closed', () => {
  stopOcrSidecar();
  if (server) {
    server.close();
    server = null;
  }
  app.quit();
});
