/**
 * Interactive lessons. Each step is a position plus a line of UCI moves; the
 * player makes their moves, the app plays the replies. `notes` maps a move
 * index to the explanation shown after that move. Validated by
 * tests/unit/lessons.test.js (every move must be legal).
 */
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const LESSON_CATEGORIES = [
  { id: 'basics', title: 'Beginner basics', sub: 'How every piece moves' },
  { id: 'special', title: 'Special moves', sub: 'Castling, en passant, promotion' },
  { id: 'mates', title: 'Checkmate patterns', sub: 'Finish the game' },
  { id: 'tactics', title: 'Tactics', sub: 'Forks, skewers and more' },
  { id: 'openings', title: 'Openings', sub: 'Play the main lines' },
];

export const LESSONS = [
  // ---------------- Basics ----------------
  {
    id: 'rook',
    category: 'basics',
    title: 'The Rook',
    piece: 'R',
    steps: [
      { fen: '7k/8/3p4/8/8/8/8/3R2K1 w - - 0 1', player: 'w', moves: ['d1d6'], intro: 'The rook slides any number of squares along a rank or file. Capture the pawn on d6.' },
      { fen: '7k/8/8/8/8/8/1K6/R5n1 w - - 0 1', player: 'w', moves: ['a1g1'], intro: 'Rooks are powerful on open lines. Capture the knight on g1.' },
    ],
  },
  {
    id: 'bishop',
    category: 'basics',
    title: 'The Bishop',
    piece: 'B',
    steps: [
      { fen: '7k/8/8/5n2/8/8/8/1B4K1 w - - 0 1', player: 'w', moves: ['b1f5'], intro: 'The bishop moves diagonally and always stays on squares of one colour. Capture the knight.' },
      { fen: '6k1/8/8/8/2r5/8/8/5BK1 w - - 0 1', player: 'w', moves: ['f1c4'], intro: 'Find the diagonal that reaches the rook and capture it.' },
    ],
  },
  {
    id: 'queen',
    category: 'basics',
    title: 'The Queen',
    piece: 'Q',
    steps: [
      { fen: '7k/8/8/8/8/2r5/8/Q5K1 w - - 0 1', player: 'w', moves: ['a1c3'], intro: 'The queen combines the rook and bishop: straight lines and diagonals. Capture the rook.' },
      { fen: '7k/8/8/8/1b6/8/8/4Q1K1 w - - 0 1', player: 'w', moves: ['e1b4'], intro: 'The queen is the strongest piece (worth about 9 pawns). Capture the bishop.' },
    ],
  },
  {
    id: 'king',
    category: 'basics',
    title: 'The King',
    piece: 'K',
    steps: [
      { fen: '7k/8/8/8/8/8/3pK3/8 w - - 0 1', player: 'w', moves: ['e2d2'], intro: 'The king moves one square in any direction. It may never move into check. Capture the pawn.' },
    ],
  },
  {
    id: 'knight',
    category: 'basics',
    title: 'The Knight',
    piece: 'N',
    steps: [
      { fen: '7k/8/8/8/4r3/8/3N4/6K1 w - - 0 1', player: 'w', moves: ['d2e4'], intro: 'The knight jumps in an "L": two squares one way, one square sideways. It can jump over pieces. Capture the rook.' },
      { fen: '7k/8/8/8/8/8/PPP5/1N4K1 w - - 0 1', player: 'w', moves: ['b1c3'], intro: 'Even when surrounded, the knight can jump out. Develop it to c3.' },
    ],
  },
  {
    id: 'pawn',
    category: 'basics',
    title: 'The Pawn',
    piece: 'P',
    steps: [
      { fen: '7k/8/8/8/8/8/4P3/6K1 w - - 0 1', player: 'w', moves: ['e2e4'], intro: 'Pawns move straight forward. From their starting square they may move two squares. Push the pawn to e4.' },
      { fen: '7k/8/8/3n4/4P3/8/8/6K1 w - - 0 1', player: 'w', moves: ['e4d5'], intro: 'Pawns capture diagonally forward. Capture the knight.' },
    ],
  },
  // ---------------- Special moves ----------------
  {
    id: 'castling',
    category: 'special',
    title: 'Castling',
    piece: 'K',
    steps: [
      { fen: 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1', player: 'w', moves: ['e1g1'], intro: 'Castling tucks the king away and activates a rook. Move the king two squares toward the h1 rook.', notes: { 0: 'The rook jumps over to f1. You can only castle if neither piece has moved, the king is not in check, and it does not pass through an attacked square.' } },
      { fen: 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R b KQkq - 0 1', player: 'b', moves: ['e8c8'], intro: 'Now castle queenside with Black: move the king two squares toward the a8 rook.' },
    ],
  },
  {
    id: 'en-passant',
    category: 'special',
    title: 'En passant',
    piece: 'P',
    steps: [
      { fen: '7k/3p4/8/4P3/8/8/8/6K1 b - - 0 1', player: 'w', moves: ['d7d5', 'e5d6'], intro: 'Watch Black push a pawn two squares past yours. Capture it "in passing" as if it had moved one square.', notes: { 1: 'En passant is only possible on the very next move.' } },
    ],
  },
  {
    id: 'promotion',
    category: 'special',
    title: 'Promotion',
    piece: 'Q',
    steps: [
      { fen: '7k/3P4/8/8/8/8/8/6K1 w - - 0 1', player: 'w', moves: ['d7d8q'], intro: 'A pawn that reaches the last rank becomes a queen, rook, bishop or knight. Promote to a queen.' },
      { fen: '5r2/6P1/7k/8/8/8/8/6K1 w - - 0 1', player: 'w', moves: ['g7f8q'], intro: 'Promotion can happen with a capture too. Take the rook and promote!' },
    ],
  },
  // ---------------- Checkmates ----------------
  {
    id: 'back-rank',
    category: 'mates',
    title: 'Back-rank mate',
    piece: 'R',
    steps: [
      { fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', player: 'w', moves: ['a1a8'], intro: 'The king is trapped behind its own pawns. Deliver checkmate in one move.' },
      { fen: '3r2k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', player: 'w', moves: ['d1d8'], intro: 'Trade into the back rank: capture the rook — it is checkmate.' },
    ],
  },
  {
    id: 'queen-mate',
    category: 'mates',
    title: 'King & queen mate',
    piece: 'Q',
    steps: [
      { fen: '7k/8/6K1/8/8/8/8/Q7 w - - 0 1', player: 'w', moves: ['a1a8'], intro: 'Your king guards the escape squares. Find a queen checkmate.' },
      { fen: 'k7/8/1K6/8/8/8/8/7Q w - - 0 1', player: 'w', moves: ['h1h8'], intro: 'Same idea in the other corner. Mate in one.' },
    ],
  },
  {
    id: 'ladder',
    category: 'mates',
    title: 'Two-rook ladder',
    piece: 'R',
    steps: [
      { fen: '7k/8/8/8/8/8/R7/1R4K1 w - - 0 1', player: 'w', moves: ['a2a7', 'h8g8', 'b1b8'], intro: 'Two rooks mate by "climbing a ladder". First cut off the 7th rank with Ra7.', notes: { 0: 'The king is now confined to the back rank.', 2: 'The second rook delivers mate on the 8th rank.' } },
    ],
  },
  {
    id: 'smothered',
    category: 'mates',
    title: 'Smothered mate',
    piece: 'N',
    steps: [
      { fen: '6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1', player: 'w', moves: ['g5f7'], intro: 'The black king is smothered by its own pieces. Only a knight can give this mate.' },
    ],
  },
  // ---------------- Tactics ----------------
  {
    id: 'fork',
    category: 'tactics',
    title: 'The knight fork',
    piece: 'N',
    steps: [
      { fen: 'r3k3/8/8/1N6/8/8/8/6K1 w - - 0 1', player: 'w', moves: ['b5c7', 'e8d7', 'c7a8'], intro: 'A fork attacks two pieces at once. Check the king and attack the rook at the same time.', notes: { 0: 'Check! The king must move, leaving the rook undefended.', 2: 'You win the rook.' } },
    ],
  },
  {
    id: 'skewer',
    category: 'tactics',
    title: 'The skewer',
    piece: 'R',
    steps: [
      { fen: 'q3k3/8/8/8/8/8/8/4K2R w K - 0 1', player: 'w', moves: ['h1h8', 'e8d7', 'h8a8'], intro: 'A skewer attacks a valuable piece that must move, exposing the piece behind it. Check the king along the back rank.', notes: { 0: 'The king has to step off the rank…', 2: '…and the queen behind it falls.' } },
    ],
  },
  {
    id: 'pin',
    category: 'tactics',
    title: 'The pin',
    piece: 'B',
    steps: [
      { fen: '4k3/8/2n5/8/8/3B4/8/4K3 w - - 0 1', player: 'w', moves: ['d3b5'], intro: 'A pin freezes a piece because a more valuable piece stands behind it. Pin the c6 knight to the black king.', notes: { 0: 'The knight cannot move: it would expose its own king to check.' } },
    ],
  },
  // ---------------- Openings ----------------
  {
    id: 'italian',
    category: 'openings',
    title: 'Italian Game',
    piece: 'B',
    steps: [
      {
        fen: START,
        player: 'w',
        moves: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'c2c3', 'g8f6', 'd2d4'],
        intro: 'One of the oldest openings. Play the white moves: start by taking the centre with 1.e4.',
        notes: {
          0: '1.e4 occupies the centre and opens lines for the queen and bishop.',
          2: '2.Nf3 develops with tempo by attacking the e5 pawn.',
          4: '3.Bc4 aims the bishop at f7, the weakest point near Black’s king.',
          6: '4.c3 prepares d4 to build a big pawn centre.',
          8: '5.d4 strikes in the centre. You have reached the main line of the Giuoco Piano.',
        },
      },
    ],
  },
  {
    id: 'ruy-lopez',
    category: 'openings',
    title: 'Ruy López',
    piece: 'B',
    steps: [
      {
        fen: START,
        player: 'w',
        moves: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6', 'b5a4', 'g8f6', 'e1g1'],
        intro: 'The "Spanish" opening puts long-term pressure on Black’s centre.',
        notes: {
          4: '3.Bb5 pressures the knight that defends e5.',
          6: '4.Ba4 keeps the pin instead of exchanging.',
          8: '5.O-O: king safety first. This is the Closed Ruy López setup.',
        },
      },
    ],
  },
  {
    id: 'queens-gambit',
    category: 'openings',
    title: 'Queen’s Gambit',
    piece: 'Q',
    steps: [
      {
        fen: START,
        player: 'w',
        moves: ['d2d4', 'd7d5', 'c2c4', 'e7e6', 'b1c3', 'g8f6', 'c1g5', 'f8e7', 'e2e3'],
        intro: 'White offers a pawn to deflect Black from the centre.',
        notes: {
          2: '2.c4 is the "gambit": if Black takes, White regains the pawn easily and controls the centre.',
          6: '4.Bg5 pins the knight that defends d5.',
          8: '5.e3 opens the light-squared bishop. Queen’s Gambit Declined, Orthodox line.',
        },
      },
    ],
  },
  {
    id: 'london',
    category: 'openings',
    title: 'London System',
    piece: 'B',
    steps: [
      {
        fen: START,
        player: 'w',
        moves: ['d2d4', 'd7d5', 'c1f4', 'g8f6', 'e2e3', 'e7e6', 'g1f3', 'c7c5', 'c2c3', 'b8c6', 'b1d2'],
        intro: 'A solid system you can play against almost anything.',
        notes: {
          2: '2.Bf4: develop the dark-squared bishop before playing e3.',
          8: '5.c3 builds the "pyramid" d4–e3–c3, very hard to break.',
          10: '6.Nbd2 completes the setup; next comes Bd3 and castling.',
        },
      },
    ],
  },
  {
    id: 'sicilian',
    category: 'openings',
    title: 'Sicilian Defence',
    piece: 'P',
    steps: [
      {
        fen: START,
        player: 'b',
        moves: ['e2e4', 'c7c5', 'g1f3', 'd7d6', 'd2d4', 'c5d4', 'f3d4', 'g8f6', 'b1c3', 'a7a6'],
        intro: 'Play Black. The Sicilian fights for the centre from the side and leads to sharp positions.',
        notes: {
          1: '1…c5 controls d4 without mirroring White.',
          5: '3…cxd4 trades a wing pawn for a centre pawn.',
          7: '4…Nf6 attacks e4 with tempo.',
          9: '5…a6: the famous Najdorf variation, preparing …e5 or …b5.',
        },
      },
    ],
  },
  {
    id: 'french',
    category: 'openings',
    title: 'French Defence',
    piece: 'P',
    steps: [
      {
        fen: START,
        player: 'b',
        moves: ['e2e4', 'e7e6', 'd2d4', 'd7d5', 'b1c3', 'g8f6', 'c1g5', 'f8e7'],
        intro: 'Play Black. The French builds a solid pawn chain and counter-attacks later.',
        notes: {
          1: '1…e6 prepares …d5.',
          3: '2…d5 challenges White’s centre immediately.',
          7: '4…Be7 breaks the pin. This is the Classical French.',
        },
      },
    ],
  },
];

export const getLesson = (id) => LESSONS.find((l) => l.id === id) || null;
