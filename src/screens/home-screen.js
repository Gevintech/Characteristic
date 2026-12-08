import { h, relativeDate } from '../utils/dom.js';
import { icon, BRAND_MARK } from '../components/icons.js';
import { tabBar } from '../components/tab-bar.js';
import { miniBoard, finalFen } from '../components/mini-board.js';
import { getSettings, piece3dUrl } from '../services/settings.js';
import { unlockAudio } from '../services/sound.js';
import { getProgress, streak, gameStats } from '../services/progress.js';
import * as store from '../services/storage.js';
import { navigate } from '../router.js';
import { resultTitle } from './game-screen.js';
import { getLevel } from '../engine/levels.js';
import { dailyPuzzle } from '../puzzles/puzzles.js';
import { LESSONS } from '../puzzles/lessons.js';
import { Chess } from 'chess.js';

export function mountHome(root) {
  const s = getSettings();
  const prog = getProgress();
  const current = store.getCurrent();
  const ongoing = current && !current.result ? current : null;
  const games = store.listGames();
  const days = streak();

  const el = h(
    'div.screen.dash',
    {},
    h(
      'header.dash-top',
      {},
      h(
        'button.profile-chip',
        { onclick: () => navigate('settings'), 'aria-label': 'Profile and settings' },
        h('span.avatar-lg', {}, (s.playerName || 'P').trim().charAt(0).toUpperCase()),
        h('span.profile-name', {}, s.playerName || 'Player'),
      ),
      h(
        'div.streak',
        { title: 'Days in a row you played or solved a puzzle', 'aria-label': `${days} day streak` },
        h('span', { html: icon('flame') }),
        h('strong', {}, String(days)),
      ),
      h('div.dash-brand', { html: BRAND_MARK }),
    ),
    heroCarousel(prog),
    ongoing ? continueCard(ongoing) : null,
    yourGames(games),
    statsRow(prog, games),
    h(
      'section.dash-section',
      {},
      h('div.section-head', {}, h('h2.dash-h', {}, 'Coming next')),
      h(
        'div.soon-row',
        {},
        soon('globe', 'Online play', 'Matchmaking & private rooms'),
        soon('trophy', 'Leaderboards', 'Ratings vs real players'),
        soon('users', 'Friends', 'Challenge people you know'),
      ),
    ),
    h('div.dash-spacer'),
    h(
      'div.dash-cta',
      {},
      h(
        'button.play-big',
        {
          onclick: () => {
            unlockAudio();
            navigate('play');
          },
        },
        'Play',
      ),
    ),
    tabBar('home'),
  );
  root.append(el);
}

function heroCarousel(prog) {
  const daily = dailyPuzzle();
  const solvedDaily = !!(daily && prog.puzzles[daily.id]?.solved);
  const doneLessons = LESSONS.filter((l) => prog.lessons[l.id]).length;
  const nextMilestone = Math.ceil((prog.puzzleRating + 1) / 100) * 100;
  const pct = 100 - (nextMilestone - prog.puzzleRating);

  const cards = [
    h(
      'article.hero-card.hc-puzzles',
      { onclick: () => navigate('puzzles/train') },
      h('img.hc-art', { src: piece3dUrl('modern-wood', 'wN'), alt: '' }),
      h('img.hc-art2', { src: piece3dUrl('modern-wood', 'bP'), alt: '' }),
      h('div.hc-title', {}, h('span.hc-badge', { html: icon('puzzle') }), 'Puzzles'),
      h('div.hc-rating', {}, String(prog.puzzleRating)),
      h('div.hc-bar', {}, h('i', { style: { width: `${pct}%` } })),
      h('button.hc-btn', {}, 'Solve!'),
    ),
  ];
  if (daily) {
    const c = new Chess(daily.fen);
    const m = c.move({ from: daily.moves[0].slice(0, 2), to: daily.moves[0].slice(2, 4) });
    cards.push(
      h(
        'article.hero-card.hc-daily',
        { onclick: () => navigate('puzzles/daily') },
        h('div.hc-title', {}, 'Daily Puzzle'),
        h('div.hc-sub', {}, solvedDaily ? 'Solved today ✓' : `${c.turn() === 'w' ? 'White' : 'Black'} to move`),
        h('div.hc-mini', {}, miniBoard(c.fen(), { orientation: c.turn(), lastMove: { from: m.from, to: m.to } })),
      ),
    );
  }
  cards.push(
    h(
      'article.hero-card.hc-learn',
      { onclick: () => navigate('learn') },
      h('img.hc-art', { src: piece3dUrl('gilded', 'wK'), alt: '' }),
      h('div.hc-title', {}, h('span.hc-badge', { html: icon('book') }), 'Lessons'),
      h('div.hc-sub', {}, `${doneLessons} of ${LESSONS.length} completed`),
      h('div.hc-bar', {}, h('i', { style: { width: `${(doneLessons / LESSONS.length) * 100}%` } })),
      h('button.hc-btn', {}, doneLessons ? 'Continue' : 'Start'),
    ),
  );
  return h('section.hero-scroll', { 'aria-label': 'Highlights' }, cards);
}

function continueCard(cur) {
  const c = cur.config;
  const moves = Math.ceil(cur.sans.length / 2);
  const label = c.mode === 'ai' ? `vs Stockfish · Level ${c.level}` : 'Pass & play';
  const { fen, lastMove } = finalFen(cur.sans);
  return h(
    'button.continue-wide',
    { onclick: () => navigate('game') },
    h('div.cw-mini', {}, miniBoard(fen, { orientation: c.mode === 'ai' ? c.playerColor : 'w', lastMove })),
    h(
      'div.cw-text',
      {},
      h('span.cw-kicker', {}, 'Game in progress'),
      h('span.cw-title', {}, label),
      h('span.cw-sub', {}, `${moves ? `Move ${moves}` : 'Not started'}${c.tc ? ` · ${c.tc.initial}+${c.tc.increment}` : ''}`),
    ),
    h('span.cw-go', { html: icon('play') }),
  );
}

