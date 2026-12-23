import React from 'react';
import { Heart, Sparkles } from 'lucide-react';

export function GameHud({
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
}) {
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
              width: `${feverActive ? (feverTimeLeft / feverDurationMs) * 100 : feverCharge}%`,
            }}
          />
        </div>
      </div>
    </>
  );
}
