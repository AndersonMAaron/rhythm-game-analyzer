import fs from 'fs/promises';
import path from 'path';
import { parseMidi } from 'midi-file';

/**
 * Scans a folder recursively for Clone Hero songs
 * @param {string} folderPath - Path to the songs folder
 * @returns {Promise<Array>} - Array of song objects
 */
export async function scanSongs(folderPath) {
  console.log('Scanning folder:', folderPath);

  try {
    await fs.access(folderPath);
  } catch {
    throw new Error('Folder does not exist');
  }

  const songs = [];
  await scanDirectory(folderPath, songs);

  console.log(`Scan complete! Found ${songs.length} songs`);
  return songs;
}

/**
 * Recursively scans a directory for songs
 */
async function scanDirectory(dir, songs) {
  console.log('Scanning directory:', dir);

  const entries = await fs.readdir(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      // Check if this directory contains a song.ini
      const iniPath = path.join(fullPath, 'song.ini');

      try {
        await fs.access(iniPath);
        console.log('Found song.ini at:', iniPath);

        try {
          const song = await parseSongIni(iniPath);
          console.log(`Parsed song: ${song.name} by ${song.artist}`);

          // Try to parse notes.chart first, then notes.mid
          const chartPath = path.join(fullPath, 'notes.chart');
          const midPath = path.join(fullPath, 'notes.mid');

          try {
            await fs.access(chartPath);
            console.log('Found notes.chart at:', chartPath);
            const chartData = await parseNotesChart(chartPath);
            Object.assign(song, chartData);
            song.chart_file_type = 'chart';
            console.log(`Chart stats: ${song.total_notes} notes, ${song.note_density?.toFixed(1)} notes/5sec, ${song.dragonforce_percent?.toFixed(1)}% DragonForce`);
          } catch {
            try {
              await fs.access(midPath);
              console.log('Found notes.mid at:', midPath);
              const midiData = await parseNotesMid(midPath);
              Object.assign(song, midiData);
              song.chart_file_type = 'mid';
              console.log(`MIDI stats: ${song.total_notes} notes, ${song.note_density?.toFixed(1)} notes/5sec, ${song.dragonforce_percent?.toFixed(1)}% DragonForce`);
            } catch {
              // No chart file found
            }
          }

          songs.push(song);
        } catch (e) {
          console.error(`Failed to parse ${iniPath}:`, e.message);
        }
      } catch {
        // No song.ini in this directory
      }

      // Recursively scan subdirectories
      await scanDirectory(fullPath, songs);
    }
  }
}

/**
 * Parses a song.ini file
 */
