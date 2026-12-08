import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { ChessGame, START_FEN } from '../../src/chess/game.js';
import { detectResult, canWinOnTime, timeoutResult, materialSummary } from '../../src/chess/rules.js';

const play = (game, ...moves) => moves.forEach((m) => expect(game.move(m), `move ${m}`).toBeTruthy());

describe('move generation (perft against published reference counts)', () => {
  it('start position', () => {
    const c = new Chess();
    expect(c.perft(1)).toBe(20);
    expect(c.perft(2)).toBe(400);
    expect(c.perft(3)).toBe(8902);
  });
  it('"Kiwipete" (castling, en passant, promotions, pins)', () => {
    const c = new Chess('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1');
    expect(c.perft(1)).toBe(48);
    expect(c.perft(2)).toBe(2039);
    expect(c.perft(3)).toBe(97862);
  });
  it('position 3 (en passant discovered checks)', () => {
    const c = new Chess('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1');
    expect(c.perft(4)).toBe(43238);
  });
  it('position 4 (promotions and castling under check)', () => {
    const c = new Chess('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1');
    expect(c.perft(3)).toBe(9467);
  });
  it('position 5', () => {
    const c = new Chess('rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8');
    expect(c.perft(3)).toBe(62379);
  });
});

describe('ChessGame basics', () => {
  it('rejects illegal moves and moves of the wrong side', () => {
    const g = new ChessGame();
    expect(g.move('e5')).toBeNull();
    expect(g.move({ from: 'e2', to: 'e5' })).toBeNull();
    expect(g.move({ from: 'e7', to: 'e5' })).toBeNull();
    expect(g.move({ from: 'e2', to: 'e4' })).toBeTruthy();
    expect(g.turn()).toBe('b');
  });
  it('undo restores position and history', () => {
    const g = new ChessGame();
    play(g, 'e4', 'e5');
    g.undo();
    expect(g.ply).toBe(1);
    expect(g.fens).toHaveLength(2);
    expect(g.fen()).toBe(g.fens[1]);
  });
  it('rebuilds a game from SAN and exports PGN', () => {
    const g = ChessGame.fromSan(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']);
    expect(g.ply).toBe(5);
    const pgn = g.pgn({ White: 'A', Black: 'B' });
    expect(pgn).toContain('[White "A"]');
    expect(pgn).toContain('1. e4 e5 2. Nf3 Nc6 3. Bb5 *');
    expect(() => ChessGame.fromSan(['e4', 'e4'])).toThrow();
  });
  it('legal destinations for a piece', () => {
    const g = new ChessGame();
    expect(g.legalMovesFrom('g1').map((m) => m.to).sort()).toEqual(['f3', 'h3']);
    expect(g.legalMovesFrom('e1')).toEqual([]);
  });
});

describe('castling', () => {
  const fen = 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1';
  it('both sides can castle both ways when legal', () => {
    const g = new ChessGame({ fen });
    const k = g.move({ from: 'e1', to: 'g1' });
    expect(k.san).toBe('O-O');
    expect(g.chess.get('f1')).toEqual({ type: 'r', color: 'w' });
    const q = g.move({ from: 'e8', to: 'c8' });
    expect(q.san).toBe('O-O-O');
    expect(g.chess.get('d8')).toEqual({ type: 'r', color: 'b' });
  });
  it('cannot castle out of, through, or into check', () => {
    // Out of check: rook on e-file gives check.
    let g = new ChessGame({ fen: '4r1k1/8/8/8/8/8/8/R3K2R w KQ - 0 1' });
    expect(g.move('O-O')).toBeNull();
    expect(g.move('O-O-O')).toBeNull();
    // Through check: f1 attacked by rook on f8.
    g = new ChessGame({ fen: '5rk1/8/8/8/8/8/8/R3K2R w KQ - 0 1' });
    expect(g.move('O-O')).toBeNull();
    expect(g.move('O-O-O')).toBeTruthy();
    // Into check: g1 attacked.
    g = new ChessGame({ fen: '6rk/8/8/8/8/8/8/R3K2R w KQ - 0 1' });
    expect(g.move('O-O')).toBeNull();
  });
  it('queenside castling is allowed when only b1 is attacked', () => {
    const g = new ChessGame({ fen: '1r4k1/8/8/8/8/8/8/R3K2R w KQ - 0 1' });
    expect(g.move('O-O-O')).toBeTruthy();
  });
  it('blocked castling is illegal', () => {
    const g = new ChessGame({ fen: 'r3k2r/8/8/8/8/8/8/RN2K1NR w KQkq - 0 1' });
    expect(g.move('O-O')).toBeNull();
    expect(g.move('O-O-O')).toBeNull();
  });
  it('rights are lost after the king or rook moves', () => {
    const g = new ChessGame({ fen: 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1' });
    play(g, 'Kf1', 'Rh7', 'Ke1', 'Rh8');
    expect(g.move('O-O')).toBeNull();
    expect(g.move('O-O-O')).toBeNull();
    // Black's h-rook moved and returned: no kingside castling, queenside still fine.
    play(g, 'Rb1');
    expect(g.move('O-O')).toBeNull();
    expect(g.move('O-O-O')).toBeTruthy();
  });
  it('rights are lost when the rook is captured', () => {
    const g = new ChessGame({ fen: 'r3k2r/8/8/8/8/8/6b1/R3K2R b KQkq - 0 1' });
    play(g, 'Bxh1');
    expect(g.fen().split(' ')[2]).toBe('Qkq');
  });
});

describe('en passant', () => {
  it('can capture en passant immediately', () => {
    const g = new ChessGame();
    play(g, 'e4', 'a6', 'e5', 'd5');
    const mv = g.move('exd6');
    expect(mv).toBeTruthy();
    expect(mv.flags).toContain('e');
    expect(g.chess.get('d5')).toBeFalsy();
  });
  it('the right expires after one move', () => {
    const g = new ChessGame();
    play(g, 'e4', 'a6', 'e5', 'd5', 'h3', 'h6');
    expect(g.move('exd6')).toBeNull();
  });
  it('en passant that exposes the king is illegal', () => {
    // White king on a5, black rook on h5: capturing exd6 e.p. removes both pawns from the 5th rank.
    const g = new ChessGame({ fen: '8/8/8/K2pP2r/8/8/8/7k w - d6 0 1' });
    expect(g.move('exd6')).toBeNull();
  });
});

describe('pawn promotion', () => {
  it('promotes to every piece type', () => {
    for (const p of ['q', 'r', 'b', 'n']) {
      const g = new ChessGame({ fen: '7k/P7/8/8/8/8/8/K7 w - - 0 1' });
      expect(g.isPromotionMove('a7', 'a8')).toBe(true);
      const mv = g.move({ from: 'a7', to: 'a8', promotion: p });
      expect(mv.promotion).toBe(p);
      expect(g.chess.get('a8')).toEqual({ type: p, color: 'w' });
    }
  });
  it('capture-promotion and black promotion', () => {
    const g = new ChessGame({ fen: '1r5k/P7/8/8/8/8/6p1/K7 w - - 0 1' });
    play(g, { from: 'a7', to: 'b8', promotion: 'n' });
    play(g, { from: 'g2', to: 'g1', promotion: 'q' });
    expect(g.chess.get('g1')).toEqual({ type: 'q', color: 'b' });
  });
  it('a pawn cannot promote to a king', () => {
    const g = new ChessGame({ fen: '7k/P7/8/8/8/8/8/K7 w - - 0 1' });
    expect(g.move({ from: 'a7', to: 'a8', promotion: 'k' })).toBeNull();
  });
});

describe('game endings', () => {
  it("checkmate (fool's mate)", () => {
    const g = new ChessGame();
    play(g, 'f3', 'e5', 'g4', 'Qh4#');
    expect(g.result).toEqual({ winner: 'b', reason: 'checkmate' });
    expect(g.move('e4')).toBeNull(); // no moves after the game ends
    expect(g.pgn()).toMatch(/0-1$/);
  });
  it('back-rank mate', () => {
    const g = new ChessGame({ fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1' });
    play(g, 'Ra8#');
    expect(g.result).toEqual({ winner: 'w', reason: 'checkmate' });
  });
  it('check is detected and reported on the king square', () => {
    const g = new ChessGame();
    play(g, 'e4', 'f5', 'Qh5+');
    expect(g.inCheck()).toBe(true);
    expect(g.checkSquare()).toBe('e8');
    expect(g.result).toBeNull();
  });
  it('stalemate', () => {
    const g = new ChessGame({ fen: '7k/8/6Q1/8/8/8/8/K7 w - - 0 1' });
    play(g, 'Qf7');
    expect(g.result).toEqual({ winner: null, reason: 'stalemate' });
  });
  it('threefold repetition', () => {
    const g = new ChessGame();
    play(g, 'Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8');
    expect(g.result).toEqual({ winner: null, reason: 'threefold' });
  });
  it('fifty-move rule', () => {
    const g = new ChessGame({ fen: '7k/8/8/8/8/8/R7/K7 w - - 99 80' });
    play(g, 'Rb2');
    expect(g.result).toEqual({ winner: null, reason: 'fiftyMove' });
  });
  it('a capture resets the fifty-move counter', () => {
    const g = new ChessGame({ fen: '7k/8/8/8/8/8/r7/RK6 w - - 99 80' });
    play(g, 'Rxa2');
    expect(g.result).toBeNull();
    expect(g.fen().split(' ')[4]).toBe('0');
  });
  it('insufficient material', () => {
    const cases = [
      ['7k/8/8/8/8/8/8/K7 w - - 0 1', true], // K v K
      ['7k/8/8/8/8/8/8/KB6 w - - 0 1', true], // K+B v K
      ['7k/8/8/8/8/8/8/KN6 w - - 0 1', true], // K+N v K
      ['6bk/8/8/8/8/8/8/KB6 w - - 0 1', true], // bishops on same colour
      ['7k/8/8/8/8/8/8/KR6 w - - 0 1', false],
      ['7k/8/8/8/8/8/P7/K7 w - - 0 1', false],
      ['7k/8/8/8/8/8/8/KNN5 w - - 0 1', false],
    ];
    for (const [fen, expected] of cases) {
      const r = detectResult(new Chess(fen));
      expect(r?.reason === 'insufficient', fen).toBe(expected);
    }
  });
  it('resignation and draw agreement', () => {
    const g = new ChessGame();
    g.resign('w');
    expect(g.result).toEqual({ winner: 'b', reason: 'resign' });
    const d = new ChessGame();
    d.agreeDraw();
    expect(d.result).toEqual({ winner: null, reason: 'agreement' });
  });
});

describe('time-out rules (FIDE 6.9)', () => {
  it('opponent with mating material wins', () => {
    const c = new Chess('7k/8/8/8/8/8/8/KR6 w - - 0 1');
    expect(timeoutResult(c, 'b')).toEqual({ winner: 'w', reason: 'timeout' });
  });
  it('draw when the opponent has a bare king', () => {
    const c = new Chess('7k/8/8/8/8/8/8/KR6 w - - 0 1');
    expect(timeoutResult(c, 'w')).toEqual({ winner: null, reason: 'timeoutVsInsufficient' });
  });
  it('lone minor piece vs bare king cannot win', () => {
    expect(canWinOnTime(new Chess('7k/8/8/8/8/8/8/KN6 w - - 0 1'), 'w')).toBe(false);
  });
  it('lone minor piece can win if the flagged side has material that allows a helpmate', () => {
    expect(canWinOnTime(new Chess('7k/7p/8/8/8/8/8/KN6 w - - 0 1'), 'w')).toBe(true);
  });
  it('ChessGame.flag applies the rule', () => {
    const g = new ChessGame({ fen: '7k/8/8/8/8/8/8/KQ6 w - - 0 1' });
    expect(g.flag('b')).toEqual({ winner: 'w', reason: 'timeout' });
  });
});

describe('material summary', () => {
  it('counts captured pieces and balance', () => {
    const g = new ChessGame();
    play(g, 'e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qxg2');
    const { captured, balance } = materialSummary(g.chess);
    expect(captured.w).toEqual(['p']);
    expect(captured.b.sort()).toEqual(['p', 'p']);
    expect(balance).toBe(-1);
  });
  it('start position is balanced', () => {
    expect(materialSummary(new Chess(START_FEN)).balance).toBe(0);
  });
});
