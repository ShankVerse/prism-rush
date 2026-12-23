import React from 'react';
import { Trophy, Flame, Shield, Calendar, Activity, Crown } from 'lucide-react';

const MODES = [
  { id: 'blitz', label: 'Blitz', icon: Flame },
  { id: 'survival', label: 'Survival', icon: Shield },
  { id: 'daily', label: 'Daily', icon: Calendar },
];

export function LeaderboardPanel({
  activeMode,
  onSelectMode,
  entries,
  activity,
  currentPlayerId,
  loading,
  dailyMeta,
}) {
  return (
    <aside className="side-stack">
      <section className="glass-card leaderboard-card" aria-label="Leaderboard">
        <div className="panel-header">
          <div className="panel-title-group">
            <Trophy size={18} className="accent-icon" aria-hidden="true" />
            <h2>Leaderboard</h2>
          </div>
          {activeMode === 'daily' && dailyMeta?.date && (
            <span className="pill-badge">{dailyMeta.date}</span>
          )}
        </div>

        <div className="mode-tabs" role="tablist" aria-label="Leaderboard mode">
          {MODES.map((m) => {
            const Icon = m.icon;
            const active = activeMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`mode-tab ${active ? 'active' : ''}`}
                onClick={() => onSelectMode(m.id)}
              >
                <Icon size={14} aria-hidden="true" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        <div className="leaderboard-list">
          {loading ? (
            <div className="empty-state">Syncing rankings...</div>
          ) : entries.length === 0 ? (
            <div className="empty-state">
              No scores yet for this mode. Be the first!
            </div>
          ) : (
            entries.map((entry) => {
              const isMe = entry.playerId === currentPlayerId;
              return (
                <div
                  key={`${entry.mode}-${entry.playerId}`}
                  className={`lb-row ${isMe ? 'lb-row-me' : ''} ${
                    entry.rank <= 3 ? `lb-rank-${entry.rank}` : ''
                  }`}
                >
                  <div className="lb-rank">
                    {entry.rank === 1 ? (
                      <Crown size={15} className="crown-gold" aria-label="1st" />
                    ) : (
                      `#${entry.rank}`
                    )}
                  </div>
                  <div
                    className="lb-avatar"
                    style={{
                      background: `${entry.accent}24`,
                      borderColor: `${entry.accent}66`,
                    }}
                    aria-hidden="true"
                  >
                    {entry.avatar}
                  </div>
                  <div className="lb-info">
                    <div className="lb-handle">
                      {entry.handle}
                      {isMe && <span className="you-tag">YOU</span>}
                    </div>
                    <div className="lb-sub">
                      {entry.maxCombo}x combo · {entry.accuracy}% acc
                    </div>
                  </div>
                  <div className="lb-score">{entry.score.toLocaleString()}</div>
                </div>
              );
            })
          )}
        </div>
      </section>

      <section className="glass-card activity-card" aria-label="Recent runs">
        <div className="panel-header">
          <div className="panel-title-group">
            <Activity size={16} className="accent-icon" aria-hidden="true" />
            <h3>Recent Activity</h3>
          </div>
          <span className="live-dot-wrap">
            <span className="live-dot" aria-hidden="true" />
            <span>DB Live</span>
          </span>
        </div>

        <div className="activity-list">
          {activity.length === 0 ? (
            <div className="empty-state small">Play a round to see live entries.</div>
          ) : (
            activity.slice(0, 5).map((item) => (
              <div key={item.id} className="activity-item">
                <span className="activity-avatar" aria-hidden="true">
                  {item.avatar}
                </span>
                <span className="activity-text">
                  <strong>{item.handle}</strong> scored{' '}
                  <span className="activity-score">{item.score.toLocaleString()}</span>
                </span>
                <span className={`mode-chip mode-${item.mode}`}>{item.mode}</span>
              </div>
            ))
          )}
        </div>
      </section>
    </aside>
  );
}
