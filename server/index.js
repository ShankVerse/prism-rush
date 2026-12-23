import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ACHIEVEMENT_DEFS,
  getDailyMeta,
  getHealthSummary,
  getLeaderboard,
  getOrCreatePlayer,
  getPlayerStats,
  getRecentActivity,
  recordScore,
  updatePlayerPreferences,
} from './db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.join(__dirname, '..', 'dist');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '64kb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json(getHealthSummary());
});

// Achievement metadata
app.get('/api/achievements', (_req, res) => {
  res.json({ achievements: ACHIEVEMENT_DEFS });
});

// Create / load player profile
app.post('/api/player', (req, res) => {
  try {
    const player = getOrCreatePlayer(req.body || {});
    const stats = getPlayerStats(player.id);
    res.json({ player, stats });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Fetch player profile + stats
app.get('/api/player/:id/stats', (req, res) => {
  const stats = getPlayerStats(req.params.id);
  if (!stats) {
    return res.status(404).json({ error: 'Player not found.' });
  }
  res.json(stats);
});

// Update player preferences
app.patch('/api/player/:id/preferences', (req, res) => {
  const updated = updatePlayerPreferences(req.params.id, req.body || {});
  if (!updated) {
    return res.status(404).json({ error: 'Player not found.' });
  }
  res.json({ player: updated });
});

// Submit game score
app.post('/api/scores', (req, res) => {
  try {
    const result = recordScore(req.body || {});
    const stats = getPlayerStats(req.body.playerId);
    res.status(201).json({ ...result, stats });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Global leaderboard
app.get('/api/leaderboard', (req, res) => {
  const mode = String(req.query.mode || 'blitz');
  const limit = Number(req.query.limit || 15);
  res.json({
    mode,
    entries: getLeaderboard(mode, limit),
  });
});

// Daily challenge metadata
app.get('/api/daily', (req, res) => {
  const playerId = req.query.playerId ? String(req.query.playerId) : null;
  res.json(getDailyMeta(playerId));
});

// Recent global activity ticker
app.get('/api/activity', (req, res) => {
  const limit = Number(req.query.limit || 10);
  res.json({ items: getRecentActivity(limit) });
});

// Serve built frontend (for local production runs; Vercel serves dist/ via CDN)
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
