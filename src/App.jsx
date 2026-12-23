import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Trophy,
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Sparkles,
  Diamond,
  SlidersHorizontal,
  HelpCircle,
  BookOpen,
} from 'lucide-react';
import { api } from './utils/api.js';
import { sound } from './utils/audio.js';
import { createSeededRandom } from './utils/seededRandom.js';
import {
  KEY_MAP,
  FEVER_DURATION_MS,
  PLAYER_STORAGE_KEY,
  TUTORIAL_STORAGE_KEY,
  MODE_OPTIONS,
  BLITZ_DURATIONS,
  RHYTHM_DIFFICULTIES,
  EVOLUTION_TIERS,
  DYNAMIC_EVENTS,
  PUZZLE_OBJECTIVES,
  BOSS_PHASES,
  evaluateHitTiming,
  getFusionMatch,
} from './game/constants.js';
import { GameHud } from './components/GameHud.jsx';
import { PrismGrid } from './components/PrismGrid.jsx';
import { LeaderboardPanel } from './components/LeaderboardPanel.jsx';
import { ProfileModal } from './components/ProfileModal.jsx';
import { CollectionModal } from './components/CollectionModal.jsx';
import { TutorialOverlay } from './components/TutorialOverlay.jsx';
import { GlassPanel } from './components/ui/GlassPanel.jsx';
import { GlassButton } from './components/ui/GlassButton.jsx';
import { SegmentedControl } from './components/ui/SegmentedControl.jsx';

