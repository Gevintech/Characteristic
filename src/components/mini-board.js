import { Chess } from 'chess.js';
import { h } from '../utils/dom.js';
import { pieceUrl, getSettings } from '../services/settings.js';

/** Static, lightweight board thumbnail for cards and lists. */
export function miniBoard(fen, { orientation = 'w', lastMove = null } = {}) {
  const c = new Chess(fen);
  const set = getSettings().pieceSet;
  const grid = h('div.mini-board', { dataset: { theme: getSettings().boardTheme }, 'aria-hidden': 'true' });
  const rows = c.board();
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const r = orientation === 'w' ? y : 7 - y;
      const f = orientation === 'w' ? x : 7 - x;
      const sq = rows[r][f];
      const name = 'abcdefgh'[f] + (8 - r);
      const light = (f + (8 - r)) % 2 === 1;
      const hl = lastMove && (lastMove.from === name || lastMove.to === name);
      grid.append(
        h(`i.${light ? 'l' : 'd'}${hl ? '.hl' : ''}`, {}, sq ? h('img', { src: pieceUrl(set, sq.color + sq.type.toUpperCase()), alt: '', loading: 'lazy' }) : null),
      );
    }
  }
  return grid;
}

/** Final position of a recorded game. */
export function finalFen(sans) {
  const c = new Chess();
  let last = null;
  for (const s of sans) last = c.move(s);
  return { fen: c.fen(), lastMove: last && { from: last.from, to: last.to } };
}
