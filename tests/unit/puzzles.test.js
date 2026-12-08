import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import PUZZLES from '../../src/puzzles/puzzles.json';
import { tagPuzzle } from '../../src/puzzles/tags.js';

// Every shipped puzzle must be a legal, self-consistent line.
describe('puzzle collection', () => {
  it('has a reasonable number of puzzles with unique ids', () => {
    expect(PUZZLES.length).toBeGreaterThanOrEqual(50);
    expect(new Set(PUZZLES.map((p) => p.id)).size).toBe(PUZZLES.length);
  });

  for (const p of PUZZLES) {
    it(`${p.id} is legal and consistent`, () => {
      const chess = new Chess(p.fen);
      // [opponent setup move, solver, reply, solver, ...] — must end on a solver move.
      expect(p.moves.length % 2).toBe(0);
      for (const uci of p.moves) {
        const mv = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
        expect(mv, `${uci} legal`).toBeTruthy();
      }
      if (p.themes.includes('mate')) expect(chess.isCheckmate()).toBe(true);
      expect(p.rating).toBeGreaterThanOrEqual(400);
      expect(p.rating).toBeLessThanOrEqual(3000);
      // Tags are derived from the line, not hand-written.
      expect(tagPuzzle(p).sort()).toEqual([...p.themes].sort());
    });
  }
});
