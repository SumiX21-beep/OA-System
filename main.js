const {
  app,
  BrowserWindow,
  globalShortcut,
  ipcMain,
  desktopCapturer,
  screen,
  shell,
  systemPreferences,
} = require('electron');
const path = require('path');

let mainWindow;
let isVisible = true;

// ─────────────────────────────────────────────
// macOS: request screen-recording permission
// ─────────────────────────────────────────────
async function requestScreenPermission() {
  if (process.platform === 'darwin') {
    const status = systemPreferences.getMediaAccessStatus('screen');
    if (status !== 'granted') {
      // Calling getSources triggers the macOS permission dialog
      await desktopCapturer.getSources({ types: ['screen'] }).catch(() => {});
    }
  }
}

// ─────────────────────────────────────────────
// Create the transparent, always-on-top overlay
// ─────────────────────────────────────────────
function createWindow() {
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width } = primaryDisplay.workAreaSize;

  mainWindow = new BrowserWindow({
    width: 480,
    height: 660,
    x: width - 500,   // right-hand side
    y: 20,
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: true,
    movable: true,
    focusable: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // ╔══════════════════════════════════════════════════╗
  // ║  THE MAGIC LINE — makes the window invisible     ║
  // ║  to ALL screen-sharing / recording software      ║
  // ║  (Zoom, Meet, Teams, OBS, QuickTime, etc.)       ║
  // ║                                                  ║
  // ║  macOS  → sets NSWindowSharingNone               ║
  // ║  Windows→ calls SetWindowDisplayAffinity         ║
  // ║            WDA_EXCLUDEFROMCAPTURE                ║
  // ╚══════════════════════════════════════════════════╝
  mainWindow.setContentProtection(true);

  // Sit above full-screen apps and stay visible on all desktops/spaces
  mainWindow.setAlwaysOnTop(true, 'screen-saver');
  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  // When the window loses focus (you click another app), keep it pinned on top
  // instead of letting it drop behind. Without this, clicking elsewhere can make
  // the overlay vanish behind the focused window.
  mainWindow.on('blur', () => {
    if (isVisible) mainWindow.setAlwaysOnTop(true, 'screen-saver');
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  mainWindow.setMenu(null);
}

// ─────────────────────────────────────────────
// Global keyboard shortcuts
// ─────────────────────────────────────────────
function registerShortcuts() {
  // Cmd/Ctrl + Shift + H  →  Toggle visibility
  const okH = globalShortcut.register('CommandOrControl+Shift+H', () => {
    if (isVisible) {
      mainWindow.hide();
      isVisible = false;
    } else {
      mainWindow.show();
      mainWindow.setAlwaysOnTop(true, 'screen-saver');
      isVisible = true;
    }
  });

  // Cmd/Ctrl + Shift + A  →  Capture screen & analyze
  const okA = globalShortcut.register('CommandOrControl+Shift+A', () => {
    if (!isVisible) { mainWindow.show(); isVisible = true; }
    mainWindow.setAlwaysOnTop(true, 'screen-saver');
    mainWindow.webContents.send('trigger-analyze');
  });

  if (!okH || !okA) {
    console.warn(
      '[AI Overlay] Global shortcuts failed to register. ' +
      'On Linux this means you are on native Wayland — relaunch with ./run-linux.sh ' +
      '(forces X11), or use the on-window buttons instead.'
    );
  } else {
    console.log('[AI Overlay] Global shortcuts registered OK.');
  }

  // Arrow keys to reposition the overlay
  globalShortcut.register('CommandOrControl+Shift+Left', () => {
    const [x, y] = mainWindow.getPosition();
    mainWindow.setPosition(Math.max(0, x - 60), y);
  });
  globalShortcut.register('CommandOrControl+Shift+Right', () => {
    const [x, y] = mainWindow.getPosition();
    const { width } = screen.getPrimaryDisplay().workAreaSize;
    mainWindow.setPosition(Math.min(width - 480, x + 60), y);
  });
  globalShortcut.register('CommandOrControl+Shift+Up', () => {
    const [x, y] = mainWindow.getPosition();
    mainWindow.setPosition(x, Math.max(0, y - 60));
  });
  globalShortcut.register('CommandOrControl+Shift+Down', () => {
    const [x, y] = mainWindow.getPosition();
    const { height } = screen.getPrimaryDisplay().workAreaSize;
    mainWindow.setPosition(x, Math.min(height - 660, y + 60));
  });
}

// ─────────────────────────────────────────────
// IPC: take a screenshot (hide overlay first)
// ─────────────────────────────────────────────
ipcMain.handle('take-screenshot', async () => {
  try {
    // Hide overlay so it doesn't appear in our own capture
    const wasVisible = mainWindow.isVisible();
    if (wasVisible) mainWindow.hide();
    await new Promise(r => setTimeout(r, 300)); // let OS repaint

    const primaryDisplay = screen.getPrimaryDisplay();
    const { width, height } = primaryDisplay.size;
    const sf = primaryDisplay.scaleFactor;

    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: Math.floor(width * sf), height: Math.floor(height * sf) },
    });

    if (wasVisible) {
      mainWindow.show();
      mainWindow.setAlwaysOnTop(true, 'screen-saver');
    }

    return sources.length > 0 ? sources[0].thumbnail.toDataURL('image/png') : null;
  } catch (err) {
    mainWindow.show();
    console.error('Screenshot error:', err);
    return null;
  }
});

// IPC: open a URL in the default browser
ipcMain.on('open-external', (_, url) => shell.openExternal(url));

// ─────────────────────────────────────────────
// App lifecycle
// ─────────────────────────────────────────────
app.whenReady().then(async () => {
  await requestScreenPermission();
  createWindow();
  registerShortcuts();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('will-quit', () => globalShortcut.unregisterAll());

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
