const { contextBridge, ipcRenderer } = require('electron');

console.log('[Preload] Preload script loaded');

contextBridge.exposeInMainWorld('electronAPI', {
  openFolderDialog: () => {
    console.log('[Preload] openFolderDialog called');
    return ipcRenderer.invoke('open-folder-dialog').then(result => {
      console.log('[Preload] openFolderDialog result:', result);
      return result;
    }).catch(err => {
      console.error('[Preload] openFolderDialog error:', err);
      throw err;
    });
  },
  openFileDialog: () => {
    console.log('[Preload] openFileDialog called');
    return ipcRenderer.invoke('open-file-dialog').then(result => {
      console.log('[Preload] openFileDialog result:', result);
      return result;
    }).catch(err => {
      console.error('[Preload] openFileDialog error:', err);
      throw err;
    });
  },
  scanSongs: (folderPath) => {
    console.log('[Preload] scanSongs called with path:', folderPath);
    return ipcRenderer.invoke('scan-songs', folderPath).then(result => {
      console.log('[Preload] scanSongs result:', result);
      return result;
    }).catch(err => {
      console.error('[Preload] scanSongs error:', err);
      throw err;
    });
  },
  loadScores: (scoresPath) => {
    console.log('[Preload] loadScores called with path:', scoresPath);
    return ipcRenderer.invoke('load-scores', scoresPath).then(result => {
      console.log('[Preload] loadScores result:', result);
      return result;
    }).catch(err => {
      console.error('[Preload] loadScores error:', err);
      throw err;
    });
  },
});

console.log('[Preload] electronAPI exposed to window');
