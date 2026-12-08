import { load, save, listGames } from './storage.js';
import { categorize } from '../chess/clock.js';

/**
 * Local player progress: puzzle rating (Elo), puzzle history, lesson
 * completion and daily activity streak. Everything here is computed from the
 * player's real activity on this device — no placeholder numbers.
 */
const DEFAULT = { puzzleRating: 1000, puzzleGames: 0, puzzles: {}, history: [], lessons: {}, days: [] };

let state = { ...DEFAULT, ...load('progress', {}) };
const persist = () => save('progress', state);

export const getProgress = () => state;

export function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function markActive() {
  const k = dayKey();
  if (!state.days.includes(k)) {
    state.days = [...state.days, k].slice(-400);
    persist();
  }
}

/** Consecutive days with activity, ending today (or yesterday if not yet active today). */
export function streak(today = new Date()) {
  const set = new Set(state.days);
  const d = new Date(today);
  if (!set.has(dayKey(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (set.has(dayKey(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

/** Elo expected score and update used for puzzle ratings. */
export function eloDelta(playerRating, puzzleRating, score, games) {
  const expected = 1 / (1 + 10 ** ((puzzleRating - playerRating) / 400));
  const k = games < 20 ? 40 : 20;
  return Math.round(k * (score - expected));
}

/** Record a rated attempt (only the first attempt at a puzzle is rated). */
export function recordPuzzle(puzzle, solved, { rated = true } = {}) {
  const prev = state.puzzles[puzzle.id];
  let delta = 0;
  if (rated && !prev) {
    delta = eloDelta(state.puzzleRating, puzzle.rating, solved ? 1 : 0, state.puzzleGames);
    state.puzzleRating = Math.max(100, state.puzzleRating + delta);
    state.puzzleGames++;
  }
  state.puzzles[puzzle.id] = { solved: prev?.solved || solved, at: Date.now() };
  state.history = [{ id: puzzle.id, solved, delta, rating: state.puzzleRating, at: Date.now() }, ...state.history].slice(0, 200);
  markActive();
  persist();
  return delta;
}

export function completeLesson(id) {
  state.lessons[id] = Date.now();
  markActive();
  persist();
}

export function resetProgress() {
  state = { ...DEFAULT };
  persist();
}

/** Win/draw/loss record vs the computer, per time-control category. */
export function gameStats(games = listGames()) {
  const cats = {};
  const blank = () => ({ w: 0, d: 0, l: 0, games: 0 });
  let bestLevelBeaten = 0;
  for (const g of games) {
    if (g.mode !== 'ai' || !g.result) continue;
    const cat = g.tc ? categorize(g.tc.initial, g.tc.increment) : 'Untimed';
    const s = (cats[cat] ||= blank());
    s.games++;
    if (!g.result.winner) s.d++;
    else if (g.result.winner === g.playerColor) {
      s.w++;
      bestLevelBeaten = Math.max(bestLevelBeaten, g.level);
    } else s.l++;
  }
  return { cats, bestLevelBeaten, total: games.length };
}
