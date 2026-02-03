import { app, BrowserWindow, ipcMain, dialog } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';
import { scanSongs, loadScores } from './backend.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
    title: 'Rhythm Game Analyzer',
  });

  // In development, load from Vite dev server
  if (process.env.NODE_ENV === 'development' || !app.isPackaged) {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools();
  } else {
    // In production, load the built files
    mainWindow.loadFile(path.join(__dirname, 'dist', 'index.html'));
  }
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// IPC Handlers
console.log('[Main] Registering IPC handlers...');

ipcMain.handle('open-folder-dialog', async () => {
  console.log('[Main] open-folder-dialog handler invoked');
  try {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory'],
      title: 'Select Clone Hero Songs Folder',
    });
    console.log('[Main] open-folder-dialog result:', result);

    if (result.canceled || result.filePaths.length === 0) {
      console.log('[Main] open-folder-dialog: No folder selected (canceled or empty)');
      return null;
    }

    console.log('[Main] open-folder-dialog: Selected folder:', result.filePaths[0]);
    return result.filePaths[0];
  } catch (error) {
    console.error('[Main] open-folder-dialog error:', error);
    throw error;
  }
});

ipcMain.handle('open-file-dialog', async () => {
  console.log('[Main] open-file-dialog handler invoked');
  try {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openFile'],
      title: 'Select scores.json File',
      filters: [
        { name: 'JSON', extensions: ['json'] }
      ]
    });
    console.log('[Main] open-file-dialog result:', result);

    if (result.canceled || result.filePaths.length === 0) {
      console.log('[Main] open-file-dialog: No file selected (canceled or empty)');
      return null;
    }

    console.log('[Main] open-file-dialog: Selected file:', result.filePaths[0]);
    return result.filePaths[0];
  } catch (error) {
    console.error('[Main] open-file-dialog error:', error);
    throw error;
  }
});

ipcMain.handle('scan-songs', async (event, folderPath) => {
  console.log('[Main] scan-songs handler invoked with path:', folderPath);
  try {
    const songs = await scanSongs(folderPath);
    console.log('[Main] scan-songs: Found', songs.length, 'songs');
    return { success: true, data: songs };
  } catch (error) {
    console.error('[Main] scan-songs error:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('load-scores', async (event, scoresPath) => {
  console.log('[Main] load-scores handler invoked with path:', scoresPath);
  try {
    const scores = await loadScores(scoresPath);
    console.log('[Main] load-scores: Loaded scores');
    return { success: true, data: scores };
  } catch (error) {
    console.error('[Main] load-scores error:', error);
    return { success: false, error: error.message };
  }
});

console.log('[Main] IPC handlers registered');