async function parseSongIni(iniPath) {
  const content = await fs.readFile(iniPath, 'utf-8');

  const song = {
    name: 'Unknown',
    artist: 'Unknown',
    album: undefined,
    genre: undefined,
    year: undefined,
    charter: undefined,
    song_length: undefined,
    diff_guitar: undefined,
    diff_guitar_coop: undefined,
    diff_rhythm: undefined,
    diff_bass: undefined,
    diff_drums: undefined,
    diff_drums_real: undefined,
    diff_keys: undefined,
    diff_guitarghl: undefined,
    diff_guitar_coop_ghl: undefined,
    diff_rhythm_ghl: undefined,
    diff_bassghl: undefined,
    diff_vocals: undefined,
    pro_drums: undefined,
    five_lane_drums: undefined,
    modchart: undefined,
  };

  for (const line of content.split('\n')) {
    const trimmedLine = line.trim();

    if (!trimmedLine || trimmedLine.startsWith('[') || trimmedLine.startsWith(';')) {
      continue;
    }

    const eqIndex = trimmedLine.indexOf('=');
    if (eqIndex === -1) continue;

    const key = trimmedLine.substring(0, eqIndex).trim().toLowerCase();
    const value = trimmedLine.substring(eqIndex + 1).trim();

    switch (key) {
      case 'name':
        song.name = value;
        break;
      case 'artist':
        song.artist = value;
        break;
      case 'album':
        song.album = value;
        break;
      case 'genre':
        song.genre = value;
        break;
      case 'year':
        song.year = value;
        break;
      case 'charter':
        song.charter = value;
        break;
      case 'song_length':
        song.song_length = parseInt(value) || undefined;
        break;
      case 'diff_guitar':
        song.diff_guitar = parseInt(value);
        break;
      case 'diff_guitar_coop':
        song.diff_guitar_coop = parseInt(value);
        break;
      case 'diff_rhythm':
        song.diff_rhythm = parseInt(value);
        break;
      case 'diff_bass':
        song.diff_bass = parseInt(value);
        break;
      case 'diff_drums':
        song.diff_drums = parseInt(value);
        break;
      case 'diff_drums_real':
        song.diff_drums_real = parseInt(value);
        break;
      case 'diff_keys':
        song.diff_keys = parseInt(value);
        break;
      case 'diff_guitarghl':
        song.diff_guitarghl = parseInt(value);
        break;
      case 'diff_guitar_coop_ghl':
        song.diff_guitar_coop_ghl = parseInt(value);
        break;
      case 'diff_rhythm_ghl':
        song.diff_rhythm_ghl = parseInt(value);
        break;
      case 'diff_bassghl':
        song.diff_bassghl = parseInt(value);
        break;
      case 'diff_vocals':
        song.diff_vocals = parseInt(value);
        break;
      case 'pro_drums':
        song.pro_drums = parseBool(value);
        break;
      case 'five_lane_drums':
        song.five_lane_drums = parseBool(value);
        break;
      case 'modchart':
        song.modchart = parseBool(value);
        break;
    }
  }

  return song;
}

/**
 * Parses a notes.chart file
 */
