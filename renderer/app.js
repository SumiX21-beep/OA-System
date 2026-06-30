// ─────────────────────────────────────────────────────────────
//  AI Overlay — renderer/app.js
//  Handles UI state + Gemini 1.5 Flash API calls
// ─────────────────────────────────────────────────────────────

// gemini-1.5-flash was retired in 2025. Use a current, free-tier vision model.
const GEMINI_MODEL = 'gemini-2.0-flash';
const GEMINI_URL =
  `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

// ── State ────────────────────────────────────────────────────
let apiKey = localStorage.getItem('gemini-api-key') || '';
let isAnalyzing = false;

// ── DOM refs ─────────────────────────────────────────────────
const $ = (id) => document.getElementById(id);

const setupScreen    = $('setup-screen');
const mainScreen     = $('main-screen');
const apiKeyInput    = $('api-key-input');
const saveKeyBtn     = $('save-key-btn');
const analyzeBtn     = $('analyze-btn');
const settingsBtn    = $('settings-btn');
const clearBtn       = $('clear-btn');
const statusDot      = $('status-dot');
const idleState      = $('idle-state');
const loadingState   = $('loading-state');
const loadingText    = $('loading-text');
const responseArea   = $('response-area');
const responseContent= $('response-content');
const screenshotArea = $('screenshot-area');
const screenshotImg  = $('screenshot-img');
const shortcutsBar   = $('shortcuts-bar');
const shortcutHint   = $('shortcut-hint');
const apiLink        = $('api-link');

// ── Init ─────────────────────────────────────────────────────
function init() {
  renderShortcutsBar();
  apiKey ? showMain() : showSetup();
  bindEvents();
  listenForGlobalShortcut();
}

// ── Detect Mac vs Windows/Linux ───────────────────────────────
const isMac = window.electronAPI.platform === 'darwin';
const mod    = isMac ? '⌘⇧' : 'Ctrl+Shift+';

function renderShortcutsBar() {
  shortcutsBar.innerHTML = [
    `<span>${mod}A — Analyse</span>`,
    `<span>${mod}H — Hide/Show</span>`,
    `<span>${mod}Arrows — Move</span>`,
  ].join('');
  shortcutHint.textContent = isMac ? '⌘⇧A' : 'Ctrl+Shift+A';
}

// ── Screen transitions ────────────────────────────────────────
function showSetup() {
  setupScreen.classList.remove('hidden');
  mainScreen.classList.add('hidden');
}

function showMain() {
  setupScreen.classList.add('hidden');
  mainScreen.classList.remove('hidden');
}

// ── Event bindings ───────────────────────────────────────────
function bindEvents() {
  // Save API key
  saveKeyBtn.addEventListener('click', saveApiKey);
  apiKeyInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') saveApiKey();
  });

  // Analyse
  analyzeBtn.addEventListener('click', () => {
    if (!isAnalyzing) triggerAnalysis();
  });

  // Clear response
  clearBtn.addEventListener('click', clearResponse);

  // Settings → back to API key screen
  settingsBtn.addEventListener('click', () => {
    showSetup();
    apiKeyInput.value = apiKey;
  });

  // External link (open in browser, not Electron)
  apiLink.addEventListener('click', () => {
    window.electronAPI.openExternal('https://aistudio.google.com/app/apikey');
  });
}

function saveApiKey() {
  const key = apiKeyInput.value.trim();
  if (key.length < 20) {
    apiKeyInput.classList.add('error');
    setTimeout(() => apiKeyInput.classList.remove('error'), 1500);
    return;
  }
  apiKey = key;
  localStorage.setItem('gemini-api-key', key);
  showMain();
}

// ── Listen for global shortcut from main process ──────────────
function listenForGlobalShortcut() {
  window.electronAPI.onTriggerAnalyze(() => {
    if (!isAnalyzing && apiKey) triggerAnalysis();
  });
}

// ── UI state helpers ─────────────────────────────────────────
function setDot(state) {
  statusDot.classList.remove('loading', 'error');
  if (state !== 'idle') statusDot.classList.add(state);
}

function showLoading(text = 'Working…') {
  idleState.classList.add('hidden');
  loadingState.classList.remove('hidden');
  responseArea.classList.add('hidden');
  screenshotArea.classList.add('hidden');
  loadingText.textContent = text;
  setDot('loading');
  analyzeBtn.disabled = true;
}

function showIdle() {
  idleState.classList.remove('hidden');
  loadingState.classList.add('hidden');
  setDot('idle');
  analyzeBtn.disabled = false;
  isAnalyzing = false;
}

function showResponse(text) {
  loadingState.classList.add('hidden');
  idleState.classList.add('hidden');
  responseArea.classList.remove('hidden');
  responseContent.textContent = text;
  responseContent.classList.remove('fade-in');
  void responseContent.offsetWidth; // force reflow
  responseContent.classList.add('fade-in');
  setDot('idle');
  analyzeBtn.disabled = false;
  isAnalyzing = false;
}

function showError(message) {
  showResponse('❌ ' + message);
  setDot('error');
}

function clearResponse() {
  responseArea.classList.add('hidden');
  screenshotArea.classList.add('hidden');
  showIdle();
}

// ── Core: capture + analyse ──────────────────────────────────
async function triggerAnalysis() {
  if (isAnalyzing || !apiKey) return;
  isAnalyzing = true;

  try {
    // 1. Capture
    showLoading('📸 Capturing screen…');
    const dataUrl = await window.electronAPI.takeScreenshot();

    if (!dataUrl) {
      throw new Error(
        'Could not capture screen.\n' +
        'On macOS: System Preferences → Privacy → Screen Recording → enable this app.'
      );
    }

    // Show thumbnail
    screenshotImg.src = dataUrl;
    screenshotArea.classList.remove('hidden');

    // 2. Send to Gemini
    showLoading('🤖 Analysing with Gemini…');
    const answer = await callGemini(dataUrl);

    // 3. Display
    showResponse(answer);

  } catch (err) {
    console.error(err);
    showError(err.message || String(err));
  }
}

// ── Gemini 1.5 Flash API call ────────────────────────────────
async function callGemini(dataUrl) {
  const base64 = dataUrl.split(',')[1];

  const body = {
    contents: [{
      parts: [
        {
          inline_data: { mime_type: 'image/png', data: base64 }
        },
        {
          text: `You are a real-time AI assistant. Carefully analyse this screenshot.

