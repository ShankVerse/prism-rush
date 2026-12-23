import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Sparkles,
  Flame,
  Zap,
  Crosshair,
  Crown,
  Sun,
  Calendar,
  Award,
  Volume2,
  VolumeX,
  Keyboard,
  Palette,
  UserCheck,
  Clock,
  Lock,
} from 'lucide-react';

const AVATARS = ['💎', '🔮', '⚡', '🌟', '🌸', '🔥', '🪐', '🦊', '🐬', '🎯'];
const ACCENTS = ['#38bdf8', '#c084fc', '#fbbf24', '#34d399', '#fb7185', '#60a5fa'];
const THEMES = [
  { id: 'aurora', label: 'Aurora', swatch: 'linear-gradient(135deg, #22d3ee, #818cf8, #e879f9)' },
  { id: 'sunset', label: 'Prism Dusk', swatch: 'linear-gradient(135deg, #fb7185, #f59e0b, #a855f7)' },
  { id: 'obsidian', label: 'Obsidian Ice', swatch: 'linear-gradient(135deg, #38bdf8, #34d399, #1e293b)' },
];

const ACH_ICONS = {
  sparkles: Sparkles,
  flame: Flame,
  zap: Zap,
  crosshair: Crosshair,
  crown: Crown,
  sun: Sun,
  calendar: Calendar,
  award: Award,
};

