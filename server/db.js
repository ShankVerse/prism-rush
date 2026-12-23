import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createDatabase(customDbPath = null) {
  const isVercel = process.env.VERCEL === '1';
  const defaultDir = isVercel ? '/tmp' : path.join(__dirname, '..', 'data');
  const resolvedPath = customDbPath || process.env.PRISM_DB_PATH || path.join(defaultDir, 'game.db');
  const parentDir = path.dirname(resolvedPath);

  if (!fs.existsSync(parentDir)) {
    fs.mkdirSync(parentDir, { recursive: true });
  }

  const database = new DatabaseSync(resolvedPath);
  database.exec('PRAGMA journal_mode = WAL;');
  database.exec('PRAGMA foreign_keys = ON;');

  database.exec(`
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
      xp INTEGER NOT NULL DEFAULT 0,
      level INTEGER NOT NULL DEFAULT 1,
      prestige INTEGER NOT NULL DEFAULT 0,
      shards INTEGER NOT NULL DEFAULT 0,
      country TEXT NOT NULL DEFAULT 'GLB',
      active_title TEXT NOT NULL DEFAULT 'Prism Novice',
      active_frame TEXT NOT NULL DEFAULT 'none',
      daily_streak INTEGER NOT NULL DEFAULT 0,
      last_login_date TEXT,
      streak_freezes INTEGER NOT NULL DEFAULT 1,
      chest_progress INTEGER NOT NULL DEFAULT 0,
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
      perfect_hits INTEGER NOT NULL DEFAULT 0,
      accuracy REAL NOT NULL DEFAULT 100,
      fever_count INTEGER NOT NULL DEFAULT 0,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      challenge_date TEXT,
      seed_used INTEGER,
      ghost_timeline TEXT,
      highlights TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS achievements (
      player_id TEXT NOT NULL,
      code TEXT NOT NULL,
      unlocked_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (player_id, code),
      FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS player_collection (
      player_id TEXT NOT NULL,
      item_key TEXT NOT NULL,
      count INTEGER NOT NULL DEFAULT 1,
      first_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (player_id, item_key),
      FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS reward_claims (
      player_id TEXT NOT NULL,
      claim_key TEXT NOT NULL,
      reward_shards INTEGER NOT NULL DEFAULT 0,
      claimed_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (player_id, claim_key),
      FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS player_unlocks (
      player_id TEXT NOT NULL,
      unlock_type TEXT NOT NULL,
      unlock_key TEXT NOT NULL,
      unlocked_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (player_id, unlock_type, unlock_key),
      FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
    );
  `);

  // Safe idempotent column migrations (PRAGMA table_info before every ALTER TABLE)
  const playerCols = database.prepare('PRAGMA table_info(players)').all().map((c) => c.name);
  const playerAlter = [
    ['music_volume', 'REAL NOT NULL DEFAULT 0.65'],
    ['sfx_volume', 'REAL NOT NULL DEFAULT 0.85'],
    ['xp', 'INTEGER NOT NULL DEFAULT 0'],
    ['level', 'INTEGER NOT NULL DEFAULT 1'],
    ['prestige', 'INTEGER NOT NULL DEFAULT 0'],
    ['shards', 'INTEGER NOT NULL DEFAULT 0'],
    ['country', "TEXT NOT NULL DEFAULT 'GLB'"],
    ['active_title', "TEXT NOT NULL DEFAULT 'Prism Novice'"],
    ['active_frame', "TEXT NOT NULL DEFAULT 'none'"],
    ['daily_streak', 'INTEGER NOT NULL DEFAULT 0'],
    ['last_login_date', 'TEXT'],
    ['streak_freezes', 'INTEGER NOT NULL DEFAULT 1'],
    ['chest_progress', 'INTEGER NOT NULL DEFAULT 0'],
    ['google_sub', 'TEXT'],
    ['email', 'TEXT'],
    ['avatar_url', 'TEXT'],
    ['auth_provider', "TEXT NOT NULL DEFAULT 'guest'"],
    ['updated_at', 'TEXT'],
  ];
  for (const [col, spec] of playerAlter) {
    if (!playerCols.includes(col)) {
      database.exec(`ALTER TABLE players ADD COLUMN ${col} ${spec};`);
    }
  }
  database.exec(
    'CREATE UNIQUE INDEX IF NOT EXISTS idx_players_google_sub ON players(google_sub) WHERE google_sub IS NOT NULL;'
  );

  const scoresSchema = database
    .prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='scores'")
    .get();
  if (scoresSchema?.sql && !scoresSchema.sql.includes('one_life')) {
    database.exec('BEGIN;');
    try {
      database.exec(`
        CREATE TABLE scores_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          player_id TEXT NOT NULL,
          mode TEXT NOT NULL CHECK (mode IN ('blitz', 'survival', 'daily', 'one_life', 'puzzle', 'rhythm')),
          score INTEGER NOT NULL CHECK (score >= 0),
          max_combo INTEGER NOT NULL DEFAULT 0,
          prisms_hit INTEGER NOT NULL DEFAULT 0,
          misses INTEGER NOT NULL DEFAULT 0,
          perfect_hits INTEGER NOT NULL DEFAULT 0,
          accuracy REAL NOT NULL DEFAULT 100,
          fever_count INTEGER NOT NULL DEFAULT 0,
          duration_ms INTEGER NOT NULL DEFAULT 0,
          challenge_date TEXT,
          seed_used INTEGER,
          ghost_timeline TEXT,
          highlights TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
        );
        INSERT INTO scores_new (id, player_id, mode, score, max_combo, prisms_hit, misses, accuracy, fever_count, duration_ms, challenge_date, created_at)
          SELECT id, player_id, mode, score, max_combo, prisms_hit, misses, accuracy, fever_count, duration_ms, challenge_date, created_at FROM scores;
        DROP TABLE scores;
        ALTER TABLE scores_new RENAME TO scores;
      `);
      database.exec('COMMIT;');
    } catch (err) {
      database.exec('ROLLBACK;');
      throw err;
    }
  } else {
    const scoreCols = database.prepare('PRAGMA table_info(scores)').all().map((c) => c.name);
    const scoreAlter = [
      ['perfect_hits', 'INTEGER NOT NULL DEFAULT 0'],
      ['seed_used', 'INTEGER'],
      ['ghost_timeline', 'TEXT'],
      ['highlights', 'TEXT'],
    ];
    for (const [col, spec] of scoreAlter) {
      if (!scoreCols.includes(col)) {
        database.exec(`ALTER TABLE scores ADD COLUMN ${col} ${spec};`);
      }
    }
  }

  database.exec(`
    CREATE INDEX IF NOT EXISTS idx_scores_mode_score ON scores(mode, score DESC, created_at ASC);
    CREATE INDEX IF NOT EXISTS idx_scores_daily ON scores(mode, challenge_date, score DESC);
    CREATE INDEX IF NOT EXISTS idx_scores_player ON scores(player_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_scores_created ON scores(created_at DESC);
  `);

  return database;
}

