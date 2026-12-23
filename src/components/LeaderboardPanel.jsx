import React, { memo } from 'react';
import { Trophy, Flame, Shield, Calendar, Activity, Crown, Skull, Puzzle, Music } from 'lucide-react';
import { GlassPanel } from './ui/GlassPanel.jsx';
import { SegmentedControl } from './ui/SegmentedControl.jsx';

const MODES = [
  { id: 'blitz', label: 'Blitz', icon: Flame },
  { id: 'survival', label: 'Survival', icon: Shield },
  { id: 'daily', label: 'Daily', icon: Calendar },
  { id: 'one_life', label: '1-Life', icon: Skull },
  { id: 'puzzle', label: 'Puzzle', icon: Puzzle },
  { id: 'rhythm', label: 'Rhythm', icon: Music },
];

const TIMEFRAMES = [
  { id: 'all', label: 'All-Time' },
  { id: 'weekly', label: 'Weekly' },
];

export const LeaderboardPanel = memo(function LeaderboardPanel({
  activeMode,
  onSelectMode,
  timeframe,
  onSelectTimeframe,
  countryFilter,
  onSelectCountry,
  friendsFilter,
  onChangeFriends,
  entries,
  activity,
  currentPlayerId,
  loading,
  dailyMeta,
}) {
  return (
    <aside className="side-stack">
      <GlassPanel as="section" className="leaderboard-card" aria-label="Leaderboard">
        <div className="panel-header">
          <div className="panel-title-group">
            <Trophy size={18} className="accent-icon" aria-hidden="true" />
            <h2>Leaderboard</h2>
          </div>
          {activeMode === 'daily' && dailyMeta?.date ? (
            <span className="pill-badge">{dailyMeta.date}</span>
          ) : (
            <SegmentedControl
              items={TIMEFRAMES}
              value={timeframe}
              onChange={onSelectTimeframe}
              ariaLabel="Leaderboard timeframe"
            />
          )}
        </div>

        <SegmentedControl
          items={MODES}
          value={activeMode}
          onChange={onSelectMode}
          ariaLabel="Leaderboard mode"
          className="mode-scroll"
        />

        <div className="lb-filters">
          <select
            className="glass-select"
            aria-label="Filter by country"
            value={countryFilter}
            onChange={(e) => onSelectCountry(e.target.value)}
          >
            <option value="ALL">All Regions</option>
            <option value="GLB">GLB</option>
            <option value="IN">IN</option>
            <option value="US">US</option>
            <option value="GB">GB</option>
            <option value="JP">JP</option>
          </select>

          <input
            className="glass-input lb-friend-input"
            type="text"
            placeholder="Filter handles (comma-separated)..."
            value={friendsFilter}
            onChange={(e) => onChangeFriends(e.target.value)}
            aria-label="Filter by friend handles"
          />
        </div>

        <div className="leaderboard-list">
          {loading ? (
            <div className="empty-state">Syncing rankings...</div>
          ) : entries.length === 0 ? (
            <div className="empty-state">
              No scores match these filters yet.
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
                    className={`lb-avatar frame-${entry.activeFrame || 'none'}`}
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
                      <span className="country-tag">{entry.country || 'GLB'}</span>
                      {entry.prestige > 0 && <span className="prestige-tag">P{entry.prestige}</span>}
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
      </GlassPanel>

      <GlassPanel as="section" className="activity-card" aria-label="Recent runs">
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
      </GlassPanel>
    </aside>
  );
});