async function parseNotesChart(chartPath) {
  const content = await fs.readFile(chartPath, 'utf-8');

  let resolution = 192;
  let bpm = 120;
  const noteTicks = [];
  const noteColors = [0, 0, 0, 0, 0];
  const starPowerSections = [];
  const noteChart = [];
  let inSongSection = false;
  let inSyncTrack = false;
  let inExpertSingle = false;

  for (const line of content.split('\n')) {
    const trimmedLine = line.trim();

    if (trimmedLine.startsWith('[')) {
      inSongSection = trimmedLine === '[Song]';
      inSyncTrack = trimmedLine === '[SyncTrack]';
      inExpertSingle = trimmedLine === '[ExpertSingle]';
      continue;
    }

    if (inSongSection && trimmedLine.startsWith('Resolution')) {
      const parts = trimmedLine.split('=');
      if (parts.length > 1) {
        const res = parseInt(parts[1].trim());
        if (!isNaN(res)) resolution = res;
      }
    }

    if (inSyncTrack && trimmedLine.includes('= B ')) {
      const bpmPart = trimmedLine.split('= B ')[1];
      if (bpmPart) {
        const millibpm = parseInt(bpmPart.trim());
        if (!isNaN(millibpm)) bpm = millibpm / 1000;
      }
    }

    if (inExpertSingle) {
      if (trimmedLine.includes('= N ')) {
        const tickStr = trimmedLine.split('=')[0];
        const tick = parseInt(tickStr.trim());
        if (!isNaN(tick)) {
          noteTicks.push(tick);

          const notePart = trimmedLine.split('= N ')[1];
          if (notePart) {
            const track = parseInt(notePart.split(/\s+/)[0]);
            if (!isNaN(track) && track < 5) {
              noteColors[track]++;
              noteChart.push([tick, track]);
            }
          }
        }
      }

      if (trimmedLine.includes('= S ')) {
        const tickStr = trimmedLine.split('=')[0];
        const startTick = parseInt(tickStr.trim());
        if (!isNaN(startTick)) {
          const spPart = trimmedLine.split('= S ')[1];
          if (spPart) {
            const parts = spPart.split(/\s+/);
            if (parts.length >= 2) {
              const length = parseInt(parts[1]);
              if (!isNaN(length)) {
                starPowerSections.push([startTick, startTick + length]);
              }
            }
          }
        }
      }
    }
  }

  if (noteTicks.length === 0) {
    return {
      total_notes: 0,
      note_density: 0,
      dragonforce_percent: 0,
      density_graph: [],
      intensity_windows: [],
      note_colors: [0, 0, 0, 0, 0],
      star_power_sections: [],
      note_chart: [],
      chord_data: [],
    };
  }

  noteTicks.sort((a, b) => a - b);
  noteChart.sort((a, b) => a[0] - b[0]);

  const totalNotes = noteTicks.length;
  const lastNoteTick = noteTicks[noteTicks.length - 1];
  const durationSeconds = (lastNoteTick / resolution) * (60 / bpm);

  const noteDensity = durationSeconds > 0 ? (totalNotes / durationSeconds) * 5 : 0;

  const DRAGONFORCE_THRESHOLD_NPS = 12;
  const WINDOW_SIZE_SECONDS = 1;
  const windowSizeTicks = Math.floor(resolution * (bpm / 60) * WINDOW_SIZE_SECONDS);

  let dragonforceWindows = 0;
  let totalWindows = 0;
  const densityGraph = [];
  const intensityWindows = [];
  const chordData = [];

  let currentTick = 0;
  let noteIndex = 0;
  let chartIndex = 0;

  while (currentTick < lastNoteTick) {
    const windowEnd = currentTick + windowSizeTicks;

    let notesInWindow = 0;
    const tempNoteIndex = noteIndex;
    for (let i = tempNoteIndex; i < noteTicks.length && noteTicks[i] < windowEnd; i++) {
      if (noteTicks[i] >= currentTick) {
        notesInWindow++;
      }
    }

    // Calculate chord density
    let maxSimultaneous = 0;
    const chordThreshold = 50;

    for (let i = chartIndex; i < noteChart.length && noteChart[i][0] < windowEnd; i++) {
      if (noteChart[i][0] >= currentTick) {
        const baseTick = noteChart[i][0];
        let simultaneous = 1;

        for (let j = i + 1; j < noteChart.length; j++) {
          if (noteChart[j][0] <= baseTick + chordThreshold) {
            simultaneous++;
          } else {
            break;
          }
        }

        if (simultaneous > maxSimultaneous) {
          maxSimultaneous = simultaneous;
        }
      }
    }

    chordData.push(maxSimultaneous);

    const npsInWindow = notesInWindow / WINDOW_SIZE_SECONDS;
    densityGraph.push(npsInWindow);

    const isIntense = npsInWindow >= DRAGONFORCE_THRESHOLD_NPS;
    intensityWindows.push(isIntense);

    if (isIntense) dragonforceWindows++;
    totalWindows++;

    currentTick += windowSizeTicks;

    // Update indices
    while (noteIndex < noteTicks.length && noteTicks[noteIndex] < currentTick) {
      noteIndex++;
    }
    while (chartIndex < noteChart.length && noteChart[chartIndex][0] < currentTick) {
      chartIndex++;
    }
  }

  const dragonforcePercent = totalWindows > 0 ? (dragonforceWindows / totalWindows) * 100 : 0;

  return {
    total_notes: totalNotes,
    note_density: noteDensity,
    dragonforce_percent: dragonforcePercent,
    density_graph: densityGraph,
    intensity_windows: intensityWindows,
    note_colors: noteColors,
    star_power_sections: starPowerSections,
    note_chart: noteChart,
    chord_data: chordData,
  };
}

/**
 * Parses a notes.mid file
 */
