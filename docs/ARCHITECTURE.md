# Architecture

Vanilla ES modules, bundled by Vite. There is no UI framework: every screen is a `mount(root, params)` function that returns a cleanup callback.

```
src/
  main.js              routes → screens
  router.js            tiny hash router (#/play, #/game, #/puzzle/p0001 …)
  chess/               pure logic, no DOM — unit tested
    game.js            ChessGame: wraps chess.js, keeps history, results, PGN
    rules.js           result detection, FIDE timeout rule, material
    clock.js           Fischer clock with injectable time source
  engine/              Stockfish integration — unit tested with the real engine
    uci-engine.js      UCI client with a serialised command queue
    worker-transport.js Web Worker transport (public/engine/stockfish-19-lite-single.js)
    levels.js          8 difficulty levels → real engine settings
    ai-player.js       picks moves for a level
    analysis.js        win-chance model, move classification, accuracy
  components/          DOM widgets: board (2D + 3D), move list, line trainer, modals …
  screens/             home dashboard, play menu, setup, game, analysis, puzzles, learn, settings
  services/            localStorage persistence, settings, progress/Elo, sound
  puzzles/             puzzles.json (generated), lessons.js (hand-written), tags/explanations
  multiplayer/ matchmaking/ authentication/ profiles/ leaderboard/   Phase 3 (empty)
supabase/              Phase 3: migrations + edge functions (empty)
```

## Difficulty is real

Each level in `engine/levels.js` changes the actual Stockfish parameters: `Skill Level` (0–20), search depth, move time and, at the lowest levels, a chance to play a random legal move. The unit tests check that these options are sent to the engine and that level 6 beats level 1 in real games.

## 3D board

The 3D view uses pre-rendered Staunton images. The board render's playing grid sits at fixed percentages of the image (`board.css`, `.is3d`), so the same tap and drag maths works in 2D and 3D. Pieces are sprites drawn bottom-anchored. Their z-index follows the row, so nearer pieces overlap farther ones.

## Offline / PWA

`vite-plugin-pwa` (Workbox `generateSW`) precaches the whole build, including the 3D art and the Stockfish WASM, so after the first visit everything works with no network. `tests/e2e/offline.spec.js` proves this by shutting the server down and playing a move against Stockfish.

## Server-authoritative online play (Phase 3 plan)

The client is never trusted with results. Moves will go to a Supabase Edge Function, which validates them with chess.js, stores them and keeps the clock. Only the server writes results and Elo changes. Row Level Security will stop clients writing to the `games` or `ratings` tables directly.