function yourGames(games) {
  const head = h(
    'div.section-head',
    {},
    h('h2.dash-h', {}, 'Your Games ', games.length ? h('span.count', {}, String(games.length)) : null),
    games.length ? h('a.view-all', { href: '#/games' }, 'View All') : null,
  );
  if (!games.length) {
    return h(
      'section.dash-section',
      {},
      head,
      h('div.empty-card', {}, h('p', {}, 'Finished games appear here with a review by Stockfish.'), h('button.btn.btn-ghost', { onclick: () => navigate('setup/ai') }, 'Play your first game')),
    );
  }
  const row = h('div.game-scroll');
  for (const g of games.slice(0, 10)) {
    const { fen, lastMove } = finalFen(g.sans);
    const { tone } = resultTitle(g.result, g.mode === 'ai' ? g.playerColor : null);
    row.append(
      h(
        'button.game-thumb',
        { onclick: () => navigate(`analysis/${g.id}`), 'aria-label': 'Review game' },
        miniBoard(fen, { orientation: g.mode === 'ai' ? g.playerColor : 'w', lastMove }),
        h(
          'span.gt-meta',
          {},
          h(`span.pill.${tone}`, {}, tone === 'win' ? 'W' : tone === 'loss' ? 'L' : '½'),
          h('span.gt-text', {}, h('strong', {}, g.mode === 'ai' ? `Stockfish ${g.level}` : 'Pass & play'), h('span', {}, relativeDate(g.endedAt))),
        ),
      ),
    );
  }
  return h('section.dash-section', {}, head, row);
}

function statsRow(prog, games) {
  const { cats, bestLevelBeaten } = gameStats(games);
  const card = (ic, label, main, sub, cls = '') =>
    h(`div.stat-card${cls}`, {}, h('span.stat-ic', { html: icon(ic) }), h('span.stat-main', {}, main), h('span.stat-label', {}, label), sub ? h('span.stat-sub', {}, sub) : null);
  const rec = (c) => (cats[c] ? `${cats[c].w}W ${cats[c].d}D ${cats[c].l}L` : '—');
  return h(
    'section.dash-section',
    {},
    h('div.section-head', {}, h('h2.dash-h', {}, 'Stats'), h('span.muted.small', {}, 'vs computer')),
    h(
      'div.stat-scroll',
      {},
      card('puzzle', 'Puzzles', String(prog.puzzleRating), `${Object.values(prog.puzzles).filter((p) => p.solved).length} solved`, '.st-puzzle'),
      card('trophy', 'Best win', bestLevelBeaten ? `Lv ${bestLevelBeaten}` : '—', bestLevelBeaten ? getLevel(bestLevelBeaten).name : 'Beat Stockfish!', '.st-best'),
      card('hourglass', 'Rapid', rec('Rapid'), null, '.st-rapid'),
      card('bolt', 'Blitz', rec('Blitz'), null, '.st-blitz'),
      card('bullet', 'Bullet', rec('Bullet'), null, '.st-bullet'),
      card('clock', 'Classical', rec('Classical'), null, '.st-classical'),
      card('infinity', 'Untimed', rec('Untimed'), null, '.st-untimed'),
    ),
  );
}

function soon(ic, title, sub) {
  return h('div.soon-card', {}, h('span', { html: icon(ic) }), h('strong', {}, title), h('span', {}, sub), h('em', {}, 'In development'));
}

/** Full list of finished games. */
export function mountGames(root) {
  const games = store.listGames();
  const list = h('ul.recent');
  for (const g of games) {
    const { title, tone } = resultTitle(g.result, g.mode === 'ai' ? g.playerColor : null);
    const opp = g.mode === 'ai' ? `Stockfish Lv ${g.level} · ${getLevel(g.level).name}` : 'Pass & play';
    const { fen, lastMove } = finalFen(g.sans);
    list.append(
      h(
        'li',
        {},
        h(
          'button.recent-item',
          { onclick: () => navigate(`analysis/${g.id}`) },
          h('span.ri-mini', {}, miniBoard(fen, { orientation: g.mode === 'ai' ? g.playerColor : 'w', lastMove })),
          h(
            'span.recent-text',
            {},
            h('span.recent-title', {}, h(`span.pill.sm.${tone}`, {}, tone === 'win' ? 'W' : tone === 'loss' ? 'L' : '½'), ` ${title}`),
            h('span.recent-sub', {}, opp),
            h('span.recent-sub', {}, `${Math.ceil(g.sans.length / 2)} moves · ${g.tc ? `${g.tc.initial}+${g.tc.increment}` : 'untimed'} · ${relativeDate(g.endedAt)}${g.analysis ? ' · reviewed' : ''}`),
          ),
          h('span.mode-arrow', { html: icon('chart') }),
        ),
      ),
    );
  }
  root.append(
    h(
      'div.screen.page',
      {},
      h(
        'header.topbar',
        {},
        h('button.icon-btn', { 'aria-label': 'Back', onclick: () => navigate(''), html: icon('back') }),
        h('div.topbar-title', {}, h('div.t1', {}, 'Your Games')),
        h('span.icon-btn-spacer'),
      ),
      h('div.page-body', {}, games.length ? list : h('p.muted', {}, 'No finished games yet.')),
      tabBar('home'),
    ),
  );
}
