import { h, relativeDate } from '../utils/dom.js';
import { icon } from '../components/icons.js';
import { tabBar } from '../components/tab-bar.js';
import { miniBoard, finalFen } from '../components/mini-board.js';
import { showModal } from '../components/modal.js';
import { getSettings } from '../services/settings.js';
import { unlockAudio } from '../services/sound.js';
import { getProgress, streak, gameStats } from '../services/progress.js';
import * as store from '../services/storage.js';
import { navigate } from '../router.js';
import { resultTitle, startNewGame } from './game-screen.js';
import { getLevel } from '../engine/levels.js';
import { getEngine } from '../engine/worker-transport.js';
import { LESSONS } from '../puzzles/lessons.js';
import { TIME_CONTROLS, categorize } from '../chess/clock.js';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

// Time controls offered by the quick "Play!" button. null = no clock.
const QUICK_TCS = [...TIME_CONTROLS.map((t) => t.id), 'none'];
const CAT_ICON = { Bullet: 'bullet', Blitz: 'bolt', Rapid: 'clock', Classical: 'hourglass', Untimed: 'infinity' };

function tcInfo(id) {
  if (id === 'none') return { id, label: 'No clock', category: 'Untimed', tc: null };
  const t = TIME_CONTROLS.find((x) => x.id === id) || TIME_CONTROLS.find((x) => x.id === '10+0');
  const label = t.increment ? `${t.initial} | ${t.increment}` : `${t.initial} min`;
  return { id: t.id, label, category: t.category, tc: { initial: t.initial, increment: t.increment } };
}

/** Opponent name shown for a saved or ongoing game. */
function opponentOf(cfg) {
  return cfg.mode === 'ai' ? `Stockfish Lv ${cfg.level}` : 'Pass & Play';
}

export function mountHome(root) {
  const s = getSettings();
  const prog = getProgress();
  const current = store.getCurrent();
  const ongoing = current && !current.result ? current : null;
  const games = store.listGames();
  const lastAi = store.load('setup.ai', null);
  const level = lastAi?.level || 3;
  let tcId = store.load('home.tc', '10+0');

  const tcBtn = h('button.cc-tc', { onclick: pickTc, 'aria-haspopup': 'dialog' });
  const renderTc = () => {
    const t = tcInfo(tcId);
    tcBtn.replaceChildren(
      h('span.cc-tc-ic', { html: icon(CAT_ICON[t.category]) }),
      h('span.cc-tc-label', {}, t.label),
      h('span.cc-tc-chev', { html: icon('chevron') }),
    );
    tcBtn.setAttribute('aria-label', `Time control: ${t.label}. Change`);
  };
  renderTc();

  function pickTc() {
    const groups = {};
    for (const id of QUICK_TCS) (groups[tcInfo(id).category] ||= []).push(tcInfo(id));
    const body = h(
      'div.tc-sheet',
      {},
      Object.entries(groups).map(([cat, list]) =>
        h(
          'div.tc-group',
          {},
          h('div.tc-cat', {}, h('span', { html: icon(CAT_ICON[cat]) }), cat),
          h(
            'div.tc-opts',
            {},
            list.map((t) =>
              h(
                `button.tc-opt${t.id === tcId ? '.on' : ''}`,
                {
                  onclick: () => {
                    tcId = t.id;
                    store.save('home.tc', tcId);
                    renderTc();
                    close();
                  },
                },
                t.label,
              ),
            ),
          ),
        ),
      ),
    );
    const close = showModal({ title: 'Time control', body, className: 'sheet-tc' });
  }

  const quickPlay = () => {
    unlockAudio();
    startNewGame({ mode: 'ai', level, playerColor: 'random', randomColor: true, tc: tcInfo(tcId).tc });
  };

  getEngine(); // warm Stockfish up so the first move is quick

  const el = h(
    'div.screen.cc-home',
    {},
    h(
      'header.cc-top',
      {},
      h(
        'button.cc-me',
        { onclick: () => navigate('settings'), 'aria-label': 'Profile and settings' },
        h('span.cc-avatar', {}, (s.playerName || 'P').trim().charAt(0).toUpperCase()),
        h('span.cc-name', {}, s.playerName || 'Player'),
      ),
      h('button.cc-icon-btn', { onclick: () => navigate('settings'), 'aria-label': 'Settings', html: icon('settings') }),
    ),
    ratingTiles(prog, games),
    h(
      'section.cc-play',
      {},
      tcBtn,
      h('button.cc-play-btn.play-big', { onclick: quickPlay }, 'Play!'),
      h(
        'button.cc-play-note',
        { onclick: () => navigate('setup/ai') },
        `vs Stockfish · Level ${level} ${getLevel(level).name} · `,
        h('u', {}, 'change'),
      ),
    ),
    boardCarousel(ongoing, games),
    h(
      'div.cc-btn-row',
      {},
      h('button.cc-wide', { onclick: () => navigate('setup/ai') }, h('span.cc-wide-ic.ic-cpu', { html: icon('cpu') }), 'Play Computer'),
      h('button.cc-wide', { onclick: () => navigate('setup/local') }, h('span.cc-wide-ic.ic-users', { html: icon('users') }), 'Pass & Play'),
    ),
    yourGames(games),
    gameHistory(games),
    tabBar('play'),
  );
  root.append(el);
}

