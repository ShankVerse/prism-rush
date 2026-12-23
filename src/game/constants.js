import {
  Flame,
  Shield,
  Calendar,
  Skull,
  Puzzle,
  Music,
  Sliders,
} from 'lucide-react';

export const KEY_MAP = ['1', '2', '3', '4', 'Q', 'W', 'E', 'R', 'A', 'S', 'D', 'F', 'Z', 'X', 'C', 'V'];
export const FEVER_DURATION_MS = 6000;
export const PLAYER_STORAGE_KEY = 'prism_rush_handle_v1';
export const TUTORIAL_STORAGE_KEY = 'prism_rush_tutorial_seen_v1';

export const MODE_OPTIONS = [
  { id: 'blitz', label: 'Blitz', desc: 'Time Attack (30s / 60s / 90s) · Golden prisms add +2s', icon: Flame, ranked: true },
  { id: 'survival', label: 'Survival', desc: 'Endless Chaos · 3 lives, Clutch Mode & Boss Waves', icon: Shield, ranked: true },
  { id: 'daily', label: 'Daily', desc: 'Deterministic Daily Seed · Same board for everyone', icon: Calendar, ranked: true },
  { id: 'one_life', label: 'One Life', desc: 'Sudden Death · 1 life, 2× base score multiplier', icon: Skull, ranked: true },
  { id: 'puzzle', label: 'Puzzle', desc: '60s micro-objectives · Clear targets for +150 bonus', icon: Puzzle, ranked: true },
  { id: 'rhythm', label: 'Rhythm', desc: 'BPM beat-synced spawns · Chain beat streaks', icon: Music, ranked: true },
  { id: 'practice', label: 'Practice', desc: 'Adaptive pace · Scales to your reflexes (unranked)', icon: Sliders, ranked: false },
];

export const BLITZ_DURATIONS = [
  { id: 30000, label: '30s' },
  { id: 60000, label: '60s' },
  { id: 90000, label: '90s' },
];

export const RHYTHM_DIFFICULTIES = [
  { id: 'chill', label: '96 BPM', bpm: 96 },
  { id: 'groove', label: '120 BPM', bpm: 120 },
  { id: 'hyper', label: '144 BPM', bpm: 144 },
];

// Evolution Tiers: Normal -> Charged -> Overloaded -> Legendary
export const EVOLUTION_TIERS = [
  { tier: 0, label: 'Normal', short: '', mult: 1.0, ttlScale: 1.0, feverBonus: 0 },
  { tier: 1, label: 'Charged', short: 'II', mult: 1.5, ttlScale: 0.9, feverBonus: 4 },
  { tier: 2, label: 'Overloaded', short: 'III', mult: 2.2, ttlScale: 0.8, feverBonus: 8 },
  { tier: 3, label: 'Legendary', short: '★', mult: 3.2, ttlScale: 0.72, feverBonus: 14 },
];

// Dynamic Events
export const DYNAMIC_EVENTS = [
  { id: 'grid_rotation', label: 'Grid Rotation', desc: 'Board rotated 90°!', durationMs: 7500 },
  { id: 'color_distortion', label: 'Color Distortion', desc: 'Chromatic shift — trust the glyphs!', durationMs: 7500 },
  { id: 'position_swap', label: 'Position Swap', desc: 'Active prisms shuffled!', durationMs: 3200 },
  { id: 'double_spawn', label: 'Double Spawn', desc: 'Twin prisms incoming!', durationMs: 7000 },
  { id: 'time_warp', label: 'Time Warp', desc: 'Prism decay slowed 40%!', durationMs: 7000 },
  { id: 'golden_rush', label: 'Golden Rush', desc: 'High Golden Prism chance!', durationMs: 6500 },
  { id: 'void_invasion', label: 'Void Invasion', desc: 'Extra Void Shards — watch your taps!', durationMs: 6500 },
];

// Puzzle Rush micro-objectives
export const PUZZLE_OBJECTIVES = [
  { id: 'hit_echo', label: 'Hit 5 Echo Prisms', kind: 'echo', target: 5, bonus: 160 },
  { id: 'hit_perfect', label: 'Land 4 PERFECT Hits', kind: 'perfect', target: 4, bonus: 180 },
  { id: 'hit_gold', label: 'Collect 3 Golden Prisms', kind: 'gold', target: 3, bonus: 170 },
  { id: 'hit_nova', label: 'Trigger 2 Nova / Chrono Prisms', kind: 'special', target: 2, bonus: 190 },
  { id: 'combo_8', label: 'Reach an 8x Combo Streak', kind: 'combo', target: 8, bonus: 160 },
];

// Boss definitions (Multi-phase encounters)
export const BOSS_PHASES = [
  { name: 'Aether Sentinel', maxHp: 6, reward: 260 },
  { name: 'Chrono Weaver', maxHp: 8, reward: 360 },
  { name: 'Prism Sovereign', maxHp: 10, reward: 500 },
];

export function evaluateHitTiming(lifeRatio) {
  if (lifeRatio >= 0.56 && lifeRatio <= 0.84) {
    return { label: 'PERFECT', mult: 1.5, tone: 'gold', feverBonus: 3 };
  }
  if (lifeRatio >= 0.3 && lifeRatio < 0.56 || lifeRatio > 0.84) {
    return { label: 'GREAT', mult: 1.2, tone: 'hit', feverBonus: 1 };
  }
  return { label: 'GOOD', mult: 1.0, tone: 'hit', feverBonus: 0 };
}

export function getFusionMatch(prevSpecial, currentKind) {
  if (!prevSpecial || !currentKind) return null;
  const pair = [prevSpecial, currentKind].sort().join('+');
  if (pair === 'echo+nova') {
    return { id: 'nova_echo', label: 'FUSION: PULSE SURGE!', bonus: 120, feverGain: 28, timeBonus: 0 };
  }
  if (pair === 'chrono+gold') {
    return { id: 'chrono_gold', label: 'FUSION: SOLAR FREEZE! +3.5s', bonus: 140, feverGain: 15, timeBonus: 3500 };
  }
  if (pair === 'chrono+nova') {
    return { id: 'nova_chrono', label: 'FUSION: TIME NOVA! +2.5s', bonus: 150, feverGain: 20, timeBonus: 2500 };
  }
  return null;
}
