import React, { useState } from 'react';
import {
  X,
  BookOpen,
  Sparkles,
  Flame,
  Gift,
  Compass,
  Award,
  CheckCircle2,
  Lock,
  Crown,
} from 'lucide-react';
import { GlassModal } from './ui/GlassModal.jsx';
import { GlassButton } from './ui/GlassButton.jsx';
import { SegmentedControl } from './ui/SegmentedControl.jsx';

const COUNTRIES = ['GLB', 'IN', 'US', 'GB', 'JP', 'CA', 'DE', 'AU'];
const FRAME_LABELS = {
  none: 'Default Glass',
  cyan_aura: 'Cyan Aura',
  violet_pulse: 'Violet Pulse',
  gold_halo: 'Gold Halo',
  prismatic: 'Prismatic',
  celestial: 'Celestial',
  prestige_emblem: 'Prestige Emblem',
  portal_rift: 'Portal Rift',
};

export function CollectionModal({
  open,
  onClose,
  player,
  stats,
  onClaimDaily,
  onClaimChest,
  onClaimGoal,
  onPrestige,
  onUpdateCosmetics,
  onLaunchPortal,
}) {
  const [tab, setTab] = useState('journey');
  const [busy, setBusy] = useState(false);

  const prog = player?.progression || {
    xp: 0,
    xpNeeded: 120,
    level: 1,
    prestige: 0,
    shards: 0,
    dailyStreak: 0,
    streakFreezes: 1,
    chestProgress: 0,
  };

  const tabs = [
    { id: 'journey', label: 'Journey', icon: Flame },
    { id: 'collection', label: 'Collection', icon: BookOpen },
    { id: 'dna', label: 'Prism DNA', icon: Sparkles },
  ];

  const discoveredCount = (stats?.collection || []).filter((c) => c.discovered).length;
  const totalCol = (stats?.collection || []).length || 14;

  const runAction = async (fn) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  return (
    <GlassModal open={open} onClose={onClose} labelledBy="collection-dialog-title">
      <div className="dialog-header">
        <div>
          <h2 id="collection-dialog-title">Progression & Collection</h2>
          <p className="dialog-subtitle">
            Lv.{prog.level} {prog.prestige > 0 ? `· P${prog.prestige}` : ''} · {prog.shards} Shards
          </p>
        </div>
        <GlassButton variant="icon" aria-label="Close progression" onClick={onClose}>
          <X size={18} />
        </GlassButton>
      </div>

      <SegmentedControl
        items={tabs}
        value={tab}
        onChange={setTab}
        ariaLabel="Progression sections"
        className="modal-tabs"
      />

      {tab === 'journey' && (
        <div className="modal-section">
          {/* XP & Prestige */}
          <div className="prog-card">
            <div className="prog-row">
              <strong>
                Level {prog.level} {prog.prestige > 0 && <span className="prestige-tag">Prestige {prog.prestige}</span>}
              </strong>
              <span>
                {prog.xp} / {prog.xpNeeded} XP
              </span>
            </div>
            <div className="fever-track">
              <div
                className="fever-fill"
                style={{ width: `${Math.min(100, (prog.xp / prog.xpNeeded) * 100)}%` }}
              />
            </div>
            <div className="prog-actions">
              <span className="dialog-subtitle">Milestones at Lv 5, 10, 20, 30, 50</span>
              <GlassButton
                variant="secondary"
                disabled={busy || prog.level < 10}
                onClick={() => runAction(onPrestige)}
              >
                <Crown size={14} />
                <span>{prog.level >= 10 ? 'Prestige (+150 Shards)' : 'Prestige at Lv 10'}</span>
              </GlassButton>
            </div>
          </div>

          {/* Daily Streak + Chest */}
          <div className="retention-grid">
            <div className="prog-card">
              <div className="prog-row">
                <strong>UTC Daily Streak: {prog.dailyStreak}d</strong>
                <span className="pill-badge">{prog.streakFreezes} Freeze</span>
              </div>
              <p className="dialog-subtitle">
                Auto-saves a 1-day missed UTC gap when a Freeze is available.
              </p>
              <GlassButton
                variant="primary"
                disabled={busy}
                onClick={() => runAction(onClaimDaily)}
              >
                <Flame size={14} />
                <span>Claim Daily Reward</span>
              </GlassButton>
            </div>

            <div className="prog-card">
              <div className="prog-row">
                <strong>Earned Reward Chest</strong>
                <span>{Math.min(100, prog.chestProgress)}%</span>
              </div>
              <div className="fever-track">
                <div
                  className="fever-fill active"
                  style={{ width: `${Math.min(100, prog.chestProgress)}%` }}
                />
              </div>
              <GlassButton
                variant={prog.chestProgress >= 100 ? 'primary' : 'secondary'}
                disabled={busy || prog.chestProgress < 100}
                onClick={() => runAction(onClaimChest)}
              >
                <Gift size={14} />
                <span>{prog.chestProgress >= 100 ? 'Open Chest (+60)' : 'Play Runs to Fill'}</span>
              </GlassButton>
            </div>
          </div>

          {/* 3 Daily Session Goals */}
          <div className="goals-list">
            <span className="field-label">Today’s Session Goals</span>
            {(stats?.sessionGoals || []).map((g) => (
              <div key={g.id} className="goal-row">
                <div className="goal-info">
                  <strong>{g.label}</strong>
                  <span>
                    {g.progress} / {g.target} · +{g.reward} Shards
                  </span>
                </div>
                {g.claimed ? (
                  <span className="goal-done">
                    <CheckCircle2 size={15} /> Claimed
                  </span>
                ) : g.completed ? (
                  <GlassButton
                    variant="primary"
                    disabled={busy}
                    onClick={() => runAction(() => onClaimGoal(g.id))}
                  >
                    Claim +{g.reward}
                  </GlassButton>
                ) : (
                  <span className="pill-badge">In Progress</span>
                )}
              </div>
            ))}
          </div>

          {/* Mystery Portal */}
          <div className="prog-card portal-card">
            <div className="prog-row">
              <strong>
                <Compass size={15} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
                Mystery Portal
              </strong>
              <span className="pill-badge">
                {stats?.mysteryPortalUnlocked ? 'Unlocked' : 'Need 3 Badges'}
              </span>
            </div>
            <p className="dialog-subtitle">
              Seeded challenge that unlocks the exclusive Portal Rift frame at 400+ pts.
            </p>
            <GlassButton
              variant="secondary"
              disabled={!stats?.mysteryPortalUnlocked}
              onClick={() => {
                onClose();
                onLaunchPortal();
              }}
            >
              {stats?.mysteryPortalUnlocked ? <Sparkles size={14} /> : <Lock size={14} />}
              <span>Enter Mystery Portal</span>
            </GlassButton>
          </div>
        </div>
      )}

      {tab === 'collection' && (
        <div className="modal-section">
          <div className="prog-row">
            <span className="field-label">
              Discovered {discoveredCount} / {totalCol} Entries
            </span>
            <span className="pill-badge">
              {Math.round((discoveredCount / totalCol) * 100)}% Complete
            </span>
          </div>
          <div className="collection-grid">
            {(stats?.collection || []).map((item) => (
              <div
                key={item.key}
                className={`col-card ${item.discovered ? 'discovered' : 'undiscovered'}`}
              >
                <div className="col-top">
                  <span className="col-cat">{item.category}</span>
                  <span className={`rarity-pill rarity-${item.rarity.toLowerCase()}`}>
                    {item.rarity}
                  </span>
                </div>
                <div className="col-name">{item.discovered ? item.name : '???'}</div>
                <div className="col-meta">
                  {item.discovered ? `Seen ${item.count}× · +${item.reward} Shards` : `Discovery: +${item.reward} Shards`}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'dna' && (
        <div className="modal-section">
          <div className="prog-card dna-card">
            <span className="field-label">Your Prism DNA Archetype</span>
            <div className="dna-title">
              <Award size={20} className="accent-icon" />
              <strong>{stats?.prismDna || 'Uncharted Spark'}</strong>
            </div>
            <p className="dialog-subtitle">
              Computed from your live accuracy, combo peaks, and preferred game modes.
            </p>
          </div>

          <div>
            <span className="field-label">Country / Region Tag</span>
            <div className="swatch-row">
              {COUNTRIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`avatar-pick ${player?.country === c ? 'active' : ''}`}
                  style={{ width: 'auto', padding: '0 10px', fontSize: '0.8rem', fontWeight: 700 }}
                  onClick={() => runAction(() => onUpdateCosmetics({ country: c }))}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="field-label">Earned Titles</span>
            <div className="swatch-row">
              {(stats?.unlocks?.titles || ['Prism Novice']).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`theme-card ${player?.activeTitle === t ? 'active' : ''}`}
                  onClick={() => runAction(() => onUpdateCosmetics({ activeTitle: t }))}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="field-label">Earned Profile Frames</span>
            <div className="swatch-row">
              {(stats?.unlocks?.frames || ['none']).map((f) => (
                <button
                  key={f}
                  type="button"
                  className={`theme-card ${player?.activeFrame === f ? 'active' : ''}`}
                  onClick={() => runAction(() => onUpdateCosmetics({ activeFrame: f }))}
                >
                  {FRAME_LABELS[f] || f}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </GlassModal>
  );
}
