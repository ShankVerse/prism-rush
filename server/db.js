import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isVercel = process.env.VERCEL === '1';
const dataDir = isVercel ? '/tmp' : path.join(__dirname, '..', 'data');
const dbPath = path.join(dataDir, 'game.db');

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

export const db = new DatabaseSync(dbPath);

// Enable WAL mode & foreign keys for reliability
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

// Initialize schema
db.exec(`
  CREATE TABLE IF NOT EXISTS players (
    id TEXT PRIMARY KEY,
    handle TEXT NOT NULL UNIQUE COLLATE NOCASE,
    avatar TEXT NOT NULL DEFAULT '💎',
    accent TEXT NOT NULL DEFAULT '#38bdf8',
    sound_enabled INTEGER NOT NULL DEFAULT 1,
    music_volume REAL NOT NULL DEFAULT 0.65,
    sfx_volume REAL NOT NULL DEFAULT 0.85,
    key_hints INTEGER NOT NULL DEFAULT 1,
    motion_enabled INTEGER NOT NULL DEFAULT 1,
    theme TEXT NOT NULL DEFAULT 'aurora',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    last_seen_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS scores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    player_id TEXT NOT NULL,
    mode TEXT NOT NULL CHECK (mode IN ('blitz', 'survival', 'daily', 'one_life', 'puzzle', 'rhythm')),
    score INTEGER NOT NULL CHECK (score >= 0),
    max_combo INTEGER NOT NULL DEFAULT 0,
    prisms_hit INTEGER NOT NULL DEFAULT 0,
    misses INTEGER NOT NULL DEFAULT 0,
    accuracy REAL NOT NULL DEFAULT 100,
    fever_count INTEGER NOT NULL DEFAULT 0,
    duration_ms INTEGER NOT NULL DEFAULT 0,
    challenge_date TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_scores_mode_score ON scores(mode, score DESC, created_at ASC);
  CREATE INDEX IF NOT EXISTS idx_scores_daily ON scores(mode, challenge_date, score DESC);
  CREATE INDEX IF NOT EXISTS idx_scores_player ON scores(player_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS achievements (
    player_id TEXT NOT NULL,
    code TEXT NOT NULL,
    unlocked_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (player_id, code),
    FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
  );
`);

// Safe migrations for existing local databases
const playerCols = db.prepare('PRAGMA table_info(players)').all().map((c) => c.name);
if (!playerCols.includes('music_volume')) {
  db.exec('ALTER TABLE players ADD COLUMN music_volume REAL NOT NULL DEFAULT 0.65;');
}
if (!playerCols.includes('sfx_volume')) {
  db.exec('ALTER TABLE players ADD COLUMN sfx_volume REAL NOT NULL DEFAULT 0.85;');
}