/** Top row of tiles. Every number is the player's own data from this device. */
function ratingTiles(prog, games) {
  const { bestLevelBeaten } = gameStats(games);
  const solved = Object.values(prog.puzzles).filter((p) => p.solved).length;
  const doneLessons = LESSONS.filter((l) => prog.lessons[l.id]).length;
  const days = streak();
  const tile = (cls, ic, value, label, path) =>
    h(`button.cc-tile.${cls}`, { onclick: () => navigate(path) }, h('span.cc-tile-ic', { html: icon(ic) }), h('strong', {}, value), h('span', {}, label));
  return h(
    'section.cc-tiles',
    { 'aria-label': 'Your progress' },
    tile('t-puzzle', 'puzzle', String(prog.puzzleRating), 'Puzzles', 'puzzles'),
    tile('t-best', 'trophy', bestLevelBeaten ? `Lv ${bestLevelBeaten}` : '—', 'Best win', 'setup/ai'),
    tile('t-streak', 'flame', String(days), days === 1 ? 'Day streak' : 'Day streak', 'puzzles/daily'),
    tile('t-learn', 'book', `${doneLessons}/${LESSONS.length}`, 'Lessons', 'learn'),
    tile('t-solved', 'target', String(solved), 'Solved', 'puzzles'),
  );
}

/** Swipeable boards: the game in progress first, then recent games. */
function boardCarousel(ongoing, games) {
  const cards = [];
  if (ongoing) {
    const cfg = ongoing.config;
    const { fen, lastMove } = finalFen(ongoing.sans);
    const turn = ongoing.sans.length % 2 === 0 ? 'w' : 'b';
    const yourMove = cfg.mode !== 'ai' || turn === cfg.playerColor;
    cards.push(
      h(
        'button.cc-board-card.live',
        { onclick: () => navigate('game'), 'aria-label': 'Continue your game' },
        miniBoard(fen, { orientation: cfg.mode === 'ai' ? cfg.playerColor : 'w', lastMove }),
        h('span.cc-board-who', {}, h('span.cc-opp-av', { html: icon(cfg.mode === 'ai' ? 'cpu' : 'users') }), h('span', {}, h('strong', {}, opponentOf(cfg)), h('em', {}, yourMove ? 'Your move' : 'In progress'))),
      ),
    );
  }
  for (const g of games.slice(0, 6)) {
    const { fen, lastMove } = finalFen(g.sans);
    cards.push(
      h(
        'button.cc-board-card',
        { onclick: () => navigate(`analysis/${g.id}`), 'aria-label': 'Review game' },
        miniBoard(fen, { orientation: g.mode === 'ai' ? g.playerColor : 'w', lastMove }),
        h('span.cc-board-who', {}, h('span.cc-opp-av', { html: icon(g.mode === 'ai' ? 'cpu' : 'users') }), h('span', {}, h('strong', {}, opponentOf(g)), h('em', {}, relativeDate(g.endedAt)))),
      ),
    );
  }
  if (!cards.length) {
    cards.push(
      h(
        'button.cc-board-card',
        { onclick: () => navigate('setup/ai'), 'aria-label': 'Start a game' },
        miniBoard(START_FEN),
        h('span.cc-board-who', {}, h('span.cc-opp-av', { html: icon('cpu') }), h('span', {}, h('strong', {}, 'Start your first game'), h('em', {}, 'Stockfish is ready'))),
      ),
    );
  }
  return h('section.cc-boards', { 'aria-label': 'Games' }, cards);
}

