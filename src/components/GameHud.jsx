import React, { memo } from 'react';
import { Heart, Sparkles, Skull, Zap, Music, Puzzle } from 'lucide-react';

export const GameHud = memo(function GameHud({
  score,
  combo,
  comboMult,
  mode,
  lives,
  timeLeftMs,
  hits,
  misses,
  feverActive,
  feverTimeLeft,
  feverCharge,
  feverDurationMs,
  boss,
  activeEvent,
  puzzleObj,
  puzzleProgress,
  rhythmBpm,
  beatStreak,
  clutchActive,
  ghostTargetScore,
  ghostLabel,
}) {
  const showLives = mode === 'survival' || mode === 'one_life';
  const maxLives = mode === 'one_life' ? 1 : 3;
  const feverRatio = feverActive
    ? Math.max(0, Math.min(1, feverTimeLeft / feverDurationMs))
    : Math.max(0, Math.min(1, feverCharge / 100));
  const ghostRatio = ghostTargetScore > 0
    ? Math.max(0, Math.min(1, score / Math.max(1, ghostTargetScore)))
    : 0;

  return (
    <>
      <div className="hud-strip">
        <div className="hud-box">
          <span className="hud-label">Score</span>
          <div className="hud-value">{score.toLocaleString()}</div>
        </div>

        <div className="hud-box">
          <span className="hud-label">Combo</span>
          <div className={`hud-value ${combo >= 5 ? 'combo-hot' : ''}`}>
            {combo}
            <span className="combo-mult">×{comboMult}</span>
          </div>
        </div>

        <div className="hud-box">
          <span className="hud-label">
            {showLives ? 'Lives' : mode === 'practice' ? 'Pace' : 'Timer'}
          </span>
          <div className="hud-value">
            {showLives ? (
              <span className="lives-row" aria-label={`${lives} lives left`}>
                {Array.from({ length: maxLives }).map((_, i) => (
                  <Heart
                    key={i}
                    size={20}
                    className={i < lives ? 'heart-on' : 'heart-off'}
                  />
                ))}
                {clutchActive && <span className="clutch-tag">CLUTCH</span>}
              </span>
            ) : mode === 'practice' ? (
              <span style={{ fontSize: '1rem' }}>Adaptive</span>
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

      {(boss || activeEvent || (mode === 'puzzle' && puzzleObj) || mode === 'rhythm') && (
        <div className="live-banners">
          {boss && (
            <div className="boss-bar-card">
              <div className="boss-meta">
                <span className="boss-title">
                  <Skull size={14} aria-hidden="true" />
                  {boss.name} (Phase {boss.phase})
                </span>
                <span>
                  {boss.hp}/{boss.maxHp} HP
                </span>
              </div>
              <div className="boss-track">
                <div
                  className="boss-fill"
                  style={{ transform: `scaleX(${Math.max(0, Math.min(1, boss.hp / boss.maxHp))})` }}
                />
              </div>
            </div>
          )}

          {activeEvent && (
            <div className="event-pill">
              <Zap size={13} aria-hidden="true" />
              <span>
                <strong>{activeEvent.label}:</strong> {activeEvent.desc} (
                {(activeEvent.remainingMs / 1000).toFixed(1)}s)
              </span>
            </div>
          )}

          {mode === 'puzzle' && puzzleObj && (
            <div className="objective-pill">
              <Puzzle size={13} aria-hidden="true" />
              <span>
                Objective: <strong>{puzzleObj.label}</strong> ({Math.min(puzzleProgress, puzzleObj.target)}/{puzzleObj.target})
              </span>
            </div>
          )}

          {mode === 'rhythm' && (
            <div className="objective-pill rhythm">
              <Music size={13} aria-hidden="true" />
              <span>
                <strong>{rhythmBpm} BPM</strong> · Beat Streak: <strong>{beatStreak}</strong>
              </span>
            </div>
          )}
        </div>
      )}

      <div className="fever-bar-wrap">
        <div className="fever-meta">
          {feverActive ? (
            <span className="fever-badge">
              <Sparkles size={13} aria-hidden="true" />
              PRISM FEVER · 2× SCORE & SAFE VOIDS ({(feverTimeLeft / 1000).toFixed(1)}s)
            </span>
          ) : (
            <span>Fever Gauge</span>
          )}
          <span>{feverActive ? 'ACTIVE' : `${Math.round(feverCharge)}%`}</span>
        </div>
        <div className="fever-track">
          <div
            className={`fever-fill ${feverActive ? 'active' : ''}`}
            style={{ transform: `scaleX(${feverRatio})` }}
          />
        </div>
      </div>

      {ghostTargetScore > 0 && (
        <div className="ghost-pace-wrap">
          <div className="fever-meta">
            <span>
              Ghost Pace vs <strong>{ghostLabel}</strong>
            </span>
            <span className={score >= ghostTargetScore ? 'pace-ahead' : ''}>
              {score >= ghostTargetScore
                ? `+${(score - ghostTargetScore).toLocaleString()} AHEAD`
                : `${(score - ghostTargetScore).toLocaleString()}`}
            </span>
          </div>
          <div className="fever-track">
            <div
              className="ghost-fill"
              style={{ transform: `scaleX(${ghostRatio})` }}
            />
          </div>
        </div>
      )}
    </>
  );
});
