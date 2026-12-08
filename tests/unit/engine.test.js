import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Chess } from 'chess.js';
import { createNodeEngine } from '../helpers/node-engine.js';
import { parseInfo, uciToMove } from '../../src/engine/uci-engine.js';
import { AIPlayer } from '../../src/engine/ai-player.js';
import { LEVELS, getLevel, moveTimeFor } from '../../src/engine/levels.js';
import { analyseGame } from '../../src/engine/analysis.js';
import { ChessGame } from '../../src/chess/game.js';

// These tests run the real Stockfish 19 (lite, single-threaded) WASM build.
let engine;
beforeAll(async () => {
  engine = createNodeEngine();
  await engine.ready;
});
afterAll(() => engine.terminate());

describe('UCI protocol helpers', () => {
  it('parses info lines', () => {
    const i = parseInfo('info depth 12 seldepth 18 multipv 2 score cp -35 nodes 1000 nps 1 pv e7e5 g1f3');
    expect(i).toMatchObject({ depth: 12, multipv: 2, score: { cp: -35 }, pv: ['e7e5', 'g1f3'] });
    expect(parseInfo('info depth 3 score mate -2 pv a1a2')).toMatchObject({ score: { mate: -2 } });
    expect(parseInfo('info string NNUE loaded')).toBeNull();
  });
  it('converts UCI moves', () => {
    expect(uciToMove('e7e8q')).toEqual({ from: 'e7', to: 'e8', promotion: 'q' });
    expect(uciToMove('(none)')).toBeNull();
    expect(uciToMove(null)).toBeNull();
  });
});