function yourGames(games) {
  if (!games.length) return null;
  return h(
    'section.cc-section',
    {},
    h('div.cc-head', {}, h('h2', {}, 'Your Games ', h('span.cc-count', {}, String(games.length)))),
    h(
      'div.cc-thumbs',
      {},
      games.slice(0, 2).map((g) => {
        const { fen, lastMove } = finalFen(g.sans);
        return h(
          'button.cc-thumb',
          { onclick: () => navigate(`analysis/${g.id}`), 'aria-label': 'Review game' },
          miniBoard(fen, { orientation: g.mode === 'ai' ? g.playerColor : 'w', lastMove }),
          h('span.cc-thumb-who', {}, h('span.cc-opp-av', { html: icon(g.mode === 'ai' ? 'cpu' : 'users') }), h('span', {}, h('strong', {}, opponentOf(g)), h('em', {}, relativeDate(g.endedAt)))),
        );
      }),
    ),
  );
}

/** One history row: time-control icon, opponent, result and accuracy (when reviewed). */
export function historyRow(g) {
  const { tone } = resultTitle(g.result, g.mode === 'ai' ? g.playerColor : null);
  const cat = g.tc ? categorize(g.tc.initial, g.tc.increment) : 'Untimed';
  const me = g.mode === 'ai' ? g.playerColor : 'w';
  const acc = g.analysis?.summary?.[me]?.accuracy;
  const resIcon = tone === 'win' ? 'plus' : tone === 'loss' ? 'minus' : 'equal';
  return h(
    'button.cc-hist-row',
    { onclick: () => navigate(`analysis/${g.id}`) },
    h(`span.cc-hist-tc.c-${cat.toLowerCase()}`, { html: icon(CAT_ICON[cat]), title: cat }),
    h('span.cc-opp-av.lg', { html: icon(g.mode === 'ai' ? 'cpu' : 'users') }),
    h('span.cc-hist-name', {}, h('strong', {}, opponentOf(g)), g.mode === 'ai' ? h('span', {}, ` (${getLevel(g.level).name})`) : null),
    g.mode === 'ai'
      ? h(`span.cc-res.r-${tone}`, { html: icon(resIcon), 'aria-label': tone === 'win' ? 'Won' : tone === 'loss' ? 'Lost' : 'Draw' })
      : h('span.cc-res.r-score', {}, !g.result?.winner ? '½-½' : g.result.winner === 'w' ? '1-0' : '0-1'),
    acc != null
      ? h('span.cc-acc', { title: 'Your accuracy' }, acc.toFixed(1))
      : h('span.cc-review', { html: icon('star'), title: 'Review with Stockfish', 'aria-label': 'Review' }),
  );
}

function gameHistory(games) {
  if (!games.length) {
    return h(
      'section.cc-section',
      {},
      h('div.cc-head', {}, h('h2', {}, 'Game History')),
      h('p.cc-empty', {}, 'Your finished games appear here, with your accuracy once Stockfish has reviewed them.'),
    );
  }
  return h(
    'section.cc-section',
    {},
    h('div.cc-head', {}, h('h2', {}, 'Game History'), h('span.cc-head-r', {}, 'Accuracy')),
    h('div.cc-hist', {}, games.slice(0, 5).map(historyRow)),
    h('button.cc-view-all', { onclick: () => navigate('games') }, 'View All Games'),
  );
}

/** Full list of finished games. */
export function mountGames(root) {
  const games = store.listGames();
  root.append(
    h(
      'div.screen.cc-page',
      {},
      h(
        'header.cc-bar',
        {},
        h('button.cc-icon-btn', { 'aria-label': 'Back', onclick: () => navigate(''), html: icon('back') }),
        h('h1', {}, 'Game History'),
        h('span.cc-icon-spacer'),
      ),
      h(
        'div.cc-page-body',
        {},
        games.length
          ? [h('div.cc-head', {}, h('h2', {}, `${games.length} game${games.length === 1 ? '' : 's'}`), h('span.cc-head-r', {}, 'Accuracy')), h('div.cc-hist', {}, games.map(historyRow))]
          : h('p.cc-empty', {}, 'No finished games yet.'),
      ),
      tabBar('games'),
    ),
  );
}
