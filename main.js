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

const OPENAI_RESPONSES_URL = 'https://api.openai.com/v1/responses';
const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';
const DEFAULT_OVERLAY_WIDTH = 900;
const DEFAULT_OVERLAY_HEIGHT = 780;
const MIN_OVERLAY_WIDTH = 640;
const MIN_OVERLAY_HEIGHT = 560;
const WINDOW_MARGIN = 20;
const MOVE_STEP = 60;
const SCREEN_ANALYSIS_PROMPT = `You are a real-time AI assistant. Carefully analyse this screenshot.

Rules:
• If you see interview or quiz questions → answer them fully and clearly
• If you see code → explain it, find bugs, or optimise it
• If you see a math/logic problem → solve it step by step
• If you see slides or a document → extract and summarise key points
• Otherwise → describe what's visible and offer relevant help

Format your answer with clear structure (short headings, bullet points where useful).
Be thorough but concise. Speak directly, skip filler phrases.`;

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
  const bounds = getInitialWindowBounds();

  mainWindow = new BrowserWindow({
    width: bounds.width,
    height: bounds.height,
    minWidth: MIN_OVERLAY_WIDTH,
    minHeight: MIN_OVERLAY_HEIGHT,
    x: bounds.x,
    y: bounds.y,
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

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  mainWindow.setMenu(null);
}

function getInitialWindowBounds() {
  const { workArea } = screen.getPrimaryDisplay();
  const width = Math.min(DEFAULT_OVERLAY_WIDTH, workArea.width - (WINDOW_MARGIN * 2));
  const height = Math.min(DEFAULT_OVERLAY_HEIGHT, workArea.height - (WINDOW_MARGIN * 2));

  return {
    width,
    height,
    x: workArea.x + workArea.width - width - WINDOW_MARGIN,
    y: workArea.y + WINDOW_MARGIN,
  };
}

function moveWindow(deltaX, deltaY) {
  const bounds = mainWindow.getBounds();
  const { workArea } = screen.getDisplayMatching(bounds);

  const x = clamp(
    bounds.x + deltaX,
    workArea.x,
    workArea.x + workArea.width - bounds.width
  );
  const y = clamp(
    bounds.y + deltaY,
    workArea.y,
    workArea.y + workArea.height - bounds.height
  );

  mainWindow.setPosition(x, y);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

// ─────────────────────────────────────────────
// Global keyboard shortcuts
// ─────────────────────────────────────────────
function registerShortcuts() {
  // Cmd/Ctrl + Shift + H  →  Toggle visibility
  globalShortcut.register('CommandOrControl+Shift+H', () => {
    if (isVisible) {
      mainWindow.hide();
      isVisible = false;
    } else {
      mainWindow.show();
      isVisible = true;
    }
  });

  // Cmd/Ctrl + Shift + A  →  Capture screen & analyze
  globalShortcut.register('CommandOrControl+Shift+A', () => {
    if (!isVisible) { mainWindow.show(); isVisible = true; }
    mainWindow.webContents.send('trigger-analyze');
  });

  // Arrow keys to reposition the overlay
  globalShortcut.register('CommandOrControl+Shift+Left', () => {
    moveWindow(-MOVE_STEP, 0);
  });
  globalShortcut.register('CommandOrControl+Shift+Right', () => {
    moveWindow(MOVE_STEP, 0);
  });
  globalShortcut.register('CommandOrControl+Shift+Up', () => {
    moveWindow(0, -MOVE_STEP);
  });
  globalShortcut.register('CommandOrControl+Shift+Down', () => {
    moveWindow(0, MOVE_STEP);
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

// IPC: analyze a screenshot with OpenAI when Gemini fails.
ipcMain.handle('analyze-openai', async (_, dataUrl) => {
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL || process.env.OPENAI_MODLE || DEFAULT_OPENAI_MODEL;

  if (!apiKey) {
    throw new Error('OPENAI_API_KEY is not set. Add it to your environment, restart PowerShell, then run npm start again.');
  }

  const res = await fetch(OPENAI_RESPONSES_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      input: [{
        role: 'user',
        content: [
          { type: 'input_text', text: SCREEN_ANALYSIS_PROMPT },
          { type: 'input_image', image_url: dataUrl, detail: 'high' },
        ],
      }],
      max_output_tokens: 1500,
      temperature: 0.35,
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const msg = err?.error?.message || `HTTP ${res.status}`;
    throw new Error(`OpenAI API error: ${msg}`);
  }

  const data = await res.json();
  const text = extractOpenAIText(data);

  if (!text) {
    throw new Error('OpenAI returned no answer.');
  }

  return { text, model };
});

function extractOpenAIText(response) {
  if (typeof response.output_text === 'string' && response.output_text.trim()) {
    return response.output_text.trim();
  }

  const chunks = [];

  for (const item of response.output || []) {
    for (const content of item.content || []) {
      if (typeof content.text === 'string') chunks.push(content.text);
    }
  }

  return chunks.join('').trim();
}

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
