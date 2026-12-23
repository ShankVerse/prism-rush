import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Flame,
  Shield,
  Calendar,
  Trophy,
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Heart,
  Sparkles,
  Diamond,
  Award,
  SlidersHorizontal,
} from 'lucide-react';
import { api } from './utils/api.js';
import { sound } from './utils/audio.js';
import { createSeededRandom } from './utils/seededRandom.js';
import { PrismGlyph } from './components/PrismIcon.jsx';
import { LeaderboardPanel } from './components/LeaderboardPanel.jsx';
import { ProfileModal } from './components/ProfileModal.jsx';

const KEY_MAP = ['1', '2', '3', '4', 'Q', 'W', 'E', 'R', 'A', 'S', 'D', 'F', 'Z', 'X', 'C', 'V'];
const BLITZ_DURATION_MS = 45000;
const FEVER_DURATION_MS = 6000;
const PLAYER_STORAGE_KEY = 'prism_rush_handle_v1';

const MODE_OPTIONS = [
  { id: 'blitz', label: 'Blitz', desc: '45s rush · Golden prisms add +2s', icon: Flame },
  { id: 'survival', label: 'Survival', desc: '3 lives · Tempo climbs endlessly', icon: Shield },
  { id: 'daily', label: 'Daily Seed', desc: 'Same pattern for everyone today', icon: Calendar },
];

