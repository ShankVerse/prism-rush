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
  Sparkles,
  Diamond,
  SlidersHorizontal,
} from 'lucide-react';
import { api } from './utils/api.js';
import { sound } from './utils/audio.js';
import { createSeededRandom } from './utils/seededRandom.js';
import { GameHud } from './components/GameHud.jsx';
import { PrismGrid } from './components/PrismGrid.jsx';
import { LeaderboardPanel } from './components/LeaderboardPanel.jsx';
import { ProfileModal } from './components/ProfileModal.jsx';
import { GlassPanel } from './components/ui/GlassPanel.jsx';
import { GlassButton } from './components/ui/GlassButton.jsx';
import { SegmentedControl } from './components/ui/SegmentedControl.jsx';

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

  const [phase, setPhase] = useState('idle');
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
  const [prisms, setPrisms] = useState([]);
  const [effects, setEffects] = useState([]);
  const [nowTs, setNowTs] = useState(Date.now());
  const [lastResult, setLastResult] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const particleRef = useRef(null);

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

  useEffect(() => {
    refreshLeaderboard(lbMode);
  }, [lbMode, refreshLeaderboard]);

  const spawnEffect = useCallback((cell, text, tone = 'hit', withBurst = false) => {
    const id = gameRef.current.nextEffectId++;
    setEffects((prev) => [...prev.slice(-14), { id, cell, text, tone }]);
    if (withBurst) {
      particleRef.current?.burst(cell, tone);
    }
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

  useEffect(() => {
    let rafId = 0;
    const loop = () => {
      const g = gameRef.current;
      const now = Date.now();
      if (g.phase === 'playing') {
        const dt = Math.min(80, Math.max(0, now - g.lastTick));
        g.lastTick = now;
        g.elapsedMs += dt;

        if (g.feverTimeLeft > 0) {
          g.feverTimeLeft = Math.max(0, g.feverTimeLeft - dt);
        }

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

        const remaining = [];
        for (const p of g.prisms) {
          if (now - p.spawnAt >= p.ttl) {
            if (p.kind !== 'void') {
              g.misses += 1;
              g.combo = 0;
              spawnEffect(p.cell, 'MISS', 'bad', false);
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
    } else if (g.phase === 'paused') {
      g.phase = 'playing';
      g.lastTick = Date.now();
      setPhase('playing');
    }
  }, []);

  const handleCellAction = useCallback(
    (cellIndex) => {
      const g = gameRef.current;
      if (g.phase !== 'playing') return;

      const idx = g.prisms.findIndex((p) => p.cell === cellIndex);
      if (idx === -1) {
        if (g.combo > 0) {
          g.combo = 0;
          setCombo(0);
        }
        g.misses += 1;
        setMisses(g.misses);
        spawnEffect(cellIndex, '×', 'bad', false);
        sound.playMiss();
        return;
      }

      const [hitPrism] = g.prisms.splice(idx, 1);

      if (hitPrism.kind === 'void') {
        g.combo = 0;
        g.misses += 1;
        spawnEffect(cellIndex, 'VOID!', 'bad', true);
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
        spawnEffect(cellIndex, `+${totalPoints} +2s`, 'gold', true);
      } else if (hitPrism.kind === 'echo') {
        spawnEffect(cellIndex, `+${totalPoints}`, 'echo', true);
      } else {
        spawnEffect(cellIndex, `+${totalPoints}`, isFever ? 'gold' : 'hit', true);
      }

      sound.playHit(g.combo, hitPrism.kind, isFever);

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
  }, [handleCellAction, mode, phase, profileOpen, startGame, togglePause]);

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
      <div className="aurora-stage" aria-hidden="true">
        <div className="aurora-orb orb-1" />
        <div className="aurora-orb orb-2" />
        <div className="aurora-orb orb-3" />
        <div className="aurora-orb orb-4" />
        <div className="aurora-grain" />
      </div>

      <div className="content-wrap">
        <GlassPanel as="header" className="topbar">
          <div className="brand">
            <div className="brand-mark" aria-hidden="true">
              <Diamond size={20} fill="currentColor" />
            </div>
            <div>
              <h1 className="brand-title">PRISM RUSH</h1>
              <div className="brand-sub">iOS Liquid Glass Reflex Arcade</div>
            </div>
          </div>

          <div className="topbar-actions">
            <GlassButton
              variant="icon"
              aria-label={prefs.soundEnabled ? 'Mute sound' : 'Unmute sound'}
              title={prefs.soundEnabled ? 'Mute sound' : 'Unmute sound'}
              onClick={() => handleUpdatePrefs({ soundEnabled: !prefs.soundEnabled })}
            >
              {prefs.soundEnabled ? <Volume2 size={17} /> : <VolumeX size={17} />}
            </GlassButton>

            <GlassButton
              variant="icon"
              aria-label="Open settings and badges"
              title="Settings & Badges"
              onClick={() => setProfileOpen(true)}
            >
              <SlidersHorizontal size={17} />
            </GlassButton>

            <GlassButton
              variant="ghost"
              className="profile-pill"
              onClick={() => setProfileOpen(true)}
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
            </GlassButton>
          </div>
        </GlassPanel>

        <main className="main-grid">
          <GlassPanel
            as="section"
            variant="elevated"
            className={`arena-card ${feverActive ? 'fever' : ''}`}
          >
            <div className="arena-toolbar">
              <SegmentedControl
                items={MODE_OPTIONS}
                value={mode}
                onChange={(nextMode) => {
                  setMode(nextMode);
                  setLbMode(nextMode);
                }}
                ariaLabel="Game mode"
                disabled={phase === 'playing'}
              />

              <div className="arena-controls">
                <div className="best-chip" title="Your personal best in this mode">
                  <Trophy size={13} aria-hidden="true" />
                  <span>Best {currentBest.toLocaleString()}</span>
                </div>

                {(phase === 'playing' || phase === 'paused') && (
                  <GlassButton
                    variant="icon"
                    onClick={togglePause}
                    aria-label={phase === 'paused' ? 'Resume game' : 'Pause game'}
                    title={phase === 'paused' ? 'Resume (P)' : 'Pause (P)'}
                  >
                    {phase === 'paused' ? <Play size={16} /> : <Pause size={16} />}
                  </GlassButton>
                )}

                {phase !== 'idle' && (
                  <GlassButton
                    variant="icon"
                    onClick={() => startGame(mode)}
                    aria-label="Restart round"
                    title="Restart"
                  >
                    <RotateCcw size={16} />
                  </GlassButton>
                )}
              </div>
            </div>

            <GameHud
              score={score}
              combo={combo}
              comboMult={comboMult}
              mode={mode}
              lives={lives}
              timeLeftMs={timeLeftMs}
              hits={hits}
              misses={misses}
              feverActive={feverActive}
              feverTimeLeft={feverTimeLeft}
              feverCharge={feverCharge}
              feverDurationMs={FEVER_DURATION_MS}
            />

            <PrismGrid
              phase={phase}
              mode={mode}
              activeModeObj={activeModeObj}
              prismByCell={prismByCell}
              nowTs={nowTs}
              effects={effects}
              keyHints={prefs.keyHints}
              keyMap={KEY_MAP}
              onCellAction={handleCellAction}
              onStart={startGame}
              onTogglePause={togglePause}
              onOpenProfile={() => setProfileOpen(true)}
              score={score}
              hits={hits}
              maxCombo={maxCombo}
              lastResult={lastResult}
              submitting={submitting}
              particleRef={particleRef}
              reducedMotion={!prefs.motionEnabled}
            />

            <div className="arena-footer">
              <span className="tip-text">
                <Sparkles size={14} className="accent-icon" aria-hidden="true" />
                Click, tap, or use keys <strong>1–4 / Q–R / A–F / Z–V</strong>
              </span>
              <span className="tip-text">
                {dailyMeta?.playersCount ?? 0} daily players · Seed #{dailyMeta?.seed ?? '—'}
              </span>
            </div>
          </GlassPanel>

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
