# Roadmap

## ✅ Phase 1–2 — Offline game, graphics, training (done, tested)
- Full rules: castling, en passant, promotion, check, mate, stalemate, 50-move, threefold, insufficient material, and the FIDE timeout rule
- Stockfish 19 (WASM) with 8 genuinely different levels, hints and undo
- Pass-and-play on one phone, Fischer clocks (bullet → classical, custom)
- Post-game analysis: eval graph, accuracy, inaccuracy/mistake/blunder tags, best-move arrows
- 3D realistic boards and pieces (8 boards, 6 piece sets) plus 6 2D themes and 4 2D piece sets
- Dashboard home, Play menu, bottom tabs, saved games, statistics from your real games only
- Puzzles (original, engine-generated) with puzzle rating, a daily puzzle and themes; 22 lessons
- Installable PWA that works fully offline

## ⏭ Phase 3 — Online multiplayer (needs your Supabase project)
- Supabase Auth (email + Google), profiles
- Server-validated games: moves checked in an Edge Function, server-side clocks
- Realtime moves via Supabase Realtime; reconnection; abort and abandonment rules
- Matchmaking by time control and rating; challenge-a-friend links
- Elo (Glicko-2 planned) written by the server only; leaderboards
- Anti-abuse: rate limits, RLS, no client-reported results

## Phase 4 — Social & events
- Friends, chat with moderation, tournaments (arena/Swiss), spectating

## Phase 5 — Native apps
- Capacitor Android project + GitHub Actions APK workflow — **APK builds in GitHub Actions (0.1.1+); not yet tested on a phone** (see docs/ANDROID.md)
- Play Store bundle (AAB) and release signing
- iOS requires a Mac or a cloud macOS runner and an Apple developer account — **not built yet**
