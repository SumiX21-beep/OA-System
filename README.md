# 🕵️ Invisible AI Overlay

A transparent AI assistant that is **completely invisible to screen sharing** (Zoom, Google Meet, Microsoft Teams, OBS, etc.) — but fully visible on your own monitor.

Powered by **Google Gemini 1.5 Flash** for real-time screen analysis.

---

## How the invisibility works

| Platform | Mechanism |
|----------|-----------|
| macOS    | `setContentProtection(true)` → sets `NSWindowSharingNone`. The window is excluded from all screen captures by other apps. |
| Windows  | Same Electron call → uses `SetWindowDisplayAffinity(WDA_EXCLUDEFROMCAPTURE)` (Windows 10 version 2004+) |
| **Linux** | ⚠️ **Not supported.** `setContentProtection` is a no-op on Linux/X11/Wayland — the overlay **will** appear in screen shares. Use the app on macOS or Windows for real invisibility. On Linux you can still run/develop it (`./run-linux.sh`), but it is *not* hidden from others. |

The window is **rendered normally on your physical display** but appears as nothing / black in any screen capture or sharing stream.

---

## Requirements

- Node.js 18+ and npm
- A free **Gemini API key** from [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey)
- macOS 10.15+ **or** Windows 10 v2004+

---

## Quick start

```bash
# 1. Install dependencies
npm install

# 2. Run in development
npm start
```

On **first launch**:
1. A transparent panel appears in the top-right corner
2. Enter your Gemini API key and click **Save & Start**
3. The key is saved locally — you never enter it again

---

## Keyboard shortcuts

| Shortcut | Action |
|----------|--------|
| `Cmd/Ctrl + Shift + A` | 📸 Capture screen and get AI answer |
| `Cmd/Ctrl + Shift + H` | 👁 Toggle overlay visibility |
| `Cmd/Ctrl + Shift + ←→↑↓` | Move the overlay around |

---

## macOS: screen recording permission

On first run macOS will show a permission dialog:

> *"AI Overlay" would like to record this computer's screen.*

Click **OK**. If you missed it:
**System Settings → Privacy & Security → Screen Recording → enable AI Overlay**

---

## Building a distributable app

```bash
# macOS (.dmg — universal for Intel + Apple Silicon)
npm run build:mac

# Windows (.exe installer)
npm run build:win
```

Output lands in the `dist/` folder.

---

## Project structure

```
invisible-ai-overlay/
├── main.js          ← Electron main process (window, shortcuts, screenshot)
├── preload.js       ← Secure bridge: main ↔ renderer
├── package.json
└── renderer/
    ├── index.html   ← Overlay UI markup
    ├── styles.css   ← Dark glassmorphism styles
    └── app.js       ← UI logic + Gemini API calls
```

---

## Customising the AI prompt

Open `renderer/app.js` and find the `callGemini()` function. Edit the `text:` field inside the `parts` array to change what Gemini focuses on.

---

## Switching to a different model

In `renderer/app.js`, change the URL constant at the top:

```js
// Flash (fast, free)
const GEMINI_URL = '...models/gemini-1.5-flash:generateContent';

// Pro (smarter, higher quota)
const GEMINI_URL = '...models/gemini-1.5-pro:generateContent';
```

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| Black screen in capture | Grant Screen Recording permission (macOS) |
| Window visible in share | Windows version older than 2004 — update Windows |
| Invalid API key error | Re-enter key via the ⚙ settings button |
| Rate limit errors | Wait 60 s; or upgrade to Gemini paid tier |
