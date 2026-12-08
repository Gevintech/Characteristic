import { h } from '../utils/dom.js';
import { icon } from './icons.js';

const TABS = [
  { id: 'play', path: '', label: 'Play', ic: 'board' },
  { id: 'puzzles', path: 'puzzles', label: 'Puzzles', ic: 'puzzle' },
  { id: 'learn', path: 'learn', label: 'Lessons', ic: 'book' },
  { id: 'games', path: 'games', label: 'Games', ic: 'layers' },
  { id: 'more', path: 'settings', label: 'More', ic: 'menu' },
];

/** Bottom navigation shown on the main sections. */
export function tabBar(active) {
  return h(
    'nav.tab-bar',
    { 'aria-label': 'Main' },
    TABS.map((t) =>
      h(
        'a.tab',
        { href: `#/${t.path}`, 'aria-current': t.id === active ? 'page' : null },
        h('span', { html: icon(t.ic) }),
        h('span.tab-label', {}, t.label),
      ),
    ),
  );
}
