import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { LESSONS, LESSON_CATEGORIES } from '../../src/puzzles/lessons.js';

const uci = (m) => ({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });

describe('lessons', () => {
  it('every lesson belongs to a known category and has unique ids', () => {
    const cats = new Set(LESSON_CATEGORIES.map((c) => c.id));
    const ids = new Set();
    for (const l of LESSONS) {
      expect(cats.has(l.category), l.id).toBe(true);
      expect(ids.has(l.id), l.id).toBe(false);
      ids.add(l.id);
    }
  });

  for (const lesson of LESSONS) {
    it(`"${lesson.title}": every step is a legal line ending on the player's move`, () => {
      for (const step of lesson.steps) {
        const c = new Chess(step.fen);
        expect(c.inCheck() && c.isCheckmate()).toBe(false);
        step.moves.forEach((m, i) => {
          expect(() => c.move(uci(m)), `${lesson.id} move ${i} ${m}`).not.toThrow();
        });
        // The last move must be made by the player.
        const lastMover = new Chess(step.fen);
        step.moves.slice(0, -1).forEach((m) => lastMover.move(uci(m)));
        expect(lastMover.turn(), `${lesson.id}: last move belongs to player`).toBe(step.player);
        for (const k of Object.keys(step.notes || {})) expect(+k).toBeLessThan(step.moves.length);
      }
    });
  }

  it('checkmate lessons really end in checkmate', () => {
    for (const l of LESSONS.filter((x) => x.category === 'mates')) {
      for (const s of l.steps) {
        const c = new Chess(s.fen);
        s.moves.forEach((m) => c.move(uci(m)));
        expect(c.isCheckmate(), l.id).toBe(true);
      }
    }
  });
});
