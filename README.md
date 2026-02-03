# Clone Hero Inventory

A desktop application for viewing and managing your Clone Hero song library with score tracking.

## Features

- 📁 Scan local directories for Clone Hero songs
- 📊 Import and display scores from `scores.json` 
- 🔍 Search songs by name, artist, album, or genre
- 📈 Sort by name, artist, play count, or high score
- 🎸 View instrument difficulties and metadata
- 🏆 Track best scores, percentages, and star ratings

## Prerequisites

Before running the app, you'll need:

1. **Clone Hero songs directory** - A folder containing your Clone Hero song collection
2. **scores.json file** (optional) - Export your scores using a Clone Hero score exporter tool

### Getting scores.json

To display score data in the app, you need to export your Clone Hero scores to a `scores.json` file. You can use tools like:

- [Clone Hero Score Exporter](https://github.com/your-score-exporter) (example)
- Other community tools that can export scoredata.bin to JSON format

The expected JSON format:
```json
{
  "song_hash_here": {
    "Title": "Song Name",
    "Artist": "Artist Name",
    "Album": "Album Name",
    "Genre": "Genre",
    "Year": "2024",
    "Charter": "Charter Name",
    "Playlist": "Playlist",
    "songlength": 300000,
    "plays": 10,
    "instruments": {
      "lead": {
        "difficulty": "expert",
        "percentage": 98,
        "stars": 5,
        "score": 500000
      }
    }
  }
}
```

## Installation

1. Install dependencies:
```bash
npm install
```

2. Generate icons (required for Windows build):
```bash
npm run generate-icons
```

3. Run the development build:
```bash
npm run tauri dev
```

4. Build for production:
```bash
npm run tauri build
```

## Usage

1. Launch the application
2. Click **"Select Songs Folder"** and choose your Clone Hero songs directory
3. Wait for the scan to complete
4. (Optional) Click **"Load Scores"** and select your `scores.json` file
5. Use the search bar and sort buttons to browse your library

## Technical Stack

- **Frontend**: React + TypeScript + Vite
- **Backend**: Rust + Tauri 2
- **Parsing**: Custom INI parser for song.ini files, JSON for scores

## Changes from Previous Version

This version has been simplified:

- ❌ Removed binary scoredata.bin parsing (complex and error-prone)
- ✅ Added JSON-based score import (simpler and more reliable)
- ✅ Cleaner separation between song scanning and score loading
- ✅ Users export scores.json using external tools first

## Project Structure

```
clone-hero-inventory/
├── src/                    # React frontend
│   ├── App.tsx            # Main application component
│   ├── main.tsx           # React entry point
│   └── styles.css         # Styling
├── src-tauri/             # Rust backend
│   ├── src/
│   │   ├── main.rs        # Tauri commands and logic
│   │   └── lib.rs         # Library entry
│   ├── Cargo.toml         # Rust dependencies
│   └── tauri.conf.json    # Tauri configuration
└── package.json           # Node dependencies
```

## License

MIT
