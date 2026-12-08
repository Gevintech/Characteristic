import { h } from '../utils/dom.js';
import { icon } from '../components/icons.js';
import { tabBar } from '../components/tab-bar.js';
import { piece3dUrl } from '../services/settings.js';
import { getEngine } from '../engine/worker-transport.js';
import * as store from '../services/storage.js';
import { navigate } from '../router.js';
import { startNewGame } from './game-screen.js';
import { TIME_CONTROLS } from '../chess/clock.js';

export function mountPlay(root) {
  getEngine(); // warm up Stockfish while the player chooses
  const cur = store.getCurrent();
  const ongoing = cur && !cur.result;
  const last = store.load('setup.ai', null);

  const quick = h('div.quick-row');
  for (const id of ['3+2', '10+0', '15+10']) {
    const t = TIME_CONTROLS.find((x) => x.id === id);
    quick.append(
      h(
        'button.quick-chip',
        {
          onclick: () =>
            startNewGame({
              mode: 'ai',
              level: last?.level || 3,
              playerColor: 'random',
              randomColor: true,
              tc: { initial: t.initial, increment: t.increment },
            }),
        },
        h('strong', {}, id),
        h('span', {}, t.category),
      ),
    );
  }

  root.append(
    h(
      'div.screen.page.play-page',
      {},
      h('header.page-head', {}, h('h1.page-title', {}, 'Play')),
      h(
        'div.page-body',
        {},
        ongoing ? h('button.btn.btn-ghost.btn-block.resume', { onclick: () => navigate('game') }, 'Resume your current game') : null,
        playCard({
          cls: 'pc-computer',
          art: piece3dUrl('wood', 'bK'),
          art2: piece3dUrl('wood', 'wQ'),
          title: 'Play Computer',
          sub: 'Stockfish 19 · 8 difficulty levels · works offline',
          onclick: () => navigate('setup/ai'),
        }),
        h('div.quick-label', {}, `Quick start vs Level ${last?.level || 3}`),
        quick,
        playCard({
          cls: 'pc-local',
          art: piece3dUrl('ivory', 'wN'),
          art2: piece3dUrl('ivory', 'bN'),
          title: 'Pass & Play',
          sub: 'Two players on one device, with clocks',
          onclick: () => navigate('setup/local'),
        }),
        playCard({
          cls: 'pc-puzzle',
          art: piece3dUrl('gilded', 'wQ'),
          title: 'Solve Puzzles',
          sub: 'Rated tactics generated with Stockfish',
          onclick: () => navigate('puzzles/train'),
        }),
        h(
          'div.play-card.pc-online.disabled',
          { 'aria-disabled': 'true' },
          h('span.pc-icon', { html: icon('globe') }),
          h('div.pc-text', {}, h('strong', {}, 'Play Online'), h('span', {}, 'Matchmaking, friends and private rooms — in development')),
          h('span.lock', { html: icon('lock') }),
        ),
      ),
      tabBar('play'),
    ),
  );
}

function playCard({ cls, art, art2, title, sub, onclick }) {
  return h(
    `button.play-card.${cls}`,
    { onclick },
    h('div.pc-text', {}, h('strong', {}, title), h('span', {}, sub)),
    h('div.pc-art', {}, art2 ? h('img.a2', { src: art2, alt: '' }) : null, h('img.a1', { src: art, alt: '' })),
  );
}
