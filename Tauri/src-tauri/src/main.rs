// Prevents additional console window on Windows in release
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use midly::{Smf, TrackEventKind, MidiMessage};

#[derive(Debug, Serialize, Deserialize, Clone)]
struct InstrumentScore {
    difficulty: String,
    percentage: u32,
    stars: u32,
    score: u32,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
struct SongScore {
    #[serde(rename = "Title")]
    title: String,
    #[serde(rename = "Artist")]
    artist: String,
    #[serde(rename = "Album")]
    album: Option<String>,
    #[serde(rename = "Genre")]
    genre: Option<String>,
    #[serde(rename = "Year")]
    year: Option<String>,
    #[serde(rename = "Charter")]
    charter: Option<String>,
    #[serde(rename = "Playlist")]
    playlist: Option<String>,
    songlength: u64,
    plays: u32,
    instruments: HashMap<String, InstrumentScore>,
}

#[derive(Debug, Serialize, Deserialize)]
struct Song {
    name: String,
    artist: String,
    album: Option<String>,
    genre: Option<String>,
    year: Option<String>,
    charter: Option<String>,
    song_length: Option<u32>,
    diff_guitar: Option<i32>,
    diff_guitar_coop: Option<i32>,
    diff_rhythm: Option<i32>,
    diff_bass: Option<i32>,
    diff_drums: Option<i32>,
    diff_drums_real: Option<i32>,
    diff_keys: Option<i32>,
    diff_guitarghl: Option<i32>,
    diff_guitar_coop_ghl: Option<i32>,
    diff_rhythm_ghl: Option<i32>,
    diff_bassghl: Option<i32>,
    diff_vocals: Option<i32>,
    pro_drums: Option<bool>,
    five_lane_drums: Option<bool>,
    modchart: Option<bool>,
    // Score data
    plays: Option<u32>,
    best_score: Option<u32>,
    best_percentage: Option<u32>,
    best_stars: Option<u32>,
    best_difficulty: Option<String>,
    best_instrument: Option<String>,
    // Chart data
    note_density: Option<f32>,  // Average notes per 5 seconds
    total_notes: Option<u32>,   // Total notes in the chart
    dragonforce_percent: Option<f32>, // Percentage of song spent in intense sections
    density_graph: Option<Vec<f32>>, // Note density per second for graphing
    intensity_windows: Option<Vec<bool>>, // Whether each second is "intense" (for heatmap)
    note_colors: Option<Vec<u32>>, // [green, red, yellow, blue, orange] counts
    star_power_sections: Option<Vec<(u32, u32)>>, // Vec of (start_tick, end_tick) for SP sections
    note_chart: Option<Vec<(u32, u32)>>, // Vec of (tick, color) for each note (0=green, 1=red, 2=yellow, 3=blue, 4=orange)
    chord_data: Option<Vec<u32>>, // Number of simultaneous notes at each second (chord density over time)
    chart_file_type: Option<String>, // Type of chart file parsed: "chart" or "mid"
}

#[tauri::command]
async fn scan_songs(folder_path: String) -> Result<Vec<Song>, String> {
    println!("Scanning folder: {}", folder_path);
    let path = PathBuf::from(&folder_path);
    
    if !path.exists() {
        eprintln!("ERROR: Folder does not exist: {}", folder_path);
        return Err("Folder does not exist".to_string());
    }

    println!("Folder exists, starting scan...");
    let mut songs = Vec::new();
    scan_directory(&path, &mut songs)?;
    
    println!("Scan complete! Found {} songs", songs.len());
    Ok(songs)
}

#[tauri::command]
async fn load_scores(scores_path: String) -> Result<HashMap<String, SongScore>, String> {
    let content = fs::read_to_string(&scores_path)
        .map_err(|e| format!("Failed to read scores file: {}", e))?;
    
    let scores: HashMap<String, SongScore> = serde_json::from_str(&content)
        .map_err(|e| format!("Failed to parse scores JSON: {}", e))?;
    
    Ok(scores)
}

fn scan_directory(dir: &PathBuf, songs: &mut Vec<Song>) -> Result<(), String> {
    println!("Scanning directory: {:?}", dir);
    let entries = fs::read_dir(dir)
        .map_err(|e| format!("Failed to read directory: {}", e))?;

    for entry in entries {
        let entry = entry.map_err(|e| format!("Failed to read entry: {}", e))?;
        let path = entry.path();

        if path.is_dir() {
            // Check if this directory contains a song.ini
            let ini_path = path.join("song.ini");
            if ini_path.exists() {
                println!("Found song.ini at: {:?}", ini_path);
                match parse_song_ini(&ini_path) {
                    Ok(mut song) => {
                        println!("Parsed song: {} by {}", song.name, song.artist);
                        
                        // Try to parse notes.chart first, then notes.mid
                        let chart_path = path.join("notes.chart");
                        let mid_path = path.join("notes.mid");
                        
                        if chart_path.exists() {
                            println!("Found notes.chart at: {:?}", chart_path);
                            if let Ok((total_notes, note_density, dragonforce_percent, density_graph, intensity_windows, note_colors, star_power_sections, note_chart, chord_data)) = parse_notes_chart(&chart_path) {
                                song.total_notes = Some(total_notes);
                                song.note_density = Some(note_density);
                                song.dragonforce_percent = Some(dragonforce_percent);
                                song.density_graph = Some(density_graph);
                                song.intensity_windows = Some(intensity_windows);
                                song.note_colors = Some(note_colors);
                                song.star_power_sections = Some(star_power_sections);
                                song.note_chart = Some(note_chart);
                                song.chord_data = Some(chord_data);
                                song.chart_file_type = Some("chart".to_string());
                                println!("Chart stats: {} notes, {:.1} notes/5sec, {:.1}% DragonForce",
                                    total_notes, note_density, dragonforce_percent);
                            }
                        } else if mid_path.exists() {
                            println!("Found notes.mid at: {:?}", mid_path);
                            if let Ok((total_notes, note_density, dragonforce_percent, density_graph, intensity_windows, note_colors, star_power_sections, note_chart, chord_data)) = parse_notes_mid(&mid_path) {
                                song.total_notes = Some(total_notes);
                                song.note_density = Some(note_density);
                                song.dragonforce_percent = Some(dragonforce_percent);
                                song.density_graph = Some(density_graph);
                                song.intensity_windows = Some(intensity_windows);
                                song.note_colors = Some(note_colors);
                                song.star_power_sections = Some(star_power_sections);
                                song.note_chart = Some(note_chart);
                                song.chord_data = Some(chord_data);
                                song.chart_file_type = Some("mid".to_string());
                                println!("MIDI stats: {} notes, {:.1} notes/5sec, {:.1}% DragonForce",
                                    total_notes, note_density, dragonforce_percent);
                            }
                        }
                        
                        songs.push(song);
                    }
                    Err(e) => {
                        eprintln!("Failed to parse {:?}: {}", ini_path, e);
                    }
                }
            }
            // Recursively scan subdirectories
            scan_directory(&path, songs)?;
        }
    }

    Ok(())
}

fn parse_song_ini(path: &PathBuf) -> Result<Song, String> {
    let content = fs::read_to_string(path)
        .map_err(|e| format!("Failed to read song.ini: {}", e))?;

    let mut song = Song {
        name: String::from("Unknown"),
        artist: String::from("Unknown"),
        album: None,
        genre: None,
        year: None,
        charter: None,
        song_length: None,
        diff_guitar: None,
        diff_guitar_coop: None,
        diff_rhythm: None,
        diff_bass: None,
        diff_drums: None,
        diff_drums_real: None,
        diff_keys: None,
        diff_guitarghl: None,
        diff_guitar_coop_ghl: None,
        diff_rhythm_ghl: None,
        diff_bassghl: None,
        diff_vocals: None,
        pro_drums: None,
        five_lane_drums: None,
        modchart: None,
        plays: None,
        best_score: None,
        best_percentage: None,
        best_stars: None,
        best_difficulty: None,
        best_instrument: None,
        note_density: None,
        total_notes: None,
        dragonforce_percent: None,
        density_graph: None,
        intensity_windows: None,
        note_colors: None,
        star_power_sections: None,
        note_chart: None,
        chord_data: None,
        chart_file_type: None,
    };

    for line in content.lines() {
        let line = line.trim();
        if line.is_empty() || line.starts_with('[') || line.starts_with(';') {
            continue;
        }

        if let Some((key, value)) = line.split_once('=') {
            let key = key.trim().to_lowercase();
            let value = value.trim();

            match key.as_str() {
                "name" => song.name = value.to_string(),
                "artist" => song.artist = value.to_string(),
                "album" => song.album = Some(value.to_string()),
                "genre" => song.genre = Some(value.to_string()),
                "year" => song.year = Some(value.to_string()),
                "charter" => song.charter = Some(value.to_string()),
                "song_length" => song.song_length = value.parse().ok(),
                "diff_guitar" => song.diff_guitar = value.parse().ok(),
                "diff_guitar_coop" => song.diff_guitar_coop = value.parse().ok(),
                "diff_rhythm" => song.diff_rhythm = value.parse().ok(),
                "diff_bass" => song.diff_bass = value.parse().ok(),
                "diff_drums" => song.diff_drums = value.parse().ok(),
                "diff_drums_real" => song.diff_drums_real = value.parse().ok(),
                "diff_keys" => song.diff_keys = value.parse().ok(),
                "diff_guitarghl" => song.diff_guitarghl = value.parse().ok(),
                "diff_guitar_coop_ghl" => song.diff_guitar_coop_ghl = value.parse().ok(),
                "diff_rhythm_ghl" => song.diff_rhythm_ghl = value.parse().ok(),
                "diff_bassghl" => song.diff_bassghl = value.parse().ok(),
                "diff_vocals" => song.diff_vocals = value.parse().ok(),
                "pro_drums" => song.pro_drums = parse_bool(value),
                "five_lane_drums" => song.five_lane_drums = parse_bool(value),
                "modchart" => song.modchart = parse_bool(value),
                _ => {}
            }
        }
    }

    Ok(song)
}


fn parse_notes_mid(path: &PathBuf) -> Result<(u32, f32, f32, Vec<f32>, Vec<bool>, Vec<u32>, Vec<(u32, u32)>, Vec<(u32, u32)>, Vec<u32>), String> {
    let data = fs::read(path)
        .map_err(|e| format!("Failed to read MIDI file: {}", e))?;
    
    let smf = Smf::parse(&data)
        .map_err(|e| format!("Failed to parse MIDI: {}", e))?;
    
    // Get ticks per beat from MIDI header
    let ticks_per_beat = match smf.header.timing {
        midly::Timing::Metrical(tpb) => tpb.as_int() as f32,
        _ => 480.0, // Default fallback
    };
    
    // Clone Hero MIDI note mappings for PART GUITAR (Expert difficulty)
    // Expert: MIDI notes 96-100 (Green, Red, Yellow, Blue, Orange)
    #[allow(dead_code)]
    const EXPERT_GREEN: u8 = 96;
    #[allow(dead_code)]
    const EXPERT_RED: u8 = 97;
    #[allow(dead_code)]
    const EXPERT_YELLOW: u8 = 98;
    #[allow(dead_code)]
    const EXPERT_BLUE: u8 = 99;
    #[allow(dead_code)]
    const EXPERT_ORANGE: u8 = 100;
    const STAR_POWER: u8 = 116; // Star power phrases
    
    let mut bpm: f32 = 120.0; // Default BPM
    let mut note_ticks: Vec<u32> = Vec::new();
    let mut note_colors: Vec<u32> = vec![0, 0, 0, 0, 0];
    let mut star_power_sections: Vec<(u32, u32)> = Vec::new();
    let mut note_chart: Vec<(u32, u32)> = Vec::new();
    let mut current_tick: u32;
    
    // Track note-on events with their start times
    let mut active_notes: HashMap<u8, u32> = HashMap::new();
    let mut active_sp_start: Option<u32> = None;
    
    // Process tracks to find PART GUITAR
    // In Clone Hero MIDI files, tracks have names like "PART GUITAR", "PART DRUMS", etc.
    let mut guitar_track_idx = None;
    
    for (track_idx, track) in smf.tracks.iter().enumerate() {
        // Look for track name in first few events
        for event in track.iter().take(10) {
            if let TrackEventKind::Meta(midly::MetaMessage::TrackName(name)) = &event.kind {
                let track_name = String::from_utf8_lossy(name).to_uppercase();
                println!("Track {}: {}", track_idx, track_name);
                
                if track_name.contains("PART GUITAR") || track_name.contains("PART_GUITAR") {
                    guitar_track_idx = Some(track_idx);
                    println!("Found PART GUITAR at track {}", track_idx);
                    break;
                }
            }
        }
        
        if guitar_track_idx.is_some() {
            break;
        }
    }
    
    // If no named track found, fall back to counting expert notes
    let best_track_idx = if let Some(idx) = guitar_track_idx {
        idx
    } else {
        println!("No PART GUITAR track name found, using note count fallback");
        let mut best_idx = 0;
        let mut max_expert_notes = 0;
        
        for (track_idx, track) in smf.tracks.iter().enumerate() {
            let mut expert_note_count = 0;
            let mut tick = 0u32;
            
            for event in track.iter() {
                tick += event.delta.as_int();
                
                if let TrackEventKind::Midi { message, .. } = event.kind {
                    if let MidiMessage::NoteOn { key, vel } = message {
                        let note = key.as_int();
                        let velocity = vel.as_int();
                        
                        if velocity > 0 && note >= EXPERT_GREEN && note <= EXPERT_ORANGE {
                            expert_note_count += 1;
                        }
                    }
                }
            }
            
            if expert_note_count > max_expert_notes {
                max_expert_notes = expert_note_count;
                best_idx = track_idx;
            }
        }
        
        println!("Best track by note count: {} with {} notes", best_idx, max_expert_notes);
        best_idx
    };
    
    println!("Using track {} for PART GUITAR", best_track_idx);
    
    // Get BPM from track 0 (usually contains tempo info)
    if smf.tracks.len() > 0 {
        for event in smf.tracks[0].iter() {
            if let TrackEventKind::Meta(midly::MetaMessage::Tempo(tempo)) = event.kind {
                let us_per_quarter = tempo.as_int();
                bpm = 60_000_000.0 / us_per_quarter as f32;
                break;
            }
        }
    }
    
    // Now process only the best track
    current_tick = 0;
    
    for event in smf.tracks[best_track_idx].iter() {
        current_tick += event.delta.as_int();
            
        match event.kind {
            TrackEventKind::Midi { message, .. } => {
                    match message {
                        MidiMessage::NoteOn { key, vel } => {
                            let note = key.as_int();
                            let velocity = vel.as_int();
                            
                            if velocity > 0 {
                                // Note On
                                if note >= EXPERT_GREEN && note <= EXPERT_ORANGE {
                                    let color = (note - EXPERT_GREEN) as u32;
                                    note_ticks.push(current_tick);
                                    note_colors[color as usize] += 1;
                                    note_chart.push((current_tick, color));
                                    active_notes.insert(note, current_tick);
                                } else if note == STAR_POWER {
                                    active_sp_start = Some(current_tick);
                                }
                            } else {
                                // Note On with velocity 0 is actually Note Off
                                if note == STAR_POWER {
                                    if let Some(start) = active_sp_start {
                                        star_power_sections.push((start, current_tick));
                                        active_sp_start = None;
                                    }
                                }
                                active_notes.remove(&note);
                            }
                        }
                        MidiMessage::NoteOff { key, .. } => {
                            let note = key.as_int();
                            
                            if note == STAR_POWER {
                                if let Some(start) = active_sp_start {
                                    star_power_sections.push((start, current_tick));
                                    active_sp_start = None;
                                }
                            }
                            active_notes.remove(&note);
                        }
                        _ => {}
                    }
                }
                _ => {}
            }
        }
    
    if note_ticks.is_empty() {
        return Ok((0, 0.0, 0.0, Vec::new(), Vec::new(), vec![0, 0, 0, 0, 0], Vec::new(), Vec::new(), Vec::new()));
    }
    
    note_ticks.sort_unstable();
    note_chart.sort_by_key(|&(tick, _)| tick);
    
    let total_notes = note_ticks.len() as u32;
    let last_note_tick = *note_ticks.last().unwrap();
    
    // Calculate duration using MIDI ticks and tempo
    let beats = last_note_tick as f32 / ticks_per_beat;
    let duration_seconds = (beats / bpm) * 60.0;
    
    let note_density = if duration_seconds > 0.0 {
        (total_notes as f32 / duration_seconds) * 5.0
    } else {
        0.0
    };
    
    const DRAGONFORCE_THRESHOLD_NPS: f32 = 12.0;
    const WINDOW_SIZE_SECONDS: f32 = 1.0;
    let window_size_ticks = (ticks_per_beat * (bpm / 60.0) * WINDOW_SIZE_SECONDS) as u32;
    
    let mut dragonforce_windows = 0;
    let mut total_windows = 0;
    let mut density_graph: Vec<f32> = Vec::new();
    let mut intensity_windows: Vec<bool> = Vec::new();
    let mut chord_data: Vec<u32> = Vec::new();
    
    let mut current_window_tick = 0u32;
    let mut note_index = 0usize;
    let mut chart_index = 0usize;
    
    while current_window_tick < last_note_tick {
        let window_end = current_window_tick + window_size_ticks;
        
        let mut notes_in_window = 0;
        while note_index < note_ticks.len() && note_ticks[note_index] < window_end {
            if note_ticks[note_index] >= current_window_tick {
                notes_in_window += 1;
            }
            note_index += 1;
        }
        
        note_index = note_ticks.iter().position(|&t| t >= current_window_tick).unwrap_or(note_ticks.len());
        
        // Calculate chord density
        let mut max_simultaneous = 0u32;
        let chord_threshold = 50;
        
        while chart_index < note_chart.len() && note_chart[chart_index].0 < window_end {
            if note_chart[chart_index].0 >= current_window_tick {
                let base_tick = note_chart[chart_index].0;
                let mut simultaneous = 1u32;
                
                for i in (chart_index + 1)..note_chart.len() {
                    if note_chart[i].0 <= base_tick + chord_threshold {
                        simultaneous += 1;
                    } else {
                        break;
                    }
                }
                
                if simultaneous > max_simultaneous {
                    max_simultaneous = simultaneous;
                }
            }
            chart_index += 1;
        }
        
        chart_index = note_chart.iter().position(|&(t, _)| t >= current_window_tick).unwrap_or(note_chart.len());
        chord_data.push(max_simultaneous);
        
        let nps_in_window = notes_in_window as f32 / WINDOW_SIZE_SECONDS;
        density_graph.push(nps_in_window);
        
        let is_intense = nps_in_window >= DRAGONFORCE_THRESHOLD_NPS;
        intensity_windows.push(is_intense);
        
        if is_intense {
            dragonforce_windows += 1;
        }
        
        total_windows += 1;
        current_window_tick += window_size_ticks;
    }
    
    let dragonforce_percent = if total_windows > 0 {
        (dragonforce_windows as f32 / total_windows as f32) * 100.0
    } else {
        0.0
    };
    
    Ok((total_notes, note_density, dragonforce_percent, density_graph, intensity_windows, note_colors, star_power_sections, note_chart, chord_data))
}


fn parse_bool(value: &str) -> Option<bool> {
    match value.to_lowercase().as_str() {
        "true" | "1" | "yes" => Some(true),
        "false" | "0" | "no" => Some(false),
        _ => None,
    }
}

fn parse_notes_chart(path: &PathBuf) -> Result<(u32, f32, f32, Vec<f32>, Vec<bool>, Vec<u32>, Vec<(u32, u32)>, Vec<(u32, u32)>, Vec<u32>), String> {
    let content = fs::read_to_string(path)
        .map_err(|e| format!("Failed to read notes.chart: {}", e))?;

    let mut resolution: f32 = 192.0;
    let mut bpm: f32 = 120.0;
    let mut note_ticks: Vec<u32> = Vec::new();
    let mut note_colors: Vec<u32> = vec![0, 0, 0, 0, 0];
    let mut star_power_sections: Vec<(u32, u32)> = Vec::new();
    let mut note_chart: Vec<(u32, u32)> = Vec::new();
    let mut in_song_section = false;
    let mut in_sync_track = false;
    let mut in_expert_single = false;

    for line in content.lines() {
        let line = line.trim();
        
        if line.starts_with('[') {
            in_song_section = line == "[Song]";
            in_sync_track = line == "[SyncTrack]";
            in_expert_single = line == "[ExpertSingle]";
            continue;
        }

        if in_song_section && line.starts_with("Resolution") {
            if let Some(value) = line.split('=').nth(1) {
                if let Ok(res) = value.trim().parse::<f32>() {
                    resolution = res;
                }
            }
        }

        if in_sync_track && line.contains("= B ") {
            if let Some(bpm_part) = line.split("= B ").nth(1) {
                if let Ok(millibpm) = bpm_part.trim().parse::<u32>() {
                    bpm = millibpm as f32 / 1000.0;
                }
            }
        }

        if in_expert_single {
            if line.contains("= N ") {
                if let Some(tick_str) = line.split('=').next() {
                    if let Ok(tick) = tick_str.trim().parse::<u32>() {
                        note_ticks.push(tick);
                        
                        if let Some(note_part) = line.split("= N ").nth(1) {
                            if let Some(track_str) = note_part.split_whitespace().next() {
                                if let Ok(track) = track_str.parse::<u32>() {
                                    if track < 5 {
                                        note_colors[track as usize] += 1;
                                        note_chart.push((tick, track));
                                    }
                                }
                            }
                        }
                    }
                }
            }
            
            if line.contains("= S ") {
                if let Some(tick_str) = line.split('=').next() {
                    if let Ok(start_tick) = tick_str.trim().parse::<u32>() {
                        if let Some(sp_part) = line.split("= S ").nth(1) {
                            let parts: Vec<&str> = sp_part.split_whitespace().collect();
                            if parts.len() >= 2 {
                                if let Ok(length) = parts[1].parse::<u32>() {
                                    let end_tick = start_tick + length;
                                    star_power_sections.push((start_tick, end_tick));
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if note_ticks.is_empty() {
        return Ok((0, 0.0, 0.0, Vec::new(), Vec::new(), vec![0, 0, 0, 0, 0], Vec::new(), Vec::new(), Vec::new()));
    }

    note_ticks.sort_unstable();
    note_chart.sort_by_key(|&(tick, _)| tick);
    
    let total_notes = note_ticks.len() as u32;
    let last_note_tick = *note_ticks.last().unwrap();

    let duration_seconds = (last_note_tick as f32 / resolution) * (60.0 / bpm);
    
    let note_density = if duration_seconds > 0.0 {
        (total_notes as f32 / duration_seconds) * 5.0
    } else {
        0.0
    };

    const DRAGONFORCE_THRESHOLD_NPS: f32 = 12.0;
    const WINDOW_SIZE_SECONDS: f32 = 1.0;
    let window_size_ticks = (resolution * (bpm / 60.0) * WINDOW_SIZE_SECONDS) as u32;
    
    let mut dragonforce_windows = 0;
    let mut total_windows = 0;
    let mut density_graph: Vec<f32> = Vec::new();
    let mut intensity_windows: Vec<bool> = Vec::new();
    let mut chord_data: Vec<u32> = Vec::new();
    
    let mut current_tick = 0u32;
    let mut note_index = 0usize;
    let mut chart_index = 0usize;
    
    while current_tick < last_note_tick {
        let window_end = current_tick + window_size_ticks;
        
        let mut notes_in_window = 0;
        while note_index < note_ticks.len() && note_ticks[note_index] < window_end {
            if note_ticks[note_index] >= current_tick {
                notes_in_window += 1;
            }
            note_index += 1;
        }
        
        note_index = note_ticks.iter().position(|&t| t >= current_tick).unwrap_or(note_ticks.len());
        
        // Calculate chord density for this window
        let mut max_simultaneous = 0u32;
        let chord_threshold = 50; // Notes within 50 ticks are considered simultaneous
        
        while chart_index < note_chart.len() && note_chart[chart_index].0 < window_end {
            if note_chart[chart_index].0 >= current_tick {
                let base_tick = note_chart[chart_index].0;
                let mut simultaneous = 1u32;
                
                // Count notes within threshold
                for i in (chart_index + 1)..note_chart.len() {
                    if note_chart[i].0 <= base_tick + chord_threshold {
                        simultaneous += 1;
                    } else {
                        break;
                    }
                }
                
                if simultaneous > max_simultaneous {
                    max_simultaneous = simultaneous;
                }
            }
            chart_index += 1;
        }
        
        chart_index = note_chart.iter().position(|&(t, _)| t >= current_tick).unwrap_or(note_chart.len());
        chord_data.push(max_simultaneous);
        
        let nps_in_window = notes_in_window as f32 / WINDOW_SIZE_SECONDS;
        density_graph.push(nps_in_window);
        
        let is_intense = nps_in_window >= DRAGONFORCE_THRESHOLD_NPS;
        intensity_windows.push(is_intense);
        
        if is_intense {
            dragonforce_windows += 1;
        }
        
        total_windows += 1;
        current_tick += window_size_ticks;
    }
    
    let dragonforce_percent = if total_windows > 0 {
        (dragonforce_windows as f32 / total_windows as f32) * 100.0
    } else {
        0.0
    };

    Ok((total_notes, note_density, dragonforce_percent, density_graph, intensity_windows, note_colors, star_power_sections, note_chart, chord_data))
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![scan_songs, load_scores])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
