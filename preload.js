const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // Capture the full screen and return a base64 PNG data URL
  takeScreenshot: () => ipcRenderer.invoke('take-screenshot'),

  // Listen for the global shortcut that triggers analysis
  onTriggerAnalyze: (callback) => ipcRenderer.on('trigger-analyze', callback),
  removeTriggerAnalyze: () => ipcRenderer.removeAllListeners('trigger-analyze'),

  // Open a URL in the OS default browser
  openExternal: (url) => ipcRenderer.send('open-external', url),

  // Expose the current platform so the UI can show the right shortcut labels
  platform: process.platform,
});
