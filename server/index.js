import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ACHIEVEMENT_DEFS,
  COLLECTION_DEFS,
  FRAME_DEFS,
  claimDailyLogin,
  claimRewardChest,
  claimSessionGoal,
  getDailyMeta,
  getDuelChallenge,
  getHealthSummary,
  getLeaderboard,
  getOrCreatePlayer,
  getPlayerStats,
  getRecentActivity,
  prestigePlayer,
  recordScore,
  updatePlayerCosmetics,
  updatePlayerPreferences,
} from './db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.join(__dirname, '..', 'dist');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '96kb' }));

// Lightweight in-memory sliding-window rate limiter for write endpoints
const writeHits = new Map();
function writeRateLimit(req, res, next) {
  const key = req.ip || req.headers['x-forwarded-for'] || 'local';
  const now = Date.now();
  const windowMs = 60000;
  const maxReqs = 45;
  const list = (writeHits.get(key) || []).filter((ts) => now - ts < windowMs);
  if (list.length >= maxReqs) {
    return res.status(429).json({ error: 'Too many requests. Please slow down.' });
  }
  list.push(now);
  writeHits.set(key, list);
  next();
}

app.get('/api/health', (_req, res) => {
  res.json(getHealthSummary());
});

app.get('/api/achievements', (_req, res) => {
  res.json({ achievements: ACHIEVEMENT_DEFS });
});

app.get('/api/collection', (_req, res) => {
  res.json({ collection: COLLECTION_DEFS, frames: FRAME_DEFS });
});

app.post('/api/player', writeRateLimit, (req, res) => {
  try {
    const player = getOrCreatePlayer(req.body || {});
    const stats = getPlayerStats(player.id);
    res.json({ player, stats });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/player/:id/stats', (req, res) => {
  const stats = getPlayerStats(req.params.id);
  if (!stats) {
    return res.status(404).json({ error: 'Player not found.' });
  }
  res.json(stats);
});

app.patch('/api/player/:id/preferences', writeRateLimit, (req, res) => {
  const updated = updatePlayerPreferences(req.params.id, req.body || {});
  if (!updated) {
    return res.status(404).json({ error: 'Player not found.' });
  }
  res.json({ player: updated });
});

app.patch('/api/player/:id/cosmetics', writeRateLimit, (req, res) => {
  const updated = updatePlayerCosmetics(req.params.id, req.body || {});
  if (!updated) {
    return res.status(404).json({ error: 'Player not found.' });
  }
  const stats = getPlayerStats(req.params.id);
  res.json({ player: updated, stats });
});

app.post('/api/player/:id/claim-daily', writeRateLimit, (req, res) => {
  try {
    const result = claimDailyLogin(req.params.id);
    const stats = getPlayerStats(req.params.id);
    res.json({ ...result, stats });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/player/:id/claim-chest', writeRateLimit, (req, res) => {
  try {
    const result = claimRewardChest(req.params.id);
    const stats = getPlayerStats(req.params.id);
    res.json({ ...result, stats });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/player/:id/claim-goal', writeRateLimit, (req, res) => {
  try {
    const result = claimSessionGoal(req.params.id, req.body?.goalId);
    const stats = getPlayerStats(req.params.id);
    res.json({ ...result, stats });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/player/:id/prestige', writeRateLimit, (req, res) => {
  try {
    const result = prestigePlayer(req.params.id);
    const stats = getPlayerStats(req.params.id);
    res.json({ ...result, stats });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/scores', writeRateLimit, (req, res) => {
  try {
    const result = recordScore(req.body || {});
    const stats = getPlayerStats(req.body.playerId);
    res.status(201).json({ ...result, stats });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/leaderboard', (req, res) => {
  const mode = String(req.query.mode || 'blitz');
  const limit = Number(req.query.limit || 15);
  const timeframe = String(req.query.timeframe || 'all');
  const country = String(req.query.country || 'ALL');
  const friends = String(req.query.friends || '');
  res.json({
    mode,
    timeframe,
    entries: getLeaderboard({ mode, limit, timeframe, country, friends }),
  });
});

app.get('/api/daily', (req, res) => {
  const playerId = req.query.playerId ? String(req.query.playerId) : null;
  res.json(getDailyMeta(playerId));
});

app.get('/api/activity', (req, res) => {
  const limit = Number(req.query.limit || 10);
  res.json({ items: getRecentActivity(limit) });
});

app.get('/api/duel/:scoreId', (req, res) => {
  const duel = getDuelChallenge(Number(req.params.scoreId));
  if (!duel) {
    return res.status(404).json({ error: 'Rival duel not found.' });
  }
  res.json(duel);
});

if (!process.env.VERCEL && fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (req, res) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'API route not found.' });
    }
    res.sendFile(path.join(distDir, 'index.html'));
  });
} else if (!process.env.VERCEL) {
  app.get('/', (_req, res) => {
    res.send('PRISM RUSH API is running. Build the frontend with `npm run build` to serve the UI.');
  });
}

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`\n  PRISM RUSH server running at http://localhost:${PORT}`);
    console.log(`  Database: SQLite (data/game.db)\n`);
  });
}

export default app;