export default function App() {
  const [player, setPlayer] = useState(null);
  const [stats, setStats] = useState(null);
  const [health, setHealth] = useState(null);
  const [dailyMeta, setDailyMeta] = useState(null);

  const [mode, setMode] = useState('blitz');
  const [blitzDuration, setBlitzDuration] = useState(60000);
  const [rhythmDiff, setRhythmDiff] = useState('groove');

  const [lbMode, setLbMode] = useState('blitz');
  const [timeframe, setTimeframe] = useState('all');
  const [countryFilter, setCountryFilter] = useState('ALL');
  const [friendsFilter, setFriendsFilter] = useState('');
  const [leaderboard, setLeaderboard] = useState([]);
  const [activity, setActivity] = useState([]);
  const [lbLoading, setLbLoading] = useState(true);

  const [profileOpen, setProfileOpen] = useState(false);
  const [collectionOpen, setCollectionOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(() => {
    try {
      return !localStorage.getItem(TUTORIAL_STORAGE_KEY);
    } catch {
      return false;
    }
  });
  const [toast, setToast] = useState('');

  const [activeDuel, setActiveDuel] = useState(null);
  const [phase, setPhase] = useState('idle');
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);
  const [lives, setLives] = useState(3);
  const [timeLeftMs, setTimeLeftMs] = useState(60000);
  const [feverCharge, setFeverCharge] = useState(0);
  const [feverActive, setFeverActive] = useState(false);
  const [feverTimeLeft, setFeverTimeLeft] = useState(0);
  const [prisms, setPrisms] = useState([]);
  const [effects, setEffects] = useState([]);
  const [nowTs, setNowTs] = useState(Date.now());
  const [lastResult, setLastResult] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [bossState, setBossState] = useState(null);
  const [activeEventState, setActiveEventState] = useState(null);
  const [puzzleObjState, setPuzzleObjState] = useState(null);
  const [puzzleProgress, setPuzzleProgress] = useState(0);
  const [beatStreak, setBeatStreak] = useState(0);
  const [ghostTargetScore, setGhostTargetScore] = useState(0);

  const particleRef = useRef(null);

  const gameRef = useRef({
    phase: 'idle',
    mode: 'blitz',
    score: 0,
    combo: 0,
    maxCombo: 0,
    hits: 0,
    misses: 0,
    perfectHits: 0,
    lives: 3,
    timeLeftMs: 60000,
    elapsedMs: 0,
    feverCharge: 0,
    feverTimeLeft: 0,
    feverCount: 0,
    prisms: [],
    spawnAcc: 0,
    nextPrismId: 1,
    nextEffectId: 1,
    rng: Math.random,
    activeSeed: null,
    lastTick: 0,
    submitted: false,
    prevSpecial: null,
    boss: null,
    nextBossAtHits: 18,
    bossWaveIdx: 0,
    activeEvent: null,
    eventCooldownMs: 9000,
    puzzleObj: null,
    puzzleProg: 0,
    puzzleIdx: 0,
    rhythmBpm: 120,
    beatStreak: 0,
    adaptiveScale: 1.0,
    avgReactionMs: 700,
    encountered: new Set(),
    highlights: [],
    ghostTimeline: [],
    lastGhostSampleMs: 0,
    isPortalRun: false,
  });

  const toastTimerRef = useRef(null);
  const showToast = useCallback((msg) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(''), 2800);
  }, []);

  const closeTutorial = useCallback(() => {
    setTutorialOpen(false);
    try {
      localStorage.setItem(TUTORIAL_STORAGE_KEY, '1');
    } catch {
      // ignore
    }
  }, []);

  const refreshLeaderboard = useCallback(
    async (targetMode, tf = timeframe, ctry = countryFilter, fr = friendsFilter) => {
      const queryMode = targetMode === 'practice' ? 'blitz' : targetMode;
      setLbLoading(true);
      try {
        const [lb, act] = await Promise.all([
          api.getLeaderboard({
            mode: queryMode,
            limit: 15,
            timeframe: tf,
            country: ctry,
            friends: fr,
          }),
          api.getActivity(8),
        ]);
        setLeaderboard(lb.entries || []);
        setActivity(act.items || []);
      } catch {
        // ignore transient errors
      } finally {
        setLbLoading(false);
      }
    },
    [countryFilter, friendsFilter, timeframe]
  );

  // Bootstrap player, health, daily seed, leaderboard & optional ?rival=<scoreId> duel
  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const params = new URLSearchParams(window.location.search);
        const rivalId = params.get('rival');

        const savedHandle = localStorage.getItem(PLAYER_STORAGE_KEY) || 'Guest Prism';
        const [healthRes, playerRes] = await Promise.all([
          api.health(),
          api.upsertPlayer({ handle: savedHandle }),
        ]);
        if (cancelled) return;
        setHealth(healthRes);
        setPlayer(playerRes.player);
        setStats(playerRes.stats);
        const prefs = playerRes.player.preferences;
        sound.setEnabled(prefs.soundEnabled);
        sound.setMusicVolume(prefs.musicVolume ?? 0.65);
        sound.setSfxVolume(prefs.sfxVolume ?? 0.85);

        const dailyRes = await api.getDaily(playerRes.player.id);
        if (!cancelled) setDailyMeta(dailyRes);

        if (rivalId) {
          const duelRes = await api.getDuel(rivalId).catch(() => null);
          if (!cancelled && duelRes) {
            setActiveDuel(duelRes);
            if (['blitz', 'survival', 'daily', 'one_life', 'puzzle', 'rhythm'].includes(duelRes.mode)) {
              setMode(duelRes.mode);
              setLbMode(duelRes.mode);
            }
            showToast(`Rival Duel loaded vs ${duelRes.rival.handle} (${duelRes.targetScore} pts)`);
          }
        }
      } catch (err) {
        if (!cancelled) showToast(`Server sync issue: ${err.message}`);
      }
      if (!cancelled) refreshLeaderboard('blitz');
    }
    init();
    return () => {
      cancelled = true;
      sound.stopAllLoops();
    };
  }, [refreshLeaderboard, showToast]);

  useEffect(() => {
    refreshLeaderboard(lbMode, timeframe, countryFilter, friendsFilter);
  }, [countryFilter, friendsFilter, lbMode, refreshLeaderboard, timeframe]);

  const spawnEffect = useCallback((cell, text, tone = 'hit', withBurst = false) => {
    const id = gameRef.current.nextEffectId++;
    setEffects((prev) => [...prev.slice(-16), { id, cell, text, tone }]);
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
      sound.stopAllLoops();
      setPhase('gameover');
      setPrisms([]);
      setFeverActive(false);
      setBossState(null);
      setActiveEventState(null);

      const attempts = snapshot.hits + snapshot.misses;
      const accuracy = attempts > 0 ? Number(((snapshot.hits / attempts) * 100).toFixed(1)) : 100;
      const finalHighlights = snapshot.highlights.slice(0, 4);
      if (snapshot.maxCombo >= 10) finalHighlights.unshift(`${snapshot.maxCombo}x Max Combo`);
      if (snapshot.perfectHits >= 5) finalHighlights.push(`${snapshot.perfectHits} Perfect Hits`);

      setLastResult({
        scoreId: null,
        score: snapshot.score,
        maxCombo: snapshot.maxCombo,
        hits: snapshot.hits,
        misses: snapshot.misses,
        accuracy,
        feverCount: snapshot.feverCount,
        isPersonalBest: false,
        rank: null,
        newlyUnlocked: [],
        highlights: finalHighlights.slice(0, 4),
      });

      if (!player || snapshot.mode === 'practice') {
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
          perfectHits: snapshot.perfectHits,
          accuracy,
          feverCount: snapshot.feverCount,
          durationMs: Math.round(snapshot.elapsedMs),
          seedUsed: snapshot.activeSeed,
          ghostTimeline: snapshot.ghostTimeline,
          highlights: finalHighlights.slice(0, 6),
          encountered: Array.from(snapshot.encountered),
          isPortalRun: snapshot.isPortalRun,
        });
        setLastResult({
          scoreId: res.scoreId,
          score: snapshot.score,
          maxCombo: snapshot.maxCombo,
          hits: snapshot.hits,
          misses: snapshot.misses,
          accuracy,
          feverCount: snapshot.feverCount,
          isPersonalBest: res.isPersonalBest,
          rank: res.rank,
          newlyUnlocked: res.newlyUnlocked || [],
          highlights: finalHighlights.slice(0, 4),
          xpGain: res.xpGain,
          shardsEarned: res.shardsEarned,
        });
        if (res.stats) {
          setStats(res.stats);
          setPlayer(res.stats.player);
        }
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
        if (res.newlyUnlocked?.length > 0) {
          sound.playAchievement();
        } else {
          sound.playGameOver(res.isPersonalBest);
        }
        if (res.isPersonalBest) {
          showToast(`New PB! +${res.xpGain} XP · +${res.shardsEarned} Shards`);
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
    const evtId = g.activeEvent?.id;
    const progress = Math.min(1, g.elapsedMs / 55000);

    let kind = 'crystal';
    const goldThreshold = evtId === 'golden_rush' ? 0.34 : isFever ? 0.22 : 0.11;
    const voidThreshold = evtId === 'void_invasion' ? 0.72 : 0.86 - progress * 0.08;

    if (r < goldThreshold) {
      kind = 'gold';
    } else if (r < goldThreshold + 0.14) {
      kind = 'echo';
    } else if (r < goldThreshold + 0.21) {
      kind = 'nova';
    } else if (r < goldThreshold + 0.27 && g.mode !== 'survival' && g.mode !== 'one_life') {
      kind = 'chrono';
    } else if (!isFever && r > voidThreshold) {
      kind = 'void';
    }

    let tier = 0;
    if (kind !== 'void') {
      const evoRoll = g.rng();
      if (g.combo >= 18 && evoRoll < 0.18) tier = 3;
      else if (g.combo >= 10 && evoRoll < 0.28) tier = 2;
      else if (g.combo >= 4 && evoRoll < 0.36) tier = 1;
    }

    const evoDef = EVOLUTION_TIERS[tier];
    const baseRaw =
      g.mode === 'practice'
        ? Math.max(1050, Math.min(2500, 2000 * g.adaptiveScale))
        : Math.max(920, 2050 - progress * 720);

    const warpScale = evtId === 'time_warp' ? 1.4 : 1.0;
    const ttl = Math.round(
      baseRaw *
        evoDef.ttlScale *
        warpScale *
        (kind === 'gold' ? 0.85 : kind === 'void' ? 0.94 : 1)
    );

    g.prisms.push({
      id: g.nextPrismId++,
      cell,
      kind,
      tier,
      spawnAt: now,
      ttl,
    });
  }, []);

  const syncHudFromRef = useCallback(
    (now) => {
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
      setBossState(g.boss ? { ...g.boss } : null);
      setActiveEventState(g.activeEvent ? { ...g.activeEvent } : null);
      setPuzzleObjState(g.puzzleObj ? { ...g.puzzleObj } : null);
      setPuzzleProgress(g.puzzleProg);
      setBeatStreak(g.beatStreak);
      setNowTs(now);

      // Update live ghost target
      if (activeDuel?.ghostTimeline?.length > 0) {
        let latest = 0;
        for (const pt of activeDuel.ghostTimeline) {
          if (pt.t <= g.elapsedMs) latest = pt.s;
        }
        setGhostTargetScore(latest || activeDuel.targetScore);
      } else {
        const pb =
          g.mode === 'daily'
            ? stats?.totals?.dailyBestToday || 0
            : stats?.modeBests?.[g.mode] || 0;
        setGhostTargetScore(pb);
      }
    },
    [activeDuel, stats]
  );

  const triggerDynamicEvent = useCallback(() => {
    const g = gameRef.current;
    if (g.activeEvent || g.mode === 'practice') return;
    const def = DYNAMIC_EVENTS[Math.floor(g.rng() * DYNAMIC_EVENTS.length)];
    g.activeEvent = { ...def, remainingMs: def.durationMs };
    sound.playEventBanner();
    showToast(`${def.label}: ${def.desc}`);

    if (def.id === 'position_swap' && g.prisms.length > 1) {
      const cells = g.prisms.map((p) => p.cell);
      for (let i = cells.length - 1; i > 0; i -= 1) {
        const j = Math.floor(g.rng() * (i + 1));
        [cells[i], cells[j]] = [cells[j], cells[i]];
      }
      g.prisms.forEach((p, idx) => {
        p.cell = cells[idx];
      });
    }
  }, [showToast]);

  const spawnBossEncounter = useCallback(() => {
    const g = gameRef.current;
    const def = BOSS_PHASES[Math.min(BOSS_PHASES.length - 1, g.bossWaveIdx)];
    g.bossWaveIdx += 1;
    const weakPointCell = Math.floor(g.rng() * 16);
    g.boss = {
      name: def.name,
      hp: def.maxHp,
      maxHp: def.maxHp,
      reward: def.reward,
      phase: g.bossWaveIdx,
      weakPointCell,
    };
    g.encountered.add(g.bossWaveIdx === 1 ? 'boss_sentinel' : 'boss_weaver');
    sound.setBossIntensity(true);
    sound.playEventBanner();
    showToast(`BOSS WAVE: ${def.name}! Hit glowing weak-point!`);
  }, [showToast]);

  useEffect(() => {
    let rafId = 0;
    const loop = () => {
      const g = gameRef.current;
      const now = Date.now();
      if (g.phase === 'playing') {
        const dt = Math.min(80, Math.max(0, now - g.lastTick));
        g.lastTick = now;
        g.elapsedMs += dt;

        // Sample compact ghost timeline every 2s
        if (g.elapsedMs - g.lastGhostSampleMs >= 2000 && g.ghostTimeline.length < 55) {
          g.lastGhostSampleMs = g.elapsedMs;
          g.ghostTimeline.push({ t: Math.round(g.elapsedMs), s: g.score });
        }

        if (g.feverTimeLeft > 0) {
          g.feverTimeLeft = Math.max(0, g.feverTimeLeft - dt);
        }

        if (g.activeEvent) {
          g.activeEvent.remainingMs = Math.max(0, g.activeEvent.remainingMs - dt);
          if (g.activeEvent.remainingMs <= 0) {
            g.activeEvent = null;
            g.eventCooldownMs = 11000;
          }
        } else if (g.elapsedMs > 9000) {
          g.eventCooldownMs -= dt;
          if (g.eventCooldownMs <= 0) {
            triggerDynamicEvent();
          }
        }

        if (g.mode === 'blitz' || g.mode === 'daily' || g.mode === 'puzzle' || g.mode === 'rhythm') {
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
              g.beatStreak = 0;
              if (g.mode === 'practice') {
                g.adaptiveScale = Math.min(1.45, g.adaptiveScale + 0.06);
              }
              spawnEffect(p.cell, 'MISS', 'bad', false);
              sound.playMiss();
              if (g.mode === 'survival' || g.mode === 'one_life') {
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
        let interval =
          g.feverTimeLeft > 0
            ? Math.max(300, 460 - progress * 100)
            : Math.max(360, 820 - progress * 340);

        if (g.mode === 'rhythm') {
          interval = Math.round(60000 / g.rhythmBpm);
        } else if (g.mode === 'practice') {
          interval = Math.round(780 * g.adaptiveScale);
        }

        if (g.activeEvent?.id === 'double_spawn') {
          interval = Math.round(interval * 0.65);
        }

        g.spawnAcc += dt;
        const maxActive = g.activeEvent?.id === 'double_spawn' ? 6 : g.feverTimeLeft > 0 ? 5 : 4;
        if (g.spawnAcc >= interval && g.prisms.length < maxActive) {
          g.spawnAcc = 0;
          spawnPrism(now);
          if (g.activeEvent?.id === 'double_spawn' && g.prisms.length < maxActive) {
            spawnPrism(now + 1);
          }
        }

        syncHudFromRef(now);
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [finalizeRun, spawnEffect, spawnPrism, syncHudFromRef, triggerDynamicEvent]);

  const startGame = useCallback(
    (targetMode = mode, { isPortalRun = false } = {}) => {
      sound.stopAllLoops();
      sound.ensureContext();
      sound.playStart();
      sound.startAmbient();

      const g = gameRef.current;
      const now = Date.now();
      const baseSeed = activeDuel?.seed || (dailyMeta?.seed ?? 20261223);
      const runSeed = isPortalRun
        ? baseSeed + 7777
        : targetMode === 'daily' || activeDuel
        ? baseSeed
        : targetMode === 'puzzle' || targetMode === 'rhythm'
        ? baseSeed + targetMode.length * 97
        : Math.floor(Math.random() * 100000000);

      const rhythmPreset = RHYTHM_DIFFICULTIES.find((d) => d.id === rhythmDiff) || RHYTHM_DIFFICULTIES[1];

      const startDuration =
        targetMode === 'blitz'
          ? blitzDuration
          : targetMode === 'daily'
          ? 45000
          : 60000;

      g.phase = 'playing';
      g.mode = targetMode;
      g.score = 0;
      g.combo = 0;
      g.maxCombo = 0;
      g.hits = 0;
      g.misses = 0;
      g.perfectHits = 0;
      g.lives = targetMode === 'one_life' ? 1 : 3;
      g.timeLeftMs = startDuration;
      g.elapsedMs = 0;
      g.feverCharge = 0;
      g.feverTimeLeft = 0;
      g.feverCount = 0;
      g.prisms = [];
      g.spawnAcc = 0;
      g.activeSeed = runSeed;
      g.rng =
        targetMode === 'daily' || targetMode === 'puzzle' || targetMode === 'rhythm' || activeDuel || isPortalRun
          ? createSeededRandom(runSeed)
          : Math.random;
      g.lastTick = now;
      g.submitted = false;
      g.prevSpecial = null;
      g.boss = null;
      g.nextBossAtHits = 18;
      g.bossWaveIdx = 0;
      g.activeEvent = null;
      g.eventCooldownMs = 9500;
      g.puzzleIdx = 0;
      g.puzzleObj = targetMode === 'puzzle' ? PUZZLE_OBJECTIVES[0] : null;
      g.puzzleProg = 0;
      g.rhythmBpm = rhythmPreset.bpm;
      g.beatStreak = 0;
      g.adaptiveScale = 1.0;
      g.encountered = new Set();
      g.highlights = isPortalRun ? ['Mystery Portal Run'] : [];
      g.ghostTimeline = [{ t: 0, s: 0 }];
      g.lastGhostSampleMs = 0;
      g.isPortalRun = isPortalRun;

      if (targetMode === 'rhythm') {
        sound.startRhythmPulse(rhythmPreset.bpm);
      }

      setMode(targetMode);
      if (targetMode !== 'practice') setLbMode(targetMode);
      setPhase('playing');
      setEffects([]);
      setLastResult(null);

      spawnPrism(now);
      spawnPrism(now + 10);
      syncHudFromRef(now);
    },
    [activeDuel, blitzDuration, dailyMeta, mode, rhythmDiff, spawnPrism, syncHudFromRef]
  );

  const togglePause = useCallback(() => {
    const g = gameRef.current;
    if (g.phase === 'playing') {
      g.phase = 'paused';
      sound.stopAllLoops();
      setPhase('paused');
    } else if (g.phase === 'paused') {
      g.phase = 'playing';
      g.lastTick = Date.now();
      sound.startAmbient();
      if (g.mode === 'rhythm') sound.startRhythmPulse(g.rhythmBpm);
      if (g.boss) sound.setBossIntensity(true);
      setPhase('playing');
    }
  }, []);

  const scoreSinglePrism = useCallback(
    (hitPrism, now, chainDepth = 0) => {
      const g = gameRef.current;
      const lifeRatio = Math.max(0, 1 - (now - hitPrism.spawnAt) / hitPrism.ttl);
      const timing = chainDepth > 0 ? { label: 'CHAIN', mult: 1.0, tone: 'echo', feverBonus: 2 } : evaluateHitTiming(lifeRatio);
      const evoDef = EVOLUTION_TIERS[hitPrism.tier || 0];

      g.encountered.add(hitPrism.kind);
      if (hitPrism.tier > 0) g.encountered.add(`evo_${hitPrism.tier}`);

      g.hits += 1;
      g.combo += 1;
      if (timing.label === 'PERFECT') g.perfectHits += 1;
      if (g.combo > g.maxCombo) g.maxCombo = g.combo;
      if (g.mode === 'rhythm') g.beatStreak += 1;

      if (g.mode === 'practice') {
        const reaction = now - hitPrism.spawnAt;
        g.avgReactionMs = g.avgReactionMs * 0.75 + reaction * 0.25;
        if (g.avgReactionMs < 550 && g.combo >= 4) {
          g.adaptiveScale = Math.max(0.72, g.adaptiveScale - 0.04);
        }
      }

      const isFever = g.feverTimeLeft > 0;
      const mult = g.combo >= 20 ? 5 : g.combo >= 12 ? 3 : g.combo >= 5 ? 2 : 1;
      const modeMult = g.mode === 'one_life' ? 2 : g.mode === 'survival' && g.lives === 1 ? 1.35 : 1;
      const basePoints =
        hitPrism.kind === 'gold'
          ? 35
          : hitPrism.kind === 'chrono'
          ? 28
          : hitPrism.kind === 'nova'
          ? 25
          : hitPrism.kind === 'echo'
          ? 20
          : 10;

      const totalPoints = Math.round(
        basePoints * mult * timing.mult * evoDef.mult * modeMult * (isFever ? 2 : 1)
      );
      g.score += totalPoints;

      if (hitPrism.kind === 'gold' && (g.mode === 'blitz' || g.mode === 'daily' || g.mode === 'puzzle')) {
        g.timeLeftMs += 2000;
      } else if (hitPrism.kind === 'chrono' && (g.mode === 'blitz' || g.mode === 'daily' || g.mode === 'puzzle' || g.mode === 'rhythm')) {
        g.timeLeftMs += 2500;
      }

      const labelTag = timing.label === 'PERFECT' ? `PERFECT +${totalPoints}` : `+${totalPoints}`;
      const fxTone = hitPrism.kind === 'gold' ? 'gold' : hitPrism.kind === 'echo' || hitPrism.kind === 'nova' ? 'echo' : timing.tone;
      spawnEffect(hitPrism.cell, labelTag, fxTone, true);

      if (evoDef.tier > 0 && chainDepth === 0) {
        sound.playEvolution(evoDef.tier);
      } else {
        sound.playHit(g.combo, hitPrism.kind, isFever, timing.label);
      }

      if (chainDepth === 0 && ['nova', 'echo', 'chrono', 'gold'].includes(hitPrism.kind)) {
        const fusion = getFusionMatch(g.prevSpecial, hitPrism.kind);
        if (fusion) {
          g.score += fusion.bonus;
          g.feverCharge = Math.min(100, g.feverCharge + fusion.feverGain);
          if (fusion.timeBonus > 0 && (g.mode === 'blitz' || g.mode === 'daily' || g.mode === 'puzzle')) {
            g.timeLeftMs += fusion.timeBonus;
          }
          g.encountered.add(`fusion_${fusion.id}`);
          g.highlights.push(fusion.label);
          g.prevSpecial = null;
          sound.playFusion();
          showToast(fusion.label);
        } else {
          g.prevSpecial = hitPrism.kind;
        }
      }

      if (hitPrism.kind === 'nova' && chainDepth === 0) {
        const r = Math.floor(hitPrism.cell / 4);
        const c = hitPrism.cell % 4;
        const adj = [
          r > 0 ? hitPrism.cell - 4 : -1,
          r < 3 ? hitPrism.cell + 4 : -1,
          c > 0 ? hitPrism.cell - 1 : -1,
          c < 3 ? hitPrism.cell + 1 : -1,
        ].filter((x) => x >= 0);

        const toChain = [];
        g.prisms = g.prisms.filter((other) => {
          if (other.kind !== 'void' && adj.includes(other.cell)) {
            toChain.push(other);
            return false;
          }
          return true;
        });
        for (const chained of toChain) {
          scoreSinglePrism(chained, now, 1);
        }
      }

      if (g.boss) {
        const dmg = hitPrism.cell === g.boss.weakPointCell ? 2 : 1;
        g.boss.hp = Math.max(0, g.boss.hp - dmg);
        if (dmg === 2) {
          sound.playBossHit();
          g.boss.weakPointCell = Math.floor(g.rng() * 16);
        }
        if (g.boss.hp <= 0) {
          g.score += g.boss.reward;
          g.highlights.push(`Defeated ${g.boss.name}`);
          sound.setBossIntensity(false);
          sound.playBossDefeat();
          showToast(`BOSS DEFEATED! +${g.boss.reward} pts`);
          g.boss = null;
          g.nextBossAtHits = g.hits + 20;
        }
      } else if ((g.mode === 'survival' || g.mode === 'one_life') && g.hits >= g.nextBossAtHits) {
        spawnBossEncounter();
      }

      if (g.mode === 'puzzle' && g.puzzleObj) {
        const o = g.puzzleObj;
        if (
          (o.kind === 'echo' && hitPrism.kind === 'echo') ||
          (o.kind === 'gold' && hitPrism.kind === 'gold') ||
          (o.kind === 'special' && (hitPrism.kind === 'nova' || hitPrism.kind === 'chrono')) ||
          (o.kind === 'perfect' && timing.label === 'PERFECT')
        ) {
          g.puzzleProg += 1;
        } else if (o.kind === 'combo') {
          g.puzzleProg = Math.max(g.puzzleProg, g.combo);
        }

        if (g.puzzleProg >= o.target) {
          g.score += o.bonus;
          g.highlights.push(o.label);
          sound.playAchievement();
          showToast(`Objective Complete! +${o.bonus} pts`);
          g.puzzleIdx = (g.puzzleIdx + 1) % PUZZLE_OBJECTIVES.length;
          g.puzzleObj = PUZZLE_OBJECTIVES[g.puzzleIdx];
          g.puzzleProg = 0;
        }
      }

      if (!isFever) {
        const gain =
          (hitPrism.kind === 'echo' ? 24 : hitPrism.kind === 'gold' ? 18 : 10) +
          timing.feverBonus +
          evoDef.feverBonus;
        g.feverCharge = Math.min(100, g.feverCharge + gain);
        if (g.feverCharge >= 100) {
          g.feverCharge = 0;
          g.feverTimeLeft = FEVER_DURATION_MS;
          g.feverCount += 1;
          g.prisms.forEach((p) => {
            if (p.kind === 'void') {
              p.kind = 'gold';
              spawnEffect(p.cell, 'SAFE!', 'gold', true);
            }
          });
          sound.playFever();
          showToast('PRISM FEVER · 2× SCORE & SAFE VOIDS!');
        }
      }
    },
    [showToast, spawnBossEncounter, spawnEffect]
  );

  const handleCellAction = useCallback(
    (cellIndex) => {
      const g = gameRef.current;
      if (g.phase !== 'playing') return;

      const idx = g.prisms.findIndex((p) => p.cell === cellIndex);
      if (idx === -1) {
        if (g.combo > 0) g.combo = 0;
        g.beatStreak = 0;
        g.misses += 1;

        const r = Math.floor(cellIndex / 4);
        const c = cellIndex % 4;
        const near = g.prisms.some((p) => {
          const pr = Math.floor(p.cell / 4);
          const pc = p.cell % 4;
          return Math.abs(pr - r) + Math.abs(pc - c) === 1;
        });

        spawnEffect(cellIndex, near ? 'NEAR MISS' : '×', 'bad', false);
        sound.playMiss();
        syncHudFromRef(Date.now());
        return;
      }

      const [hitPrism] = g.prisms.splice(idx, 1);

      if (hitPrism.kind === 'void') {
        g.encountered.add('void');
        g.combo = 0;
        g.beatStreak = 0;
        g.misses += 1;
        spawnEffect(cellIndex, 'VOID!', 'bad', true);
        sound.playVoid();

        if (g.mode === 'survival' || g.mode === 'one_life') {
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

      scoreSinglePrism(hitPrism, Date.now(), 0);
      syncHudFromRef(Date.now());
    },
    [finalizeRun, scoreSinglePrism, spawnEffect, syncHudFromRef]
  );

  useEffect(() => {
    const onKeyDown = (e) => {
      if (profileOpen || collectionOpen || tutorialOpen) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.key === 'Enter' && (phase === 'idle' || phase === 'gameover')) {
        e.preventDefault();
        startGame(mode);
        return;
      }
      if (e.key.toLowerCase() === 'r' && (phase === 'paused' || phase === 'gameover')) {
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
  }, [collectionOpen, handleCellAction, mode, phase, profileOpen, startGame, togglePause, tutorialOpen]);

  const handleSaveProfile = async ({ handle, avatar, accent }) => {
    const res = await api.upsertPlayer({ handle, avatar, accent });
    setPlayer(res.player);
    setStats(res.stats);
    localStorage.setItem(PLAYER_STORAGE_KEY, res.player.handle);
    sound.setEnabled(res.player.preferences.soundEnabled);
    sound.setMusicVolume(res.player.preferences.musicVolume ?? 0.65);
    sound.setSfxVolume(res.player.preferences.sfxVolume ?? 0.85);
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
    if (typeof partial.soundEnabled === 'boolean') sound.setEnabled(partial.soundEnabled);
    if (typeof partial.musicVolume === 'number') sound.setMusicVolume(partial.musicVolume);
    if (typeof partial.sfxVolume === 'number') sound.setSfxVolume(partial.sfxVolume);
    try {
      const res = await api.updatePreferences(player.id, partial);
      setPlayer(res.player);
    } catch (err) {
      showToast(`Preference error: ${err.message}`);
    }
  };

  const handleClaimDaily = async () => {
    if (!player) return;
    try {
      const res = await api.claimDailyLogin(player.id);
      if (res.stats) {
        setStats(res.stats);
        setPlayer(res.stats.player);
      }
      if (res.alreadyClaimed) {
        showToast('Daily reward already claimed today (UTC).');
      } else {
        sound.playAchievement();
        showToast(
          `+${res.shardsAwarded} Shards! ${res.streak}d Streak${res.usedFreeze ? ' (Freeze saved your streak!)' : ''}`
        );
      }
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleClaimChest = async () => {
    if (!player) return;
    try {
      const res = await api.claimChest(player.id);
      if (res.stats) {
        setStats(res.stats);
        setPlayer(res.stats.player);
      }
      sound.playAchievement();
      showToast(`Reward Chest opened: +${res.shardsAwarded} Shards!`);
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleClaimGoal = async (goalId) => {
    if (!player) return;
    try {
      const res = await api.claimGoal(player.id, goalId);
      if (res.stats) {
        setStats(res.stats);
        setPlayer(res.stats.player);
      }
      if (!res.alreadyClaimed) {
        sound.playAchievement();
        showToast(`Goal claimed: +${res.shardsAwarded} Shards!`);
      }
    } catch (err) {
      showToast(err.message);
    }
  };

  const handlePrestige = async () => {
    if (!player) return;
    try {
      const res = await api.prestigePlayer(player.id);
      if (res.stats) {
        setStats(res.stats);
        setPlayer(res.stats.player);
      }
      sound.playBossDefeat();
      showToast(`Prestige ${res.prestige} achieved! +${res.shardsAwarded} Shards`);
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleUpdateCosmetics = async (payload) => {
    if (!player) return;
    try {
      const res = await api.updateCosmetics(player.id, payload);
      if (res.stats) setStats(res.stats);
      if (res.player) setPlayer(res.player);
      refreshLeaderboard(lbMode);
      showToast('Profile cosmetics updated!');
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleCopyShare = async () => {
    const r = lastResult || {};
    const text = [
      `💎 PRISM RUSH (${mode.toUpperCase()})`,
      `🏆 Score: ${score.toLocaleString()} pts${r.rank ? ` (#${r.rank})` : ''}`,
      `⚡ Max Combo: ${r.maxCombo ?? maxCombo}x | 🎯 ${r.accuracy ?? 100}% Acc`,
      window.location.origin,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      showToast('Result card copied to clipboard!');
    } catch {
      showToast('Could not copy to clipboard.');
    }
  };

  const handleCopyDuelLink = async () => {
    if (!lastResult?.scoreId) return;
    const url = `${window.location.origin}/?seed=${gameRef.current.activeSeed || 20261223}&rival=${lastResult.scoreId}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast('Rival Duel link copied! Send it to a friend.');
    } catch {
      showToast(url);
    }
  };

  const prefs = player?.preferences || {
    soundEnabled: true,
    musicVolume: 0.65,
    sfxVolume: 0.85,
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
              <div className="brand-sub">
                {player?.activeTitle || 'iOS Liquid Glass Reflex Arcade'} · Lv.
                {player?.progression?.level || 1}
              </div>
            </div>
          </div>

          <div className="topbar-actions">
            <GlassButton
              variant="secondary"
              className="journey-btn"
              onClick={() => setCollectionOpen(true)}
            >
              <BookOpen size={15} />
              <span>Journey · {player?.progression?.shards || 0}</span>
            </GlassButton>

            <GlassButton
              variant="icon"
              aria-label="Open interactive tutorial"
              title="How to Play"
              onClick={() => setTutorialOpen(true)}
            >
              <HelpCircle size={17} />
            </GlassButton>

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
                className={`profile-avatar frame-${player?.activeFrame || 'none'}`}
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
                  sound.stopAllLoops();
                  setMode(nextMode);
                  if (nextMode !== 'practice') setLbMode(nextMode);
                }}
                ariaLabel="Game mode"
                disabled={phase === 'playing'}
                className="mode-scroll"
              />

              <div className="arena-controls">
                {mode === 'blitz' && phase !== 'playing' && (
                  <SegmentedControl
                    items={BLITZ_DURATIONS}
                    value={blitzDuration}
                    onChange={setBlitzDuration}
                    ariaLabel="Blitz duration"
                  />
                )}

                {mode === 'rhythm' && phase !== 'playing' && (
                  <SegmentedControl
                    items={RHYTHM_DIFFICULTIES}
                    value={rhythmDiff}
                    onChange={setRhythmDiff}
                    ariaLabel="Rhythm BPM"
                  />
                )}

                {mode !== 'practice' && (
                  <div className="best-chip" title="Your personal best in this mode">
                    <Trophy size={13} aria-hidden="true" />
                    <span>Best {currentBest.toLocaleString()}</span>
                  </div>
                )}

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
                    title="Instant Restart (R)"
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
              boss={bossState}
              activeEvent={activeEventState}
              puzzleObj={puzzleObjState}
              puzzleProgress={puzzleProgress}
              rhythmBpm={RHYTHM_DIFFICULTIES.find((d) => d.id === rhythmDiff)?.bpm || 120}
              beatStreak={beatStreak}
              clutchActive={mode === 'survival' && lives === 1 && phase === 'playing'}
              ghostTargetScore={ghostTargetScore}
              ghostLabel={activeDuel ? activeDuel.rival.handle : 'Personal Best'}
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
              activeEventId={activeEventState?.id}
              weakPointCell={bossState?.weakPointCell ?? null}
              chestProgress={player?.progression?.chestProgress || 0}
              onCopyShare={handleCopyShare}
              onCopyDuelLink={handleCopyDuelLink}
            />

            <div className="arena-footer">
              <span className="tip-text">
                <Sparkles size={14} className="accent-icon" aria-hidden="true" />
                Keys: <strong>1–4 / Q–R / A–F / Z–V</strong> · <strong>R</strong> restart
              </span>
              <span className="tip-text">
                {activeDuel
                  ? `Duel vs ${activeDuel.rival.handle}`
                  : `${dailyMeta?.playersCount ?? 0} daily players · Seed #${dailyMeta?.seed ?? '—'}`}
              </span>
            </div>
          </GlassPanel>

          <LeaderboardPanel
            activeMode={lbMode}
            onSelectMode={setLbMode}
            timeframe={timeframe}
            onSelectTimeframe={setTimeframe}
            countryFilter={countryFilter}
            onSelectCountry={setCountryFilter}
            friendsFilter={friendsFilter}
            onChangeFriends={setFriendsFilter}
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

      <CollectionModal
        open={collectionOpen}
        onClose={() => setCollectionOpen(false)}
        player={player}
        stats={stats}
        onClaimDaily={handleClaimDaily}
        onClaimChest={handleClaimChest}
        onClaimGoal={handleClaimGoal}
        onPrestige={handlePrestige}
        onUpdateCosmetics={handleUpdateCosmetics}
        onLaunchPortal={() => startGame('daily', { isPortalRun: true })}
      />

      {tutorialOpen && <TutorialOverlay onDone={closeTutorial} />}

      {toast && (
        <div className="status-banner" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
