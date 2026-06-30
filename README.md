# 🕵️ Invisible AI Overlay

A transparent AI assistant that is **completely invisible to screen sharing** (Zoom, Google Meet, Microsoft Teams, OBS, etc.) — but fully visible on your own monitor.

Powered by **Google Gemini Flash** for real-time screen analysis, with optional **OpenAI** fallback.

---

## How the invisibility works

| Platform | Mechanism |
|----------|-----------|
| macOS    | `setContentProtection(true)` → sets `NSWindowSharingNone`. The window is excluded from all screen captures by other apps. |
| Windows  | Same Electron call → uses `SetWindowDisplayAffinity(WDA_EXCLUDEFROMCAPTURE)` (Windows 10 version 2004+) |

The window is **rendered normally on your physical display** but appears as nothing / black in any screen capture or sharing stream.

---

## Requirements

- Node.js 18+ and npm
- A free **Gemini API key** from [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey)
- Optional: an **OpenAI API key** for fallback when Gemini fails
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

Optional OpenAI fallback on Windows PowerShell:

```powershell
setx OPENAI_API_KEY "your-openai-api-key"
setx OPENAI_MODEL "gpt-4o-mini"
```

Close and reopen PowerShell after running `setx`, then start the app again with `npm start`.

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
    └── app.js       ← UI logic + Gemini API calls and OpenAI fallback
```

---

## Customising the AI prompt

Open `renderer/app.js` and find the `callGemini()` function. Edit the `text:` field inside the `parts` array to change what Gemini focuses on.

---

## Switching to a different model

In `renderer/app.js`, change the `PREFERRED_MODELS` list at the top:

```js
const PREFERRED_MODELS = [
  'gemini-3.5-flash',
  'gemini-2.5-flash',
  'gemini-2.0-flash',
];
```

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| Black screen in capture | Grant Screen Recording permission (macOS) |
| Window visible in share | Windows version older than 2004 — update Windows |
| Invalid API key error | Re-enter key via the ⚙ settings button |
| Rate limit errors | Wait 60 s; or upgrade to Gemini paid tier |
