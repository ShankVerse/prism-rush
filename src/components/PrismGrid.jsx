import React from 'react';
import { Award, Play, RotateCcw, Trophy, Share2, Swords } from 'lucide-react';
import { PrismGlyph } from './PrismIcon.jsx';
import { ParticleCanvas } from './ParticleCanvas.jsx';
import { GlassButton } from './ui/GlassButton.jsx';
import { EVOLUTION_TIERS } from '../game/constants.js';

export function PrismGrid({
  phase,
  mode,
  activeModeObj,
  prismByCell,
  nowTs,
  effects,
  keyHints,
  keyMap,
  onCellAction,
  onStart,
  onTogglePause,
  onOpenProfile,
  score,
  hits,
  maxCombo,
  lastResult,
  submitting,
  particleRef,
  reducedMotion,
  activeEventId,
  weakPointCell,
  chestProgress,
  onCopyShare,
  onCopyDuelLink,
}) {
  const isRotated = activeEventId === 'grid_rotation';
  const isDistorted = activeEventId === 'color_distortion';

  return (
    <div
      className={`board-shell ${isDistorted ? 'event-distort' : ''}`}
    >
      <div
        className={`prism-grid ${isRotated ? 'event-rotated' : ''}`}
        role="group"
        aria-label="Prism game board"
      >
        {Array.from({ length: 16 }).map((_, cellIdx) => {
          const p = prismByCell.get(cellIdx);
          const lifeRatio = p ? Math.max(0, 1 - (nowTs - p.spawnAt) / p.ttl) : 0;
          const cellEffects = effects.filter((fx) => fx.cell === cellIdx);
          const evo = p ? EVOLUTION_TIERS[p.tier || 0] : null;
          const isWeakPoint = weakPointCell === cellIdx;

          return (
            <button
              key={cellIdx}
              type="button"
              className={`prism-cell ${isWeakPoint ? 'weak-point-cell' : ''}`}
              aria-label={
                p
                  ? `${evo?.label || ''} ${p.kind} prism at slot ${keyMap[cellIdx]}`.trim()
                  : `Empty slot ${keyMap[cellIdx]}`
              }
              disabled={phase !== 'playing'}
              onPointerDown={(e) => {
                e.preventDefault();
                onCellAction(cellIdx);
              }}
            >
              {keyHints && (
                <span className="key-cap" aria-hidden="true">
                  {keyMap[cellIdx]}
                </span>
              )}

              {p && (
                <div className={`prism-orb ${p.kind} tier-${p.tier || 0}`}>
                  <span
                    className="prism-ring"
                    style={{
                      transform: `scale(${0.66 + lifeRatio * 0.4})`,
                      opacity: 0.28 + lifeRatio * 0.68,
                    }}
                  />
                  <PrismGlyph kind={p.kind} />
                  {evo?.short && <span className="evo-badge">{evo.short}</span>}
                  {p.kind === 'gold' && <span className="prism-badge">+2s</span>}
                  {p.kind === 'chrono' && <span className="prism-badge">+2.5s</span>}
                  {p.kind === 'nova' && <span className="prism-badge">NOVA</span>}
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

      <ParticleCanvas ref={particleRef} reducedMotion={reducedMotion} />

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
              <span className="legend-dot nova" /> Nova Chain
            </span>
            <span className="legend-chip">
              <span className="legend-dot chrono" /> Chrono +2.5s
            </span>
            <span className="legend-chip">
              <span className="legend-dot gold" /> Gold +35 / +2s
            </span>
            <span className="legend-chip">
              <span className="legend-dot void" /> Avoid Void
            </span>
          </div>
          <GlassButton variant="primary" onClick={() => onStart(mode)}>
            <Play size={17} fill="currentColor" aria-hidden="true" />
            <span>Start Playing</span>
          </GlassButton>
        </div>
      )}

      {phase === 'paused' && (
        <div className="board-overlay">
          <h2 className="overlay-title">Paused</h2>
          <p className="overlay-desc">
            Press P or Space to resume, or R for instant restart.
          </p>
          <div className="btn-row">
            <GlassButton variant="primary" onClick={onTogglePause}>
              <Play size={16} fill="currentColor" aria-hidden="true" />
              <span>Resume</span>
            </GlassButton>
            <GlassButton variant="secondary" onClick={() => onStart(mode)}>
              <RotateCcw size={16} aria-hidden="true" />
              <span>Restart</span>
            </GlassButton>
          </div>
        </div>
      )}

      {phase === 'gameover' && (
        <div className="board-overlay">
          {lastResult?.isPersonalBest && (
            <div className="pb-banner">
              <Trophy size={14} aria-hidden="true" />
              NEW PERSONAL BEST!
            </div>
          )}
          <h2 className="overlay-title">{score.toLocaleString()} pts</h2>
          <p className="overlay-desc">
            {mode === 'practice'
              ? 'Adaptive Practice complete (unranked).'
              : submitting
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

          {lastResult?.highlights?.length > 0 && (
            <div className="unlock-toast-list">
              {lastResult.highlights.slice(0, 3).map((hl, i) => (
                <span key={i} className="legend-chip">
                  {hl}
                </span>
              ))}
            </div>
          )}

          {mode !== 'practice' && (
            <div className="next-unlock-wrap">
              <div className="fever-meta">
                <span>Next Reward Chest</span>
                <span>{Math.min(100, chestProgress || 0)}%</span>
              </div>
              <div className="fever-track">
                <div
                  className="fever-fill active"
                  style={{ width: `${Math.min(100, chestProgress || 0)}%` }}
                />
              </div>
            </div>
          )}

          <div className="btn-row">
            <GlassButton variant="primary" onClick={() => onStart(mode)}>
              <RotateCcw size={16} aria-hidden="true" />
              <span>Play Again</span>
            </GlassButton>
            <GlassButton variant="secondary" onClick={onCopyShare}>
              <Share2 size={15} aria-hidden="true" />
              <span>Copy Result</span>
            </GlassButton>
            {lastResult?.scoreId && (
              <GlassButton variant="secondary" onClick={onCopyDuelLink}>
                <Swords size={15} aria-hidden="true" />
                <span>Duel Link</span>
              </GlassButton>
            )}
            <GlassButton variant="secondary" onClick={onOpenProfile}>
              <Award size={16} aria-hidden="true" />
              <span>Badges</span>
            </GlassButton>
          </div>
        </div>
      )}
    </div>
  );
}