async function parseNotesMid(midPath) {
  const data = await fs.readFile(midPath);
  const midi = parseMidi(data);

  // Get ticks per beat from MIDI header
  const ticksPerBeat = midi.header.ticksPerBeat || 480;

  // Clone Hero MIDI note mappings for Expert difficulty
  const EXPERT_GREEN = 96;
  const EXPERT_ORANGE = 100;
  const STAR_POWER = 116;

  let bpm = 120;
  const noteTicks = [];
  const noteColors = [0, 0, 0, 0, 0];
  const starPowerSections = [];
  const noteChart = [];

  // Track active notes and star power
  const activeNotes = new Map();
  let activeSpStart = null;

  // Find PART GUITAR track
  let guitarTrackIdx = null;

  for (let trackIdx = 0; trackIdx < midi.tracks.length; trackIdx++) {
    const track = midi.tracks[trackIdx];
    for (const event of track.slice(0, 20)) {
      if (event.type === 'trackName') {
        const trackName = event.text.toUpperCase();
        console.log(`Track ${trackIdx}: ${trackName}`);
        if (trackName.includes('PART GUITAR') || trackName.includes('PART_GUITAR')) {
          guitarTrackIdx = trackIdx;
          console.log(`Found PART GUITAR at track ${trackIdx}`);
          break;
        }
      }
    }
    if (guitarTrackIdx !== null) break;
  }

  // If no named track found, use track with most expert notes
  let bestTrackIdx = guitarTrackIdx;
  if (bestTrackIdx === null) {
    console.log('No PART GUITAR track name found, using note count fallback');
    let maxExpertNotes = 0;

    for (let trackIdx = 0; trackIdx < midi.tracks.length; trackIdx++) {
      let expertNoteCount = 0;

      for (const event of midi.tracks[trackIdx]) {
        if (event.type === 'noteOn' && event.velocity > 0) {
          const note = event.noteNumber;
          if (note >= EXPERT_GREEN && note <= EXPERT_ORANGE) {
            expertNoteCount++;
          }
        }
      }

      if (expertNoteCount > maxExpertNotes) {
        maxExpertNotes = expertNoteCount;
        bestTrackIdx = trackIdx;
      }
    }

    console.log(`Best track by note count: ${bestTrackIdx} with ${maxExpertNotes} notes`);
  }

  if (bestTrackIdx === null) bestTrackIdx = 0;

  console.log(`Using track ${bestTrackIdx} for PART GUITAR`);

  // Get BPM from track 0
  if (midi.tracks.length > 0) {
    for (const event of midi.tracks[0]) {
      if (event.type === 'setTempo') {
        const usPerQuarter = event.microsecondsPerBeat;
        bpm = 60000000 / usPerQuarter;
        break;
      }
    }
  }

  // Process the guitar track
  let currentTick = 0;
  const track = midi.tracks[bestTrackIdx] || [];

  for (const event of track) {
    currentTick += event.deltaTime;

    if (event.type === 'noteOn') {
      const note = event.noteNumber;
      const velocity = event.velocity;

      if (velocity > 0) {
        // Note On
        if (note >= EXPERT_GREEN && note <= EXPERT_ORANGE) {
          const color = note - EXPERT_GREEN;
          noteTicks.push(currentTick);
          noteColors[color]++;
          noteChart.push([currentTick, color]);
          activeNotes.set(note, currentTick);
        } else if (note === STAR_POWER) {
          activeSpStart = currentTick;
        }
      } else {
        // Note On with velocity 0 is Note Off
        if (note === STAR_POWER && activeSpStart !== null) {
          starPowerSections.push([activeSpStart, currentTick]);
          activeSpStart = null;
        }
        activeNotes.delete(note);
      }
    } else if (event.type === 'noteOff') {
      const note = event.noteNumber;
      if (note === STAR_POWER && activeSpStart !== null) {
        starPowerSections.push([activeSpStart, currentTick]);
        activeSpStart = null;
      }
      activeNotes.delete(note);
    }
  }

  if (noteTicks.length === 0) {
    return {
      total_notes: 0,
      note_density: 0,
      dragonforce_percent: 0,
      density_graph: [],
      intensity_windows: [],
      note_colors: [0, 0, 0, 0, 0],
      star_power_sections: [],
      note_chart: [],
      chord_data: [],
    };
  }

  noteTicks.sort((a, b) => a - b);
  noteChart.sort((a, b) => a[0] - b[0]);

  const totalNotes = noteTicks.length;
  const lastNoteTick = noteTicks[noteTicks.length - 1];

  // Calculate duration
  const beats = lastNoteTick / ticksPerBeat;
  const durationSeconds = (beats / bpm) * 60;

  const noteDensity = durationSeconds > 0 ? (totalNotes / durationSeconds) * 5 : 0;

  const DRAGONFORCE_THRESHOLD_NPS = 12;
  const WINDOW_SIZE_SECONDS = 1;
  const windowSizeTicks = Math.floor(ticksPerBeat * (bpm / 60) * WINDOW_SIZE_SECONDS);

  let dragonforceWindows = 0;
  let totalWindows = 0;
  const densityGraph = [];
  const intensityWindows = [];
  const chordData = [];

  let currentWindowTick = 0;
  let noteIndex = 0;
  let chartIndex = 0;

  while (currentWindowTick < lastNoteTick) {
    const windowEnd = currentWindowTick + windowSizeTicks;

    let notesInWindow = 0;
    const tempNoteIndex = noteIndex;
    for (let i = tempNoteIndex; i < noteTicks.length && noteTicks[i] < windowEnd; i++) {
      if (noteTicks[i] >= currentWindowTick) {
        notesInWindow++;
      }
    }

    // Calculate chord density
    let maxSimultaneous = 0;
    const chordThreshold = 50;

    for (let i = chartIndex; i < noteChart.length && noteChart[i][0] < windowEnd; i++) {
      if (noteChart[i][0] >= currentWindowTick) {
        const baseTick = noteChart[i][0];
        let simultaneous = 1;

        for (let j = i + 1; j < noteChart.length; j++) {
          if (noteChart[j][0] <= baseTick + chordThreshold) {
            simultaneous++;
          } else {
            break;
          }
        }

        if (simultaneous > maxSimultaneous) {
          maxSimultaneous = simultaneous;
        }
      }
    }

    chordData.push(maxSimultaneous);

    const npsInWindow = notesInWindow / WINDOW_SIZE_SECONDS;
    densityGraph.push(npsInWindow);

    const isIntense = npsInWindow >= DRAGONFORCE_THRESHOLD_NPS;
    intensityWindows.push(isIntense);

    if (isIntense) dragonforceWindows++;
    totalWindows++;

    currentWindowTick += windowSizeTicks;

    // Update indices
    while (noteIndex < noteTicks.length && noteTicks[noteIndex] < currentWindowTick) {
      noteIndex++;
    }
    while (chartIndex < noteChart.length && noteChart[chartIndex][0] < currentWindowTick) {
      chartIndex++;
    }
  }

  const dragonforcePercent = totalWindows > 0 ? (dragonforceWindows / totalWindows) * 100 : 0;

  return {
    total_notes: totalNotes,
    note_density: noteDensity,
    dragonforce_percent: dragonforcePercent,
    density_graph: densityGraph,
    intensity_windows: intensityWindows,
    note_colors: noteColors,
    star_power_sections: starPowerSections,
    note_chart: noteChart,
    chord_data: chordData,
  };
}

/**
 * Loads scores from a JSON file
 */
export async function loadScores(scoresPath) {
  const content = await fs.readFile(scoresPath, 'utf-8');
  const scores = JSON.parse(content);
  return scores;
}

/**
 * Helper to parse boolean values
 */
function parseBool(value) {
  const lower = value.toLowerCase();
  if (lower === 'true' || lower === '1' || lower === 'yes') return true;
  if (lower === 'false' || lower === '0' || lower === 'no') return false;
  return undefined;
}