export default function App() {
  const [player, setPlayer] = useState(null);
  const [stats, setStats] = useState(null);
  const [health, setHealth] = useState(null);
  const [dailyMeta, setDailyMeta] = useState(null);

  const [mode, setMode] = useState('blitz');
  const [lbMode, setLbMode] = useState('blitz');
  const [leaderboard, setLeaderboard] = useState([]);
  const [activity, setActivity] = useState([]);
  const [lbLoading, setLbLoading] = useState(true);

  const [profileOpen, setProfileOpen] = useState(false);
  const [toast, setToast] = useState('');

  // Game UI state
  const [phase, setPhase] = useState('idle'); // idle | playing | paused | gameover
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);
  const [lives, setLives] = useState(3);
  const [timeLeftMs, setTimeLeftMs] = useState(BLITZ_DURATION_MS);
  const [feverCharge, setFeverCharge] = useState(0);
  const [feverActive, setFeverActive] = useState(false);
  const [feverTimeLeft, setFeverTimeLeft] = useState(0);
  const [prisms, setPrisms] = useState([]); // [{id, cell, kind, spawnAt, ttl}]
  const [effects, setEffects] = useState([]); // [{id, cell, text, tone}]
  const [nowTs, setNowTs] = useState(Date.now());
  const [lastResult, setLastResult] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Refs for smooth 60fps loop without stale closures
  const gameRef = useRef({
    phase: 'idle',
    mode: 'blitz',
    score: 0,
    combo: 0,
    maxCombo: 0,
    hits: 0,
    misses: 0,
    lives: 3,
    timeLeftMs: BLITZ_DURATION_MS,
    elapsedMs: 0,
    feverCharge: 0,
    feverTimeLeft: 0,
    feverCount: 0,
    prisms: [],
    spawnAcc: 0,
    nextPrismId: 1,
    nextEffectId: 1,
    rng: Math.random,
    lastTick: 0,
    submitted: false,
  });

  const toastTimerRef = useRef(null);
  const showToast = useCallback((msg) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(''), 2600);
  }, []);

  const refreshLeaderboard = useCallback(async (targetMode) => {
    setLbLoading(true);
    try {
      const [lb, act] = await Promise.all([
        api.getLeaderboard(targetMode, 15),
        api.getActivity(8),
      ]);
      setLeaderboard(lb.entries || []);
      setActivity(act.items || []);
    } catch {
      // ignore transient errors
    } finally {
      setLbLoading(false);
    }
  }, []);

  // Bootstrap player, health, daily seed & leaderboard from backend SQLite DB
  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const savedHandle = localStorage.getItem(PLAYER_STORAGE_KEY) || 'Guest Prism';
        const [healthRes, playerRes] = await Promise.all([
          api.health(),
          api.upsertPlayer({ handle: savedHandle }),
        ]);
        if (cancelled) return;
        setHealth(healthRes);
        setPlayer(playerRes.player);
        setStats(playerRes.stats);
        sound.setEnabled(playerRes.player.preferences.soundEnabled);

        const dailyRes = await api.getDaily(playerRes.player.id);
        if (!cancelled) setDailyMeta(dailyRes);
      } catch (err) {
        if (!cancelled) showToast(`Server sync issue: ${err.message}`);
      }
      if (!cancelled) refreshLeaderboard('blitz');
    }
    init();
    return () => {
      cancelled = true;
    };
  }, [refreshLeaderboard, showToast]);

  // Refresh leaderboard when tab changes
  useEffect(() => {
    refreshLeaderboard(lbMode);
  }, [lbMode, refreshLeaderboard]);

  const spawnEffect = useCallback((cell, text, tone = 'hit') => {
    const id = gameRef.current.nextEffectId++;
    setEffects((prev) => [...prev.slice(-14), { id, cell, text, tone }]);
    setTimeout(() => {
      setEffects((prev) => prev.filter((item) => item.id !== id));
    }, 560);
  }, []);

  const finalizeRun = useCallback(
    async (snapshot) => {
      if (snapshot.submitted) return;
      snapshot.submitted = true;
      snapshot.phase = 'gameover';
      setPhase('gameover');
      setPrisms([]);
      setFeverActive(false);

      const attempts = snapshot.hits + snapshot.misses;
      const accuracy = attempts > 0 ? Number(((snapshot.hits / attempts) * 100).toFixed(1)) : 100;
      setLastResult({
        score: snapshot.score,
        maxCombo: snapshot.maxCombo,
        hits: snapshot.hits,
        misses: snapshot.misses,
        accuracy,
        feverCount: snapshot.feverCount,
        isPersonalBest: false,
        rank: null,
        newlyUnlocked: [],
      });

      if (!player) {
        sound.playGameOver(false);
        return;
      }

      setSubmitting(true);
      try {
        const res = await api.submitScore({
          playerId: player.id,
          mode: snapshot.mode,
          score: snapshot.score,
          maxCombo: snapshot.maxCombo,
          prismsHit: snapshot.hits,
          misses: snapshot.misses,
          accuracy,
          feverCount: snapshot.feverCount,
          durationMs: Math.round(snapshot.elapsedMs),
        });
        setLastResult({
          score: snapshot.score,
          maxCombo: snapshot.maxCombo,
          hits: snapshot.hits,
          misses: snapshot.misses,
          accuracy,
          feverCount: snapshot.feverCount,
          isPersonalBest: res.isPersonalBest,
          rank: res.rank,
          newlyUnlocked: res.newlyUnlocked || [],
        });
        if (res.stats) setStats(res.stats);
        setLbMode(snapshot.mode);
        setLeaderboard(res.leaderboard || []);
        const [actRes, dailyRes, healthRes] = await Promise.all([
          api.getActivity(8),
          api.getDaily(player.id),
          api.health(),
        ]);
        setActivity(actRes.items || []);
        setDailyMeta(dailyRes);
        setHealth(healthRes);
        sound.playGameOver(res.isPersonalBest);
        if (res.isPersonalBest) {
          showToast('New Personal Best saved to SQLite!');
        }
      } catch (err) {
        showToast(`Could not save score: ${err.message}`);
        sound.playGameOver(false);
      } finally {
        setSubmitting(false);
      }
    },
    [player, showToast]
  );

  const spawnPrism = useCallback((now) => {
    const g = gameRef.current;
    const occupied = new Set(g.prisms.map((p) => p.cell));
    const free = [];
    for (let i = 0; i < 16; i += 1) {
      if (!occupied.has(i)) free.push(i);
    }
    if (free.length === 0) return;

    const cell = free[Math.floor(g.rng() * free.length)];
    const r = g.rng();
    const isFever = g.feverTimeLeft > 0;
    const progress = Math.min(1, g.elapsedMs / 55000);

    let kind = 'crystal';
    if (r < (isFever ? 0.2 : 0.11)) {
      kind = 'gold';
    } else if (r < (isFever ? 0.36 : 0.26)) {
      kind = 'echo';
    } else if (!isFever && r > 0.85 - progress * 0.08) {
      kind = 'void';
    }

    const baseTtl = Math.max(920, 2050 - progress * 720);
    const ttl =
      kind === 'gold'
        ? Math.max(850, baseTtl * 0.82)
        : kind === 'void'
        ? Math.max(1050, baseTtl * 0.92)
        : baseTtl;

    g.prisms.push({
      id: g.nextPrismId++,
      cell,
      kind,
      spawnAt: now,
      ttl,
    });
  }, []);

  const syncHudFromRef = useCallback((now) => {
    const g = gameRef.current;
    setScore(g.score);
    setCombo(g.combo);
    setMaxCombo(g.maxCombo);
    setHits(g.hits);
    setMisses(g.misses);
    setLives(g.lives);
    setTimeLeftMs(Math.max(0, g.timeLeftMs));
    setFeverCharge(g.feverCharge);
    setFeverTimeLeft(Math.max(0, g.feverTimeLeft));
    setFeverActive(g.feverTimeLeft > 0);
    setPrisms([...g.prisms]);
    setNowTs(now);
  }, []);

  // Main requestAnimationFrame loop
  useEffect(() => {
    let rafId = 0;
    const loop = () => {
      const g = gameRef.current;
      const now = Date.now();
      if (g.phase === 'playing') {
        const dt = Math.min(80, Math.max(0, now - g.lastTick));
        g.lastTick = now;
        g.elapsedMs += dt;

        // Fever countdown
        if (g.feverTimeLeft > 0) {
          g.feverTimeLeft = Math.max(0, g.feverTimeLeft - dt);
        }

        // Blitz / Daily countdown
        if (g.mode === 'blitz' || g.mode === 'daily') {
          g.timeLeftMs = Math.max(0, g.timeLeftMs - dt);
          if (g.timeLeftMs <= 0) {
            g.prisms = [];
            syncHudFromRef(now);
            finalizeRun(g);
            rafId = requestAnimationFrame(loop);
            return;
          }
        }

        // Expire old prisms
        const remaining = [];
        for (const p of g.prisms) {
          if (now - p.spawnAt >= p.ttl) {
            if (p.kind !== 'void') {
              g.misses += 1;
              g.combo = 0;
              spawnEffect(p.cell, 'MISS', 'bad');
              sound.playMiss();
              if (g.mode === 'survival') {
                g.lives = Math.max(0, g.lives - 1);
                if (g.lives <= 0) {
                  g.prisms = [];
                  syncHudFromRef(now);
                  finalizeRun(g);
                  rafId = requestAnimationFrame(loop);
                  return;
                }
              }
            }
          } else {
            remaining.push(p);
          }
        }
        g.prisms = remaining;

        // Adaptive spawn interval
        const progress = Math.min(1, g.elapsedMs / 55000);
        const interval =
          g.feverTimeLeft > 0
            ? Math.max(320, 480 - progress * 100)
            : Math.max(380, 820 - progress * 340);

        g.spawnAcc += dt;
        const maxActive = g.feverTimeLeft > 0 ? 5 : 4;
        if (g.spawnAcc >= interval && g.prisms.length < maxActive) {
          g.spawnAcc = 0;
          spawnPrism(now);
        }

        syncHudFromRef(now);
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [finalizeRun, spawnEffect, spawnPrism, syncHudFromRef]);

  const startGame = useCallback(
    (targetMode = mode) => {
      sound.ensureContext();
      sound.playStart();
      const g = gameRef.current;
      const now = Date.now();
      const seed = dailyMeta?.seed ?? 20261223;

      g.phase = 'playing';
      g.mode = targetMode;
      g.score = 0;
      g.combo = 0;
      g.maxCombo = 0;
      g.hits = 0;
      g.misses = 0;
      g.lives = 3;
      g.timeLeftMs = BLITZ_DURATION_MS;
      g.elapsedMs = 0;
      g.feverCharge = 0;
      g.feverTimeLeft = 0;
      g.feverCount = 0;
      g.prisms = [];
      g.spawnAcc = 0;
      g.rng = targetMode === 'daily' ? createSeededRandom(seed) : Math.random;
      g.lastTick = now;
      g.submitted = false;

      setMode(targetMode);
      setLbMode(targetMode);
      setPhase('playing');
      setEffects([]);
      setLastResult(null);

      // Spawn two opening prisms so action starts instantly
      spawnPrism(now);
      spawnPrism(now + 10);
      syncHudFromRef(now);
    },
    [dailyMeta, mode, spawnPrism, syncHudFromRef]
  );

  const togglePause = useCallback(() => {
    const g = gameRef.current;
    if (g.phase === 'playing') {
      g.phase = 'paused';
      setPhase('paused');
      sound.playClick();
    } else if (g.phase === 'paused') {
      g.phase = 'playing';
      g.lastTick = Date.now();
      setPhase('playing');
      sound.playClick();
    }
  }, []);

  const handleCellAction = useCallback(
    (cellIndex) => {
      const g = gameRef.current;
      if (g.phase !== 'playing') return;

      const idx = g.prisms.findIndex((p) => p.cell === cellIndex);
      if (idx === -1) {
        // Empty tap penalty breaks combo softly
        if (g.combo > 0) {
          g.combo = 0;
          setCombo(0);
        }
        g.misses += 1;
        setMisses(g.misses);
        spawnEffect(cellIndex, '×', 'bad');
        sound.playMiss();
        return;
      }

      const [hitPrism] = g.prisms.splice(idx, 1);

      if (hitPrism.kind === 'void') {
        g.combo = 0;
        g.misses += 1;
        spawnEffect(cellIndex, 'VOID!', 'bad');
        sound.playVoid();

        if (g.mode === 'survival') {
          g.lives = Math.max(0, g.lives - 1);
          if (g.lives <= 0) {
            syncHudFromRef(Date.now());
            finalizeRun(g);
            return;
          }
        } else {
          g.timeLeftMs = Math.max(0, g.timeLeftMs - 3000);
          if (g.timeLeftMs <= 0) {
            syncHudFromRef(Date.now());
            finalizeRun(g);
            return;
          }
        }
        syncHudFromRef(Date.now());
        return;
      }

      // Valid hit!
      g.hits += 1;
      g.combo += 1;
      if (g.combo > g.maxCombo) g.maxCombo = g.combo;

      const isFever = g.feverTimeLeft > 0;
      const mult = g.combo >= 20 ? 5 : g.combo >= 12 ? 3 : g.combo >= 5 ? 2 : 1;
      const basePoints =
        hitPrism.kind === 'gold' ? 35 : hitPrism.kind === 'echo' ? 20 : 10;
      const totalPoints = basePoints * mult * (isFever ? 2 : 1);
      g.score += totalPoints;

      if (hitPrism.kind === 'gold' && (g.mode === 'blitz' || g.mode === 'daily')) {
        g.timeLeftMs += 2000;
        spawnEffect(cellIndex, `+${totalPoints} +2s`, 'gold');
      } else if (hitPrism.kind === 'echo') {
        spawnEffect(cellIndex, `+${totalPoints}`, 'echo');
      } else {
        spawnEffect(cellIndex, `+${totalPoints}`, isFever ? 'gold' : 'hit');
      }

      sound.playHit(g.combo, hitPrism.kind, isFever);

      // Fever charge
      if (!isFever) {
        const gain = hitPrism.kind === 'echo' ? 26 : hitPrism.kind === 'gold' ? 18 : 10;
        g.feverCharge = Math.min(100, g.feverCharge + gain);
        if (g.feverCharge >= 100) {
          g.feverCharge = 0;
          g.feverTimeLeft = FEVER_DURATION_MS;
          g.feverCount += 1;
          sound.playFever();
          showToast('PRISM FEVER · 2x POINTS!');
        }
      }

      syncHudFromRef(Date.now());
    },
    [finalizeRun, showToast, spawnEffect, syncHudFromRef]
  );

  // Keyboard bindings
  useEffect(() => {
    const onKeyDown = (e) => {
      if (profileOpen) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === 'Enter' && (phase === 'idle' || phase === 'gameover')) {
        e.preventDefault();
        startGame(mode);
        return;
      }
      if (e.code === 'Space' && (phase === 'playing' || phase === 'paused')) {
        e.preventDefault();
        togglePause();
        return;
      }
      if (e.key.toLowerCase() === 'p' && (phase === 'playing' || phase === 'paused')) {
        togglePause();
        return;
      }
      if (phase !== 'playing') return;

      const key = e.key.toUpperCase();
      const idx = KEY_MAP.indexOf(key);
      if (idx !== -1) {
        e.preventDefault();
        handleCellAction(idx);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleCellAction, phase, profileOpen, togglePause]);

  const handleSaveProfile = async ({ handle, avatar, accent }) => {
    const res = await api.upsertPlayer({ handle, avatar, accent });
    setPlayer(res.player);
    setStats(res.stats);
    localStorage.setItem(PLAYER_STORAGE_KEY, res.player.handle);
    sound.setEnabled(res.player.preferences.soundEnabled);
    const [dailyRes, healthRes] = await Promise.all([
      api.getDaily(res.player.id),
      api.health(),
    ]);
    setDailyMeta(dailyRes);
    setHealth(healthRes);
    refreshLeaderboard(lbMode);
    setProfileOpen(false);
    showToast(`Signed in as ${res.player.handle}`);
  };

  const handleUpdatePrefs = async (partial) => {
    if (!player) return;
    if (typeof partial.soundEnabled === 'boolean') {
      sound.setEnabled(partial.soundEnabled);
    }
    try {
      const res = await api.updatePreferences(player.id, partial);
      setPlayer(res.player);
    } catch (err) {
      showToast(`Preference error: ${err.message}`);
    }
  };

  const prefs = player?.preferences || {
    soundEnabled: true,
    keyHints: true,
    motionEnabled: true,
    theme: 'aurora',
  };

  const currentBest =
    mode === 'daily'
      ? stats?.totals?.dailyBestToday || 0
      : stats?.modeBests?.[mode] || 0;

  const comboMult = combo >= 20 ? 5 : combo >= 12 ? 3 : combo >= 5 ? 2 : 1;
  const activeModeObj = MODE_OPTIONS.find((m) => m.id === mode);
  const prismByCell = new Map(prisms.map((p) => [p.cell, p]));

  return (
    <div
      className={`app-shell ${prefs.motionEnabled ? 'motion-on' : 'motion-off'} ${
        feverActive ? 'fever-active' : ''
      }`}
      data-theme={prefs.theme}
    >
      {/* Ambient Aurora Mesh Layer */}
      <div className="aurora-stage" aria-hidden="true">
        <div className="aurora-orb orb-1" />
        <div className="aurora-orb orb-2" />
        <div className="aurora-orb orb-3" />
        <div className="aurora-orb orb-4" />
        <div className="aurora-grain" />
      </div>

      <div className="content-wrap">
        {/* Top Glass Navbar */}
        <header className="glass-card topbar">
          <div className="brand">
            <div className="brand-mark" aria-hidden="true">
              <Diamond size={20} fill="currentColor" />
            </div>
            <div>
              <h1 className="brand-title">PRISM RUSH</h1>
              <div className="brand-sub">Glassmorphic Reflex & Combo Arcade</div>
            </div>
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="icon-btn"
              aria-label={prefs.soundEnabled ? 'Mute sound' : 'Unmute sound'}
              title={prefs.soundEnabled ? 'Mute sound' : 'Unmute sound'}
              onClick={() => handleUpdatePrefs({ soundEnabled: !prefs.soundEnabled })}
            >
              {prefs.soundEnabled ? <Volume2 size={17} /> : <VolumeX size={17} />}
            </button>

            <button
              type="button"
              className="icon-btn"
              aria-label="Open settings and badges"
              title="Settings & Badges"
              onClick={() => {
                sound.playClick();
                setProfileOpen(true);
              }}
            >
              <SlidersHorizontal size={17} />
            </button>

            <button
              type="button"
              className="profile-pill"
              onClick={() => {
                sound.playClick();
                setProfileOpen(true);
              }}
            >
              <span
                className="profile-avatar"
                style={{
                  background: `${player?.accent || '#38bdf8'}33`,
                }}
                aria-hidden="true"
              >
                {player?.avatar || '💎'}
              </span>
              <span>{player?.handle || 'Player'}</span>
            </button>
          </div>
        </header>

        {/* Main Workspace: Game Arena + Live Leaderboard */}
        <main className="main-grid">
          <section className={`glass-card arena-card ${feverActive ? 'fever' : ''}`}>
            <div className="arena-toolbar">
              <div className="mode-tabs" role="tablist" aria-label="Game mode">
                {MODE_OPTIONS.map((m) => {
                  const Icon = m.icon;
                  const active = mode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      className={`mode-tab ${active ? 'active' : ''}`}
                      onClick={() => {
                        if (phase === 'playing') return;
                        setMode(m.id);
                        setLbMode(m.id);
                        sound.playClick();
                      }}
                      disabled={phase === 'playing'}
                    >
                      <Icon size={14} aria-hidden="true" />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="arena-controls">
                <div className="best-chip" title="Your personal best in this mode">
                  <Trophy size={13} aria-hidden="true" />
                  <span>Best {currentBest.toLocaleString()}</span>
                </div>

                {(phase === 'playing' || phase === 'paused') && (
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={togglePause}
                    aria-label={phase === 'paused' ? 'Resume game' : 'Pause game'}
                    title={phase === 'paused' ? 'Resume (P)' : 'Pause (P)'}
                  >
                    {phase === 'paused' ? <Play size={16} /> : <Pause size={16} />}
                  </button>
                )}

                {phase !== 'idle' && (
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => startGame(mode)}
                    aria-label="Restart round"
                    title="Restart"
                  >
                    <RotateCcw size={16} />
                  </button>
                )}
              </div>
            </div>

            {/* Live HUD Metrics */}
            <div className="hud-strip">
              <div className="hud-box">
                <span className="hud-label">Score</span>
                <div className="hud-value">{score.toLocaleString()}</div>
              </div>

              <div className="hud-box">
                <span className="hud-label">Combo</span>
                <div className={`hud-value ${combo >= 5 ? 'combo-hot' : ''}`}>
                  {combo}
                  <span style={{ fontSize: '0.82rem', opacity: 0.85 }}>×{comboMult}</span>
                </div>
              </div>

              <div className="hud-box">
                <span className="hud-label">{mode === 'survival' ? 'Lives' : 'Timer'}</span>
                <div className="hud-value">
                  {mode === 'survival' ? (
                    <span className="lives-row" aria-label={`${lives} lives left`}>
                      {[0, 1, 2].map((i) => (
                        <Heart
                          key={i}
                          size={20}
                          className={i < lives ? 'heart-on' : 'heart-off'}
                        />
                      ))}
                    </span>
                  ) : (
                    `${(timeLeftMs / 1000).toFixed(1)}s`
                  )}
                </div>
              </div>

              <div className="hud-box">
                <span className="hud-label">Accuracy</span>
                <div className="hud-value">
                  {hits + misses > 0
                    ? `${Math.round((hits / (hits + misses)) * 100)}%`
                    : '100%'}
                </div>
              </div>
            </div>

            {/* Fever Charge Bar */}
            <div className="fever-bar-wrap">
              <div className="fever-meta">
                {feverActive ? (
                  <span className="fever-badge">
                    <Sparkles size={13} aria-hidden="true" />
                    PRISM FEVER · 2× SCORE ({(feverTimeLeft / 1000).toFixed(1)}s)
                  </span>
                ) : (
                  <span>Fever Gauge</span>
                )}
                <span>{feverActive ? 'ACTIVE' : `${Math.round(feverCharge)}%`}</span>
              </div>
              <div className="fever-track">
                <div
                  className={`fever-fill ${feverActive ? 'active' : ''}`}
                  style={{
                    width: `${feverActive ? (feverTimeLeft / FEVER_DURATION_MS) * 100 : feverCharge}%`,
                  }}
                />
              </div>
            </div>

            {/* 4x4 Frosted Prism Grid */}
            <div className="board-shell">
              <div className="prism-grid" role="group" aria-label="Prism game board">
                {Array.from({ length: 16 }).map((_, cellIdx) => {
                  const p = prismByCell.get(cellIdx);
                  const lifeRatio = p ? Math.max(0, 1 - (nowTs - p.spawnAt) / p.ttl) : 0;
                  const cellEffects = effects.filter((fx) => fx.cell === cellIdx);

                  return (
                    <button
                      key={cellIdx}
                      type="button"
                      className="prism-cell"
                      aria-label={p ? `${p.kind} prism at slot ${KEY_MAP[cellIdx]}` : `Empty slot ${KEY_MAP[cellIdx]}`}
                      disabled={phase !== 'playing'}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        handleCellAction(cellIdx);
                      }}
                    >
                      {prefs.keyHints && (
                        <span className="key-cap" aria-hidden="true">
                          {KEY_MAP[cellIdx]}
                        </span>
                      )}

                      {p && (
                        <div className={`prism-orb ${p.kind}`}>
                          <span
                            className="prism-ring"
                            style={{
                              transform: `scale(${0.7 + lifeRatio * 0.36})`,
                              opacity: 0.28 + lifeRatio * 0.65,
                            }}
                          />
                          <PrismGlyph kind={p.kind} />
                          {p.kind === 'gold' && <span className="prism-badge">+2s</span>}
                          {p.kind === 'void' && <span className="prism-badge">!</span>}
                        </div>
                      )}

                      {cellEffects.map((fx) => (
                        <React.Fragment key={fx.id}>
                          <span className={`cell-flash ${fx.tone}`} />
                          <span className={`float-pop ${fx.tone}`}>{fx.text}</span>
                        </React.Fragment>
                      ))}
                    </button>
                  );
                })}
              </div>

              {/* Idle Start Overlay */}
              {phase === 'idle' && (
                <div className="board-overlay">
                  <h2 className="overlay-title">{activeModeObj?.label} Mode</h2>
                  <p className="overlay-desc">{activeModeObj?.desc}</p>
                  <div className="prism-legend">
                    <span className="legend-chip">
                      <span className="legend-dot crystal" /> Crystal +10
                    </span>
                    <span className="legend-chip">
                      <span className="legend-dot echo" /> Echo +20 / Fever
                    </span>
                    <span className="legend-chip">
                      <span className="legend-dot gold" /> Gold +35 / +2s
                    </span>
                    <span className="legend-chip">
                      <span className="legend-dot void" /> Avoid Void
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => startGame(mode)}
                  >
                    <Play size={17} fill="currentColor" aria-hidden="true" />
                    <span>Start Playing</span>
                  </button>
                </div>
              )}

              {/* Pause Overlay */}
              {phase === 'paused' && (
                <div className="board-overlay">
                  <h2 className="overlay-title">Paused</h2>
                  <p className="overlay-desc">
                    Take a breather. Press P or Space anytime to jump right back in.
                  </p>
                  <div className="btn-row">
                    <button type="button" className="btn-primary" onClick={togglePause}>
                      <Play size={16} fill="currentColor" aria-hidden="true" />
                      <span>Resume</span>
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => startGame(mode)}
                    >
                      <RotateCcw size={16} aria-hidden="true" />
                      <span>Restart</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Game Over Summary Overlay */}
              {phase === 'gameover' && (
                <div className="board-overlay">
                  {lastResult?.isPersonalBest && (
                    <div className="pb-banner">
                      <Trophy size={14} aria-hidden="true" />
                      NEW PERSONAL BEST!
                    </div>
                  )}
                  <h2 className="overlay-title">
                    {score.toLocaleString()} pts
                  </h2>
                  <p className="overlay-desc">
                    {submitting
                      ? 'Saving score to SQLite database...'
                      : lastResult?.rank
                      ? `Ranked #${lastResult.rank} on the ${mode.toUpperCase()} leaderboard!`
                      : 'Run complete!'}
                  </p>

                  <div className="overlay-stats-grid">
                    <div className="overlay-stat">
                      <span>Hits</span>
                      <strong>{lastResult?.hits ?? hits}</strong>
                    </div>
                    <div className="overlay-stat">
                      <span>Max Combo</span>
                      <strong>{lastResult?.maxCombo ?? maxCombo}x</strong>
                    </div>
                    <div className="overlay-stat">
                      <span>Accuracy</span>
                      <strong>{lastResult?.accuracy ?? 100}%</strong>
                    </div>
                  </div>

                  {lastResult?.newlyUnlocked?.length > 0 && (
                    <div className="unlock-toast-list">
                      {lastResult.newlyUnlocked.map((ach) => (
                        <span key={ach.code} className="unlock-pill">
                          <Award size={13} aria-hidden="true" />
                          Unlocked: {ach.title}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="btn-row">
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => startGame(mode)}
                    >
                      <RotateCcw size={16} aria-hidden="true" />
                      <span>Play Again</span>
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => setProfileOpen(true)}
                    >
                      <Award size={16} aria-hidden="true" />
                      <span>View Badges</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="arena-footer">
              <span className="tip-text">
                <Sparkles size={14} className="accent-icon" aria-hidden="true" />
                Click, tap, or use keys <strong>1–4 / Q–R / A–F / Z–V</strong>
              </span>
              <span className="tip-text">
                {dailyMeta?.playersCount ?? 0} daily players · Seed #{dailyMeta?.seed ?? '—'}
              </span>
            </div>
          </section>

          <LeaderboardPanel
            activeMode={lbMode}
            onSelectMode={setLbMode}
            entries={leaderboard}
            activity={activity}
            currentPlayerId={player?.id}
            loading={lbLoading}
            dailyMeta={dailyMeta}
          />
        </main>
      </div>

      <ProfileModal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        player={player}
        stats={stats}
        onSaveProfile={handleSaveProfile}
        onUpdatePrefs={handleUpdatePrefs}
        health={health}
      />

      {toast && (
        <div className="status-banner" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
