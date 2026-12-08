// Generates original tactical puzzles from engine-played games.
//
//   node scripts/generate-puzzles.mjs [count=240] [out=src/puzzles/puzzles.json]
//
// Method: Stockfish plays games at mixed (weak) levels so that real mistakes
// happen. Every position is searched with MultiPV 2. A position becomes a
// puzzle when exactly one move wins (forced mate, or a big material gain while
// the second-best move does not), and each later solver move is also unique.
// The opponent's blunder that allowed the tactic is included as the first
// move so the player sees what just happened. All data is original (CC0-able).
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { Chess } from 'chess.js';
import { UciEngine } from '../src/engine/uci-engine.js';
import { AIPlayer } from '../src/engine/ai-player.js';
import { tagPuzzle, estimateRating } from '../src/puzzles/tags.js';

const require = createRequire(import.meta.url);
const TARGET = +(process.argv[2] || 240);
const OUT = process.argv[3] || 'src/puzzles/puzzles.json';

function engine() {
  let handler = () => {};
  const sf = require('stockfish')('lite-single', (l) => handler(l));
  return new UciEngine({ send: (c) => sf.processCommand(c), onLine: (cb) => (handler = cb), terminate: () => sf.terminate?.() });
}

const eng = engine();
await eng.ready;
await eng.setOptions({ Hash: 32 });

const scoreCp = (line) => (line.score.mate !== undefined ? (line.score.mate > 0 ? 100000 - line.score.mate : -100000 - line.score.mate) : line.score.cp);

async function analyse(fen, depth = 12) {
  await eng.setOptions({ 'Skill Level': 20 });
  const r = await eng.search({ fen, depth, multipv: 2 });
  return r.lines;
}

/** Is the best move in this position a unique winner for the side to move? */
function uniqueWin(lines) {
  if (!lines.length) return null;
  const [a, b] = lines;
  const sa = scoreCp(a);
  const sb = b ? scoreCp(b) : -100000;
  if (a.score.mate !== undefined && a.score.mate > 0) {
    // Mate: the alternative must not also be a (similarly fast) mate.
    if (b && b.score.mate !== undefined && b.score.mate > 0 && b.score.mate <= a.score.mate + 1) return null;
    return { kind: 'mate', mateIn: a.score.mate, move: a.pv[0] };
  }
  if (sa >= 250 && sa <= 2000 && sa - sb >= 250 && sb < 150) return { kind: 'material', move: a.pv[0], cp: sa };
  return null;
}

async function buildLine(fen, first) {
  const c = new Chess(fen);
  const solver = c.turn();
  const moves = [];
  let info = first;
  for (let step = 0; step < 4; step++) {
    const mv = c.move({ from: info.move.slice(0, 2), to: info.move.slice(2, 4), promotion: info.move[4] });
    moves.push(mv.lan);
    if (c.isCheckmate()) return { moves, solver, mate: true };
    if (c.isGameOver()) return null;
    // Opponent's best defence.
    const def = await analyse(c.fen(), 12);
    if (!def.length) return null;
    const reply = def[0].pv[0];
    // For material puzzles stop once the gain is banked: the solver's next move is no longer unique.
    const c2 = new Chess(c.fen());
    c2.move({ from: reply.slice(0, 2), to: reply.slice(2, 4), promotion: reply[4] });
    const next = await analyse(c2.fen(), 12);
    const u = uniqueWin(next);
    if (!u) return first.kind === 'mate' ? null : { moves, solver, mate: false };
    c.move({ from: reply.slice(0, 2), to: reply.slice(2, 4), promotion: reply[4] });
    moves.push(reply);
    info = u;
  }
  return first.kind === 'mate' ? null : { moves: moves.slice(0, moves.length - (moves.length % 2 === 0 ? 1 : 0)), solver, mate: false };
}

const puzzles = [];
const seen = new Set();
let games = 0;
const t0 = Date.now();

while (puzzles.length < TARGET) {
  games++;
  const g = new Chess();
  // Varied openings: a few random legal moves.
  const randomPlies = 2 + Math.floor(Math.random() * 5);
  for (let i = 0; i < randomPlies; i++) {
    const ms = g.moves();
    g.move(ms[Math.floor(Math.random() * ms.length)]);
  }
  const lvW = new AIPlayer(eng, { level: 2 + Math.floor(Math.random() * 4) });
  const lvB = new AIPlayer(eng, { level: 2 + Math.floor(Math.random() * 4) });
  while (!g.isGameOver() && g.history().length < 140) {
    const before = g.fen();
    const p = g.turn() === 'w' ? lvW : lvB;
    const mv = await p.chooseMove(before);
    const played = g.move(mv);
    if (g.history().length < 12 || g.isGameOver()) continue;
    const fen = g.fen();
    const key = fen.split(' ').slice(0, 4).join(' ');
    if (seen.has(key)) continue;
    const lines = await analyse(fen);
    const u = uniqueWin(lines);
    if (!u) continue;
    const line = await buildLine(fen, u);
    if (!line || !line.moves.length) continue;
    seen.add(key);
    const puzzle = {
      id: `p${String(puzzles.length + 1).padStart(4, '0')}`,
      fen: before, // position before the opponent's mistake
      moves: [played.lan, ...line.moves], // [opponent blunder, solver, reply, solver, ...]
    };
    puzzle.themes = tagPuzzle(puzzle);
    puzzle.rating = estimateRating(puzzle);
    puzzles.push(puzzle);
    // Save after every puzzle so an interrupted run keeps its work.
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, JSON.stringify([...puzzles].sort((a, b) => a.rating - b.rating)));
    const el = ((Date.now() - t0) / 1000).toFixed(0);
    console.log(`${puzzles.length}/${TARGET} (${games} games, ${el}s) ${puzzle.themes.join(',')} r${puzzle.rating}`);
    // Continue the game past the tactic but avoid many puzzles from one game.
    if (puzzles.length >= TARGET || Math.random() < 0.6) break;
  }
}

puzzles.sort((a, b) => a.rating - b.rating);
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(puzzles));
console.log(`wrote ${puzzles.length} puzzles to ${OUT}`);
eng.terminate();
process.exit(0);
