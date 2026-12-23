const BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  health: () => request('/health'),
  upsertPlayer: (payload) =>
    request('/player', { method: 'POST', body: JSON.stringify(payload) }),
  getPlayerStats: (playerId) => request(`/player/${playerId}/stats`),
  updatePreferences: (playerId, prefs) =>
    request(`/player/${playerId}/preferences`, {
      method: 'PATCH',
      body: JSON.stringify(prefs),
    }),
  updateCosmetics: (playerId, payload) =>
    request(`/player/${playerId}/cosmetics`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  claimDailyLogin: (playerId) =>
    request(`/player/${playerId}/claim-daily`, { method: 'POST', body: '{}' }),
  claimChest: (playerId) =>
    request(`/player/${playerId}/claim-chest`, { method: 'POST', body: '{}' }),
  claimGoal: (playerId, goalId) =>
    request(`/player/${playerId}/claim-goal`, {
      method: 'POST',
      body: JSON.stringify({ goalId }),
    }),
  prestigePlayer: (playerId) =>
    request(`/player/${playerId}/prestige`, { method: 'POST', body: '{}' }),
  submitScore: (payload) =>
    request('/scores', { method: 'POST', body: JSON.stringify(payload) }),
  getLeaderboard: ({ mode = 'blitz', limit = 15, timeframe = 'all', country = 'ALL', friends = '' } = {}) => {
    const params = new URLSearchParams({
      mode,
      limit: String(limit),
      timeframe,
      country,
      friends,
    });
    return request(`/leaderboard?${params.toString()}`);
  },
  getDaily: (playerId) =>
    request(`/daily${playerId ? `?playerId=${encodeURIComponent(playerId)}` : ''}`),
  getActivity: (limit = 10) => request(`/activity?limit=${limit}`),
  getDuel: (scoreId) => request(`/duel/${scoreId}`),
};
