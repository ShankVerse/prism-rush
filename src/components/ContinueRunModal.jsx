import React from 'react';
import { Play, Trash2, History } from 'lucide-react';
import { GlassModal } from './ui/GlassModal.jsx';
import { GlassButton } from './ui/GlassButton.jsx';

export function ContinueRunModal({ open, snapshot, onContinue, onDiscard }) {
  if (!snapshot) return null;

  const isLivesMode = snapshot.mode === 'survival' || snapshot.mode === 'one_life';
  const remainingLabel = isLivesMode
    ? `${snapshot.lives ?? 3} ${snapshot.lives === 1 ? 'life' : 'lives'} left`
    : snapshot.mode === 'practice'
    ? 'Adaptive pace'
    : `${((snapshot.timeLeftMs || 0) / 1000).toFixed(1)}s left`;

  return (
    <GlassModal open={open} onClose={onContinue} labelledBy="continue-run-title">
      <div className="dialog-header">
        <div>
          <h2 id="continue-run-title">
            <History size={18} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
            Continue Unfinished Run?
          </h2>
          <p className="dialog-subtitle">
            Your previous run was auto-saved safely before refresh.
          </p>
        </div>
      </div>

      <div className="overlay-stats-grid" style={{ maxWidth: '100%' }}>
        <div className="overlay-stat">
          <span>Mode</span>
          <strong style={{ textTransform: 'uppercase' }}>{snapshot.mode}</strong>
        </div>
        <div className="overlay-stat">
          <span>Score</span>
          <strong>{(snapshot.score || 0).toLocaleString()}</strong>
        </div>
        <div className="overlay-stat">
          <span>Remaining</span>
          <strong>{remainingLabel}</strong>
        </div>
      </div>

      <p className="dialog-subtitle">
        Resuming starts with a crisp <strong>3 · 2 · 1</strong> countdown so you never lose a life immediately.
      </p>

      <div className="btn-row">
        <GlassButton variant="primary" onClick={onContinue}>
          <Play size={16} fill="currentColor" aria-hidden="true" />
          <span>Continue Run</span>
        </GlassButton>
        <GlassButton variant="secondary" onClick={onDiscard}>
          <Trash2 size={15} aria-hidden="true" />
          <span>Discard & New Run</span>
        </GlassButton>
      </div>
    </GlassModal>
  );
}
