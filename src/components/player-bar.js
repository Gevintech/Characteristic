import { h } from '../utils/dom.js';
import { pieceUrl, getSettings } from '../services/settings.js';
import { formatClock } from '../chess/clock.js';

const ORDER = ['q', 'r', 'b', 'n', 'p'];

/** Name, captured material, status line and clock for one side. */
export class PlayerBar {
  constructor(container, { name, sub = '', color, avatar = '' }) {
    this.color = color;
    this.avatar = h('div.avatar', { html: avatar });
    this.nameEl = h('div.player-name', {}, name);
    this.subEl = h('div.player-sub', {}, sub);
    this.capEl = h('div.captured');
    this.clockEl = h('div.clock', { hidden: true, 'aria-live': 'off' });
    this.el = h(
      'div.player-bar',
      {},
      this.avatar,
      h('div.player-info', {}, h('div.player-line', {}, this.nameEl, this.subEl), this.capEl),
      this.clockEl,
    );
    container.append(this.el);
  }

  setName(name, sub = '') {
    this.nameEl.textContent = name;
    this.subEl.textContent = sub;
  }

  setColor(color) {
    this.color = color;
  }

  /** `pieces` are opponent piece types this side captured; `balance` from this side's view. */
  setCaptured(pieces, balance) {
    const set = getSettings().pieceSet;
    const opp = this.color === 'w' ? 'b' : 'w';
    const sorted = [...pieces].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
    this.capEl.replaceChildren(
      ...sorted.map((t, i) =>
        h('img.cap', {
          src: pieceUrl(set, opp + t.toUpperCase()),
          alt: '',
          class: i > 0 && sorted[i - 1] !== t ? 'gap' : null,
        }),
      ),
      balance > 0 ? h('span.balance', {}, `+${balance}`) : '',
    );
  }

  setClock(ms, { active = false, visible = true } = {}) {
    this.clockEl.hidden = !visible;
    if (!visible) return;
    this.clockEl.textContent = formatClock(ms);
    this.clockEl.classList.toggle('active', active);
    this.clockEl.classList.toggle('low', ms < 20_000);
  }

  setTurn(on) {
    this.el.classList.toggle('to-move', on);
  }

  setThinking(on) {
    this.el.classList.toggle('thinking', on);
  }
}
