/**
 * Computer difficulty levels. Each level changes how Stockfish actually
 * searches — not just a label:
 *  - skill:    Stockfish's built-in "Skill Level" (0–20). Lower values make the
 *              engine deliberately choose weaker moves from several candidates.
 *  - depth:    maximum search depth in plies.
 *  - movetime: maximum thinking time per move in milliseconds.
 *  - randomness: probability (0–1) of playing a uniformly random legal move
 *              instead of the engine move, to emulate beginner blunders at
 *              the lowest levels (Stockfish's minimum skill is still strong).
 *
 * The strength ordering is verified by tests/unit/engine.test.js, but no
 * Elo numbers are claimed: they have not been calibrated against humans.
 */
export const LEVELS = [
  { level: 1, name: 'Beginner', skill: 0, depth: 1, movetime: 60, randomness: 0.3 },
  { level: 2, name: 'Novice', skill: 2, depth: 2, movetime: 100, randomness: 0.12 },
  { level: 3, name: 'Casual', skill: 5, depth: 4, movetime: 150, randomness: 0 },
  { level: 4, name: 'Club', skill: 8, depth: 6, movetime: 250, randomness: 0 },
  { level: 5, name: 'Intermediate', skill: 11, depth: 8, movetime: 400, randomness: 0 },
  { level: 6, name: 'Advanced', skill: 14, depth: 11, movetime: 700, randomness: 0 },
  { level: 7, name: 'Expert', skill: 17, depth: 14, movetime: 1000, randomness: 0 },
  { level: 8, name: 'Master', skill: 20, depth: 22, movetime: 1500, randomness: 0 },
];

export function getLevel(n) {
  const i = Math.min(LEVELS.length, Math.max(1, Math.round(n || 1))) - 1;
  return LEVELS[i];
}

/** UCI options to send for a level. */
export function engineOptionsFor(level) {
  return { 'Skill Level': level.skill, UCI_LimitStrength: 'false' };
}

/**
 * Per-move time budget when playing with a clock: never use more than
 * ~1/30 of the remaining time (+ most of the increment), capped by the level.
 */
export function moveTimeFor(level, remainingMs, incrementMs = 0) {
  if (remainingMs == null) return level.movetime;
  const budget = remainingMs / 30 + incrementMs * 0.8;
  return Math.max(30, Math.min(level.movetime, budget));
}