export const db = createDatabase();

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

export const COLLECTION_DEFS = [
  { key: 'crystal', category: 'Prism', name: 'Cyan Crystal', rarity: 'Common', reward: 10 },
  { key: 'echo', category: 'Prism', name: 'Violet Echo', rarity: 'Uncommon', reward: 15 },
  { key: 'gold', category: 'Prism', name: 'Amber Gold', rarity: 'Rare', reward: 20 },
  { key: 'nova', category: 'Special', name: 'Solar Nova', rarity: 'Rare', reward: 25 },
  { key: 'chrono', category: 'Special', name: 'Chrono Prism', rarity: 'Epic', reward: 30 },
  { key: 'void', category: 'Hazard', name: 'Void Shard', rarity: 'Common', reward: 10 },
  { key: 'evo_1', category: 'Evolution', name: 'Charged (II)', rarity: 'Uncommon', reward: 20 },
  { key: 'evo_2', category: 'Evolution', name: 'Overloaded (III)', rarity: 'Rare', reward: 30 },
  { key: 'evo_3', category: 'Evolution', name: 'Legendary (★)', rarity: 'Mythic', reward: 50 },
  { key: 'fusion_nova_echo', category: 'Fusion', name: 'Pulse Surge', rarity: 'Epic', reward: 40 },
  { key: 'fusion_chrono_gold', category: 'Fusion', name: 'Solar Freeze', rarity: 'Epic', reward: 45 },
  { key: 'fusion_nova_chrono', category: 'Fusion', name: 'Time Nova', rarity: 'Mythic', reward: 55 },
  { key: 'boss_sentinel', category: 'Boss', name: 'Aether Sentinel', rarity: 'Epic', reward: 50 },
  { key: 'boss_weaver', category: 'Boss', name: 'Chrono Weaver', rarity: 'Mythic', reward: 75 },
];

export const LEVEL_MILESTONES = [
  { level: 5, shards: 50, title: 'Prism Striker', frame: 'cyan_aura' },
  { level: 10, shards: 100, title: 'Aether Weaver', frame: 'violet_pulse' },
  { level: 20, shards: 180, title: 'Chrono Savant', frame: 'gold_halo' },
  { level: 30, shards: 260, title: 'Prism Sovereign', frame: 'prismatic' },
  { level: 50, shards: 400, title: 'Grand Luminary', frame: 'celestial' },
];

export const FRAME_DEFS = [
  { id: 'none', label: 'Default Glass' },
  { id: 'cyan_aura', label: 'Cyan Aura (Lv 5)' },
  { id: 'violet_pulse', label: 'Violet Pulse (Lv 10)' },
  { id: 'gold_halo', label: 'Gold Halo (Lv 20)' },
  { id: 'prismatic', label: 'Prismatic (Lv 30)' },
  { id: 'celestial', label: 'Celestial (Lv 50)' },
  { id: 'prestige_emblem', label: 'Prestige Emblem' },
  { id: 'portal_rift', label: 'Mystery Portal Rift' },
];

export function xpNeededForLevel(level) {
  return 120 * level;
}

export function getTodayUTC(dateObj = new Date()) {
  return dateObj.toISOString().slice(0, 10);
}

export function getYesterdayUTC(dateStr = getTodayUTC()) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

export function daysBetweenUTC(olderDate, newerDate) {
  if (!olderDate || !newerDate) return 999;
  const a = new Date(`${olderDate.slice(0, 10)}T00:00:00Z`).getTime();
  const b = new Date(`${newerDate.slice(0, 10)}T00:00:00Z`).getTime();
  return Math.round((b - a) / 86400000);
}

export function getDailySeed(dateStr = getTodayUTC()) {
  const hash = crypto.createHash('sha256').update(`prism-rush:${dateStr}`).digest();
  return hash.readUInt32BE(0);
}

export function computePrismDNA(totals, modePlays) {
  if (!totals || totals.totalGames === 0) return 'Uncharted Spark';
  if (totals.avgAccuracy >= 94 && totals.bestCombo >= 15) return 'Precision Sniper';
  if ((modePlays?.rhythm || 0) >= 2) return 'Rhythm Architect';
  if (totals.bestCombo >= 22) return 'Combo Tempest';
  if ((modePlays?.survival || 0) + (modePlays?.one_life || 0) >= 3) return 'Chaos Sprinter';
  return 'Balanced Luminary';
}

export function getSessionGoals(database, playerId) {
  const today = getTodayUTC();
  const todayRow = database
    .prepare(
      `SELECT COUNT(*) AS runs, COALESCE(MAX(score), 0) AS max_score,
              COALESCE(MAX(max_combo), 0) AS max_combo, COALESCE(SUM(prisms_hit), 0) AS hits
       FROM scores WHERE player_id = ? AND date(created_at) = ?`
    )
    .get(playerId, today);

  const claims = new Set(
    database
      .prepare('SELECT claim_key FROM reward_claims WHERE player_id = ? AND claim_key LIKE ?')
      .all(playerId, `goal:${today}:%`)
      .map((r) => r.claim_key)
  );

  const defs = [
    { id: 'score_600', label: 'Score 600+ in a run today', target: 600, progress: todayRow.max_score, reward: 25 },
    { id: 'combo_10', label: 'Reach a 10x combo today', target: 10, progress: todayRow.max_combo, reward: 25 },
    { id: 'hits_25', label: 'Hit 25 prisms today', target: 25, progress: todayRow.hits, reward: 30 },
  ];

  return defs.map((g) => {
    const claimKey = `goal:${today}:${g.id}`;
    return {
      ...g,
      progress: Math.min(g.progress, g.target),
      completed: g.progress >= g.target,
      claimed: claims.has(claimKey),
      claimKey,
    };
  });
}

