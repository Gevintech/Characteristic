import { Chess } from 'chess.js';
import { BoardView, boardToMap } from './board.js';
import { boardOptions, getSettings } from '../services/settings.js';
import { playSound, soundForMove, haptic, unlockAudio } from '../services/sound.js';

const uci = (m) => ({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] || undefined });

/**
 * Guides the player through a fixed line of moves (puzzles, lessons, opening
 * drills). Moves are UCI strings. Odd/even indexes alternate between the
 * opponent (auto-played) and the player.
 *
 * opts: fen, moves, playerColor, setupMoves (count of leading moves auto-played
 *       before the player starts, e.g. the opponent's blunder in a puzzle),
 *       onEvent({type: 'correct'|'wrong'|'solved'|'opponent', move, index})
 */
export class LineTrainer {
  constructor(container, opts) {
    this.o = { setupMoves: 0, acceptMate: true, ...opts };
    this.chess = new Chess(this.o.fen);
    this.index = 0;
    this.done = false;
    this.wrongs = 0;
    const s = getSettings();
    this.board = new BoardView(container, {
      ...boardOptions(s),
      orientation: this.o.playerColor,
      movable: () => (!this.done && this.chess.turn() === this.o.playerColor && this.index >= this.o.setupMoves ? this.o.playerColor : null),
      dests: (sq) => this.chess.moves({ square: sq, verbose: true }),
      onMove: (from, to) => this._userMove(from, to),
      onSelect: () => unlockAudio(),
    });
    this._render(null, false);
    this._runAuto(450);
  }

  get expected() {
    return this.o.moves[this.index];
  }

  _render(last, animate = true) {
    const check = this.chess.inCheck() ? this.chess.findPiece({ type: 'k', color: this.chess.turn() })[0] : null;
    this.board.setPosition(boardToMap(this.chess.board()), { lastMove: last && { from: last.from, to: last.to }, check, animate });
  }

  _apply(move) {
    const mv = this.chess.move(move);
    this.index++;
    playSound(soundForMove(mv));
    this._render(mv);
    return mv;
  }

  /** Auto-play setup moves and opponent replies. */
  _runAuto(delay = 550) {
    clearTimeout(this.timer);
    const next = this.expected;
    if (!next) return;
    const auto = this.index < this.o.setupMoves || this.chess.turn() !== this.o.playerColor;
    if (!auto) return;
    this.timer = setTimeout(() => {
      const mv = this._apply(uci(next));
      this.o.onEvent?.({ type: 'opponent', move: mv, index: this.index - 1 });
      if (this.index >= this.o.moves.length) this._finish();
      else this._runAuto();
    }, delay);
  }

  async _userMove(from, to) {
    if (this.done) return;
    let promotion;
    const legal = this.chess.moves({ square: from, verbose: true }).filter((m) => m.to === to);
    if (!legal.length) return;
    if (legal.some((m) => m.promotion)) {
      promotion = getSettings().autoQueen ? 'q' : await this.board.promptPromotion(to, this.chess.turn());
      if (!promotion) return this._render(null);
    }
    const attempt = from + to + (promotion || '');
    const exp = this.expected;
    // Accept the expected move, or any other move that mates immediately.
    let ok = attempt === exp || (exp && exp.length === 4 && attempt.slice(0, 4) === exp && promotion === 'q');
    if (!ok && this.o.acceptMate) {
      const probe = new Chess(this.chess.fen());
      probe.move({ from, to, promotion });
      ok = probe.isCheckmate();
    }
    if (!ok) {
      this.wrongs++;
      playSound('illegal');
      haptic(40);
      this.board.el.classList.add('shake');
      setTimeout(() => this.board.el.classList.remove('shake'), 400);
      this.o.onEvent?.({ type: 'wrong', move: attempt, index: this.index });
      this._render(null);
      return;
    }
    const mv = this._apply({ from, to, promotion });
    haptic();
    const mated = this.chess.isCheckmate();
    this.o.onEvent?.({ type: 'correct', move: mv, index: this.index - 1 });
    if (mated || this.index >= this.o.moves.length) return this._finish();
    this._runAuto();
  }

  _finish() {
    this.done = true;
    this.board.setArrows([]);
    this.o.onEvent?.({ type: 'solved' });
  }

  /** Show the next expected move as an arrow. */
  hint() {
    const m = this.expected;
    if (!m || this.done) return null;
    this.board.setArrows([{ from: m.slice(0, 2), to: m.slice(2, 4), color: 'hint' }]);
    return m;
  }

  /** Play out the rest of the line automatically. */
  showSolution() {
    if (this.done) return;
    this.done = true;
    const step = () => {
      const m = this.expected;
      if (!m) {
        this.o.onEvent?.({ type: 'revealed' });
        return;
      }
      this._apply(uci(m));
      this.timer = setTimeout(step, 700);
    };
    step();
  }

  destroy() {
    clearTimeout(this.timer);
    this.board.destroy();
  }
}
