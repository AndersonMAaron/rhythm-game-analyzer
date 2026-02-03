# Rhythm Game Analyzer (Electron Version)

A desktop application for viewing, managing, and analyzing Clone Hero song libraries with advanced chart visualization and score tracking.

## Features

- Scan local directories for Clone Hero songs
- Parse song metadata from `song.ini` files
- Import and display player scores from `scores.json`
- Search and sort by multiple criteria (name, artist, plays, score, density)
- Advanced chart analysis with visualizations
- Interactive chart viewer for note patterns
- Support for both `.chart` and `.mid` file formats

## Prerequisites

- Node.js 18+
- npm or yarn

## Installation

```bash
cd Electron
npm install
```

## Development

To run in development mode (with hot reload):

```bash
# Terminal 1: Start Vite dev server
npm run dev:vite

# Terminal 2: Start Electron (after Vite is running)
npm run dev:electron
```

Or use the combined command:

```bash
npm run dev
```

## Building

To build the application for distribution:

```bash
npm run build:electron
```

This will create distributable packages in the `dist-electron` folder.

## Usage

1. Click "Select Songs Folder" to choose a directory containing Clone Hero songs
2. The app will recursively scan for subdirectories containing `song.ini` files
3. Optionally, click "Load Scores" to import a `scores.json` file exported from Clone Hero
4. Use the search bar to filter songs
5. Click on any song card to view detailed analysis and visualizations
6. Click "View Interactive Chart" to see a scrollable note highway view

## Project Structure

```
Electron/
├── main.js           # Electron main process
├── preload.js        # Preload script for IPC
├── backend.js        # Node.js backend (song parsing, MIDI handling)
├── src/
│   ├── App.tsx       # Main React application
│   ├── main.tsx      # React entry point
│   ├── styles.css    # Application styling
│   └── electron.d.ts # TypeScript declarations
├── index.html        # HTML entry point
├── vite.config.ts    # Vite configuration
├── tsconfig.json     # TypeScript configuration
└── package.json      # Dependencies and scripts
```

## Differences from Tauri Version

- Backend is written in JavaScript/Node.js instead of Rust
- Uses the `midi-file` npm package for MIDI parsing instead of `midly`
- IPC communication uses Electron's `ipcMain`/`ipcRenderer` instead of Tauri's `invoke`
- File dialogs use Electron's native dialog module

## License

MIT
