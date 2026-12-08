// Pure chess-rule helpers built on chess.js (BSD-2-Clause).
// No DOM access here: everything is unit-tested in tests/unit.

export const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
export const START_COUNTS = { p: 8, n: 2, b: 2, r: 2, q: 1 };

export const RESULT_REASONS = {
  checkmate: 'Checkmate',
  stalemate: 'Stalemate',
  threefold: 'Threefold repetition',
  fiftyMove: 'Fifty-move rule',
  insufficient: 'Insufficient material',
  timeout: 'Time out',
  timeoutVsInsufficient: 'Time out vs insufficient material',
  resign: 'Resignation',
  agreement: 'Draw by agreement',
};

const other = (c) => (c === 'w' ? 'b' : 'w');

/**
 * Inspect a chess.js instance and return the game result implied by the
 * position alone, or null if the game continues.
 * @returns {{winner: 'w'|'b'|null, reason: string} | null}
 */
export function detectResult(chess) {
  if (chess.isCheckmate()) return { winner: other(chess.turn()), reason: 'checkmate' };
  if (chess.isStalemate()) return { winner: null, reason: 'stalemate' };
  if (chess.isInsufficientMaterial()) return { winner: null, reason: 'insufficient' };
  if (chess.isThreefoldRepetition()) return { winner: null, reason: 'threefold' };
  if (chess.isDrawByFiftyMoves()) return { winner: null, reason: 'fiftyMove' };
  return null;
}

/** List pieces of a colour as an array of type letters, e.g. ['k','b']. */
export function piecesOf(chess, color) {
  const out = [];
  for (const row of chess.board()) for (const sq of row) if (sq && sq.color === color) out.push(sq.type);
  return out;
}

/**
 * FIDE 6.9: if a player's flag falls, the game is a draw when the opponent
 * cannot checkmate by any series of legal moves. This is a conservative
 * implementation: the opponent is only treated as unable to mate when
 *  - they have a bare king, or
 *  - they have king + one minor piece AND the flagged side has a bare king.
 * In every other case the opponent wins on time.
 */
export function canWinOnTime(chess, color) {
  const mine = piecesOf(chess, color).filter((t) => t !== 'k');
  const theirs = piecesOf(chess, other(color)).filter((t) => t !== 'k');
  if (mine.length === 0) return false;
  if (mine.length === 1 && (mine[0] === 'n' || mine[0] === 'b') && theirs.length === 0) return false;
  return true;
}

/** Result when `flaggedColor` runs out of time. */
export function timeoutResult(chess, flaggedColor) {
  const opp = other(flaggedColor);
  return canWinOnTime(chess, opp)
    ? { winner: opp, reason: 'timeout' }
    : { winner: null, reason: 'timeoutVsInsufficient' };
}

/**
 * Captured pieces per side and material balance (positive = white ahead).
 * `captured.w` lists black pieces that white has captured.
 */
export function materialSummary(chess) {
  const count = { w: {}, b: {} };
  for (const c of ['w', 'b']) for (const t of Object.keys(START_COUNTS)) count[c][t] = 0;
  for (const row of chess.board()) for (const sq of row) if (sq && sq.type !== 'k') count[sq.color][sq.type]++;

  const captured = { w: [], b: [] };
  let score = 0;
  for (const t of ['q', 'r', 'b', 'n', 'p']) {
    // Promotions can give a side more than the starting count; clamp at zero.
    const lostByBlack = Math.max(0, START_COUNTS[t] - count.b[t]);
    const lostByWhite = Math.max(0, START_COUNTS[t] - count.w[t]);
    for (let i = 0; i < lostByBlack; i++) captured.w.push(t);
    for (let i = 0; i < lostByWhite; i++) captured.b.push(t);
    score += (count.w[t] - count.b[t]) * PIECE_VALUES[t];
  }
  return { captured, balance: score };
}

export function resultText(result) {
  if (!result) return '';
  if (result.winner === 'w') return '1-0';
  if (result.winner === 'b') return '0-1';
  return '½-½';
}

export function pgnResultToken(result) {
  if (!result) return '*';
  return result.winner === 'w' ? '1-0' : result.winner === 'b' ? '0-1' : '1/2-1/2';
}
