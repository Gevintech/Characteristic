# Puzzles

`src/puzzles/puzzles.json` is generated, not hand-entered and not copied from other sites:

```
node scripts/generate-puzzles.mjs 150 src/puzzles/puzzles.json
```

How it works:

1. Stockfish plays itself at mixed levels, starting from a few random opening moves.
2. From move 12 onwards, every position is searched with MultiPV 2 at depth 12.
3. A position becomes a puzzle only if the best move clearly wins (mate, or a gain of 2.5 or more pawns) **and** the second-best move does not. That makes the solution unique.
4. The line is extended for up to 4 solver moves. Themes (mate in N, fork, back rank, sacrifice …) are detected from the line itself (`tags.js`), and a rating is estimated heuristically.

Format: `{ id, fen, moves, themes, rating }`.

- `fen` is the position *before* the opponent's mistake.
- `moves[0]` is that mistake, which is played automatically.
- After that, the moves alternate: solver, reply, solver, and so on.

`tests/unit/puzzles.test.js` replays every puzzle, checks that each move is legal, checks that mates end in checkmate, and checks that the themes match the line.

Puzzle ratings use Elo against the puzzle's rating. K is 40 for your first 20 puzzles, then 20. Ratings are stored locally until accounts arrive in Phase 3.
