import { Chess } from 'chess.js';
import { h, relativeDate } from '../utils/dom.js';
import { icon } from '../components/icons.js';
import { tabBar } from '../components/tab-bar.js';
import { LineTrainer } from '../components/line-trainer.js';
import { getSettings } from '../services/settings.js';
import { playSound } from '../services/sound.js';
import { getProgress, recordPuzzle } from '../services/progress.js';
import { PUZZLES, THEME_FILTERS, countTheme, dailyPuzzle, nextPuzzle, getPuzzle } from '../puzzles/puzzles.js';
import { explain, themeLabel } from '../puzzles/tags.js';
import { navigate } from '../router.js';

/** Puzzle hub: rating, daily puzzle, theme filters and history. */
export function mountPuzzleHub(root) {
  const p = getProgress();
  const solved = Object.values(p.puzzles).filter((x) => x.solved).length;
  const attempted = Object.keys(p.puzzles).length;
  const daily = dailyPuzzle();
  const dailySolved = daily && p.puzzles[daily.id]?.solved;

  const themes = h('div.theme-grid');
  for (const t of THEME_FILTERS) {
    const n = countTheme(t.id);
    if (!n) continue;
    themes.append(
      h('button.theme-chip', { onclick: () => navigate(t.id === 'all' ? 'puzzles/train' : `puzzles/train/${t.id}`) }, h('strong', {}, t.label), h('span', {}, `${n} puzzles`)),
    );
  }

  const history = h('ul.p-history');
  for (const e of p.history.slice(0, 12)) {
    const pz = getPuzzle(e.id);
    if (!pz) continue;
    history.append(
      h(
        'li',
        {},
        h(
          'button',
          { onclick: () => navigate(`puzzle/${e.id}`) },
          h(`span.pill.sm.${e.solved ? 'win' : 'loss'}`, {}, e.solved ? '✓' : '✗'),
          h('span.ph-text', {}, `${pz.themes.filter((t) => !['check', 'middlegame', 'oneMove', 'short'].includes(t)).map(themeLabel).slice(0, 2).join(' · ') || 'Tactic'} (${pz.rating})`),
          h('span.ph-delta', { class: e.delta >= 0 ? 'up' : 'down' }, e.delta ? `${e.delta > 0 ? '+' : ''}${e.delta}` : ''),
          h('span.muted.small', {}, relativeDate(e.at)),
        ),
      ),
    );
  }

  const modeCard = (cls, ic, title, sub, onclick) =>
    h(`button.cc-mode.${cls}`, { onclick }, h('span.cc-mode-ic', { html: icon(ic) }), h('span.cc-mode-text', {}, h('strong', {}, title), h('span', {}, sub)), h('span.cc-mode-go', { html: icon('next') }));
  const themesSection = h('section.cc-section', { id: 'themes' }, h('div.cc-head', {}, h('h2', {}, 'Training by theme')), themes);

  root.append(
    h(
      'div.screen.cc-page.cc-puzzles',
      {},
      h(
        'header.cc-curve',
        {},
        h('h1', {}, 'Chess Puzzles'),
        h('span.cc-curve-badge', { html: icon('puzzle') }),
      ),
      h(
        'div.cc-page-body',
        {},
        h(
          'div.cc-modes',
          {},
          modeCard('m-rated', 'chart', 'Rated', `Train with ${PUZZLES.length} original puzzles · your rating ${p.puzzleRating}`, () => navigate('puzzles/train')),
          modeCard('m-train', 'book', 'Training', 'Choose puzzles by theme', () => themesSection.scrollIntoView({ behavior: 'smooth' })),
          modeCard('m-mate', 'target', 'Checkmate Drill', `${countTheme('mate')} mating puzzles near your rating`, () => navigate('puzzles/train/mate')),
          daily
            ? modeCard('m-daily', 'calendar', 'Daily Puzzle', dailySolved ? 'Solved today ✓ Come back tomorrow' : `Rated ${daily.rating} · the same puzzle for everyone today`, () => navigate('puzzles/daily'))
            : null,
        ),
        h(
          'div.cc-pz-stats',
          {},
          h('div', {}, h('strong', {}, String(p.puzzleRating)), h('span', {}, 'Rating')),
          h('div', {}, h('strong', {}, String(solved)), h('span', {}, 'Solved')),
          h('div', {}, h('strong', {}, `${attempted ? Math.round((solved / attempted) * 100) : 0}%`), h('span', {}, 'Success')),
        ),
        themesSection,
        p.history.length ? h('section.cc-section', {}, h('div.cc-head', {}, h('h2', {}, 'Recent attempts')), history) : null,
      ),
      tabBar('puzzles'),
    ),
  );
}

/**
 * Solve screen. mode: 'train' (rated stream), 'daily', or 'single' (review a puzzle by id).
 */
