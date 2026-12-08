import { Chess } from 'chess.js';
import { getLevel, engineOptionsFor, moveTimeFor } from './levels.js';
import { uciToMove } from './uci-engine.js';

/**
 * Chooses moves for the computer opponent using a real UciEngine.
 */
export class AIPlayer {
  constructor(engine, { level = 3, random = Math.random } = {}) {
    this.engine = engine;
    this.level = getLevel(level);
    this.random = random;
  }

  setLevel(n) {
    this.level = getLevel(n);
  }

  /**
   * @param {string} fen  position to move from
   * @param {{remainingMs?: number, incrementMs?: number}} clock
   * @returns {Promise<{from,to,promotion}|null>}
   */
  async chooseMove(fen, { remainingMs, incrementMs } = {}) {
    const lvl = this.level;
    const legal = new Chess(fen).moves({ verbose: true });
    if (legal.length === 0) return null;

    if (lvl.randomness > 0 && this.random() < lvl.randomness) {
      const m = legal[Math.floor(this.random() * legal.length)];
      return { from: m.from, to: m.to, promotion: m.promotion };
    }

    await this.engine.setOptions(engineOptionsFor(lvl));
    const res = await this.engine.search({
      fen,
      depth: lvl.depth,
      movetime: moveTimeFor(lvl, remainingMs, incrementMs),
    });
    const mv = uciToMove(res.bestmove);
    // Defensive: never return a move chess.js would reject.
    if (mv && legal.some((m) => m.from === mv.from && m.to === mv.to)) return mv;
    const m = legal[0];
    return { from: m.from, to: m.to, promotion: m.promotion };
  }

  /** Strong suggestion for the human (used by the Hint button). */
  async hint(fen) {
    await this.engine.setOptions({ 'Skill Level': 20 });
    const res = await this.engine.search({ fen, depth: 14, movetime: 800 });
    return uciToMove(res.bestmove);
  }
}
