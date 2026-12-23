import express from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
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
  getPlayerById,
  getPlayerStats,
  getRecentActivity,
  prestigePlayer,
  recordScore,
  rehydratePlayer,
  updatePlayerCosmetics,
  updatePlayerPreferences,
  upsertGooglePlayerAndMerge,
} from './db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.join(__dirname, '..', 'dist');

const app = express();
const PORT = process.env.PORT || 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_COOKIE = 'prism_session';

function signSession(playerId) {
  const payload = Buffer.from(
    JSON.stringify({ pid: playerId, exp: Date.now() + 30 * 24 * 60 * 60 * 1000 })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySession(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed?.pid || !parsed?.exp || Date.now() > parsed.exp) return null;
    return parsed.pid;
  } catch {
    return null;
  }
}

function extractSessionToken(req) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  const cookieHeader = req.headers.cookie || '';
  const match = cookieHeader
    .split(';')
    .map((s) => s.trim())
    .find((s) => s.startsWith(`${SESSION_COOKIE}=`));
  return match ? decodeURIComponent(match.slice(SESSION_COOKIE.length + 1)) : null;
}

function setSessionCookie(res, token) {
  const secure = process.env.NODE_ENV === 'production' || process.env.VERCEL === '1' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${30 * 86400}${secure}`
  );
}

const ALLOWED_ORIGIN_PATTERNS = [
  /^https:\/\/.*\.vercel\.app$/,
  /^http:\/\/localhost(:\d+)?$/,
  /^http:\/\/127\.0\.0\.1(:\d+)?$/,
  /^https:\/\/localhost(:\d+)?$/,
  /^capacitor:\/\/localhost$/,
  /^app:\/\/\.$/,
];

app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin) return cb(null, true);
      if (ALLOWED_ORIGIN_PATTERNS.some((re) => re.test(origin))) return cb(null, true);
      return cb(null, false);
    },
    credentials: true,
  })
);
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

app.get('/api/auth/me', (req, res) => {
  const token = extractSessionToken(req);
  const playerId = verifySession(token);
  if (!playerId) {
    return res.json({ authenticated: false, player: null, stats: null, googleConfigured: Boolean(process.env.GOOGLE_CLIENT_ID) });
  }
  const player = getPlayerById(playerId);
  if (!player) {
    return res.json({ authenticated: false, player: null, stats: null, rehydrateNeeded: true, googleConfigured: Boolean(process.env.GOOGLE_CLIENT_ID) });
  }
  const stats = getPlayerStats(playerId);
  res.json({ authenticated: true, player, stats, googleConfigured: Boolean(process.env.GOOGLE_CLIENT_ID) });
});

app.post('/api/auth/google', writeRateLimit, async (req, res) => {
  try {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) {
      return res.status(503).json({ error: 'Google Sign-In is awaiting GOOGLE_CLIENT_ID configuration.' });
    }
    const { credential, guestPlayerId } = req.body || {};
    if (!credential || typeof credential !== 'string') {
      return res.status(400).json({ error: 'Missing Google ID token credential.' });
    }

    const verifyRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
    );
    if (!verifyRes.ok) {
      return res.status(401).json({ error: 'Invalid Google ID token.' });
    }
    const tokenInfo = await verifyRes.json();
    if (!tokenInfo?.sub || tokenInfo.aud !== clientId) {
      return res.status(401).json({ error: 'Google token audience mismatch.' });
    }
    if (!tokenInfo.exp || Number(tokenInfo.exp) * 1000 < Date.now()) {
      return res.status(401).json({ error: 'Google token has expired.' });
    }

    const { player, mergedFromGuest } = upsertGooglePlayerAndMerge({
      googleSub: tokenInfo.sub,
      email: tokenInfo.email || null,
      name: tokenInfo.name || tokenInfo.given_name || null,
      avatarUrl: tokenInfo.picture || null,
      guestPlayerId: guestPlayerId || null,
    });

    const sessionToken = signSession(player.id);
    setSessionCookie(res, sessionToken);
    const stats = getPlayerStats(player.id);
    res.json({ player, stats, sessionToken, mergedFromGuest });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/logout', (_req, res) => {
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  res.json({ ok: true });
});

app.post('/api/player/rehydrate', writeRateLimit, (req, res) => {
  try {
    const player = rehydratePlayer(req.body || {});
    if (!player) return res.status(400).json({ error: 'Cannot rehydrate player.' });
    const sessionToken = signSession(player.id);
    setSessionCookie(res, sessionToken);
    const stats = getPlayerStats(player.id);
    res.json({ player, stats, sessionToken });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/player', writeRateLimit, (req, res) => {
  try {
    const player = getOrCreatePlayer(req.body || {});
    const stats = getPlayerStats(player.id);
    const sessionToken = signSession(player.id);
    setSessionCookie(res, sessionToken);
    res.json({ player, stats, sessionToken });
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

if (!process.env.VERCEL && !process.env.PRISM_EMBEDDED && fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (req, res) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'API route not found.' });
    }
    res.sendFile(path.join(distDir, 'index.html'));
  });
} else if (!process.env.VERCEL && process.env.PRISM_EMBEDDED && fs.existsSync(distDir)) {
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

if (!process.env.VERCEL && !process.env.PRISM_EMBEDDED) {
  app.listen(PORT, () => {
    console.log(`\n  PRISM RUSH server running at http://localhost:${PORT}`);
    console.log(`  Database: SQLite (data/game.db)\n`);
  });
}

export default app;
