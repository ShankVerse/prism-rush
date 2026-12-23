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
  submitScore: (payload) =>
    request('/scores', { method: 'POST', body: JSON.stringify(payload) }),
  getLeaderboard: (mode = 'blitz', limit = 15) =>
    request(`/leaderboard?mode=${encodeURIComponent(mode)}&limit=${limit}`),
  getDaily: (playerId) =>
    request(`/daily${playerId ? `?playerId=${encodeURIComponent(playerId)}` : ''}`),
  getActivity: (limit = 10) => request(`/activity?limit=${limit}`),
};