describe('Stockfish engine', () => {
  it('completes the UCI handshake', () => {
    expect(engine.sent).toContain('uci');
    expect(engine.sent).toContain('isready');
  });

  it('finds mate in one', async () => {
    const res = await engine.search({ fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', depth: 6 });
    expect(res.bestmove).toBe('a1a8');
    expect(res.lines[0].score).toEqual({ mate: 1 });
  });

  it('returns null bestmove when there are no legal moves', async () => {
    const res = await engine.search({ fen: '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', depth: 1 });
    expect(res.bestmove).toBeNull();
  });

  it('serialises concurrent searches without mixing results', async () => {
    const [a, b] = await Promise.all([
      engine.search({ fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', depth: 4 }),
      engine.search({ fen: 'r5k1/8/8/8/8/8/5PPP/6K1 b - - 0 1', depth: 4 }),
    ]);
    expect(a.bestmove).toBe('a1a8');
    expect(b.bestmove).toBe('a8a1');
  });

  it('supports MultiPV', async () => {
    const res = await engine.search({ fen: new Chess().fen(), depth: 6, multipv: 3 });
    expect(res.lines.length).toBe(3);
    await engine.setOptions({ MultiPV: 1 });
  });
});

describe('difficulty levels configure the engine', () => {
  it('has 8 levels with strictly increasing search limits', () => {
    expect(LEVELS).toHaveLength(8);
    for (let i = 1; i < LEVELS.length; i++) {
      expect(LEVELS[i].skill).toBeGreaterThan(LEVELS[i - 1].skill);
      expect(LEVELS[i].depth).toBeGreaterThan(LEVELS[i - 1].depth);
      expect(LEVELS[i].movetime).toBeGreaterThan(LEVELS[i - 1].movetime);
      expect(LEVELS[i].randomness).toBeLessThanOrEqual(LEVELS[i - 1].randomness);
    }
    expect(getLevel(0).level).toBe(1);
    expect(getLevel(99).level).toBe(8);
  });

  it('sends the level’s Skill Level and depth to Stockfish', async () => {
    const ai = new AIPlayer(engine, { level: 4, random: () => 0.99 });
    engine.sent.length = 0;
    await ai.chooseMove(new Chess().fen());
    expect(engine.sent).toContain('setoption name Skill Level value 8');
    expect(engine.sent.some((c) => c.startsWith('go depth 6 movetime 250'))).toBe(true);
    ai.setLevel(8);
    engine.sent.length = 0;
    await ai.chooseMove(new Chess().fen());
    expect(engine.sent).toContain('setoption name Skill Level value 20');
  });

  it('every level returns a legal move', async () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
    for (const lvl of LEVELS) {
      const ai = new AIPlayer(engine, { level: lvl.level });
      const mv = await ai.chooseMove(fen);
      const c = new Chess(fen);
      expect(() => c.move(mv), `level ${lvl.level}`).not.toThrow();
    }
  });

  it('beginner randomness actually produces random moves', async () => {
    let n = 0;
    const seq = [0.0, 0.5]; // first value < randomness => random move; second picks index
    const ai = new AIPlayer(engine, { level: 1, random: () => seq[n++ % 2] });
    const fen = new Chess().fen();
    const legal = new Chess().moves({ verbose: true });
    const mv = await ai.chooseMove(fen);
    expect(mv.from).toBe(legal[Math.floor(0.5 * legal.length)].from);
  });

  it('the strongest level converts mate in 2 (Lv 8) every time', async () => {
    // Known mate in 2: 1. Nf6+ gxf6 2. Bxf7#
    const fen = 'r2qkb1r/pp2nppp/3p4/2pNN1B1/2BnP3/3P4/PPP2PPP/R2bK2R w KQkq - 1 1';
    const ai = new AIPlayer(engine, { level: 8 });
    const mv = await ai.chooseMove(fen);
    const res = await engine.search({ fen, depth: 10 });
    expect(res.lines[0].score.mate).toBe(2);
    expect(mv.from + mv.to).toBe(res.bestmove.slice(0, 4));
  });

  it('time budget respects the clock', () => {
    const lvl = getLevel(8);
    expect(moveTimeFor(lvl, undefined)).toBe(1500);
    expect(moveTimeFor(lvl, 3000)).toBe(100);
    expect(moveTimeFor(lvl, 600_000)).toBe(1500);
  });

  it('a stronger level beats a weaker level in a short match', async () => {
    // Play two games (colours swapped) Lv 6 vs Lv 1, capped at 80 plies;
    // the stronger engine must score more than the weaker one.
    let strongScore = 0;
    let weakScore = 0;
    for (const strongColor of ['w', 'b']) {
      const strong = new AIPlayer(engine, { level: 6 });
      const weak = new AIPlayer(engine, { level: 1 });
      const g = new ChessGame();
      while (!g.isOver && g.ply < 80) {
        const p = g.turn() === strongColor ? strong : weak;
        g.move(await p.chooseMove(g.fen()));
      }
      if (g.result?.winner === strongColor) strongScore += 1;
      else if (g.result?.winner) weakScore += 1;
      else {
        // Unfinished: adjudicate by material.
        const bal = g.chess.board().flat().reduce((s, sq) => {
          if (!sq) return s;
          const v = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }[sq.type];
          return s + (sq.color === strongColor ? v : -v);
        }, 0);
        if (bal > 0) strongScore += 1;
        else if (bal < 0) weakScore += 1;
      }
    }
    expect(strongScore).toBeGreaterThan(weakScore);
  }, 180_000);
});

describe('game analysis', () => {
  it('flags a blunder that hangs mate', async () => {
    // 1.f3 e5 2.g4?? Qh4# — 2.g4 must be classified as a blunder.
    const g = ChessGame.fromSan(['f3', 'e5', 'g4', 'Qh4#']);
    const res = await analyseGame(engine, g.fens, g.sanHistory(), { depth: 8, movetime: 400 });
    expect(res.evals).toHaveLength(5);
    expect(res.moves[2].tag).toBe('blunder');
    expect(res.evals[4].cp).toBeLessThan(-5000); // mated
    expect(res.summary.w.blunder).toBeGreaterThanOrEqual(1);
  });
});