export function ProfileModal({
  open,
  onClose,
  player,
  stats,
  onSaveProfile,
  onUpdatePrefs,
  health,
}) {
  const dialogRef = useRef(null);
  const [handle, setHandle] = useState(player?.handle || '');
  const [avatar, setAvatar] = useState(player?.avatar || '💎');
  const [accent, setAccent] = useState(player?.accent || '#38bdf8');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('profile');

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      setHandle(player?.handle || '');
      setAvatar(player?.avatar || '💎');
      setAccent(player?.accent || '#38bdf8');
      setError('');
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open, player]);

  const handleDialogClick = (e) => {
    // Fallback light-dismiss for browsers without closedby="any"
    if (e.target === dialogRef.current) {
      onClose();
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await onSaveProfile({ handle, avatar, accent });
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const prefs = player?.preferences || {
    soundEnabled: true,
    keyHints: true,
    motionEnabled: true,
    theme: 'aurora',
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      className="glass-dialog"
      aria-labelledby="profile-dialog-title"
      onClose={onClose}
      onClick={handleDialogClick}
    >
      <div className="dialog-inner">
        <div className="dialog-header">
          <div>
            <h2 id="profile-dialog-title">Player Hub & Settings</h2>
            <p className="dialog-subtitle">
              Synced with SQLite · {health?.players ?? 0} players · {health?.scores ?? 0} runs
            </p>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close player hub"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <div className="mode-tabs modal-tabs" role="tablist" aria-label="Player hub sections">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'profile'}
            className={`mode-tab ${tab === 'profile' ? 'active' : ''}`}
            onClick={() => setTab('profile')}
          >
            <UserCheck size={14} aria-hidden="true" />
            <span>Profile</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'achievements'}
            className={`mode-tab ${tab === 'achievements' ? 'active' : ''}`}
            onClick={() => setTab('achievements')}
          >
            <Award size={14} aria-hidden="true" />
            <span>
              Badges ({stats?.achievements?.filter((a) => a.unlocked).length || 0}/
              {stats?.achievements?.length || 8})
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'history'}
            className={`mode-tab ${tab === 'history' ? 'active' : ''}`}
            onClick={() => setTab('history')}
          >
            <Clock size={14} aria-hidden="true" />
            <span>History</span>
          </button>
        </div>

        {tab === 'profile' && (
          <div className="modal-section">
            <form onSubmit={handleSubmit} className="profile-form">
              <label className="field-label" htmlFor="player-handle-input">
                Player Handle (enter an existing handle to switch profiles)
              </label>
              <div className="input-row">
                <input
                  id="player-handle-input"
                  className="glass-input"
                  type="text"
                  maxLength={20}
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  placeholder="Enter your arcade name..."
                  required
                />
                <button type="submit" className="btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Profile'}
                </button>
              </div>
              {error && <p className="error-text">{error}</p>}

              <div className="picker-row">
                <div>
                  <span className="field-label">Avatar</span>
                  <div className="swatch-row">
                    {AVATARS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        className={`avatar-pick ${avatar === em ? 'active' : ''}`}
                        onClick={() => setAvatar(em)}
                        aria-label={`Select avatar ${em}`}
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="field-label">Prism Glow</span>
                  <div className="swatch-row">
                    {ACCENTS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        className={`color-pick ${accent === c ? 'active' : ''}`}
                        style={{ backgroundColor: c }}
                        onClick={() => setAccent(c)}
                        aria-label={`Select accent color ${c}`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </form>

            <div className="prefs-divider" />

            <div className="prefs-block">
              <div className="pref-title">
                <Palette size={15} aria-hidden="true" />
                <span>Glass Theme</span>
              </div>
              <div className="theme-grid">
                {THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`theme-card ${prefs.theme === t.id ? 'active' : ''}`}
                    onClick={() => onUpdatePrefs({ theme: t.id })}
                  >
                    <span className="theme-swatch" style={{ background: t.swatch }} />
                    <span>{t.label}</span>
                  </button>
                ))}
              </div>

              <div className="toggle-list">
                <button
                  type="button"
                  className="toggle-row"
                  onClick={() => onUpdatePrefs({ soundEnabled: !prefs.soundEnabled })}
                >
                  <span className="toggle-label">
                    {prefs.soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
                    Crystalline Synth Audio
                  </span>
                  <span className={`toggle-pill ${prefs.soundEnabled ? 'on' : ''}`}>
                    {prefs.soundEnabled ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  type="button"
                  className="toggle-row"
                  onClick={() => onUpdatePrefs({ keyHints: !prefs.keyHints })}
                >
                  <span className="toggle-label">
                    <Keyboard size={16} />
                    Keyboard Keycaps (1–4 / Q–R / A–F / Z–V)
                  </span>
                  <span className={`toggle-pill ${prefs.keyHints ? 'on' : ''}`}>
                    {prefs.keyHints ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  type="button"
                  className="toggle-row"
                  onClick={() => onUpdatePrefs({ motionEnabled: !prefs.motionEnabled })}
                >
                  <span className="toggle-label">
                    <Sparkles size={16} />
                    Ambient Background Motion
                  </span>
                  <span className={`toggle-pill ${prefs.motionEnabled ? 'on' : ''}`}>
                    {prefs.motionEnabled ? 'ON' : 'OFF'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === 'achievements' && (
          <div className="achievements-grid">
            {(stats?.achievements || []).map((ach) => {
              const Icon = ACH_ICONS[ach.icon] || Award;
              return (
                <div
                  key={ach.code}
                  className={`ach-card ${ach.unlocked ? 'unlocked' : 'locked'}`}
                >
                  <div className="ach-icon-wrap">
                    {ach.unlocked ? <Icon size={18} /> : <Lock size={16} />}
                  </div>
                  <div>
                    <div className="ach-title">{ach.title}</div>
                    <div className="ach-desc">{ach.desc}</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'history' && (
          <div className="history-wrap">
            {stats?.totals && (
              <div className="mini-stats-grid">
                <div className="mini-stat">
                  <span>Runs</span>
                  <strong>{stats.totals.totalGames}</strong>
                </div>
                <div className="mini-stat">
                  <span>Best</span>
                  <strong>{stats.totals.bestScore.toLocaleString()}</strong>
                </div>
                <div className="mini-stat">
                  <span>Max Combo</span>
                  <strong>{stats.totals.bestCombo}x</strong>
                </div>
                <div className="mini-stat">
                  <span>Avg Acc</span>
                  <strong>{stats.totals.avgAccuracy}%</strong>
                </div>
              </div>
            )}

            <div className="history-list">
              {(stats?.recentScores || []).length === 0 ? (
                <div className="empty-state">No matches recorded yet. Play a round!</div>
              ) : (
                stats.recentScores.map((s) => (
                  <div key={s.id} className="history-row">
                    <span className={`mode-chip mode-${s.mode}`}>{s.mode}</span>
                    <span className="history-score">{s.score.toLocaleString()} pts</span>
                    <span className="history-meta">{s.maxCombo}x combo</span>
                    <span className="history-meta">{s.accuracy}% acc</span>
                    <span className="history-meta">{s.prismsHit} hits</span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}
