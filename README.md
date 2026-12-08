# Rookery Chess

A mobile-first chess game that runs in the browser and installs as an app (PWA). It works fully offline.

- **Play** against Stockfish 19 at 8 levels, each of which really changes the engine settings, or pass-and-play with a friend on one phone. Clocks, undo, hints and every chess rule are included.
- **Analyse** finished games: an evaluation graph, accuracy, blunder and mistake tags, and best-move arrows.
- **Train** with original puzzles (with a puzzle rating, a daily puzzle and themes) and 22 interactive lessons.
- **Look good:** realistic 3D Staunton boards and pieces, or classic 2D themes.

Online multiplayer, accounts and leaderboards are **Phase 3** and are **not implemented yet**. See [docs/ROADMAP.md](docs/ROADMAP.md).

## Screenshots (Pixel 5 profile, real build)

<p>
<img src="docs/screenshots/1-dashboard.png" width="200"> <img src="docs/screenshots/3-game-vs-stockfish.png" width="200">
<img src="docs/screenshots/5-daily-puzzle.png" width="200"> <img src="docs/screenshots/2-play-menu.png" width="200">
</p>

## Commands

```bash
npm install          # also copies the Stockfish WASM into public/engine
npm run dev          # dev server
npm test             # unit tests (Vitest, uses the real Stockfish engine)
npm run build        # production build → dist/
npm run test:e2e     # Playwright on a Pixel 5 profile (builds + previews automatically)
```

## Android APK

Every push to `main` builds an APK on GitHub and publishes it under **Releases → android-latest**. See [docs/ANDROID.md](docs/ANDROID.md).

## Deploy

On Vercel, import the repo. `vercel.json` already sets the Vite build and the cache headers, and no environment variables are needed for the offline game.

## Docs

- [Architecture](docs/ARCHITECTURE.md)
- [Puzzles](docs/PUZZLES.md)
- [Roadmap](docs/ROADMAP.md)
- [Android app (APK)](docs/ANDROID.md)
- [Working from an Android phone](docs/DEVELOPING_FROM_ANDROID.md)
- [Third-party licences](THIRD_PARTY_LICENSES.md). Stockfish is GPL-3.0; please read that file before you redistribute the app.