export function mountPuzzle(root, { mode = 'train', theme = 'all', id } = {}) {
  let trainer = null;
  let current = null;
  let failed = false;
  let finished = false;

  const s = getSettings();
  const ratingEl = h('span.pz-rating');
  const title = h('div.t1', {}, mode === 'daily' ? 'Daily Puzzle' : mode === 'single' ? 'Puzzle' : 'Puzzles');
  const slot = h('div.pz-board');
  const prompt = h('div.pz-prompt', { 'aria-live': 'polite' });
  const explainBox = h('ol.pz-explain', { hidden: true });
  const tags = h('div.pz-tags');
  const btnHint = h('button.action', { onclick: () => hint() }, h('span', { html: icon('hint') }), h('span.action-label', {}, 'Hint'));
  const btnSolution = h('button.action', { onclick: () => reveal() }, h('span', { html: icon('play') }), h('span.action-label', {}, 'Solution'));
  const btnRetry = h('button.action', { onclick: () => load(current) }, h('span', { html: icon('refresh') }), h('span.action-label', {}, 'Retry'));
  const btnNext = h('button.btn.btn-primary.pz-next', { onclick: () => next() }, mode === 'train' ? 'Next puzzle' : 'More puzzles');

  const el = h(
    'div.screen.puzzle-screen',
    { class: s.view3d ? 'view3d' : '' },
    h(
      'header.topbar',
      {},
      h('button.icon-btn', { 'aria-label': 'Back', onclick: () => navigate('puzzles'), html: icon('back') }),
      h('div.topbar-title', {}, title, h('div.t2', {}, ratingEl)),
      h('span.icon-btn-spacer'),
    ),
    h('div.pz-board-wrap', {}, slot),
    h('div.pz-panel', {}, prompt, tags, explainBox, h('div.pz-actions', {}, btnHint, btnSolution, btnRetry, btnNext)),
  );
  root.append(el);

  const fit = () => {
    const wrap = el.querySelector('.pz-board-wrap');
    const aspect = s.view3d ? 958 / 1024 : 1;
    const size = Math.floor(Math.min(wrap.clientWidth, wrap.clientHeight / aspect) / 8) * 8;
    slot.style.width = `${size}px`;
  };
  const ro = new ResizeObserver(fit);
  ro.observe(el.querySelector('.pz-board-wrap'));

  function showRating() {
    const p = getProgress();
    ratingEl.textContent = current ? `Puzzle ${current.rating} · You ${p.puzzleRating}` : '';
  }

  function setPrompt(text, tone = '') {
    prompt.className = `pz-prompt ${tone}`;
    prompt.textContent = text;
  }

  function load(pz) {
    trainer?.destroy();
    current = pz;
    finished = false;
    failed = !!getProgress().puzzles[pz.id]; // already attempted: unrated replay
    explainBox.hidden = true;
    explainBox.replaceChildren();
    btnNext.hidden = true;
    btnRetry.hidden = true;
    btnHint.hidden = false;
    btnSolution.hidden = false;
    tags.replaceChildren();
    const solver = new Chess(pz.fen).turn() === 'w' ? 'b' : 'w';
    setPrompt('Watch your opponent’s move…');
    showRating();
    trainer = new LineTrainer(slot, {
      fen: pz.fen,
      moves: pz.moves,
      playerColor: solver,
      setupMoves: 1,
      onEvent: (e) => {
        if (e.type === 'opponent' && e.index === 0) setPrompt(`Find the best move for ${solver === 'w' ? 'White' : 'Black'}.`, 'turn');
        else if (e.type === 'opponent') setPrompt('Good — keep going!', 'good');
        else if (e.type === 'correct') setPrompt('Best move!', 'good');
        else if (e.type === 'wrong') {
          setPrompt('That’s not it. Try again.', 'bad');
          fail();
        } else if (e.type === 'solved') done(true);
        else if (e.type === 'revealed') done(false);
      },
    });
    fit();
  }

  function fail() {
    if (failed) return;
    failed = true;
    if (mode !== 'single') {
      const d = recordPuzzle(current, false);
      if (d) showDelta(d);
    }
  }

  function showDelta(d) {
    showRating();
    ratingEl.append(h(`span.delta.${d > 0 ? 'up' : 'down'}`, {}, ` ${d > 0 ? '+' : ''}${d}`));
  }

  function done(solved) {
    if (finished) return;
    finished = true;
    if (solved) {
      if (!failed) {
        const d = recordPuzzle(current, true, { rated: mode !== 'single' });
        showDelta(d);
        setPrompt('Puzzle solved!', 'good');
      } else {
        recordPuzzle(current, true, { rated: false });
        setPrompt('Solved — but not on the first try.', 'warn');
      }
      playSound('win');
    } else setPrompt('Here is the solution.', 'warn');
    btnHint.hidden = true;
    btnSolution.hidden = true;
    btnRetry.hidden = false;
    btnNext.hidden = false;
    tags.replaceChildren(...current.themes.filter((t) => !['oneMove', 'short', 'long'].includes(t)).map((t) => h('span.tag', {}, themeLabel(t))));
    explainBox.replaceChildren(...explain(current).map((l) => h('li', {}, l)));
    explainBox.hidden = false;
  }

  function hint() {
    if (!trainer || finished) return;
    fail(); // using a hint counts as a failed rated attempt
    trainer.hint();
    setPrompt('Hint: follow the arrow.', 'warn');
  }

  function reveal() {
    if (!trainer || finished) return;
    fail();
    trainer.showSolution();
  }

  function next() {
    if (mode !== 'train') return navigate('puzzles/train');
    const pz = nextPuzzle(theme, current?.id);
    if (pz) load(pz);
  }

  const first = mode === 'daily' ? dailyPuzzle() : mode === 'single' ? getPuzzle(id) : nextPuzzle(theme);
  if (first) load(first);
  else setPrompt('No puzzles available for this theme yet.');

  return () => {
    ro.disconnect();
    trainer?.destroy();
  };
}
