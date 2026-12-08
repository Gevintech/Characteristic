import { Chess } from 'chess.js';
import { uciToMove } from './uci-engine.js';

/**
 * Post-game analysis with Stockfish: evaluates every position of a game and
 * classifies each move by how much it reduced the mover's winning chances.
 */

const MATE_CP = 10_000;

/** Convert a UCI score (side-to-move view) to centipawns from White's view. */
export function toWhiteCp(score, sideToMove) {
  let cp;
  if (score.mate !== undefined) {
    const sign = score.mate > 0 ? 1 : -1;
    cp = sign * (MATE_CP - Math.abs(score.mate) * 10);
    if (score.mate === 0) cp = -MATE_CP; // side to move is mated
  } else {
    cp = score.cp;
  }
  return sideToMove === 'w' ? cp : -cp;
}

/** Winning chances in [-1, 1] for White (Lichess' published logistic model). */
export function winningChances(cp) {
  const c = Math.max(-1000, Math.min(1000, cp));
  return 2 / (1 + Math.exp(-0.00368208 * c)) - 1;
}

/** Win percentage 0–100 for White. */
export const winPercent = (cp) => 50 + 50 * winningChances(cp);

/**
 * Classify a move given White-POV evals before and after it.
 * Thresholds on loss of winning chances (scale -1..1): 0.1 / 0.2 / 0.3.
 */
export function classifyMove(beforeCp, afterCp, mover) {
  const sign = mover === 'w' ? 1 : -1;
  const loss = sign * (winningChances(beforeCp) - winningChances(afterCp));
  if (loss >= 0.3) return 'blunder';
  if (loss >= 0.2) return 'mistake';
  if (loss >= 0.1) return 'inaccuracy';
  return null;
}

/** Per-move accuracy (0–100) from win% before/after, Lichess-style formula. */
export function moveAccuracy(beforeCp, afterCp, mover) {
  const wb = mover === 'w' ? winPercent(beforeCp) : 100 - winPercent(beforeCp);
  const wa = mover === 'w' ? winPercent(afterCp) : 100 - winPercent(afterCp);
  const drop = Math.max(0, wb - wa);
  const acc = 103.1668 * Math.exp(-0.04354 * drop) - 3.1669;
  return Math.max(0, Math.min(100, acc));
}

/** Evaluate a position, short-circuiting terminal positions. */
async function evalPosition(engine, fen, opts) {
  const chess = new Chess(fen);
  const stm = chess.turn();
  if (chess.isCheckmate()) return { cp: stm === 'w' ? -MATE_CP : MATE_CP, best: null, mate: 0 };
  if (chess.isDraw()) return { cp: 0, best: null };
  const res = await engine.search({ fen, depth: opts.depth, movetime: opts.movetime });
  const line = res.lines[0];
  const score = line?.score || { cp: 0 };
  return {
    cp: toWhiteCp(score, stm),
    mate: score.mate !== undefined ? (stm === 'w' ? score.mate : -score.mate) : undefined,
    best: res.bestmove,
  };
}

/**
 * Analyse a list of FENs (positions 0..n). Returns per-position evals and
 * per-move annotations. `signal` (AbortSignal) cancels between positions.
 */
export async function analyseGame(engine, fens, sans, { depth = 12, movetime = 1500, onProgress, signal } = {}) {
  await engine.setOptions({ 'Skill Level': 20 });
  await engine.newGame();
  const evals = [];
  for (let i = 0; i < fens.length; i++) {
    if (signal?.aborted) throw new DOMException('Analysis cancelled', 'AbortError');
    evals.push(await evalPosition(engine, fens[i], { depth, movetime }));
    onProgress?.((i + 1) / fens.length, evals);
  }
  return summarise(fens, sans, evals);
}

/** Pure post-processing (unit-tested). */
export function summarise(fens, sans, evals) {
  const moves = [];
  const totals = {
    w: { inaccuracy: 0, mistake: 0, blunder: 0, acc: [] },
    b: { inaccuracy: 0, mistake: 0, blunder: 0, acc: [] },
  };
  for (let i = 0; i < sans.length; i++) {
    const mover = fens[i].split(' ')[1];
    const before = evals[i].cp;
    const after = evals[i + 1].cp;
    const tag = classifyMove(before, after, mover);
    const best = evals[i].best ? uciToMove(evals[i].best) : null;
    let bestSan = null;
    if (best) {
      try {
        bestSan = new Chess(fens[i]).move(best).san;
      } catch {
        bestSan = null;
      }
    }
    if (tag) totals[mover][tag]++;
    totals[mover].acc.push(moveAccuracy(before, after, mover));
    moves.push({ san: sans[i], mover, tag, best, bestSan, playedBest: bestSan === sans[i] });
  }
  const avg = (a) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null);
  return {
    evals,
    moves,
    summary: {
      w: { ...totals.w, accuracy: avg(totals.w.acc) },
      b: { ...totals.b, accuracy: avg(totals.b.acc) },
    },
  };
}

export function formatEval(cp, mate) {
  if (mate !== undefined && mate !== null) return mate === 0 ? '#' : `${mate > 0 ? '' : '-'}M${Math.abs(mate)}`;
  const v = cp / 100;
  return `${v > 0 ? '+' : ''}${v.toFixed(1)}`;
}