function seedSampleData(database) {
  const countRow = database.prepare('SELECT COUNT(*) AS count FROM players').get();
  if (countRow && countRow.count > 0) return;

  const today = getTodayUTC();
  const samplePlayers = [
    { id: 'seed-nova', handle: 'Nova', avatar: '🔮', accent: '#c084fc', country: 'US' },
    { id: 'seed-kael', handle: 'Kael', avatar: '⚡', accent: '#38bdf8', country: 'IN' },
    { id: 'seed-sora', handle: 'Sora', avatar: '🌟', accent: '#fbbf24', country: 'JP' },
    { id: 'seed-veda', handle: 'Veda', avatar: '💎', accent: '#34d399', country: 'IN' },
    { id: 'seed-mira', handle: 'Mira', avatar: '🌸', accent: '#fb7185', country: 'GB' },
  ];

  const insertPlayer = database.prepare(`
    INSERT INTO players (id, handle, avatar, accent, country, created_at, last_seen_at)
    VALUES (?, ?, ?, ?, ?, datetime('now', ?), datetime('now', ?))
  `);

  const insertScore = database.prepare(`
    INSERT INTO scores (player_id, mode, score, max_combo, prisms_hit, misses, accuracy, fever_count, duration_ms, challenge_date, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', ?))
  `);

  const insertAch = database.prepare(`
    INSERT OR IGNORE INTO achievements (player_id, code, unlocked_at)
    VALUES (?, ?, datetime('now', ?))
  `);

  database.exec('BEGIN;');
  try {
    samplePlayers.forEach((p, i) => {
      const offset = `-${(i + 2) * 3} hours`;
      insertPlayer.run(p.id, p.handle, p.avatar, p.accent, p.country, offset, offset);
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

    database.exec('COMMIT;');
  } catch (err) {
    database.exec('ROLLBACK;');
    throw err;
  }
}

seedSampleData(db);

export function formatPlayer(row) {
  if (!row) return null;
  const level = row.level || 1;
  return {
    id: row.id,
    handle: row.handle,
    avatar: row.avatar,
    avatarUrl: row.avatar_url || null,
    email: row.email || null,
    authProvider: row.auth_provider || 'guest',
    accent: row.accent,
    country: row.country || 'GLB',
    activeTitle: row.active_title || 'Prism Novice',
    activeFrame: row.active_frame || 'none',
    progression: {
      xp: row.xp || 0,
      xpNeeded: xpNeededForLevel(level),
      level,
      prestige: row.prestige || 0,
      shards: row.shards || 0,
      dailyStreak: row.daily_streak || 0,
      lastLoginDate: row.last_login_date || null,
      streakFreezes: row.streak_freezes ?? 1,
      chestProgress: row.chest_progress || 0,
    },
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

export function getPlayerById(playerId, database = db) {
  const row = database.prepare('SELECT * FROM players WHERE id = ?').get(playerId);
  return row ? formatPlayer(row) : null;
}

export function rehydratePlayer(cached = {}, database = db) {
  if (!cached || !cached.handle) return null;
  const existingById = cached.id ? database.prepare('SELECT * FROM players WHERE id = ?').get(cached.id) : null;
  if (existingById) return formatPlayer(existingById);

  const existingByHandle = database.prepare('SELECT * FROM players WHERE handle = ? COLLATE NOCASE').get(String(cached.handle).trim().slice(0, 20));
  if (existingByHandle) return formatPlayer(existingByHandle);

  const id = cached.id && typeof cached.id === 'string' ? cached.id : crypto.randomUUID();
  const prefs = cached.preferences || {};
  database
    .prepare(
      `INSERT INTO players (id, handle, avatar, accent, country, sound_enabled, music_volume, sfx_volume, key_hints, motion_enabled, theme, auth_provider)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      String(cached.handle).trim().slice(0, 20),
      cached.avatar || '💎',
      cached.accent || '#38bdf8',
      cached.country || 'GLB',
      prefs.soundEnabled === false ? 0 : 1,
      typeof prefs.musicVolume === 'number' ? Math.min(1, Math.max(0, prefs.musicVolume)) : 0.65,
      typeof prefs.sfxVolume === 'number' ? Math.min(1, Math.max(0, prefs.sfxVolume)) : 0.85,
      prefs.keyHints === false ? 0 : 1,
      prefs.motionEnabled === false ? 0 : 1,
      ['aurora', 'sunset', 'obsidian'].includes(prefs.theme) ? prefs.theme : 'aurora',
      cached.authProvider === 'google' ? 'google' : 'guest'
    );
  database
    .prepare("INSERT OR IGNORE INTO player_unlocks (player_id, unlock_type, unlock_key) VALUES (?, 'title', 'Prism Novice')")
    .run(id);
  database
    .prepare("INSERT OR IGNORE INTO player_unlocks (player_id, unlock_type, unlock_key) VALUES (?, 'frame', 'none')")
    .run(id);
  return formatPlayer(database.prepare('SELECT * FROM players WHERE id = ?').get(id));
}

export function upsertGooglePlayerAndMerge({ googleSub, email, name, avatarUrl, guestPlayerId }, database = db) {
  if (!googleSub) throw new Error('Missing Google subject identifier.');
  const cleanName = String(name || email?.split('@')[0] || 'Prism Player').trim().slice(0, 20) || 'Prism Player';

  database.exec('BEGIN;');
  try {
    let target = database.prepare('SELECT * FROM players WHERE google_sub = ?').get(googleSub);
    const guest = guestPlayerId
      ? database.prepare('SELECT * FROM players WHERE id = ?').get(guestPlayerId)
      : null;

    let mergedFromGuest = false;

    if (!target && guest && !guest.google_sub) {
      // Upgrade guest record directly in-place to Google account (zero data loss!)
      database
        .prepare(
          `UPDATE players
           SET google_sub = ?, email = ?, avatar_url = COALESCE(?, avatar_url),
               auth_provider = 'google', updated_at = datetime('now'), last_seen_at = datetime('now')
           WHERE id = ?`
        )
        .run(googleSub, email || null, avatarUrl || null, guest.id);
      target = database.prepare('SELECT * FROM players WHERE id = ?').get(guest.id);
      mergedFromGuest = true;
    } else if (!target) {
      // Create fresh unique Google player handle
      let handle = cleanName;
      let suffix = 1;
      while (database.prepare('SELECT 1 FROM players WHERE handle = ? COLLATE NOCASE').get(handle)) {
        suffix += 1;
        handle = `${cleanName.slice(0, 16)} ${suffix}`;
      }
      const id = crypto.randomUUID();
      database
        .prepare(
          `INSERT INTO players (id, handle, avatar, accent, google_sub, email, avatar_url, auth_provider, updated_at)
           VALUES (?, ?, '💎', '#38bdf8', ?, ?, ?, 'google', datetime('now'))`
        )
        .run(id, handle, googleSub, email || null, avatarUrl || null);
      database
        .prepare("INSERT OR IGNORE INTO player_unlocks (player_id, unlock_type, unlock_key) VALUES (?, 'title', 'Prism Novice')")
        .run(id);
      database
        .prepare("INSERT OR IGNORE INTO player_unlocks (player_id, unlock_type, unlock_key) VALUES (?, 'frame', 'none')")
        .run(id);
      target = database.prepare('SELECT * FROM players WHERE id = ?').get(id);
    } else {
      // Update profile metadata on existing Google account
      database
        .prepare(
          `UPDATE players
           SET email = COALESCE(?, email), avatar_url = COALESCE(?, avatar_url),
               auth_provider = 'google', updated_at = datetime('now'), last_seen_at = datetime('now')
           WHERE id = ?`
        )
        .run(email || null, avatarUrl || null, target.id);

      // Merge guest progress into existing Google account atomically
      if (guest && guest.id !== target.id && !guest.google_sub) {
        database.prepare('UPDATE scores SET player_id = ? WHERE player_id = ?').run(target.id, guest.id);
        database
          .prepare('INSERT OR IGNORE INTO achievements (player_id, code, unlocked_at) SELECT ?, code, unlocked_at FROM achievements WHERE player_id = ?')
          .run(target.id, guest.id);
        database
          .prepare(`
            INSERT INTO player_collection (player_id, item_key, count, first_seen_at)
            SELECT ?, item_key, count, first_seen_at FROM player_collection WHERE player_id = ?
            ON CONFLICT(player_id, item_key) DO UPDATE SET count = player_collection.count + excluded.count
          `)
          .run(target.id, guest.id);
        database
          .prepare('INSERT OR IGNORE INTO reward_claims (player_id, claim_key, reward_shards, claimed_at) SELECT ?, claim_key, reward_shards, claimed_at FROM reward_claims WHERE player_id = ?')
          .run(target.id, guest.id);
        database
          .prepare('INSERT OR IGNORE INTO player_unlocks (player_id, unlock_type, unlock_key, unlocked_at) SELECT ?, unlock_type, unlock_key, unlocked_at FROM player_unlocks WHERE player_id = ?')
          .run(target.id, guest.id);

        const nextLevel = Math.max(target.level || 1, guest.level || 1);
        const nextPrestige = Math.max(target.prestige || 0, guest.prestige || 0);
        const nextXp = (target.xp || 0) + (guest.xp || 0);
        const nextShards = (target.shards || 0) + (guest.shards || 0);
        const nextStreak = Math.max(target.daily_streak || 0, guest.daily_streak || 0);
        const nextFreezes = Math.max(target.streak_freezes ?? 1, guest.streak_freezes ?? 1);
        const nextChest = Math.min(200, Math.max(target.chest_progress || 0, guest.chest_progress || 0));

        database
          .prepare(
            `UPDATE players
             SET level = ?, prestige = ?, xp = ?, shards = ?, daily_streak = ?, streak_freezes = ?, chest_progress = ?, updated_at = datetime('now')
             WHERE id = ?`
          )
          .run(nextLevel, nextPrestige, nextXp, nextShards, nextStreak, nextFreezes, nextChest, target.id);

        database.prepare('DELETE FROM players WHERE id = ?').run(guest.id);
        mergedFromGuest = true;
      }

      target = database.prepare('SELECT * FROM players WHERE id = ?').get(target.id);
    }

    database.exec('COMMIT;');
    return { player: formatPlayer(target), mergedFromGuest };
  } catch (err) {
    database.exec('ROLLBACK;');
    throw err;
  }
}

export function getOrCreatePlayer({ handle, avatar, accent, country }, database = db) {
  const cleanHandle = String(handle || '').trim().replace(/\s+/g, ' ').slice(0, 20);
  if (cleanHandle.length < 2) {
    throw new Error('Handle must be between 2 and 20 characters.');
  }

  const cleanCountry = country ? String(country).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3) : null;
  const existing = database.prepare('SELECT * FROM players WHERE handle = ? COLLATE NOCASE').get(cleanHandle);
  if (existing) {
    database
      .prepare(
        `UPDATE players
         SET avatar = COALESCE(?, avatar),
             accent = COALESCE(?, accent),
             country = COALESCE(?, country),
             last_seen_at = datetime('now')
         WHERE id = ?`
      )
      .run(avatar || null, accent || null, cleanCountry || null, existing.id);
    return formatPlayer(database.prepare('SELECT * FROM players WHERE id = ?').get(existing.id));
  }

  const id = crypto.randomUUID();
  database
    .prepare(
      `INSERT INTO players (id, handle, avatar, accent, country)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(id, cleanHandle, avatar || '💎', accent || '#38bdf8', cleanCountry || 'GLB');

  database
    .prepare("INSERT OR IGNORE INTO player_unlocks (player_id, unlock_type, unlock_key) VALUES (?, 'title', 'Prism Novice')")
    .run(id);
  database
    .prepare("INSERT OR IGNORE INTO player_unlocks (player_id, unlock_type, unlock_key) VALUES (?, 'frame', 'none')")
    .run(id);

  return formatPlayer(database.prepare('SELECT * FROM players WHERE id = ?').get(id));
}

export function updatePlayerPreferences(playerId, prefs = {}, database = db) {
  const existing = database.prepare('SELECT * FROM players WHERE id = ?').get(playerId);
  if (!existing) return null;

  const allowedThemes = new Set(['aurora', 'sunset', 'obsidian']);
  const theme = allowedThemes.has(prefs.theme) ? prefs.theme : existing.theme;
  const soundEnabled = typeof prefs.soundEnabled === 'boolean' ? (prefs.soundEnabled ? 1 : 0) : existing.sound_enabled;
  const musicVolume = typeof prefs.musicVolume === 'number' ? Math.min(1, Math.max(0, prefs.musicVolume)) : (existing.music_volume ?? 0.65);
  const sfxVolume = typeof prefs.sfxVolume === 'number' ? Math.min(1, Math.max(0, prefs.sfxVolume)) : (existing.sfx_volume ?? 0.85);
  const keyHints = typeof prefs.keyHints === 'boolean' ? (prefs.keyHints ? 1 : 0) : existing.key_hints;
  const motionEnabled = typeof prefs.motionEnabled === 'boolean' ? (prefs.motionEnabled ? 1 : 0) : existing.motion_enabled;

  database
    .prepare(
      `UPDATE players
       SET sound_enabled = ?, music_volume = ?, sfx_volume = ?, key_hints = ?, motion_enabled = ?, theme = ?, last_seen_at = datetime('now')
       WHERE id = ?`
    )
    .run(soundEnabled, musicVolume, sfxVolume, keyHints, motionEnabled, theme, playerId);

  return formatPlayer(database.prepare('SELECT * FROM players WHERE id = ?').get(playerId));
}

export function updatePlayerCosmetics(playerId, { country, activeTitle, activeFrame } = {}, database = db) {
  const existing = database.prepare('SELECT * FROM players WHERE id = ?').get(playerId);
  if (!existing) return null;

  const cleanCountry = country
    ? String(country).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3) || existing.country
    : existing.country;

  let nextTitle = existing.active_title || 'Prism Novice';
  if (activeTitle) {
    const owned = database
      .prepare("SELECT 1 FROM player_unlocks WHERE player_id = ? AND unlock_type = 'title' AND unlock_key = ?")
      .get(playerId, activeTitle);
    if (owned || activeTitle === 'Prism Novice') nextTitle = activeTitle;
  }

  let nextFrame = existing.active_frame || 'none';
  if (activeFrame) {
    const owned = database
      .prepare("SELECT 1 FROM player_unlocks WHERE player_id = ? AND unlock_type = 'frame' AND unlock_key = ?")
      .get(playerId, activeFrame);
    if (owned || activeFrame === 'none') nextFrame = activeFrame;
  }

  database
    .prepare(
      `UPDATE players
       SET country = ?, active_title = ?, active_frame = ?, last_seen_at = datetime('now')
       WHERE id = ?`
    )
    .run(cleanCountry, nextTitle, nextFrame, playerId);

  return formatPlayer(database.prepare('SELECT * FROM players WHERE id = ?').get(playerId));
}

export function getPlayerStats(playerId, database = db) {
  const playerRow = database.prepare('SELECT * FROM players WHERE id = ?').get(playerId);
  if (!playerRow) return null;

  const totals = database
    .prepare(
      `SELECT
        COUNT(*) AS total_games,
        COALESCE(MAX(score), 0) AS best_score,
        COALESCE(MAX(max_combo), 0) AS best_combo,
        COALESCE(SUM(prisms_hit), 0) AS total_hits,
        COALESCE(AVG(accuracy), 0) AS avg_accuracy
      FROM scores
      WHERE player_id = ?`
    )
    .get(playerId);

  const modeBestRows = database
    .prepare(
      `SELECT mode, MAX(score) AS best_score, COUNT(*) AS plays
       FROM scores
       WHERE player_id = ?
       GROUP BY mode`
    )
    .all(playerId);

  const modeBests = { blitz: 0, survival: 0, daily: 0, one_life: 0, puzzle: 0, rhythm: 0 };
  const modePlays = { blitz: 0, survival: 0, daily: 0, one_life: 0, puzzle: 0, rhythm: 0 };
  for (const r of modeBestRows) {
    modeBests[r.mode] = r.best_score;
    modePlays[r.mode] = r.plays;
  }

  const dailyBest = database
    .prepare(
      `SELECT COALESCE(MAX(score), 0) AS best_score
       FROM scores
       WHERE player_id = ? AND mode = 'daily' AND challenge_date = ?`
    )
    .get(playerId, getTodayUTC());

  const recentScores = database
    .prepare(
      `SELECT id, mode, score, max_combo, prisms_hit, misses, accuracy, fever_count, duration_ms, challenge_date, highlights, created_at
       FROM scores
       WHERE player_id = ?
       ORDER BY created_at DESC, id DESC
       LIMIT 12`
    )
    .all(playerId);

  const unlockedRows = database
    .prepare('SELECT code, unlocked_at FROM achievements WHERE player_id = ?')
    .all(playerId);
  const unlockedMap = new Map(unlockedRows.map((r) => [r.code, r.unlocked_at]));

  const achievements = ACHIEVEMENT_DEFS.map((def) => ({
    ...def,
    unlocked: unlockedMap.has(def.code),
    unlockedAt: unlockedMap.get(def.code) || null,
  }));

  const collectionRows = database
    .prepare('SELECT item_key, count, first_seen_at FROM player_collection WHERE player_id = ?')
    .all(playerId);
  const colMap = new Map(collectionRows.map((r) => [r.item_key, r]));
  const collection = COLLECTION_DEFS.map((def) => ({
    ...def,
    discovered: colMap.has(def.key),
    count: colMap.get(def.key)?.count || 0,
    firstSeenAt: colMap.get(def.key)?.first_seen_at || null,
  }));

  const unlockRows = database
    .prepare('SELECT unlock_type, unlock_key FROM player_unlocks WHERE player_id = ?')
    .all(playerId);
  const titles = ['Prism Novice', ...unlockRows.filter((u) => u.unlock_type === 'title').map((u) => u.unlock_key)];
  const frames = ['none', ...unlockRows.filter((u) => u.unlock_type === 'frame').map((u) => u.unlock_key)];

  const formattedTotals = {
    totalGames: totals.total_games,
    bestScore: totals.best_score,
    bestCombo: totals.best_combo,
    totalHits: totals.total_hits,
    avgAccuracy: Number(totals.avg_accuracy.toFixed(1)),
    dailyBestToday: dailyBest.best_score,
  };

  const unlockedAchCount = achievements.filter((a) => a.unlocked).length;

  return {
    player: formatPlayer(playerRow),
    totals: formattedTotals,
    prismDna: computePrismDNA(formattedTotals, modePlays),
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
      highlights: s.highlights ? JSON.parse(s.highlights) : [],
      createdAt: s.created_at,
    })),
    achievements,
    collection,
    unlocks: {
      titles: Array.from(new Set(titles)),
      frames: Array.from(new Set(frames)),
    },
    sessionGoals: getSessionGoals(database, playerId),
    mysteryPortalUnlocked: unlockedAchCount >= 3,
  };
}

export function claimDailyLogin(playerId, database = db) {
  const today = getTodayUTC();
  const claimKey = `daily_login:${today}`;

  database.exec('BEGIN;');
  try {
    const player = database.prepare('SELECT * FROM players WHERE id = ?').get(playerId);
    if (!player) throw new Error('Player not found.');

    const existingClaim = database
      .prepare('SELECT 1 FROM reward_claims WHERE player_id = ? AND claim_key = ?')
      .get(playerId, claimKey);

    if (existingClaim) {
      database.exec('COMMIT;');
      return { alreadyClaimed: true, streak: player.daily_streak || 0, shardsAwarded: 0, usedFreeze: false };
    }

    const gap = daysBetweenUTC(player.last_login_date, today);
    let nextStreak = 1;
    let usedFreeze = false;
    let freezes = player.streak_freezes ?? 1;

    if (gap === 1) {
      nextStreak = (player.daily_streak || 0) + 1;
    } else if (gap === 2 && freezes > 0 && (player.daily_streak || 0) > 0) {
      nextStreak = (player.daily_streak || 0) + 1;
      freezes -= 1;
      usedFreeze = true;
    }

    if (nextStreak % 7 === 0) {
      freezes += 1;
    }

    const shardsAwarded = Math.min(80, 15 + nextStreak * 5);
    const comebackBonus = gap >= 3 && player.last_login_date ? 40 : 0;
    const totalShards = shardsAwarded + comebackBonus;

    database
      .prepare('INSERT INTO reward_claims (player_id, claim_key, reward_shards) VALUES (?, ?, ?)')
      .run(playerId, claimKey, totalShards);

    database
      .prepare(
        `UPDATE players
         SET daily_streak = ?, last_login_date = ?, streak_freezes = ?, shards = shards + ?, last_seen_at = datetime('now')
         WHERE id = ?`
      )
      .run(nextStreak, today, freezes, totalShards, playerId);

    database.exec('COMMIT;');
    return {
      alreadyClaimed: false,
      streak: nextStreak,
      shardsAwarded: totalShards,
      comebackBonus,
      usedFreeze,
      streakFreezes: freezes,
    };
  } catch (err) {
    database.exec('ROLLBACK;');
    throw err;
  }
}

export function claimRewardChest(playerId, database = db) {
  database.exec('BEGIN;');
  try {
    const player = database.prepare('SELECT * FROM players WHERE id = ?').get(playerId);
    if (!player) throw new Error('Player not found.');
    if ((player.chest_progress || 0) < 100) {
      throw new Error('Chest is not ready yet. Complete more runs to fill it.');
    }

    const rewardShards = 60;
    database
      .prepare('UPDATE players SET chest_progress = chest_progress - 100, shards = shards + ? WHERE id = ?')
      .run(rewardShards, playerId);

    database.exec('COMMIT;');
    return { shardsAwarded: rewardShards };
  } catch (err) {
    database.exec('ROLLBACK;');
    throw err;
  }
}

export function claimSessionGoal(playerId, goalId, database = db) {
  const goals = getSessionGoals(database, playerId);
  const goal = goals.find((g) => g.id === goalId);
  if (!goal) throw new Error('Goal not found.');
  if (!goal.completed) throw new Error('Goal not yet completed.');
  if (goal.claimed) return { alreadyClaimed: true, shardsAwarded: 0 };

  database.exec('BEGIN;');
  try {
    database
      .prepare('INSERT INTO reward_claims (player_id, claim_key, reward_shards) VALUES (?, ?, ?)')
      .run(playerId, goal.claimKey, goal.reward);
    database
      .prepare('UPDATE players SET shards = shards + ? WHERE id = ?')
      .run(goal.reward, playerId);
    database.exec('COMMIT;');
    return { alreadyClaimed: false, shardsAwarded: goal.reward };
  } catch (err) {
    database.exec('ROLLBACK;');
    throw err;
  }
}

export function prestigePlayer(playerId, database = db) {
  database.exec('BEGIN;');
  try {
    const player = database.prepare('SELECT * FROM players WHERE id = ?').get(playerId);
    if (!player) throw new Error('Player not found.');
    if ((player.level || 1) < 10) {
      throw new Error('Reach Level 10 to unlock Prestige.');
    }

    const nextPrestige = (player.prestige || 0) + 1;
    database
      .prepare(
        `UPDATE players
         SET prestige = ?, level = 1, xp = 0, shards = shards + 150, active_frame = 'prestige_emblem'
         WHERE id = ?`
      )
      .run(nextPrestige, playerId);

    database
      .prepare("INSERT OR IGNORE INTO player_unlocks (player_id, unlock_type, unlock_key) VALUES (?, 'frame', 'prestige_emblem')")
      .run(playerId);
    database
      .prepare("INSERT OR IGNORE INTO player_unlocks (player_id, unlock_type, unlock_key) VALUES (?, 'title', 'Ascended Luminary')")
      .run(playerId);

    database.exec('COMMIT;');
    return { prestige: nextPrestige, shardsAwarded: 150 };
  } catch (err) {
    database.exec('ROLLBACK;');
    throw err;
  }
}

export function getLeaderboard({ mode = 'blitz', limit = 15, timeframe = 'all', country = 'ALL', friends = '' } = {}, database = db) {
  const safeMode = ['blitz', 'survival', 'daily', 'one_life', 'puzzle', 'rhythm'].includes(mode) ? mode : 'blitz';
  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 15, 1), 50);
  const today = getTodayUTC();

  const whereClauses = ['s.mode = ?'];
  const params = [safeMode];

  if (safeMode === 'daily') {
    whereClauses.push('s.challenge_date = ?');
    params.push(today);
  } else if (timeframe === 'weekly') {
    whereClauses.push("s.created_at >= datetime('now', '-7 days')");
  }

  if (country && country !== 'ALL') {
    whereClauses.push('p.country = ?');
    params.push(String(country).toUpperCase().slice(0, 3));
  }

  if (friends && friends.trim().length > 0) {
    const handles = friends
      .split(',')
      .map((h) => h.trim())
      .filter(Boolean)
      .slice(0, 12);
    if (handles.length > 0) {
      whereClauses.push(`LOWER(p.handle) IN (${handles.map(() => 'LOWER(?)').join(',')})`);
      params.push(...handles);
    }
  }

  const whereSql = whereClauses.join(' AND ');
  const rows = database
    .prepare(
      `SELECT s.id, s.player_id, p.handle, p.avatar, p.accent, p.country, p.prestige, p.active_title, p.active_frame,
              s.mode, MAX(s.score) AS score, s.max_combo, s.prisms_hit, s.accuracy,
              s.fever_count, s.duration_ms, s.challenge_date, s.created_at
       FROM scores s
       JOIN players p ON p.id = s.player_id
       WHERE ${whereSql}
       GROUP BY s.player_id
       ORDER BY score DESC, s.accuracy DESC, s.created_at ASC
       LIMIT ?`
    )
    .all(...params, safeLimit);

  return rows.map((r, idx) => ({
    rank: idx + 1,
    id: r.id,
    playerId: r.player_id,
    handle: r.handle,
    avatar: r.avatar,
    accent: r.accent,
    country: r.country || 'GLB',
    prestige: r.prestige || 0,
    activeTitle: r.active_title || 'Prism Novice',
    activeFrame: r.active_frame || 'none',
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

export function getRecentActivity(limit = 10, database = db) {
  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 30);
  const rows = database
    .prepare(
      `SELECT s.id, p.handle, p.avatar, p.accent, s.mode, s.score, s.max_combo, s.accuracy, s.created_at
       FROM scores s
       JOIN players p ON p.id = s.player_id
       ORDER BY s.id DESC
       LIMIT ?`
    )
    .all(safeLimit);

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

export function getDuelChallenge(scoreId, database = db) {
  const row = database
    .prepare(
      `SELECT s.id, s.mode, s.score, s.max_combo, s.accuracy, s.seed_used, s.ghost_timeline,
              p.handle, p.avatar, p.accent
       FROM scores s
       JOIN players p ON p.id = s.player_id
       WHERE s.id = ?`
    )
    .get(scoreId);
  if (!row) return null;
  return {
    scoreId: row.id,
    mode: row.mode,
    targetScore: row.score,
    maxCombo: row.max_combo,
    accuracy: Number(row.accuracy.toFixed(1)),
    seed: row.seed_used || (row.id * 7919 + 20261223),
    ghostTimeline: row.ghost_timeline ? JSON.parse(row.ghost_timeline) : [],
    rival: {
      handle: row.handle,
      avatar: row.avatar,
      accent: row.accent,
    },
  };
}

export function recordScore(payload, database = db) {
  const {
    playerId,
    mode,
    score,
    maxCombo,
    prismsHit,
    misses,
    perfectHits = 0,
    accuracy,
    feverCount,
    durationMs,
    seedUsed = null,
    ghostTimeline = [],
    highlights = [],
    encountered = [],
    isPortalRun = false,
  } = payload;

  const player = database.prepare('SELECT * FROM players WHERE id = ?').get(playerId);
  if (!player) throw new Error('Player profile not found.');

  const safeMode = ['blitz', 'survival', 'daily', 'one_life', 'puzzle', 'rhythm'].includes(mode) ? mode : null;
  if (!safeMode) throw new Error('Invalid game mode.');

  const sScore = Math.floor(Number(score));
  const sMaxCombo = Math.floor(Number(maxCombo) || 0);
  const sHits = Math.floor(Number(prismsHit) || 0);
  const sMisses = Math.floor(Number(misses) || 0);
  const sPerfect = Math.max(0, Math.floor(Number(perfectHits) || 0));
  const sAccuracy = Math.min(100, Math.max(0, Number(accuracy) || 0));
  const sFever = Math.min(50, Math.max(0, Math.floor(Number(feverCount) || 0)));
  const sDuration = Math.min(600000, Math.max(0, Math.floor(Number(durationMs) || 0)));

  if (!Number.isFinite(sScore) || sScore < 0 || sScore > 250000) {
    throw new Error('Score value out of valid bounds.');
  }

  const maxTheoretical = Math.max(500, sHits * 1800 + 2500);
  if (sScore > maxTheoretical) {
    throw new Error('Score failed integrity verification.');
  }

  const safeGhost = Array.isArray(ghostTimeline)
    ? ghostTimeline
        .slice(0, 60)
        .filter((pt) => pt && Number.isFinite(Number(pt.t)) && Number.isFinite(Number(pt.s)))
        .map((pt) => ({ t: Math.max(0, Math.round(Number(pt.t))), s: Math.max(0, Math.round(Number(pt.s))) }))
    : [];

  const safeHighlights = Array.isArray(highlights)
    ? highlights.slice(0, 6).map((h) => String(h).slice(0, 60))
    : [];

  const challengeDate = safeMode === 'daily' ? getTodayUTC() : null;

  database.exec('BEGIN;');
  try {
    const prevBestRow =
      safeMode === 'daily'
        ? database
            .prepare(`SELECT COALESCE(MAX(score), -1) AS best FROM scores WHERE player_id = ? AND mode = 'daily' AND challenge_date = ?`)
            .get(playerId, challengeDate)
        : database
            .prepare(`SELECT COALESCE(MAX(score), -1) AS best FROM scores WHERE player_id = ? AND mode = ?`)
            .get(playerId, safeMode);

    const isPersonalBest = sScore > prevBestRow.best && sScore > 0;

    const info = database
      .prepare(
        `INSERT INTO scores (player_id, mode, score, max_combo, prisms_hit, misses, perfect_hits, accuracy, fever_count, duration_ms, challenge_date, seed_used, ghost_timeline, highlights)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        playerId,
        safeMode,
        sScore,
        sMaxCombo,
        sHits,
        sMisses,
        sPerfect,
        sAccuracy,
        sFever,
        sDuration,
        challengeDate,
        seedUsed ? Number(seedUsed) : null,
        JSON.stringify(safeGhost),
        JSON.stringify(safeHighlights)
      );

    // Server-computed XP, Leveling & Milestones
    const xpGain = Math.max(10, Math.round(sScore / 15) + sHits * 2 + sPerfect);
    let nextXp = (player.xp || 0) + xpGain;
    let nextLevel = player.level || 1;
    let shardsEarned = Math.max(5, Math.round(sScore / 80));

    while (nextXp >= xpNeededForLevel(nextLevel) && nextLevel < 100) {
      nextXp -= xpNeededForLevel(nextLevel);
      nextLevel += 1;

      const milestone = LEVEL_MILESTONES.find((m) => m.level === nextLevel);
      if (milestone) {
        const claimKey = `milestone:lvl${milestone.level}`;
        const already = database
          .prepare('SELECT 1 FROM reward_claims WHERE player_id = ? AND claim_key = ?')
          .get(playerId, claimKey);
        if (!already) {
          database
            .prepare('INSERT INTO reward_claims (player_id, claim_key, reward_shards) VALUES (?, ?, ?)')
            .run(playerId, claimKey, milestone.shards);
          database
            .prepare("INSERT OR IGNORE INTO player_unlocks (player_id, unlock_type, unlock_key) VALUES (?, 'title', ?)")
            .run(playerId, milestone.title);
          database
            .prepare("INSERT OR IGNORE INTO player_unlocks (player_id, unlock_type, unlock_key) VALUES (?, 'frame', ?)")
            .run(playerId, milestone.frame);
          shardsEarned += milestone.shards;
        }
      }
    }

    const nextChest = Math.min(200, (player.chest_progress || 0) + 25);

    database
      .prepare(
        `UPDATE players
         SET xp = ?, level = ?, shards = shards + ?, chest_progress = ?, last_seen_at = datetime('now')
         WHERE id = ?`
      )
      .run(nextXp, nextLevel, shardsEarned, nextChest, playerId);

    // Update Collection Book
    const validKeys = new Set(COLLECTION_DEFS.map((d) => d.key));
    const upsertCol = database.prepare(`
      INSERT INTO player_collection (player_id, item_key, count)
      VALUES (?, ?, 1)
      ON CONFLICT(player_id, item_key) DO UPDATE SET count = count + 1
    `);
    const checkCol = database.prepare('SELECT 1 FROM player_collection WHERE player_id = ? AND item_key = ?');
    for (const key of Array.isArray(encountered) ? encountered : []) {
      if (validKeys.has(key)) {
        const seen = checkCol.get(playerId, key);
        upsertCol.run(playerId, key);
        if (!seen) {
          const def = COLLECTION_DEFS.find((d) => d.key === key);
          if (def?.reward) {
            database.prepare('UPDATE players SET shards = shards + ? WHERE id = ?').run(def.reward, playerId);
          }
        }
      }
    }

    const totalGamesRow = database.prepare('SELECT COUNT(*) AS count FROM scores WHERE player_id = ?').get(playerId);

    const candidateCodes = ['first_spark'];
    if (sMaxCombo >= 10) candidateCodes.push('combo_surge');
    if (sMaxCombo >= 25) candidateCodes.push('combo_mythic');
    if (sHits >= 15 && sAccuracy >= 95) candidateCodes.push('sharp_eye');
    if (sScore >= 1000) candidateCodes.push('prism_master');
    if (sFever >= 2) candidateCodes.push('fever_dream');
    if (safeMode === 'daily') candidateCodes.push('daily_contender');
    if (totalGamesRow.count >= 5) candidateCodes.push('regular_player');

    const checkAch = database.prepare('SELECT 1 FROM achievements WHERE player_id = ? AND code = ?');
    const insertAch = database.prepare('INSERT INTO achievements (player_id, code) VALUES (?, ?)');
    const newlyUnlocked = [];

    for (const code of candidateCodes) {
      if (!checkAch.get(playerId, code)) {
        insertAch.run(playerId, code);
        const def = ACHIEVEMENT_DEFS.find((d) => d.code === code);
        if (def) newlyUnlocked.push(def);
      }
    }

    if (isPortalRun && sScore >= 400) {
      database
        .prepare("INSERT OR IGNORE INTO player_unlocks (player_id, unlock_type, unlock_key) VALUES (?, 'frame', 'portal_rift')")
        .run(playerId);
    }

    let rankRow;
    if (safeMode === 'daily') {
      rankRow = database
        .prepare(
          `SELECT COUNT(*) + 1 AS rank FROM (
            SELECT player_id, MAX(score) AS best_score
            FROM scores
            WHERE mode = 'daily' AND challenge_date = ?
            GROUP BY player_id
            HAVING best_score > ?
          )`
        )
        .get(challengeDate, Math.max(sScore, prevBestRow.best));
    } else {
      rankRow = database
        .prepare(
          `SELECT COUNT(*) + 1 AS rank FROM (
            SELECT player_id, MAX(score) AS best_score
            FROM scores
            WHERE mode = ?
            GROUP BY player_id
            HAVING best_score > ?
          )`
        )
        .get(safeMode, Math.max(sScore, prevBestRow.best));
    }

    database.exec('COMMIT;');

    return {
      scoreId: Number(info.lastInsertRowid),
      isPersonalBest,
      rank: rankRow.rank,
      xpGain,
      shardsEarned,
      newlyUnlocked,
      leaderboard: getLeaderboard({ mode: safeMode, limit: 15 }, database),
    };
  } catch (err) {
    database.exec('ROLLBACK;');
    throw err;
  }
}

export function getDailyMeta(playerId, database = db) {
  const date = getTodayUTC();
  const seed = getDailySeed(date);
  const summary = database
    .prepare(
      `SELECT COUNT(DISTINCT player_id) AS players, COALESCE(MAX(score), 0) AS top_score
       FROM scores
       WHERE mode = 'daily' AND challenge_date = ?`
    )
    .get(date);

  let myBest = 0;
  if (playerId) {
    const mine = database
      .prepare(
        `SELECT COALESCE(MAX(score), 0) AS best FROM scores
         WHERE mode = 'daily' AND challenge_date = ? AND player_id = ?`
      )
      .get(date, playerId);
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

export function getHealthSummary(database = db) {
  const players = database.prepare('SELECT COUNT(*) AS count FROM players').get().count;
  const scores = database.prepare('SELECT COUNT(*) AS count FROM scores').get().count;
  const achievements = database.prepare('SELECT COUNT(*) AS count FROM achievements').get().count;
  return {
    status: 'ok',
    engine: 'SQLite (node:sqlite)',
    dbPath: process.env.VERCEL === '1' ? '/tmp/game.db' : 'data/game.db',
    players,
    scores,
    achievements,
    today: getTodayUTC(),
  };
}
