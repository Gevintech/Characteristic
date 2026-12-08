import { h } from '../utils/dom.js';
import { icon } from '../components/icons.js';
import { BoardView, boardToMap } from '../components/board.js';
import { Chess } from 'chess.js';
import { BOARD_THEMES, PIECE_SETS, BOARDS_3D, PIECE_SETS_3D, getSettings, updateSettings, pieceUrl, piece3dUrl, board3dUrl, boardOptions } from '../services/settings.js';
import { tabBar } from '../components/tab-bar.js';
import { confirmDialog, toast } from '../components/modal.js';
import { resetProgress } from '../services/progress.js';
import { playSound, unlockAudio } from '../services/sound.js';
import { navigate } from '../router.js';

const PREVIEW_FEN = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 1 5';

export function mountSettings(root) {
  const s = getSettings();
  const previewWrap = h('div.settings-preview');
  const el = h(
    'div.screen.settings',
    {},
    h(
      'header.topbar',
      {},
      h('span.icon-btn-spacer'),
      h('div.topbar-title', {}, h('div.t1', {}, 'More')),
      h('span.icon-btn-spacer'),
    ),
  );
  const body = h('div.settings-body', {}, previewWrap);

  const preview = new BoardView(previewWrap, boardOptions(s));
  const apply = (patch) => {
    updateSettings(patch);
    preview.set(boardOptions());
    show3d();
  };
  const c = new Chess(PREVIEW_FEN);
  preview.setPosition(boardToMap(c.board()), { lastMove: { from: 'f1', to: 'c4' }, animate: false });
  preview.setArrows([{ from: 'f3', to: 'g5', color: 'hint' }]);

  // Board themes
  const themes = h('div.swatch-grid');
  for (const t of BOARD_THEMES) {
    themes.append(
      h(
        'button.swatch',
        {
          'aria-pressed': String(s.boardTheme === t.id),
          onclick: (e) => {
            apply({ boardTheme: t.id, view3d: false });
            themes.querySelectorAll('.swatch').forEach((b) => b.setAttribute('aria-pressed', 'false'));
            e.currentTarget.setAttribute('aria-pressed', 'true');
          },
        },
        h('span.swatch-board', { dataset: { theme: t.id } }, h('i.l'), h('i.d'), h('i.d'), h('i.l')),
        h('span.swatch-name', {}, t.name),
      ),
    );
  }

  const pieces = h('div.piece-sets');
  for (const p of PIECE_SETS) {
    pieces.append(
      h(
        'button.piece-set',
        {
          'aria-pressed': String(s.pieceSet === p.id),
          onclick: (e) => {
            apply({ pieceSet: p.id, view3d: false });
            pieces.querySelectorAll('.piece-set').forEach((b) => b.setAttribute('aria-pressed', 'false'));
            e.currentTarget.setAttribute('aria-pressed', 'true');
          },
        },
        h('span.piece-row', {}, ...['wK', 'wQ', 'wN', 'bK', 'bQ', 'bN'].map((c) => h('img', { src: pieceUrl(p.id, c), alt: '' }))),
        h('span.swatch-name', {}, p.name),
      ),
    );
  }

  // 3D boards and pieces
  const boards3d = h('div.board3d-grid');
  for (const b of BOARDS_3D) {
    boards3d.append(
      h(
        'button.swatch',
        {
          'aria-pressed': String(s.view3d && s.board3d === b.id),
          dataset: { id: b.id },
          onclick: () => apply({ board3d: b.id, view3d: true }),
        },
        h('img.b3-thumb', { src: board3dUrl(b.id), alt: '', loading: 'lazy' }),
        h('span.swatch-name', {}, b.name),
      ),
    );
  }
  const pieces3d = h('div.piece-sets');
  for (const p of PIECE_SETS_3D) {
    pieces3d.append(
      h(
        'button.piece-set.p3d',
        { 'aria-pressed': String(s.view3d && s.pieceSet3d === p.id), dataset: { id: p.id }, onclick: () => apply({ pieceSet3d: p.id, view3d: true }) },
        h('span.piece-row', {}, ...['wK', 'wN', 'bQ', 'bN'].map((c) => h('img', { src: piece3dUrl(p.id, c), alt: '', loading: 'lazy' }))),
        h('span.swatch-name', {}, p.name),
      ),
    );
  }
  const viewToggle = h('div.segmented.two', { role: 'radiogroup', 'aria-label': 'Board style' });
  for (const [v, label] of [[true, '3D realistic'], [false, '2D classic']]) {
    viewToggle.append(h('button.seg', { role: 'radio', dataset: { v: String(v) }, onclick: () => apply({ view3d: v }) }, h('span', {}, label)));
  }
  function show3d() {
    const cur = getSettings();
    viewToggle.querySelectorAll('.seg').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === String(!!cur.view3d))));
    boards3d.querySelectorAll('.swatch').forEach((b) => b.setAttribute('aria-pressed', String(cur.view3d && b.dataset.id === cur.board3d)));
    pieces3d.querySelectorAll('.piece-set').forEach((b) => b.setAttribute('aria-pressed', String(cur.view3d && b.dataset.id === cur.pieceSet3d)));
    themes.querySelectorAll('.swatch').forEach((b, i) => b.setAttribute('aria-pressed', String(!cur.view3d && BOARD_THEMES[i].id === cur.boardTheme)));
    pieces.querySelectorAll('.piece-set').forEach((b, i) => b.setAttribute('aria-pressed', String(!cur.view3d && PIECE_SETS[i].id === cur.pieceSet)));
    group3d.hidden = !cur.view3d;
    group2d.hidden = !!cur.view3d;
  }

  const nameInput = h('input.name-input', {
    type: 'text',
    maxlength: 20,
    value: s.playerName || 'Player',
    'aria-label': 'Your name',
    onchange: (e) => updateSettings({ playerName: e.target.value.trim() || 'Player' }),
  });

  const group3d = h('div', {}, group('3D board', boards3d), group('3D pieces', pieces3d));
  const group2d = h('div', {}, group('2D board', themes), group('2D pieces', pieces));

  body.append(
    group('Profile', h('label.row', {}, h('span', {}, 'Your name'), nameInput)),
    h('section.settings-group', {}, h('h2.section-title', {}, 'Board style'), viewToggle),
    group3d,
    group2d,
    group(
      'Gameplay',
      toggle('Show legal moves', 'showLegal', (v) => preview.set({ showLegal: v })),
      toggle('Board coordinates (2D)', 'showCoords', (v) => preview.set({ coords: v })),
      toggle('Always promote to queen', 'autoQueen'),
      toggle('Confirm before resigning', 'confirmResign'),
      toggle('Pass & play: rotate board each turn', 'autoFlip'),
      select('Piece animation', 'animation', [
        ['off', 'Off'],
        ['fast', 'Fast'],
        ['normal', 'Normal'],
        ['slow', 'Slow'],
      ], () => preview.set(boardOptions())),
    ),
    group(
      'Sound & feel',
      toggle('Sound effects', 'sound', (v) => v && (unlockAudio(), playSound('move'))),
      h('label.row.slider-row', {}, h('span', {}, 'Volume'),
        h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: s.volume, onchange: (e) => (updateSettings({ volume: +e.target.value }), unlockAudio(), playSound('capture')) })),
      toggle('Vibration on moves', 'haptics'),
    ),
    group(
      'About',
      h(
        'div.about',
        {},
        h('p', {}, 'Rookery Chess. Your games, puzzle rating and settings are stored only on this device.'),
        h('button.btn.btn-ghost', {
          onclick: async () => {
            if (await confirmDialog({ title: 'Reset progress?', body: 'Puzzle rating, puzzle history, lessons and streak will be cleared. Games are kept.', okLabel: 'Reset', danger: true })) {
              resetProgress();
              toast('Progress reset');
            }
          },
        }, 'Reset puzzle & lesson progress'),
        h('h3', {}, 'Open-source credits'),
        h(
          'ul.credits',
          {},
          h('li', {}, h('strong', {}, 'Stockfish 19'), ' via Stockfish.js (Nathan Rugg, Stockfish developers) — GPL-3.0. Runs unmodified as a separate engine file; ',
            h('a', { href: 'https://github.com/nmrugg/stockfish.js', target: '_blank', rel: 'noopener' }, 'source code'), ', ',
            h('a', { href: `${import.meta.env.BASE_URL}engine/COPYING-stockfish.txt`, target: '_blank' }, 'licence'), '.'),
          h('li', {}, h('strong', {}, 'chess.js'), ' (Jeff Hlywa) — BSD-2-Clause.'),
          h('li', {}, h('strong', {}, 'Celtic, Spatial & Fantasy pieces'), ' — Maurizio Monge, MIT.'),
          h('li', {}, h('strong', {}, 'Chessnut pieces'), ' — Alexis Luengas, Apache-2.0.'),
          h('li', {}, h('strong', {}, '3D Staunton pieces & boards'), ' — clarkerubber/Staunton-Pieces, MIT.'),
          h('li', {}, h('strong', {}, 'Puzzles & lessons'), ' — original, generated and verified with Stockfish for Rookery.'),
          h('li', {}, h('strong', {}, 'Montserrat typeface'), ' — Julieta Ulanovsky and contributors, SIL OFL 1.1.'),
        ),
      ),
    ),
  );
  el.append(body, tabBar('more'));
  root.append(el);
  show3d();
}

function group(title, ...rows) {
  return h('section.settings-group', {}, h('h2.section-title', {}, title), h('div.card', {}, ...rows));
}

function toggle(label, key, after) {
  const input = h('input', {
    type: 'checkbox',
    role: 'switch',
    checked: getSettings()[key],
    onchange: (e) => {
      updateSettings({ [key]: e.target.checked });
      after?.(e.target.checked);
    },
  });
  return h('label.row', {}, h('span', {}, label), h('span.switch', {}, input, h('i')));
}

function select(label, key, options, after) {
  const sel = h(
    'select',
    {
      onchange: (e) => {
        updateSettings({ [key]: e.target.value });
        after?.(e.target.value);
      },
    },
    options.map(([v, l]) => h('option', { value: v, selected: getSettings()[key] === v }, l)),
  );
  return h('label.row', {}, h('span', {}, label), sel);
}
