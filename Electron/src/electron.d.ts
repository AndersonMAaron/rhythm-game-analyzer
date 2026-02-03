export interface ElectronAPI {
  openFolderDialog: () => Promise<string | null>;
  openFileDialog: () => Promise<string | null>;
  scanSongs: (folderPath: string) => Promise<{ success: boolean; data?: any[]; error?: string }>;
  loadScores: (scoresPath: string) => Promise<{ success: boolean; data?: Record<string, any>; error?: string }>;
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}
