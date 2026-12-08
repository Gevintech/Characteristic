import { Chess } from 'chess.js';

const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

const uci = (m) => ({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });

/** Replay a puzzle; returns verbose moves and the positions. */
export function replay(puzzle) {
  const c = new Chess(puzzle.fen);
  const verbose = [];
  const fens = [c.fen()];
  for (const m of puzzle.moves) {
    verbose.push(c.move(uci(m)));
    fens.push(c.fen());
  }
  return { verbose, fens, final: c };
}

/** Squares attacked by the piece on `sq` that hold enemy pieces worth ≥ 3 (or the king). */
function forkTargets(chess, sq) {
  const piece = chess.get(sq);
  if (!piece) return [];
  const enemy = piece.color === 'w' ? 'b' : 'w';
  const targets = [];
  for (const row of chess.board()) {
    for (const p of row) {
      if (!p || p.color !== enemy) continue;
      if (VALUE[p.type] < 3) continue;
      if (chess.attackers(p.square, piece.color).includes(sq)) targets.push(p);
    }
  }
  return targets;
}

/** Derive motif tags from the solution (used for filtering and explanations). */
export function tagPuzzle(puzzle) {
  const { verbose, final } = replay(puzzle);
  const solverMoves = verbose.slice(1).filter((_, i) => i % 2 === 0);
  const tags = new Set();
  const n = solverMoves.length;
  if (final.isCheckmate()) {
    tags.add('mate');
    tags.add(`mateIn${n}`);
    const last = verbose[verbose.length - 1];
    if (last.piece === 'n') {
      // Smothered: every square around the mated king is blocked by its own pieces.
      const k = final.findPiece({ type: 'k', color: final.turn() })[0];
      const f = k.charCodeAt(0);
      const r = +k[1];
      let own = 0;
      let total = 0;
      for (let df = -1; df <= 1; df++) {
        for (let dr = -1; dr <= 1; dr++) {
          if (!df && !dr) continue;
          const ff = f + df;
          const rr = r + dr;
          if (ff < 97 || ff > 104 || rr < 1 || rr > 8) continue;
          total++;
          const p = final.get(String.fromCharCode(ff) + rr);
          if (p && p.color === final.turn()) own++;
        }
      }
      if (own === total) tags.add('smothered');
    }
    if ((last.piece === 'r' || last.piece === 'q') && /[18]$/.test(last.to)) {
      const k = final.findPiece({ type: 'k', color: final.turn() })[0];
      if (k && k[1] === last.to[1]) tags.add('backRank');
    }
  } else {
    tags.add(n === 1 ? 'oneMove' : n === 2 ? 'short' : 'long');
  }
  const first = solverMoves[0];
  if (first.san.includes('+')) tags.add('check');
  if (first.promotion || solverMoves.some((m) => m.promotion)) tags.add('promotion');
  // Fork: after the first move the moved piece attacks two valuable targets.
  const c = new Chess(puzzle.fen);
  c.move(uci(puzzle.moves[0]));
  c.move(uci(puzzle.moves[1]));
  if (forkTargets(c, first.to).length >= 2) tags.add('fork');
  // Sacrifice: the first move puts a piece where it can be taken by something cheaper.
  const attackers = c.attackers(first.to, c.turn());
  if (attackers.length && !first.captured) {
    const cheapest = Math.min(...attackers.map((s) => VALUE[c.get(s).type]));
    if (cheapest < VALUE[first.piece] && first.piece !== 'k') tags.add('sacrifice');
  } else if (first.captured && attackers.length && VALUE[first.piece] - VALUE[first.captured] >= 3) tags.add('sacrifice');
  const pieces = c.board().flat().filter(Boolean).length;
  if (pieces <= 12) tags.add('endgame');
  else if (c.moveNumber() <= 15) tags.add('opening');
  else tags.add('middlegame');
  return [...tags];
}

/** Heuristic puzzle rating (documented as an estimate, not calibrated on players). */
export function estimateRating(puzzle) {
  const t = puzzle.themes || tagPuzzle(puzzle);
  const n = Math.floor(puzzle.moves.length / 2);
  let r;
  if (t.includes('mate')) r = [0, 750, 1250, 1600, 1900][Math.min(n, 4)];
  else r = 950 + (n - 1) * 300;
  if (t.includes('sacrifice')) r += 200;
  if (!t.includes('check') && !t.includes('mateIn1')) r += 100;
  if (t.includes('endgame')) r += 50;
  // Deterministic jitter so equal puzzles do not all share one number.
  let h = 0;
  for (const ch of puzzle.fen) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return r + (h % 120) - 60;
}

const THEME_LABEL = {
  mate: 'Checkmate',
  mateIn1: 'Mate in 1',
  mateIn2: 'Mate in 2',
  mateIn3: 'Mate in 3',
  mateIn4: 'Mate in 4',
  smothered: 'Smothered mate',
  backRank: 'Back-rank mate',
  fork: 'Fork',
  sacrifice: 'Sacrifice',
  promotion: 'Promotion',
  check: 'Check',
  endgame: 'Endgame',
  middlegame: 'Middlegame',
  opening: 'Opening',
  oneMove: 'One-mover',
  short: 'Short combination',
  long: 'Long combination',
};
export const themeLabel = (t) => THEME_LABEL[t] || t;

/** Plain-language explanation of the solution, move by move. */
export function explain(puzzle) {
  const { verbose, final } = replay(puzzle);
  const lines = [];
  const blunder = verbose[0];
  lines.push(`Your opponent just played ${blunder.san}, and that move allows a tactic.`);
  for (let i = 1; i < verbose.length; i++) {
    const m = verbose[i];
    const mine = i % 2 === 1;
    let text = `${mine ? 'You' : 'They'} play ${m.san}`;
    const bits = [];
    if (m.captured) bits.push(`capturing the ${NAME[m.captured]}`);
    if (m.promotion) bits.push(`promoting to a ${NAME[m.promotion]}`);
    if (m.san.includes('#')) bits.push('checkmate');
    else if (m.san.includes('+')) bits.push(mine ? 'with check, so the reply is forced' : 'with check');
    if (mine && i === 1) {
      const c = new Chess(puzzle.fen);
      c.move(uci(puzzle.moves[0]));
      c.move(uci(puzzle.moves[1]));
      const forks = forkTargets(c, m.to).filter((p) => p.square !== m.to);
      if (forks.length >= 2) bits.push(`attacking the ${forks.map((p) => NAME[p.type]).join(' and the ')} at once`);
    }
    if (!mine && !m.captured && !m.san.includes('+')) bits.push('the best defence available');
    if (bits.length) text += ` — ${bits.join(', ')}`;
    lines.push(text + '.');
  }
  if (final.isCheckmate()) lines.push('The king has no escape: checkmate.');
  else {
    const diff = materialDiff(final, verbose[1].color);
    if (diff > 0) lines.push(`You come out ${diff} point${diff > 1 ? 's' : ''} of material ahead.`);
  }
  return lines;
}

function materialDiff(c, color) {
  let s = 0;
  for (const p of c.board().flat()) if (p && p.type !== 'k') s += (p.color === color ? 1 : -1) * VALUE[p.type];
  return s;
}
