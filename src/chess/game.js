import { Chess } from 'chess.js';
import { detectResult, timeoutResult, pgnResultToken } from './rules.js';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/**
 * Game state for one chess game: legal move validation (via chess.js),
 * position history for navigation/analysis, results and PGN export.
 * Contains no DOM code so it can be reused by the future server-side
 * validator for online games.
 */
export class ChessGame {
  constructor({ fen = START_FEN } = {}) {
    this.chess = new Chess(fen);
    this.startFen = this.chess.fen();
    this.moves = []; // verbose chess.js move objects
    this.fens = [this.startFen];
    this.result = null;
  }

  static fromSan(sanList, { fen = START_FEN } = {}) {
    const g = new ChessGame({ fen });
    for (const san of sanList) {
      if (!g.move(san)) throw new Error(`Illegal move in saved game: ${san}`);
    }
    return g;
  }

  turn() { return this.chess.turn(); }
  fen() { return this.chess.fen(); }
  get ply() { return this.moves.length; }
  get isOver() { return this.result !== null; }
  inCheck() { return this.chess.inCheck(); }
  sanHistory() { return this.moves.map((m) => m.san); }
  lastMove() { return this.moves[this.moves.length - 1] || null; }

  /** Legal destination moves (verbose) for the piece on `square`. */
  legalMovesFrom(square) {
    if (this.result) return [];
    return this.chess.moves({ square, verbose: true });
  }

  allLegalMoves() {
    return this.result ? [] : this.chess.moves({ verbose: true });
  }

  isPromotionMove(from, to) {
    return this.legalMovesFrom(from).some((m) => m.to === to && m.promotion);
  }

  /** Square of the king in check, or null. */
  checkSquare() {
    if (!this.chess.inCheck()) return null;
    const color = this.chess.turn();
    for (const row of this.chess.board()) {
      for (const sq of row) if (sq && sq.type === 'k' && sq.color === color) return sq.square;
    }
    return null;
  }

  /**
   * Attempt a move. Accepts SAN or {from, to, promotion}.
   * Returns the verbose move, or null when illegal / game over.
   */
  move(input) {
    if (this.result) return null;
    let mv;
    try {
      mv = this.chess.move(input);
    } catch {
      return null; // chess.js throws on illegal moves
    }
    if (!mv) return null;
    this.moves.push(mv);
    this.fens.push(this.chess.fen());
    this.result = detectResult(this.chess);
    return mv;
  }

  /** Take back the last half-move. Returns the undone move or null. */
  undo() {
    const mv = this.chess.undo();
    if (!mv) return null;
    this.moves.pop();
    this.fens.pop();
    this.result = null;
    return mv;
  }

  /** End the game for a reason that is not visible on the board. */
  resign(color) {
    if (this.result) return;
    this.result = { winner: color === 'w' ? 'b' : 'w', reason: 'resign' };
  }

  agreeDraw() {
    if (!this.result) this.result = { winner: null, reason: 'agreement' };
  }

  flag(color) {
    if (!this.result) this.result = timeoutResult(this.chess, color);
    return this.result;
  }

  /** Board array (chess.js format) at ply index `i` (0 = start). */
  positionAt(i) {
    return new Chess(this.fens[i]);
  }

  pgn(headers = {}) {
    const c = new Chess(this.startFen);
    const base = {
      Event: 'Casual game',
      Site: 'Rookery Chess',
      Date: new Date().toISOString().slice(0, 10).replace(/-/g, '.'),
      ...headers,
      Result: pgnResultToken(this.result),
    };
    if (this.startFen !== START_FEN) {
      base.SetUp = '1';
      base.FEN = this.startFen;
    }
    for (const [k, v] of Object.entries(base)) c.setHeader(k, String(v));
    for (const m of this.moves) c.move(m.san);
    let out = c.pgn();
    // chess.js omits the result token when the game is not over on the board.
    if (!/(1-0|0-1|1\/2-1\/2|\*)\s*$/.test(out)) out += ` ${base.Result}`;
    return out;
  }
}
