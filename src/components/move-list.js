import { h, clear } from '../utils/dom.js';

const TAG_SYMBOL = { inaccuracy: '?!', mistake: '?', blunder: '??' };

/**
 * Move list. `layout: 'strip'` is a horizontal scroller for portrait phones,
 * 'table' is the two-column list used in landscape/analysis.
 */
export class MoveList {
  constructor(container, { onJump = () => {}, layout = 'strip' } = {}) {
    this.onJump = onJump;
    this.el = h(`div.movelist.movelist-${layout}`, { role: 'list', 'aria-label': 'Moves' });
    container.append(this.el);
  }

  render(sans, current, tags = []) {
    clear(this.el);
    if (!sans.length) {
      this.el.append(h('span.movelist-empty', {}, 'Moves will appear here'));
      return;
    }
    let active = null;
    for (let i = 0; i < sans.length; i += 2) {
      const row = h('div.move-row', { role: 'listitem' }, h('span.move-no', {}, `${i / 2 + 1}.`));
      for (const j of [i, i + 1]) {
        if (j >= sans.length) break;
        const tag = tags[j];
        const b = h(
          `button.move${tag ? '.tag-' + tag : ''}`,
          { onclick: () => this.onJump(j + 1), 'aria-current': current === j + 1 ? 'true' : null },
          sans[j],
          tag ? h('span.move-tag', {}, TAG_SYMBOL[tag]) : null,
        );
        if (current === j + 1) active = b;
        row.append(b);
      }
      this.el.append(row);
    }
    const target = active || this.el.lastElementChild;
    requestAnimationFrame(() => target?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }));
  }
}