const scoresSchema = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='scores'").get();
if (scoresSchema?.sql && !scoresSchema.sql.includes('one_life')) {
  db.exec('BEGIN;');
  try {
    db.exec(`
      CREATE TABLE scores_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        player_id TEXT NOT NULL,
        mode TEXT NOT NULL CHECK (mode IN ('blitz', 'survival', 'daily', 'one_life', 'puzzle', 'rhythm')),
        score INTEGER NOT NULL CHECK (score >= 0),
        max_combo INTEGER NOT NULL DEFAULT 0,
        prisms_hit INTEGER NOT NULL DEFAULT 0,
        misses INTEGER NOT NULL DEFAULT 0,
        accuracy REAL NOT NULL DEFAULT 100,
        fever_count INTEGER NOT NULL DEFAULT 0,
        duration_ms INTEGER NOT NULL DEFAULT 0,
        challenge_date TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
      );
      INSERT INTO scores_new SELECT * FROM scores;
      DROP TABLE scores;
      ALTER TABLE scores_new RENAME TO scores;
      CREATE INDEX IF NOT EXISTS idx_scores_mode_score ON scores(mode, score DESC, created_at ASC);
      CREATE INDEX IF NOT EXISTS idx_scores_daily ON scores(mode, challenge_date, score DESC);
      CREATE INDEX IF NOT EXISTS idx_scores_player ON scores(player_id, created_at DESC);
    `);
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export const ACHIEVEMENT_DEFS = [
  { code: 'first_spark', title: 'First Spark', desc: 'Complete your first run', icon: 'sparkles' },
  { code: 'combo_surge', title: 'Combo Surge', desc: 'Reach a 10x combo streak', icon: 'flame' },
  { code: 'combo_mythic', title: 'Glass Tempest', desc: 'Reach a 25x combo streak', icon: 'zap' },
  { code: 'sharp_eye', title: 'Sharp Eye', desc: 'Finish with 95%+ accuracy (15+ hits)', icon: 'crosshair' },
  { code: 'prism_master', title: 'Prism Master', desc: 'Score 1,000+ points in a run', icon: 'crown' },
  { code: 'fever_dream', title: 'Fever Dream', desc: 'Trigger Prism Fever twice in one run', icon: 'sun' },
  { code: 'daily_contender', title: 'Daily Contender', desc: 'Post a score to today’s Daily Seed', icon: 'calendar' },
  { code: 'regular_player', title: 'Arcade Regular', desc: 'Complete 5 total runs', icon: 'award' },
];

export function getTodayUTC() {
  return new Date().toISOString().slice(0, 10);
}

export function getDailySeed(dateStr = getTodayUTC()) {
  const hash = crypto.createHash('sha256').update(`prism-rush:${dateStr}`).digest();
  return hash.readUInt32BE(0);
}

function seedSampleData() {
  const countRow = db.prepare('SELECT COUNT(*) AS count FROM players').get();
  if (countRow && countRow.count > 0) return;

  const today = getTodayUTC();
  const samplePlayers = [
    { id: 'seed-nova', handle: 'Nova', avatar: '🔮', accent: '#c084fc' },
    { id: 'seed-kael', handle: 'Kael', avatar: '⚡', accent: '#38bdf8' },
    { id: 'seed-sora', handle: 'Sora', avatar: '🌟', accent: '#fbbf24' },
    { id: 'seed-veda', handle: 'Veda', avatar: '💎', accent: '#34d399' },
    { id: 'seed-mira', handle: 'Mira', avatar: '🌸', accent: '#fb7185' },
  ];

  const insertPlayer = db.prepare(`
    INSERT INTO players (id, handle, avatar, accent, created_at, last_seen_at)
    VALUES (?, ?, ?, ?, datetime('now', ?), datetime('now', ?))
  `);

  const insertScore = db.prepare(`
    INSERT INTO scores (player_id, mode, score, max_combo, prisms_hit, misses, accuracy, fever_count, duration_ms, challenge_date, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', ?))
  `);

  const insertAch = db.prepare(`
    INSERT OR IGNORE INTO achievements (player_id, code, unlocked_at)
    VALUES (?, ?, datetime('now', ?))
  `);

  db.exec('BEGIN;');
  try {
    samplePlayers.forEach((p, i) => {
      const offset = `-${(i + 2) * 3} hours`;
      insertPlayer.run(p.id, p.handle, p.avatar, p.accent, offset, offset);
    });

    const sampleScores = [
      ['seed-nova', 'blitz', 1640, 22, 48, 2, 96.0, 2, 47000, null, '-5 hours'],
      ['seed-kael', 'blitz', 1380, 18, 42, 3, 93.3, 2, 45000, null, '-4 hours'],
      ['seed-sora', 'blitz', 1120, 14, 36, 4, 90.0, 1, 45000, null, '-3 hours'],
      ['seed-veda', 'blitz', 890, 11, 31, 3, 91.2, 1, 45000, null, '-2 hours'],
      ['seed-mira', 'blitz', 670, 9, 25, 4, 86.2, 1, 45000, null, '-1 hours'],

      ['seed-kael', 'survival', 1920, 26, 58, 3, 95.1, 3, 62400, null, '-6 hours'],
      ['seed-nova', 'survival', 1510, 20, 47, 3, 94.0, 2, 54100, null, '-4 hours'],
      ['seed-veda', 'survival', 1050, 15, 34, 3, 91.9, 1, 41200, null, '-2 hours'],
      ['seed-mira', 'survival', 780, 12, 26, 3, 89.7, 1, 33800, null, '-90 minutes'],

      ['seed-sora', 'daily', 1290, 16, 40, 2, 95.2, 2, 45000, today, '-3 hours'],
      ['seed-nova', 'daily', 1040, 13, 34, 3, 91.9, 1, 45000, today, '-2 hours'],
      ['seed-veda', 'daily', 820, 10, 28, 3, 90.3, 1, 45000, today, '-70 minutes'],
    ];

    for (const s of sampleScores) {
      insertScore.run(...s);
    }

    insertAch.run('seed-nova', 'first_spark', '-5 hours');
    insertAch.run('seed-nova', 'prism_master', '-5 hours');
    insertAch.run('seed-nova', 'sharp_eye', '-5 hours');
    insertAch.run('seed-kael', 'combo_mythic', '-6 hours');
    insertAch.run('seed-sora', 'daily_contender', '-3 hours');

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

seedSampleData();

export function getOrCreatePlayer({ handle, avatar, accent }) {
  const cleanHandle = String(handle || '').trim().replace(/\s+/g, ' ').slice(0, 20);
  if (cleanHandle.length < 2) {
    throw new Error('Handle must be between 2 and 20 characters.');
  }

  const existing = db.prepare('SELECT * FROM players WHERE handle = ? COLLATE NOCASE').get(cleanHandle);
  if (existing) {
    db.prepare(`
      UPDATE players
      SET avatar = COALESCE(?, avatar),
          accent = COALESCE(?, accent),
          last_seen_at = datetime('now')
      WHERE id = ?
    `).run(avatar || null, accent || null, existing.id);
    return formatPlayer(db.prepare('SELECT * FROM players WHERE id = ?').get(existing.id));
  }

  const id = crypto.randomUUID();
  db.prepare(`
    INSERT INTO players (id, handle, avatar, accent)
    VALUES (?, ?, ?, ?)
  `).run(id, cleanHandle, avatar || '💎', accent || '#38bdf8');

  return formatPlayer(db.prepare('SELECT * FROM players WHERE id = ?').get(id));
}

export function formatPlayer(row) {
  if (!row) return null;
  return {
    id: row.id,
    handle: row.handle,
    avatar: row.avatar,
    accent: row.accent,
    preferences: {
      soundEnabled: Boolean(row.sound_enabled),
      musicVolume: typeof row.music_volume === 'number' ? row.music_volume : 0.65,
      sfxVolume: typeof row.sfx_volume === 'number' ? row.sfx_volume : 0.85,
      keyHints: Boolean(row.key_hints),
      motionEnabled: Boolean(row.motion_enabled),
      theme: row.theme || 'aurora',
    },
    createdAt: row.created_at,
    lastSeenAt: row.last_seen_at,
  };
}

export function updatePlayerPreferences(playerId, prefs = {}) {
  const existing = db.prepare('SELECT * FROM players WHERE id = ?').get(playerId);
  if (!existing) return null;

  const allowedThemes = new Set(['aurora', 'sunset', 'obsidian']);
  const theme = allowedThemes.has(prefs.theme) ? prefs.theme : existing.theme;
  const soundEnabled = typeof prefs.soundEnabled === 'boolean' ? (prefs.soundEnabled ? 1 : 0) : existing.sound_enabled;
  const musicVolume = typeof prefs.musicVolume === 'number' ? Math.min(1, Math.max(0, prefs.musicVolume)) : (existing.music_volume ?? 0.65);
  const sfxVolume = typeof prefs.sfxVolume === 'number' ? Math.min(1, Math.max(0, prefs.sfxVolume)) : (existing.sfx_volume ?? 0.85);
  const keyHints = typeof prefs.keyHints === 'boolean' ? (prefs.keyHints ? 1 : 0) : existing.key_hints;
  const motionEnabled = typeof prefs.motionEnabled === 'boolean' ? (prefs.motionEnabled ? 1 : 0) : existing.motion_enabled;

  db.prepare(`
    UPDATE players
    SET sound_enabled = ?, music_volume = ?, sfx_volume = ?, key_hints = ?, motion_enabled = ?, theme = ?, last_seen_at = datetime('now')
    WHERE id = ?
  `).run(soundEnabled, musicVolume, sfxVolume, keyHints, motionEnabled, theme, playerId);

  return formatPlayer(db.prepare('SELECT * FROM players WHERE id = ?').get(playerId));
}

export function getPlayerStats(playerId) {
  const playerRow = db.prepare('SELECT * FROM players WHERE id = ?').get(playerId);
  if (!playerRow) return null;

  const totals = db.prepare(`
    SELECT
      COUNT(*) AS total_games,
      COALESCE(MAX(score), 0) AS best_score,
      COALESCE(MAX(max_combo), 0) AS best_combo,
      COALESCE(SUM(prisms_hit), 0) AS total_hits,
      COALESCE(AVG(accuracy), 0) AS avg_accuracy
    FROM scores
    WHERE player_id = ?
  `).get(playerId);

  const modeBestRows = db.prepare(`
    SELECT mode, MAX(score) AS best_score, COUNT(*) AS plays
    FROM scores
    WHERE player_id = ?
    GROUP BY mode
  `).all(playerId);

  const modeBests = { blitz: 0, survival: 0, daily: 0, one_life: 0, puzzle: 0, rhythm: 0 };
  const modePlays = { blitz: 0, survival: 0, daily: 0, one_life: 0, puzzle: 0, rhythm: 0 };
  for (const r of modeBestRows) {
    modeBests[r.mode] = r.best_score;
    modePlays[r.mode] = r.plays;
  }

  const dailyBest = db.prepare(`
    SELECT COALESCE(MAX(score), 0) AS best_score
    FROM scores
    WHERE player_id = ? AND mode = 'daily' AND challenge_date = ?
  `).get(playerId, getTodayUTC());

  const recentScores = db.prepare(`
    SELECT id, mode, score, max_combo, prisms_hit, misses, accuracy, fever_count, duration_ms, challenge_date, created_at
    FROM scores
    WHERE player_id = ?
    ORDER BY created_at DESC, id DESC
    LIMIT 12
  `).all(playerId);

  const unlockedRows = db.prepare(`
    SELECT code, unlocked_at FROM achievements WHERE player_id = ?
  `).all(playerId);
  const unlockedMap = new Map(unlockedRows.map((r) => [r.code, r.unlocked_at]));

  const achievements = ACHIEVEMENT_DEFS.map((def) => ({
    ...def,
    unlocked: unlockedMap.has(def.code),
    unlockedAt: unlockedMap.get(def.code) || null,
  }));

  return {
    player: formatPlayer(playerRow),
    totals: {
      totalGames: totals.total_games,
      bestScore: totals.best_score,
      bestCombo: totals.best_combo,
      totalHits: totals.total_hits,
      avgAccuracy: Number(totals.avg_accuracy.toFixed(1)),
      dailyBestToday: dailyBest.best_score,
    },
    modeBests,
    modePlays,
    recentScores: recentScores.map((s) => ({
      id: s.id,
      mode: s.mode,
      score: s.score,
      maxCombo: s.max_combo,
      prismsHit: s.prisms_hit,
      misses: s.misses,
      accuracy: Number(s.accuracy.toFixed(1)),
      feverCount: s.fever_count,
      durationMs: s.duration_ms,
      challengeDate: s.challenge_date,
      createdAt: s.created_at,
    })),
    achievements,
  };
}

export function getLeaderboard(mode = 'blitz', limit = 15) {
  const safeMode = ['blitz', 'survival', 'daily', 'one_life', 'puzzle', 'rhythm'].includes(mode) ? mode : 'blitz';
  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 15, 1), 50);
  const today = getTodayUTC();

  // Best run per player for that mode
  let rows;
  if (safeMode === 'daily') {
    rows = db.prepare(`
      SELECT s.id, s.player_id, p.handle, p.avatar, p.accent,
             s.mode, s.score, s.max_combo, s.prisms_hit, s.accuracy,
             s.fever_count, s.duration_ms, s.challenge_date, s.created_at
      FROM scores s
      JOIN players p ON p.id = s.player_id
      INNER JOIN (
        SELECT player_id, MAX(score) AS best_score
        FROM scores
        WHERE mode = 'daily' AND challenge_date = ?
        GROUP BY player_id
      ) best ON best.player_id = s.player_id AND best.best_score = s.score
      WHERE s.mode = 'daily' AND s.challenge_date = ?
      GROUP BY s.player_id
      ORDER BY s.score DESC, s.accuracy DESC, s.created_at ASC
      LIMIT ?
    `).all(today, today, safeLimit);
  } else {
    rows = db.prepare(`
      SELECT s.id, s.player_id, p.handle, p.avatar, p.accent,
             s.mode, s.score, s.max_combo, s.prisms_hit, s.accuracy,
             s.fever_count, s.duration_ms, s.challenge_date, s.created_at
      FROM scores s
      JOIN players p ON p.id = s.player_id
      INNER JOIN (
        SELECT player_id, MAX(score) AS best_score
        FROM scores
        WHERE mode = ?
        GROUP BY player_id
      ) best ON best.player_id = s.player_id AND best.best_score = s.score
      WHERE s.mode = ?
      GROUP BY s.player_id
      ORDER BY s.score DESC, s.accuracy DESC, s.created_at ASC
      LIMIT ?
    `).all(safeMode, safeMode, safeLimit);
  }

  return rows.map((r, idx) => ({
    rank: idx + 1,
    id: r.id,
    playerId: r.player_id,
    handle: r.handle,
    avatar: r.avatar,
    accent: r.accent,
    mode: r.mode,
    score: r.score,
    maxCombo: r.max_combo,
    prismsHit: r.prisms_hit,
    accuracy: Number(r.accuracy.toFixed(1)),
    feverCount: r.fever_count,
    durationMs: r.duration_ms,
    createdAt: r.created_at,
  }));
}

export function getRecentActivity(limit = 10) {
  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 30);
  const rows = db.prepare(`
    SELECT s.id, p.handle, p.avatar, p.accent, s.mode, s.score, s.max_combo, s.accuracy, s.created_at
    FROM scores s
    JOIN players p ON p.id = s.player_id
    ORDER BY s.id DESC
    LIMIT ?
  `).all(safeLimit);

  return rows.map((r) => ({
    id: r.id,
    handle: r.handle,
    avatar: r.avatar,
    accent: r.accent,
    mode: r.mode,
    score: r.score,
    maxCombo: r.max_combo,
    accuracy: Number(r.accuracy.toFixed(1)),
    createdAt: r.created_at,
  }));
}

export function recordScore(payload) {
  const { playerId, mode, score, maxCombo, prismsHit, misses, accuracy, feverCount, durationMs } = payload;

  const player = db.prepare('SELECT id FROM players WHERE id = ?').get(playerId);
  if (!player) {
    throw new Error('Player profile not found.');
  }

  const safeMode = ['blitz', 'survival', 'daily', 'one_life', 'puzzle', 'rhythm'].includes(mode) ? mode : null;
  if (!safeMode) {
    throw new Error('Invalid game mode.');
  }

  const sScore = Math.floor(Number(score));
  const sMaxCombo = Math.floor(Number(maxCombo) || 0);
  const sHits = Math.floor(Number(prismsHit) || 0);
  const sMisses = Math.floor(Number(misses) || 0);
  const sAccuracy = Math.min(100, Math.max(0, Number(accuracy) || 0));
  const sFever = Math.min(50, Math.max(0, Math.floor(Number(feverCount) || 0)));
  const sDuration = Math.min(600000, Math.max(0, Math.floor(Number(durationMs) || 0)));

  if (!Number.isFinite(sScore) || sScore < 0 || sScore > 250000) {
    throw new Error('Score value out of valid bounds.');
  }

  // Anti-cheat sanity bound relative to hits, evolutions, fusions & bosses
  const maxTheoretical = Math.max(500, sHits * 1800 + 2500);
  if (sScore > maxTheoretical) {
    throw new Error('Score failed integrity verification.');
  }

  const challengeDate = safeMode === 'daily' ? getTodayUTC() : null;

  db.exec('BEGIN;');
  try {
    const prevBestRow = safeMode === 'daily'
      ? db.prepare(`SELECT COALESCE(MAX(score), -1) AS best FROM scores WHERE player_id = ? AND mode = 'daily' AND challenge_date = ?`).get(playerId, challengeDate)
      : db.prepare(`SELECT COALESCE(MAX(score), -1) AS best FROM scores WHERE player_id = ? AND mode = ?`).get(playerId, safeMode);

    const isPersonalBest = sScore > prevBestRow.best && sScore > 0;

    const info = db.prepare(`
      INSERT INTO scores (player_id, mode, score, max_combo, prisms_hit, misses, accuracy, fever_count, duration_ms, challenge_date)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(playerId, safeMode, sScore, sMaxCombo, sHits, sMisses, sAccuracy, sFever, sDuration, challengeDate);

    db.prepare(`UPDATE players SET last_seen_at = datetime('now') WHERE id = ?`).run(playerId);

    const totalGamesRow = db.prepare('SELECT COUNT(*) AS count FROM scores WHERE player_id = ?').get(playerId);

    // Check & unlock achievements
    const candidateCodes = ['first_spark'];
    if (sMaxCombo >= 10) candidateCodes.push('combo_surge');
    if (sMaxCombo >= 25) candidateCodes.push('combo_mythic');
    if (sHits >= 15 && sAccuracy >= 95) candidateCodes.push('sharp_eye');
    if (sScore >= 1000) candidateCodes.push('prism_master');
    if (sFever >= 2) candidateCodes.push('fever_dream');
    if (safeMode === 'daily') candidateCodes.push('daily_contender');
    if (totalGamesRow.count >= 5) candidateCodes.push('regular_player');

    const checkAch = db.prepare('SELECT 1 FROM achievements WHERE player_id = ? AND code = ?');
    const insertAch = db.prepare('INSERT INTO achievements (player_id, code) VALUES (?, ?)');
    const newlyUnlocked = [];

    for (const code of candidateCodes) {
      if (!checkAch.get(playerId, code)) {
        insertAch.run(playerId, code);
        const def = ACHIEVEMENT_DEFS.find((d) => d.code === code);
        if (def) newlyUnlocked.push(def);
      }
    }

    // Calculate player's rank on leaderboard for this mode
    let rankRow;
    if (safeMode === 'daily') {
      rankRow = db.prepare(`
        SELECT COUNT(*) + 1 AS rank FROM (
          SELECT player_id, MAX(score) AS best_score
          FROM scores
          WHERE mode = 'daily' AND challenge_date = ?
          GROUP BY player_id
          HAVING best_score > ?
        )
      `).get(challengeDate, Math.max(sScore, prevBestRow.best));
    } else {
      rankRow = db.prepare(`
        SELECT COUNT(*) + 1 AS rank FROM (
          SELECT player_id, MAX(score) AS best_score
          FROM scores
          WHERE mode = ?
          GROUP BY player_id
          HAVING best_score > ?
        )
      `).get(safeMode, Math.max(sScore, prevBestRow.best));
    }

    db.exec('COMMIT;');

    return {
      scoreId: Number(info.lastInsertRowid),
      isPersonalBest,
      rank: rankRow.rank,
      newlyUnlocked,
      leaderboard: getLeaderboard(safeMode, 15),
    };
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export function getDailyMeta(playerId) {
  const date = getTodayUTC();
  const seed = getDailySeed(date);
  const summary = db.prepare(`
    SELECT COUNT(DISTINCT player_id) AS players, COALESCE(MAX(score), 0) AS top_score
    FROM scores
    WHERE mode = 'daily' AND challenge_date = ?
  `).get(date);

  let myBest = 0;
  if (playerId) {
    const mine = db.prepare(`
      SELECT COALESCE(MAX(score), 0) AS best FROM scores
      WHERE mode = 'daily' AND challenge_date = ? AND player_id = ?
    `).get(date, playerId);
    myBest = mine.best;
  }

  return {
    date,
    seed,
    playersCount: summary.players,
    topScore: summary.top_score,
    myBest,
  };
}

export function getHealthSummary() {
  const players = db.prepare('SELECT COUNT(*) AS count FROM players').get().count;
  const scores = db.prepare('SELECT COUNT(*) AS count FROM scores').get().count;
  const achievements = db.prepare('SELECT COUNT(*) AS count FROM achievements').get().count;
  return {
    status: 'ok',
    engine: 'SQLite (node:sqlite)',
    dbPath: 'data/game.db',
    players,
    scores,
    achievements,
    today: getTodayUTC(),
  };
}
