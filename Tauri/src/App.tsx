import React, { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";

interface InstrumentScore {
  difficulty: string;
  percentage: number;
  stars: number;
  score: number;
}

interface SongScore {
  Title: string;
  Artist: string;
  Album?: string;
  Genre?: string;
  Year?: string;
  Charter?: string;
  Playlist?: string;
  songlength: number;
  plays: number;
  instruments: Record<string, InstrumentScore>;
}

interface Song {
  name: string;
  artist: string;
  album?: string;
  genre?: string;
  year?: string;
  charter?: string;
  song_length?: number;
  diff_guitar?: number;
  diff_guitar_coop?: number;
  diff_rhythm?: number;
  diff_bass?: number;
  diff_drums?: number;
  diff_drums_real?: number;
  diff_keys?: number;
  diff_guitarghl?: number;
  diff_guitar_coop_ghl?: number;
  diff_rhythm_ghl?: number;
  diff_bassghl?: number;
  diff_vocals?: number;
  pro_drums?: boolean;
  five_lane_drums?: boolean;
  modchart?: boolean;
  plays?: number;
  best_score?: number;
  best_percentage?: number;
  best_stars?: number;
  best_difficulty?: string;
  best_instrument?: string;
  note_density?: number;
  total_notes?: number;
  dragonforce_percent?: number;
  density_graph?: number[];
  intensity_windows?: boolean[];
  note_colors?: number[]; // [green, red, yellow, blue, orange]
  star_power_sections?: [number, number][]; // Array of [start_tick, end_tick]
  note_chart?: [number, number][]; // Array of [tick, color] for each note
  chord_data?: number[]; // Max simultaneous notes at each second
  chart_file_type?: string; // Type of chart file parsed: "chart" or "mid"
}

type SortField = "name" | "artist" | "plays" | "score" | "density" | "percentage";
type SortDirection = "asc" | "desc";

// Visualization Components
interface DensityTimeSeriesProps {
  data: number[];
}

function DensityTimeSeries({ data }: DensityTimeSeriesProps) {
  const maxDensity = Math.max(...data, 5); // At least 5 for scale
  const width = 800;
  const height = 200;
  const padding = 40;
  
  const xScale = (width - padding * 2) / (data.length - 1 || 1);
  const yScale = (height - padding * 2) / maxDensity;
  
  // Create SVG path
  const points = data.map((value, index) => {
    const x = padding + index * xScale;
    const y = height - padding - value * yScale;
    return `${x},${y}`;
  }).join(' ');
  
  // Create area path (filled)
  const areaPath = `M ${padding},${height - padding} L ${points} L ${width - padding},${height - padding} Z`;
  
  // Create line path
  const linePath = `M ${points}`;
  
  // Threshold line for DragonForce level (12 NPS)
  const thresholdY = height - padding - 12 * yScale;
  
  return (
    <div className="chart-container">
      <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {/* Grid lines */}
        {[0, 1, 2, 3, 4, 5].map((tick) => {
          const y = height - padding - tick * yScale;
          return (
            <g key={tick}>
              <line
                x1={padding}
                y1={y}
                x2={width - padding}
                y2={y}
                stroke="#e0e0e0"
                strokeWidth="1"
              />
              <text x={padding - 10} y={y + 4} fontSize="12" fill="#666" textAnchor="end">
                {tick}
              </text>
            </g>
          );
        })}
        
        {/* DragonForce threshold line */}
        <line
          x1={padding}
          y1={thresholdY}
          x2={width - padding}
          y2={thresholdY}
          stroke="#ff4757"
          strokeWidth="2"
          strokeDasharray="5,5"
        />
        <text x={width - padding + 5} y={thresholdY + 4} fontSize="11" fill="#ff4757">
          DragonForce (12 NPS)
        </text>
        
        {/* Area under curve */}
        <path
          d={areaPath}
          fill="url(#gradient)"
          opacity="0.3"
        />
        
        {/* Line */}
        <path
          d={linePath}
          fill="none"
          stroke="#667eea"
          strokeWidth="2"
        />
        
        {/* Axes */}
        <line
          x1={padding}
          y1={height - padding}
          x2={width - padding}
          y2={height - padding}
          stroke="#333"
          strokeWidth="2"
        />
        <line
          x1={padding}
          y1={padding}
          x2={padding}
          y2={height - padding}
          stroke="#333"
          strokeWidth="2"
        />
        
        {/* Labels */}
        <text x={width / 2} y={height - 10} fontSize="14" fill="#666" textAnchor="middle">
          Time (seconds)
        </text>
        <text
          x={15}
          y={height / 2}
          fontSize="14"
          fill="#666"
          textAnchor="middle"
          transform={`rotate(-90, 15, ${height / 2})`}
        >
          Notes per Second
        </text>
        
        {/* Gradient definition */}
        <defs>
          <linearGradient id="gradient" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#667eea" stopOpacity="0.8" />
            <stop offset="100%" stopColor="#667eea" stopOpacity="0.1" />
          </linearGradient>
        </defs>
      </svg>
      
      <div className="chart-stats">
        <span>Peak: {Math.max(...data).toFixed(1)} NPS</span>
        <span>Average: {(data.reduce((a, b) => a + b, 0) / data.length).toFixed(1)} NPS</span>
        <span>Duration: {data.length}s</span>
      </div>
    </div>
  );
}

interface IntensityHeatmapProps {
  data: boolean[];
  densityData: number[];
}

function IntensityHeatmap({ data, densityData }: IntensityHeatmapProps) {
  const cellWidth = 12;
  const cellHeight = 20;
  const cellsPerRow = 60; // 60 seconds per row = 1 minute rows
  const numRows = Math.ceil(data.length / cellsPerRow);
  
  const width = cellsPerRow * cellWidth + 100;
  const height = numRows * cellHeight + 60;
  
  // Get color based on density value
  const getColor = (index: number) => {
    const density = densityData[index] || 0;
    if (density >= 15) return '#ff4757'; // Extreme
    if (density >= 12) return '#ff6348'; // DragonForce level
    if (density >= 8) return '#ffa502'; // High
    if (density >= 5) return '#ffdd59'; // Moderate
    if (density >= 2) return '#a8e6cf'; // Light
    return '#dfe6e9'; // Very light / no notes
  };
  
  return (
    <div className="heatmap-container">
      <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {/* Title and legend */}
        <text x={10} y={20} fontSize="12" fill="#666" fontWeight="600">
          Each cell = 1 second
        </text>
        
        {/* Time markers every minute */}
        {Array.from({ length: numRows + 1 }).map((_, rowIndex) => {
          const minutes = rowIndex;
          const y = 40 + rowIndex * cellHeight;
          return (
            <text key={rowIndex} x={5} y={y + cellHeight / 2 + 4} fontSize="10" fill="#999">
              {minutes}m
            </text>
          );
        })}
        
        {/* Heatmap cells */}
        {data.map((isIntense, index) => {
          const row = Math.floor(index / cellsPerRow);
          const col = index % cellsPerRow;
          const x = 50 + col * cellWidth;
          const y = 40 + row * cellHeight;
          
          return (
            <rect
              key={index}
              x={x}
              y={y}
              width={cellWidth - 1}
              height={cellHeight - 1}
              fill={getColor(index)}
              stroke="none"
            >
              <title>{`${index}s: ${densityData[index]?.toFixed(1) || 0} NPS`}</title>
            </rect>
          );
        })}
        
        {/* Second markers every 10 seconds */}
        {Array.from({ length: Math.ceil(cellsPerRow / 10) + 1 }).map((_, tickIndex) => {
          const seconds = tickIndex * 10;
          if (seconds > cellsPerRow) return null;
          const x = 50 + seconds * cellWidth;
          return (
            <text key={tickIndex} x={x} y={35} fontSize="9" fill="#999" textAnchor="middle">
              {seconds}s
            </text>
          );
        })}
      </svg>
      
      {/* Legend */}
      <div className="heatmap-legend">
        <div className="legend-item">
          <div className="legend-color" style={{ background: '#dfe6e9' }}></div>
          <span>Chill (&lt;2)</span>
        </div>
        <div className="legend-item">
          <div className="legend-color" style={{ background: '#a8e6cf' }}></div>
          <span>Light (2-5)</span>
        </div>
        <div className="legend-item">
          <div className="legend-color" style={{ background: '#ffdd59' }}></div>
          <span>Moderate (5-8)</span>
        </div>
        <div className="legend-item">
          <div className="legend-color" style={{ background: '#ffa502' }}></div>
          <span>High (8-12)</span>
        </div>
        <div className="legend-item">
          <div className="legend-color" style={{ background: '#ff6348' }}></div>
          <span>DragonForce (12-15)</span>
        </div>
        <div className="legend-item">
          <div className="legend-color" style={{ background: '#ff4757' }}></div>
          <span>Extreme (15+)</span>
        </div>
      </div>
    </div>
  );
}

interface NoteDistributionProps {
  data: number[]; // [green, red, yellow, blue, orange]
}

function NoteDistribution({ data }: NoteDistributionProps) {
  const colors = ['#22c55e', '#ef4444', '#eab308', '#3b82f6', '#f97316'];
  const labels = ['Green', 'Red', 'Yellow', 'Blue', 'Orange'];
  const total = data.reduce((a, b) => a + b, 0);
  
  if (total === 0) {
    return <div>No note data available</div>;
  }
  
  const percentages = data.map(count => (count / total) * 100);
  
  return (
    <div className="note-distribution">
      <div className="pie-chart-container">
        <svg width="300" height="300" viewBox="0 0 300 300">
          <g transform="translate(150, 150)">
            {(() => {
              let currentAngle = -90; // Start at top
              return data.map((count, index) => {
                const percentage = percentages[index];
                const angle = (percentage / 100) * 360;
                const startAngle = currentAngle;
                const endAngle = currentAngle + angle;
                currentAngle = endAngle;
                
                // Calculate arc path
                const startRad = (startAngle * Math.PI) / 180;
                const endRad = (endAngle * Math.PI) / 180;
                const radius = 120;
                
                const x1 = Math.cos(startRad) * radius;
                const y1 = Math.sin(startRad) * radius;
                const x2 = Math.cos(endRad) * radius;
                const y2 = Math.sin(endRad) * radius;
                
                const largeArcFlag = angle > 180 ? 1 : 0;
                
                const pathData = [
                  `M 0 0`,
                  `L ${x1} ${y1}`,
                  `A ${radius} ${radius} 0 ${largeArcFlag} 1 ${x2} ${y2}`,
                  `Z`
                ].join(' ');
                
                return (
                  <path
                    key={index}
                    d={pathData}
                    fill={colors[index]}
                    stroke="white"
                    strokeWidth="2"
                  >
                    <title>{`${labels[index]}: ${count} (${percentage.toFixed(1)}%)`}</title>
                  </path>
                );
              });
            })()}
          </g>
        </svg>
      </div>
      
      <div className="distribution-legend">
        {data.map((count, index) => (
          <div key={index} className="distribution-item">
            <div 
              className="distribution-color" 
              style={{ background: colors[index] }}
            ></div>
            <span className="distribution-label">{labels[index]}</span>
            <span className="distribution-value">
              {count} ({percentages[index].toFixed(1)}%)
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

interface StarPowerVisualizationProps {
  sections: [number, number][]; // Array of [start_tick, end_tick]
  resolution: number;
  bpm: number;
  totalTicks: number;
}

function StarPowerVisualization({ sections, resolution, bpm, totalTicks }: StarPowerVisualizationProps) {
  if (sections.length === 0) {
    return (
      <div className="no-data">
        <p>No star power sections found in this chart</p>
      </div>
    );
  }
  
  const width = 800;
  const height = 100;
  const padding = 40;
  
  // Convert ticks to seconds
  const tickToSecond = (tick: number) => (tick / resolution) * (60 / bpm);
  const totalSeconds = tickToSecond(totalTicks);
  const xScale = (width - padding * 2) / totalSeconds;
  
  return (
    <div className="star-power-viz">
      <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {/* Timeline background */}
        <rect
          x={padding}
          y={20}
          width={width - padding * 2}
          height={40}
          fill="#f0f0f0"
          stroke="#ddd"
          strokeWidth="1"
          rx="4"
        />
        
        {/* Star power sections */}
        {sections.map(([startTick, endTick], index) => {
          const startSec = tickToSecond(startTick);
          const endSec = tickToSecond(endTick);
          const x = padding + startSec * xScale;
          const sectionWidth = (endSec - startSec) * xScale;
          
          return (
            <g key={index}>
              <rect
                x={x}
                y={20}
                width={sectionWidth}
                height={40}
                fill="url(#starGradient)"
                stroke="#fbbf24"
                strokeWidth="2"
                rx="4"
              >
                <title>
                  Star Power: {startSec.toFixed(1)}s - {endSec.toFixed(1)}s 
                  (Duration: {(endSec - startSec).toFixed(1)}s)
                </title>
              </rect>
              {/* Star icon in the middle of section */}
              <text
                x={x + sectionWidth / 2}
                y={45}
                fontSize="20"
                textAnchor="middle"
                fill="#fbbf24"
              >
                ⭐
              </text>
            </g>
          );
        })}
        
        {/* Time markers */}
        {Array.from({ length: Math.ceil(totalSeconds / 30) + 1 }).map((_, i) => {
          const seconds = i * 30;
          if (seconds > totalSeconds) return null;
          const x = padding + seconds * xScale;
          return (
            <g key={i}>
              <line
                x1={x}
                y1={20}
                x2={x}
                y2={65}
                stroke="#999"
                strokeWidth="1"
                strokeDasharray="2,2"
              />
              <text x={x} y={80} fontSize="11" fill="#666" textAnchor="middle">
                {seconds}s
              </text>
            </g>
          );
        })}
        
        {/* Gradient definition */}
        <defs>
          <linearGradient id="starGradient" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#fef3c7" />
            <stop offset="100%" stopColor="#fbbf24" />
          </linearGradient>
        </defs>
      </svg>
      
      <div className="sp-stats">
        <span>{sections.length} star power sections</span>
        <span>
          Total SP time: {sections.reduce((sum, [start, end]) => 
            sum + (tickToSecond(end) - tickToSecond(start)), 0
          ).toFixed(1)}s
        </span>
      </div>
    </div>
  );
}

interface ChartPreviewProps {
  noteChart: [number, number][]; // Array of [tick, color]
  resolution: number;
  bpm: number;
  totalTicks: number;
}

function ChartPreview({ noteChart, resolution, bpm, totalTicks }: ChartPreviewProps) {
  if (noteChart.length === 0) {
    return (
      <div className="no-data">
        <p>No note chart data available</p>
      </div>
    );
  }
  
  const width = 800;
  const height = 150;
  const padding = 40;
  const laneHeight = 20;
  const laneSpacing = 4;
  
  const colors = ['#22c55e', '#ef4444', '#eab308', '#3b82f6', '#f97316'];
  const labels = ['Green', 'Red', 'Yellow', 'Blue', 'Orange'];
  
  // Convert ticks to seconds
  const tickToSecond = (tick: number) => (tick / resolution) * (60 / bpm);
  const totalSeconds = tickToSecond(totalTicks);
  const xScale = (width - padding * 2) / totalSeconds;
  
  // Calculate lane Y positions
  const getLaneY = (lane: number) => {
    return padding + lane * (laneHeight + laneSpacing);
  };
  
  return (
    <div className="chart-preview">
      <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {/* Lane backgrounds */}
        {[0, 1, 2, 3, 4].map((lane) => (
          <rect
            key={`lane-${lane}`}
            x={padding}
            y={getLaneY(lane)}
            width={width - padding * 2}
            height={laneHeight}
            fill="#f8f9fa"
            stroke="#ddd"
            strokeWidth="1"
            rx="2"
          />
        ))}
        
        {/* Lane labels */}
        {labels.map((label, lane) => (
          <text
            key={`label-${lane}`}
            x={padding - 5}
            y={getLaneY(lane) + laneHeight / 2 + 4}
            fontSize="10"
            fill={colors[lane]}
            textAnchor="end"
            fontWeight="600"
          >
            {label[0]}
          </text>
        ))}
        
        {/* Notes */}
        {noteChart.map(([tick, color], index) => {
          const second = tickToSecond(tick);
          const x = padding + second * xScale;
          const y = getLaneY(color);
          
          return (
            <circle
              key={index}
              cx={x}
              cy={y + laneHeight / 2}
              r="3"
              fill={colors[color]}
              stroke="white"
              strokeWidth="0.5"
            >
              <title>{`${labels[color]} note at ${second.toFixed(2)}s`}</title>
            </circle>
          );
        })}
        
        {/* Time markers every 10 seconds */}
        {Array.from({ length: Math.ceil(totalSeconds / 10) + 1 }).map((_, i) => {
          const seconds = i * 10;
          if (seconds > totalSeconds) return null;
          const x = padding + seconds * xScale;
          return (
            <g key={i}>
              <line
                x1={x}
                y1={padding}
                x2={x}
                y2={padding + 5 * (laneHeight + laneSpacing) - laneSpacing}
                stroke="#ccc"
                strokeWidth="1"
                strokeDasharray="2,2"
              />
              <text x={x} y={padding - 10} fontSize="9" fill="#999" textAnchor="middle">
                {seconds}s
              </text>
            </g>
          );
        })}
      </svg>
      
      <div className="chart-preview-info">
        <p>Horizontal scrollable view • Each dot is a note • Hover for details</p>
      </div>
    </div>
  );
}

interface ChordDensityTimelineProps {
  chordData: number[]; // Max simultaneous notes at each second
  densityData: number[]; // Notes per second
}

function ChordDensityTimeline({ chordData, densityData }: ChordDensityTimelineProps) {
  if (!chordData || chordData.length === 0) {
    return (
      <div className="no-data">
        <p>No chord data available</p>
      </div>
    );
  }
  
  const width = 800;
  const height = 200;
  const padding = 40;
  
  const maxChordSize = Math.max(...chordData, 1);
  const xScale = (width - padding * 2) / (chordData.length - 1 || 1);
  const yScale = (height - padding * 2) / 5; // Max 5 notes in a chord
  
  return (
    <div className="chart-container">
      <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {/* Grid lines */}
        {[1, 2, 3, 4, 5].map((tick) => {
          const y = height - padding - tick * yScale;
          return (
            <g key={tick}>
              <line
                x1={padding}
                y1={y}
                x2={width - padding}
                y2={y}
                stroke="#e0e0e0"
                strokeWidth="1"
              />
              <text x={padding - 10} y={y + 4} fontSize="12" fill="#666" textAnchor="end">
                {tick}
              </text>
            </g>
          );
        })}
        
        {/* Bars showing chord size */}
        {chordData.map((chordSize, index) => {
          const x = padding + index * xScale;
          const barHeight = chordSize * yScale;
          const y = height - padding - barHeight;
          
          // Color based on chord size
          let color = '#94a3b8'; // Single note (gray)
          if (chordSize >= 5) color = '#dc2626'; // 5-note chord (red)
          else if (chordSize >= 4) color = '#ea580c'; // 4-note chord (orange)
          else if (chordSize >= 3) color = '#f59e0b'; // 3-note chord (yellow)
          else if (chordSize >= 2) color = '#3b82f6'; // 2-note chord (blue)
          
          return (
            <rect
              key={index}
              x={x - 1}
              y={y}
              width={2}
              height={barHeight}
              fill={color}
            >
              <title>{`${index}s: ${chordSize} note${chordSize !== 1 ? 's' : ''} at once`}</title>
            </rect>
          );
        })}
        
        {/* Axes */}
        <line x1={padding} y1={height - padding} x2={width - padding} y2={height - padding} stroke="#333" strokeWidth="2" />
        <line x1={padding} y1={padding} x2={padding} y2={height - padding} stroke="#333" strokeWidth="2" />
        
        {/* Labels */}
        <text x={width / 2} y={height - 10} fontSize="14" fill="#666" textAnchor="middle">
          Time (seconds)
        </text>
        <text
          x={15}
          y={height / 2}
          fontSize="14"
          fill="#666"
          textAnchor="middle"
          transform={`rotate(-90, 15, ${height / 2})`}
        >
          Notes at Once
        </text>
      </svg>
      
      <div className="chart-stats">
        <span>Single Notes: {chordData.filter(c => c === 1).length}s</span>
        <span>2-Note Chords: {chordData.filter(c => c === 2).length}s</span>
        <span>3+ Note Chords: {chordData.filter(c => c >= 3).length}s</span>
      </div>
    </div>
  );
}

interface DifficultyProgressionProps {
  densityData: number[]; // Notes per second
  chordData?: number[]; // Chord data if available
}

function DifficultyProgression({ densityData, chordData }: DifficultyProgressionProps) {
  const sectionSize = 30; // 30-second sections
  const numSections = Math.ceil(densityData.length / sectionSize);
  
  const sections = [];
  for (let i = 0; i < numSections; i++) {
    const start = i * sectionSize;
    const end = Math.min(start + sectionSize, densityData.length);
    const sectionDensity = densityData.slice(start, end);
    
    const avgDensity = sectionDensity.reduce((a, b) => a + b, 0) / sectionDensity.length;
    const maxDensity = Math.max(...sectionDensity);
    
    let avgChords = 0;
    if (chordData) {
      const sectionChords = chordData.slice(start, end);
      avgChords = sectionChords.reduce((a, b) => a + b, 0) / sectionChords.length;
    }
    
    // Calculate difficulty score (0-10)
    const densityScore = Math.min(avgDensity / 2, 5); // Max 5 points from density
    const peakScore = Math.min(maxDensity / 4, 3); // Max 3 points from peaks
    const chordScore = Math.min(avgChords / 2, 2); // Max 2 points from chords
    const difficulty = Math.min(densityScore + peakScore + chordScore, 10);
    
    sections.push({
      index: i,
      startTime: start,
      endTime: end,
      avgDensity,
      maxDensity,
      avgChords,
      difficulty
    });
  }
  
  const width = 800;
  const height = 250;
  const padding = 40;
  const barWidth = (width - padding * 2) / numSections - 4;
  
  // Get difficulty color
  const getDifficultyColor = (diff: number) => {
    if (diff >= 8) return '#dc2626'; // Extreme
    if (diff >= 6) return '#f97316'; // Hard
    if (diff >= 4) return '#f59e0b'; // Medium
    if (diff >= 2) return '#3b82f6'; // Easy
    return '#94a3b8'; // Very Easy
  };
  
  const getDifficultyLabel = (diff: number) => {
    if (diff >= 8) return 'Extreme';
    if (diff >= 6) return 'Hard';
    if (diff >= 4) return 'Medium';
    if (diff >= 2) return 'Easy';
    return 'Very Easy';
  };
  
  return (
    <div className="chart-container">
      <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {/* Grid lines */}
        {[0, 2, 4, 6, 8, 10].map((tick) => {
          const y = height - padding - (tick / 10) * (height - padding * 2);
          return (
            <g key={tick}>
              <line
                x1={padding}
                y1={y}
                x2={width - padding}
                y2={y}
                stroke="#e0e0e0"
                strokeWidth="1"
              />
              <text x={padding - 10} y={y + 4} fontSize="12" fill="#666" textAnchor="end">
                {tick}
              </text>
            </g>
          );
        })}
        
        {/* Difficulty bars */}
        {sections.map((section) => {
          const x = padding + section.index * (barWidth + 4);
          const barHeight = (section.difficulty / 10) * (height - padding * 2);
          const y = height - padding - barHeight;
          const color = getDifficultyColor(section.difficulty);
          
          return (
            <rect
              key={section.index}
              x={x}
              y={y}
              width={barWidth}
              height={barHeight}
              fill={color}
              stroke="white"
              strokeWidth="1"
              rx="2"
            >
              <title>
                {`Section ${section.index + 1} (${section.startTime}-${section.endTime}s)
Difficulty: ${section.difficulty.toFixed(1)}/10 (${getDifficultyLabel(section.difficulty)})
Avg Density: ${section.avgDensity.toFixed(1)} NPS
Peak: ${section.maxDensity.toFixed(1)} NPS${chordData ? `
Avg Chord Size: ${section.avgChords.toFixed(1)}` : ''}`}
              </title>
            </rect>
          );
        })}
        
        {/* Section labels */}
        {sections.map((section) => {
          if (section.index % 2 === 0) { // Only show every other label
            const x = padding + section.index * (barWidth + 4) + barWidth / 2;
            return (
              <text
                key={`label-${section.index}`}
                x={x}
                y={height - 10}
                fontSize="10"
                fill="#666"
                textAnchor="middle"
              >
                {section.startTime}s
              </text>
            );
          }
          return null;
        })}
        
        {/* Axes */}
        <line x1={padding} y1={height - padding} x2={width - padding} y2={height - padding} stroke="#333" strokeWidth="2" />
        <line x1={padding} y1={padding} x2={padding} y2={height - padding} stroke="#333" strokeWidth="2" />
        
        {/* Labels */}
        <text x={width / 2} y={height - 25} fontSize="14" fill="#666" textAnchor="middle">
          Song Progress (30-second sections)
        </text>
        <text
          x={15}
          y={height / 2}
          fontSize="14"
          fill="#666"
          textAnchor="middle"
          transform={`rotate(-90, 15, ${height / 2})`}
        >
          Difficulty (0-10)
        </text>
      </svg>
      
      <div className="difficulty-legend">
        <div className="legend-item">
          <div className="legend-color" style={{ background: '#94a3b8' }}></div>
          <span>Very Easy (0-2)</span>
        </div>
        <div className="legend-item">
          <div className="legend-color" style={{ background: '#3b82f6' }}></div>
          <span>Easy (2-4)</span>
        </div>
        <div className="legend-item">
          <div className="legend-color" style={{ background: '#f59e0b' }}></div>
          <span>Medium (4-6)</span>
        </div>
        <div className="legend-item">
          <div className="legend-color" style={{ background: '#f97316' }}></div>
          <span>Hard (6-8)</span>
        </div>
        <div className="legend-item">
          <div className="legend-color" style={{ background: '#dc2626' }}></div>
          <span>Extreme (8-10)</span>
        </div>
      </div>
    </div>
  );
}

interface MiniIntensityBarProps {
  densityData: number[];
  maxSamples?: number;
}

function MiniIntensityBar({ densityData, maxSamples = 60 }: MiniIntensityBarProps) {
  // Downsample if needed
  const step = Math.ceil(densityData.length / maxSamples);
  const sampledData = densityData.filter((_, i) => i % step === 0).slice(0, maxSamples);
  
  const getColor = (density: number) => {
    if (density >= 15) return '#ff4757';
    if (density >= 12) return '#ff6348';
    if (density >= 8) return '#ffa502';
    if (density >= 5) return '#ffdd59';
    if (density >= 2) return '#a8e6cf';
    return '#475569';
  };
  
  return (
    <div className="mini-intensity-bar">
      {sampledData.map((density, index) => (
        <div
          key={index}
          className="mini-bar-segment"
          style={{
            background: getColor(density),
            height: '4px',
            flex: 1,
          }}
          title={`${density.toFixed(1)} NPS`}
        />
      ))}
    </div>
  );
}

interface InteractiveChartProps {
  song: Song;
  onClose: () => void;
}

function InteractiveChart({ song, onClose }: InteractiveChartProps) {
  const scrollContainerRef = React.useRef<HTMLDivElement>(null);
  
  React.useEffect(() => {
    // Scroll to bottom on mount (start of song)
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
    }
  }, []);

  if (!song.note_chart || song.note_chart.length === 0) {
    return (
      <div className="modal-overlay" onClick={onClose}>
        <div className="modal-content interactive-chart-modal" onClick={(e) => e.stopPropagation()}>
          <button className="modal-close" onClick={onClose}>✕</button>
          <div className="no-data">
            <h3>No Chart Data Available</h3>
            <p>This song doesn't have note chart data to display.</p>
          </div>
        </div>
      </div>
    );
  }

  const colors = ['#22c55e', '#ef4444', '#eab308', '#3b82f6', '#f97316'];
  const labels = ['Green', 'Red', 'Yellow', 'Blue', 'Orange'];
  
  // Calculate note positions - 200 pixels per second for better spacing
  const PIXELS_PER_SECOND = 200;
  const resolution = 192;
  const bpm = 120;
  
  // Convert ticks to seconds, then to pixels
  const tickToPixel = (tick: number) => {
    const beats = tick / resolution;
    const seconds = (beats / bpm) * 60.0;
    return seconds * PIXELS_PER_SECOND;
  };
  
  const maxTick = Math.max(...song.note_chart.map(([tick]) => tick));
  const chartHeight = tickToPixel(maxTick) + 500; // Extra space at top
  
  // Group notes by exact tick - in .chart format, simultaneous notes have the EXACT same tick
  const notesByTick = new Map<number, Array<[number, number]>>();
  
  song.note_chart.forEach(([tick, color]) => {
    if (!notesByTick.has(tick)) {
      notesByTick.set(tick, []);
    }
    // Only add if this color doesn't already exist at this tick (prevent duplicates)
    const notesAtTick = notesByTick.get(tick)!;
    if (!notesAtTick.some(([, c]) => c === color)) {
      notesAtTick.push([tick, color]);
    }
  });
  
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content interactive-chart-modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose}>✕</button>
        
        <div className="interactive-chart-header">
          <h2>{song.name}</h2>
          <p className="artist">{song.artist}</p>
          <div className="chart-legend">
            {labels.map((label, i) => (
              <span key={i} className="legend-lane" style={{ color: colors[i] }}>
                <span className="legend-dot" style={{ background: colors[i] }}></span>
                {label}
              </span>
            ))}
          </div>
        </div>
        
        <div className="interactive-chart-container" ref={scrollContainerRef}>
          <div className="note-highway" style={{ height: `${chartHeight}px` }}>
            {/* Fret lanes */}
            {[0, 1, 2, 3, 4].map((lane) => (
              <div key={lane} className="fret-lane" style={{ left: `${lane * 20}%` }}>
                <div className="lane-divider" />
              </div>
            ))}
            
            {/* Beat lines every beat (every resolution ticks) */}
            {Array.from({ length: Math.ceil(maxTick / resolution) + 1 }).map((_, i) => {
              const tick = i * resolution;
              const y = tickToPixel(tick);
              const isMeasure = i % 4 === 0; // Every 4 beats is a measure
              const beatNumber = i + 1;
              
              return (
                <div
                  key={`beat-${i}`}
                  className={`beat-line ${isMeasure ? 'measure-line' : ''}`}
                  style={{ bottom: `${y}px` }}
                >
                  {isMeasure && (
                    <span className="beat-number">{beatNumber}</span>
                  )}
                </div>
              );
            })}
            
            {/* Notes - render each note directly */}
            {Array.from(notesByTick.entries()).map(([tick, notes]) => {
              const isChord = notes.length > 1;
              
              return notes.map(([noteTick, color]) => {
                const y = tickToPixel(noteTick);
                const x = color * 20 + 10; // Center in lane (20% per lane)
                
                return (
                  <div
                    key={`${noteTick}-${color}`}
                    className={`note ${isChord ? 'chord-note' : ''}`}
                    style={{
                      bottom: `${y}px`,
                      left: `${x}%`,
                      background: colors[color],
                      boxShadow: `0 0 15px ${colors[color]}, 0 0 30px ${colors[color]}`,
                    }}
                    title={`${labels[color]} - ${(y / PIXELS_PER_SECOND).toFixed(2)}s (tick ${noteTick})`}
                  />
                );
              });
            })}
            
            {/* Star power sections */}
            {song.star_power_sections && song.star_power_sections.map(([startTick, endTick], idx) => {
              const startY = tickToPixel(startTick);
              const endY = tickToPixel(endTick);
              const height = endY - startY;
              
              return (
                <div
                  key={`sp-${idx}`}
                  className="star-power-section"
                  style={{
                    bottom: `${startY}px`,
                    height: `${height}px`,
                  }}
                >
                  <div className="sp-icon">⭐</div>
                </div>
              );
            })}
            
            {/* Strike line at bottom (fixed position) */}
            <div className="strikeline">
              <div className="strikeline-glow" />
            </div>
          </div>
        </div>
        
        <div className="interactive-chart-footer">
          <p>💡 Scroll down to progress through the song • Notes flow from bottom to top</p>
          <p>Total Notes: {song.total_notes?.toLocaleString()} • Duration: {song.density_graph ? `${song.density_graph.length}s` : 'N/A'}</p>
        </div>
      </div>
    </div>
  );
}

function App() {
  const [songs, setSongs] = useState<Song[]>([]);
  const [scores, setScores] = useState<Record<string, SongScore>>({});
  const [loading, setLoading] = useState(false);
  const [hasScanned, setHasScanned] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [sortField, setSortField] = useState<SortField>("name");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const [selectedSong, setSelectedSong] = useState<Song | null>(null);
  const [interactiveChartSong, setInteractiveChartSong] = useState<Song | null>(null);

  const selectSongsFolder = async () => {
    console.log("Opening folder picker...");
    const selected = await open({
      directory: true,
      multiple: false,
      title: "Select Clone Hero Songs Folder",
    });

    console.log("Selected folder:", selected);

    if (selected) {
      setLoading(true);
      setHasScanned(true);
      console.log("Starting scan...");
      try {
        console.log("Invoking scan_songs with path:", selected);
        const songList = await invoke<Song[]>("scan_songs", {
          folderPath: selected,
        });
        console.log("Scan complete! Found songs:", songList.length);
        console.log("First few songs:", songList.slice(0, 3));
        setSongs(songList);
      } catch (error) {
        console.error("Error scanning songs:", error);
        alert(`Error scanning songs: ${error}`);
      } finally {
        setLoading(false);
      }
    } else {
      console.log("No folder selected");
    }
  };

  const selectScoresFile = async () => {
    const selected = await open({
      directory: false,
      multiple: false,
      title: "Select scores.json File",
      filters: [
        {
          name: "JSON",
          extensions: ["json"],
        },
      ],
    });

    if (selected) {
      setLoading(true);
      try {
        const scoreData = await invoke<Record<string, SongScore>>(
          "load_scores",
          {
            scoresPath: selected,
          }
        );
        setScores(scoreData);
        
        // Merge scores into songs
        setSongs(prevSongs => prevSongs.map(song => {
          // Try to find matching score by name and artist
          const matchingScore = Object.values(scoreData).find(
            score => 
              score.Title.toLowerCase() === song.name.toLowerCase() &&
              score.Artist.toLowerCase() === song.artist.toLowerCase()
          );
          
          if (matchingScore) {
            // Find the best score across all instruments
            let bestScore = 0;
            let bestPercentage = 0;
            let bestStars = 0;
            let bestDifficulty = "";
            let bestInstrument = "";
            
            Object.entries(matchingScore.instruments).forEach(([instrument, data]) => {
              if (data.score > bestScore) {
                bestScore = data.score;
                bestPercentage = data.percentage;
                bestStars = data.stars;
                bestDifficulty = data.difficulty;
                bestInstrument = instrument;
              }
            });
            
            return {
              ...song,
              plays: matchingScore.plays,
              best_score: bestScore,
              best_percentage: bestPercentage,
              best_stars: bestStars,
              best_difficulty: bestDifficulty,
              best_instrument: bestInstrument,
            };
          }
          
          return song;
        }));
      } catch (error) {
        console.error("Error loading scores:", error);
        alert(`Error: ${error}`);
      }
      setLoading(false);
    }
  };

  const filteredSongs = songs.filter(
    (song) =>
      song.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      song.artist.toLowerCase().includes(searchTerm.toLowerCase()) ||
      song.album?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      song.genre?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const sortedSongs = [...filteredSongs].sort((a, b) => {
    let aVal: any;
    let bVal: any;

    switch (sortField) {
      case "name":
        aVal = a.name.toLowerCase();
        bVal = b.name.toLowerCase();
        break;
      case "artist":
        aVal = a.artist.toLowerCase();
        bVal = b.artist.toLowerCase();
        break;
      case "plays":
        aVal = a.plays ?? 0;
        bVal = b.plays ?? 0;
        break;
      case "score":
        aVal = a.best_score ?? 0;
        bVal = b.best_score ?? 0;
        break;
      case "density":
        aVal = a.note_density ?? 0;
        bVal = b.note_density ?? 0;
        break;
      case "percentage":
        aVal = a.best_percentage ?? 0;
        bVal = b.best_percentage ?? 0;
        break;
    }

    if (aVal < bVal) return sortDirection === "asc" ? -1 : 1;
    if (aVal > bVal) return sortDirection === "asc" ? 1 : -1;
    return 0;
  });

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  };

  const formatTime = (ms?: number) => {
    if (!ms) return "N/A";
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds.toString().padStart(2, "0")}`;
  };

  return (
    <div className="container">
      <header>
        <h1>🎸 Rhythm Game Analyzer</h1>
        <div className="button-group">
          <button onClick={selectSongsFolder} disabled={loading}>
            📁 Select Songs Folder
          </button>
          <button onClick={selectScoresFile} disabled={loading || songs.length === 0}>
            📊 Load Scores (scores.json)
          </button>
        </div>
      </header>

      {loading && <div className="loading">Loading...</div>}

      {songs.length > 0 && (
        <>
          <div className="search-section">
            <input
              type="text"
              placeholder="🔍 Search songs by name, artist, album..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="search-input"
            />
          </div>

          <div className="sort-buttons">
            <button 
              onClick={() => handleSort("name")}
              className={sortField === "name" ? "active" : ""}
            >
              Name {sortField === "name" && (sortDirection === "asc" ? "↑" : "↓")}
            </button>
            <button 
              onClick={() => handleSort("artist")}
              className={sortField === "artist" ? "active" : ""}
            >
              Artist {sortField === "artist" && (sortDirection === "asc" ? "↑" : "↓")}
            </button>
            <button 
              onClick={() => handleSort("plays")}
              className={sortField === "plays" ? "active" : ""}
            >
              Plays {sortField === "plays" && (sortDirection === "asc" ? "↑" : "↓")}
            </button>
            <button 
              onClick={() => handleSort("score")}
              className={sortField === "score" ? "active" : ""}
            >
              Score {sortField === "score" && (sortDirection === "asc" ? "↑" : "↓")}
            </button>
            <button 
              onClick={() => handleSort("percentage")}
              className={sortField === "percentage" ? "active" : ""}
            >
              Accuracy {sortField === "percentage" && (sortDirection === "asc" ? "↑" : "↓")}
            </button>
            <button 
              onClick={() => handleSort("density")}
              className={sortField === "density" ? "active" : ""}
            >
              Density {sortField === "density" && (sortDirection === "asc" ? "↑" : "↓")}
            </button>
          </div>

          <div className="stats">
            <p>
              Showing {sortedSongs.length} of {songs.length} songs
              {Object.keys(scores).length > 0 && ` • ${Object.keys(scores).length} scores loaded`}
            </p>
          </div>

          <div className="songs-grid">
            {sortedSongs.map((song, index) => (
              <div 
                key={index} 
                className="song-card" 
                onClick={() => setSelectedSong(song)}
              >
                <h3>{song.name}</h3>
                <p className="artist">{song.artist}</p>
                
                {/* Card preview with prominent percentage */}
                <div className="card-stats-layout">
                  <div className="card-preview-left">
                    {song.note_density !== undefined && song.note_density > 0 && (
                      <span className="preview-stat">
                        ⚡ {song.note_density.toFixed(1)}
                      </span>
                    )}
                    {song.dragonforce_percent !== undefined && song.dragonforce_percent > 0 && (
                      <span className="preview-stat dragonforce-preview">
                        🔥 {song.dragonforce_percent.toFixed(0)}%
                      </span>
                    )}
                    {song.plays !== undefined && song.plays > 0 && (
                      <span className="preview-stat">
                        ▶️ {song.plays}
                      </span>
                    )}
                    {song.best_score !== undefined && song.best_score > 0 && (
                      <span className="preview-stat">
                        🏆 {(song.best_score / 1000).toFixed(0)}k
                      </span>
                    )}
                  </div>
                  
                  {song.best_percentage !== undefined && song.best_percentage > 0 && (
                    <div className={`card-percentage ${
                      song.best_percentage >= 90 ? 'excellent' :
                      song.best_percentage >= 80 ? 'good' :
                      song.best_percentage >= 70 ? 'okay' : 'poor'
                    }`}>
                      <div className="percentage-value">{song.best_percentage}%</div>
                      <div className="percentage-label">accuracy</div>
                    </div>
                  )}
                </div>

                {/* Mini intensity visualization */}
                {song.density_graph && song.density_graph.length > 0 && (
                  <MiniIntensityBar densityData={song.density_graph} />
                )}

                <div className="card-actions">
                  <p className="click-hint">Click for details →</p>
                  {song.note_chart && song.note_chart.length > 0 && (
                    <button 
                      className="interactive-chart-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        setInteractiveChartSong(song);
                      }}
                    >
                      🎸 View Interactive Chart
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {!loading && songs.length === 0 && (
        <div className="empty-state" style={{ textAlign: "center" }}>
          {!hasScanned ? (
            <>
              <p>👆 Select a folder containing Clone Hero songs to get started</p>
              <p style={{ marginTop: "1rem", fontSize: "0.9rem", color: "#666" }}>
                After scanning songs, you can optionally load a scores.json file exported from Clone Hero
              </p>
            </>
          ) : (
            <>
              <p>❌ No songs found in the selected folder</p>
              <p style={{ marginTop: "1rem", fontSize: "0.9rem", color: "#666" }}>
                Make sure your folder contains subdirectories with <strong>song.ini</strong> files (lowercase).
              </p>
              <p style={{ marginTop: "0.5rem", fontSize: "0.9rem", color: "#666" }}>
                Expected structure:
              </p>
              <pre style={{ 
                marginTop: "0.5rem", 
                padding: "1rem", 
                background: "rgba(0,0,0,0.3)", 
                borderRadius: "8px",
                textAlign: "left",
                fontSize: "0.85rem"
              }}>
{`Songs/
├── Artist - Song Name/
│   ├── song.ini  ← Must be lowercase!
│   ├── notes.chart
│   └── song.ogg`}
              </pre>
              <button 
                onClick={selectSongsFolder}
                style={{ marginTop: "1rem" }}
              >
                📁 Try Another Folder
              </button>
            </>
          )}
        </div>
      )}

      {/* Song Insights Modal */}
      {selectedSong && (
        <div className="modal-overlay" onClick={() => setSelectedSong(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close" onClick={() => setSelectedSong(null)}>
              ✕
            </button>
            
            <div className="insights-layout">
              {/* Left Sidebar - Metadata */}
              <div className="insights-sidebar">
                <h2>{selectedSong.name}</h2>
                <h3>{selectedSong.artist}</h3>
                
                {selectedSong.note_chart && selectedSong.note_chart.length > 0 && (
                  <button 
                    className="interactive-chart-btn-sidebar"
                    onClick={() => {
                      setInteractiveChartSong(selectedSong);
                      setSelectedSong(null);
                    }}
                  >
                    🎸 View Interactive Chart
                  </button>
                )}
                
                <div className="metadata-section">
                  <h4>📀 Song Info</h4>
                  {selectedSong.album && <p><strong>Album:</strong> {selectedSong.album}</p>}
                  {selectedSong.genre && <p><strong>Genre:</strong> {selectedSong.genre}</p>}
                  {selectedSong.year && <p><strong>Year:</strong> {selectedSong.year}</p>}
                  {selectedSong.charter && <p><strong>Charter:</strong> {selectedSong.charter}</p>}
                  {selectedSong.song_length && (
                    <p><strong>Length:</strong> {Math.floor(selectedSong.song_length / 60000)}:{String(Math.floor((selectedSong.song_length % 60000) / 1000)).padStart(2, '0')}</p>
                  )}
                  {selectedSong.chart_file_type && (
                    <p><strong>Chart File:</strong> notes.{selectedSong.chart_file_type}</p>
                  )}
                </div>

                <div className="metadata-section">
                  <h4>🎸 Difficulties</h4>
                  {selectedSong.diff_guitar !== undefined && selectedSong.diff_guitar >= 0 && (
                    <p><strong>Guitar:</strong> {selectedSong.diff_guitar}</p>
                  )}
                  {selectedSong.diff_bass !== undefined && selectedSong.diff_bass >= 0 && (
                    <p><strong>Bass:</strong> {selectedSong.diff_bass}</p>
                  )}
                  {selectedSong.diff_drums !== undefined && selectedSong.diff_drums >= 0 && (
                    <p><strong>Drums:</strong> {selectedSong.diff_drums}</p>
                  )}
                  {selectedSong.diff_keys !== undefined && selectedSong.diff_keys >= 0 && (
                    <p><strong>Keys:</strong> {selectedSong.diff_keys}</p>
                  )}
                  {selectedSong.diff_vocals !== undefined && selectedSong.diff_vocals >= 0 && (
                    <p><strong>Vocals:</strong> {selectedSong.diff_vocals}</p>
                  )}
                </div>

                {(selectedSong.total_notes !== undefined || selectedSong.note_density !== undefined || selectedSong.dragonforce_percent !== undefined) && (
                  <div className="metadata-section">
                    <h4>📊 Chart Analysis</h4>
                    {selectedSong.total_notes !== undefined && selectedSong.total_notes > 0 && (
                      <p><strong>Total Notes:</strong> {selectedSong.total_notes.toLocaleString()}</p>
                    )}
                    {selectedSong.note_density !== undefined && selectedSong.note_density > 0 && (
                      <p>
                        <strong>Note Density:</strong> {selectedSong.note_density.toFixed(1)} notes/5sec
                        <span className="intensity-label">
                          {selectedSong.note_density < 5 && " (Chill)"}
                          {selectedSong.note_density >= 5 && selectedSong.note_density < 10 && " (Moderate)"}
                          {selectedSong.note_density >= 10 && selectedSong.note_density < 15 && " (Intense)"}
                          {selectedSong.note_density >= 15 && " (Extreme)"}
                        </span>
                      </p>
                    )}
                    {selectedSong.dragonforce_percent !== undefined && selectedSong.dragonforce_percent > 0 && (
                      <p className="dragonforce-stat">
                        <strong>🔥 DragonForce %:</strong> {selectedSong.dragonforce_percent.toFixed(1)}%
                      </p>
                    )}
                  </div>
                )}

                {selectedSong.plays !== undefined && selectedSong.plays > 0 && (
                  <div className="metadata-section">
                    <h4>🏆 Your Performance</h4>
                    <p><strong>Plays:</strong> {selectedSong.plays}</p>
                    {selectedSong.best_score !== undefined && selectedSong.best_score > 0 && (
                      <>
                        <p><strong>Best Score:</strong> {selectedSong.best_score.toLocaleString()}</p>
                        {selectedSong.best_percentage !== undefined && (
                          <p><strong>Accuracy:</strong> {selectedSong.best_percentage}%</p>
                        )}
                        {selectedSong.best_stars !== undefined && (
                          <p><strong>Stars:</strong> {"⭐".repeat(selectedSong.best_stars)}</p>
                        )}
                        {selectedSong.best_instrument && selectedSong.best_difficulty && (
                          <p><strong>Best on:</strong> {selectedSong.best_instrument} ({selectedSong.best_difficulty})</p>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Right Side - Visualizations */}
              <div className="insights-main">
                {selectedSong.density_graph && selectedSong.density_graph.length > 0 ? (
                  <>
                    <div className="visualization">
                      <h3>📈 Note Density Over Time</h3>
                      <p className="viz-subtitle">Notes per second throughout the song</p>
                      <DensityTimeSeries data={selectedSong.density_graph} />
                    </div>

                    {selectedSong.star_power_sections && selectedSong.star_power_sections.length > 0 && (
                      <div className="visualization">
                        <h3>⭐ Star Power Sections</h3>
                        <p className="viz-subtitle">
                          Timeline showing when star power phrases appear
                        </p>
                        <StarPowerVisualization 
                          sections={selectedSong.star_power_sections}
                          resolution={192}
                          bpm={120}
                          totalTicks={selectedSong.density_graph.length * 192}
                        />
                      </div>
                    )}

                    <div className="visualization">
                      <h3>🎸 Chart Preview</h3>
                      <p className="viz-subtitle">
                        Visual representation of the note highway
                      </p>
                      <ChartPreview 
                        noteChart={selectedSong.note_chart || []}
                        resolution={192}
                        bpm={120}
                        totalTicks={selectedSong.density_graph.length * 192}
                      />
                    </div>

                    {selectedSong.chord_data && selectedSong.chord_data.length > 0 && (
                      <div className="visualization">
                        <h3>🎯 Chord Density Timeline</h3>
                        <p className="viz-subtitle">
                          Shows when you're hitting chords vs single notes
                        </p>
                        <ChordDensityTimeline 
                          chordData={selectedSong.chord_data}
                          densityData={selectedSong.density_graph}
                        />
                      </div>
                    )}

                    <div className="visualization">
                      <h3>📊 Difficulty Progression</h3>
                      <p className="viz-subtitle">
                        How difficulty ramps up throughout the song
                      </p>
                      <DifficultyProgression 
                        densityData={selectedSong.density_graph}
                        chordData={selectedSong.chord_data}
                      />
                    </div>


                    <div className="visualization">
                      <h3>🔥 Intensity Heatmap</h3>
                      <p className="viz-subtitle">
                        Red sections = intense (12+ notes/sec), Green = chill
                      </p>
                      <IntensityHeatmap 
                        data={selectedSong.intensity_windows || []} 
                        densityData={selectedSong.density_graph}
                      />
                    </div>

                    {selectedSong.note_colors && selectedSong.note_colors.length === 5 && (
                      <div className="visualization">
                        <h3>🎨 Note Distribution</h3>
                        <p className="viz-subtitle">
                          Breakdown of notes by color/fret
                        </p>
                        <NoteDistribution data={selectedSong.note_colors} />
                      </div>
                    )}
                  </>
                ) : (
                  <div className="visualization-placeholder">
                    <h3>📊 No Chart Data</h3>
                    <p>This song doesn't have a notes.chart file with visualization data.</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Chart Modal */}
      {interactiveChartSong && (
        <InteractiveChart 
          song={interactiveChartSong} 
          onClose={() => setInteractiveChartSong(null)} 
        />
      )}
    </div>
  );
}

export default App;
