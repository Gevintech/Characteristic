// Small, failure-tolerant wrapper around localStorage (private mode / quota errors).
const PREFIX = 'rookery.';

export function load(key, fallback = null) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function remove(key) {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    /* ignore */
  }
}

// ---- Game archive (finished offline games, newest first) ----
const MAX_GAMES = 60;

export function listGames() {
  return load('games', []);
}

export function getGame(id) {
  return listGames().find((g) => g.id === id) || null;
}

export function saveGame(record) {
  const games = listGames().filter((g) => g.id !== record.id);
  games.unshift(record);
  save('games', games.slice(0, MAX_GAMES));
}

export function updateGame(id, patch) {
  const games = listGames();
  const i = games.findIndex((g) => g.id === id);
  if (i < 0) return;
  games[i] = { ...games[i], ...patch };
  save('games', games);
}

export function deleteGame(id) {
  save('games', listGames().filter((g) => g.id !== id));
}

// ---- In-progress game ----
export const getCurrent = () => load('current');
export const setCurrent = (v) => save('current', v);
export const clearCurrent = () => remove('current');

export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