Rules:
• If you see interview or quiz questions → answer them fully and clearly
• If you see code → explain it, find bugs, or optimise it
• If you see a math/logic problem → solve it step by step
• If you see slides or a document → extract and summarise key points
• Otherwise → describe what's visible and offer relevant help

Format your answer with clear structure (short headings, bullet points where useful).
Be thorough but concise. Speak directly, skip filler phrases.`
        }
      ]
    }],
    generationConfig: {
      temperature: 0.35,
      maxOutputTokens: 1500,
      topK: 40,
      topP: 0.9,
    },
    safetySettings: [
      { category: 'HARM_CATEGORY_HARASSMENT',    threshold: 'BLOCK_NONE' },
      { category: 'HARM_CATEGORY_HATE_SPEECH',   threshold: 'BLOCK_NONE' },
    ],
  };

  const res = await fetch(`${GEMINI_URL}?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const msg = err?.error?.message || `HTTP ${res.status}`;
    if (res.status === 400) throw new Error('Invalid API key — check your key in Settings (⚙).');
    if (res.status === 429) throw new Error('Rate limit hit — wait a moment and try again.');
    throw new Error(`Gemini API error: ${msg}`);
  }

  const data = await res.json();

  if (!data.candidates?.length) {
    throw new Error('Gemini returned no answer. The content may have been filtered.');
  }

  return data.candidates[0].content.parts.map(p => p.text || '').join('');
}

// ── Boot ─────────────────────────────────────────────────────
init();
