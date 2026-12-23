function resolveApiBase() {
  if (import.meta.env.VITE_API_BASE_URL) {
    return String(import.meta.env.VITE_API_BASE_URL).replace(/\/$/, '') + '/api';
  }
  if (typeof window !== 'undefined') {
    if (window.prismElectron?.apiBase) {
      return `${String(window.prismElectron.apiBase).replace(/\/$/, '')}/api`;
    }
    if (window.Capacitor?.isNativePlatform?.()) {
      return 'https://prism-rush-alpha.vercel.app/api';
    }
  }
  return '/api';
}

const BASE = resolveApiBase();
const TOKEN_KEY = 'prism_rush_session_token_v1';

export function getSessionToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setSessionToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage failures
  }
}

async function request(path, options = {}) {
  const token = getSessionToken();
  const res = await fetch(`${BASE}${path}`, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  health: () => request('/health'),
  authMe: () => request('/auth/me'),
  authGoogle: (credential, guestPlayerId) =>
    request('/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential, guestPlayerId }),
    }),
  authLogout: () => request('/auth/logout', { method: 'POST', body: '{}' }),
  rehydratePlayer: (cached) =>
    request('/player/rehydrate', { method: 'POST', body: JSON.stringify(cached) }),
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
