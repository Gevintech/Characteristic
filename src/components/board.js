import { pieceUrl, piece3dUrl, board3dUrl } from '../services/settings.js';

const FILES = 'abcdefgh';
const PROMO_PIECES = ['q', 'n', 'r', 'b'];

/** Convert a chess.js board() array to Map<square, 'wP'>. */
export function boardToMap(board) {
  const m = new Map();
  for (const row of board) for (const sq of row) if (sq) m.set(sq.square, sq.color + sq.type.toUpperCase());
  return m;
}

/**
 * Interactive chessboard view. Knows nothing about chess rules: the owner
 * supplies legal destinations and decides whether a move is accepted.
 *
 * Options:
 *  orientation 'w'|'b', pieceSet, theme, coords, showLegal, animMs,
 *  movable: () => 'w'|'b'|'both'|null      which colour may be moved now
 *  dests:   (square) => [{to, captured?}]  legal targets for a square
 *  onMove:  (from, to) => void             user completed a move gesture
 *  onSelect:(square) => void               a piece was picked up
 */
export class BoardView {
  constructor(container, opts = {}) {
    this.o = {
      orientation: 'w',
      pieceSet: 'celtic',
      theme: 'wood',
      view3d: false,
      board3d: 'light-wood',
      pieceSet3d: 'wood',
      coords: true,
      showLegal: true,
      animMs: 220,
      movable: () => null,
      dests: () => [],
      onMove: () => {},
      onSelect: () => {},
      ...opts,
    };
    this.position = new Map();
    this.pieceEls = new Map();
    this.selected = null;
    this.destList = [];
    this.lastMove = null;
    this.check = null;
    this.arrows = [];
    this.drag = null;
    this.hover = null;
    this.skipAnimTo = null;
    this.promo = null;

    this.el = document.createElement('div');
    this.el.className = 'board';
    this.el.setAttribute('role', 'grid');
    this.el.setAttribute('aria-label', 'Chessboard');
    this.el.innerHTML = `
      <div class="board-grid">
        <div class="board-squares"></div>
        <div class="board-marks"></div>
        <div class="board-pieces"></div>
        <svg class="board-arrows" viewBox="0 0 8 8" preserveAspectRatio="none"></svg>
      </div>`;
    this.gridEl = this.el.querySelector('.board-grid');
    this.squaresEl = this.el.querySelector('.board-squares');
    this.marksEl = this.el.querySelector('.board-marks');
    this.piecesEl = this.el.querySelector('.board-pieces');
    this.arrowsEl = this.el.querySelector('.board-arrows');
    container.append(this.el);

    this._down = this._down.bind(this);
    this._move = this._move.bind(this);
    this._up = this._up.bind(this);
    this.el.addEventListener('pointerdown', this._down);
    this.el.addEventListener('pointermove', this._move);
    this.el.addEventListener('pointerup', this._up);
    this.el.addEventListener('pointercancel', () => this._cancelDrag());
    this.el.addEventListener('contextmenu', (e) => e.preventDefault());

    this.applyOptions();
  }

  // ---------- configuration ----------
  set(opts) {
    const reorient = opts.orientation && opts.orientation !== this.o.orientation;
    const reskin = ['pieceSet', 'pieceSet3d', 'view3d', 'orientation'].some((k) => k in opts && opts[k] !== this.o[k]);
    Object.assign(this.o, opts);
    this.applyOptions();
    if (reorient) {
      this._renderSquares();
      for (const [sq, el] of this.pieceEls) this._place(el, sq, false);
      this._renderMarks();
      this._renderArrows();
    }
    if (reskin) for (const el of this.pieceEls.values()) this._skin(el);
  }

  applyOptions() {
    this.el.dataset.theme = this.o.theme;
    this.el.classList.toggle('is3d', !!this.o.view3d);
    this.el.style.backgroundImage = this.o.view3d ? `url(${board3dUrl(this.o.board3d)})` : '';
    this.el.classList.toggle('no-coords', !this.o.coords || !!this.o.view3d);
    this.el.style.setProperty('--anim', `${this.o.animMs}ms`);
    this._renderSquares();
  }

  /** Apply the flat or 3D sprite for a piece element. */
  _skin(el) {
    const code = el.dataset.piece;
    if (this.o.view3d) {
      // Seen from Black's side, mirrored knights/bishops look natural.
      const mirror = this.o.orientation === 'b' && (code[1] === 'N' || code[1] === 'B');
      el.style.setProperty('--img', `url(${piece3dUrl(this.o.pieceSet3d, code, mirror)})`);
    } else {
      el.style.setProperty('--img', `url(${pieceUrl(this.o.pieceSet, code)})`);
    }
  }

  flip() {
    this.set({ orientation: this.o.orientation === 'w' ? 'b' : 'w' });
  }

  // ---------- geometry ----------
  _xy(sq) {
    const f = FILES.indexOf(sq[0]);
    const r = +sq[1] - 1;
    return this.o.orientation === 'w' ? [f, 7 - r] : [7 - f, r];
  }

  _sq(x, y) {
    if (x < 0 || x > 7 || y < 0 || y > 7) return null;
    return this.o.orientation === 'w' ? FILES[x] + (8 - y) : FILES[7 - x] + (y + 1);
  }

  _eventSquare(e) {
    const r = this.gridEl.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * 8);
    const y = Math.floor(((e.clientY - r.top) / r.height) * 8);
    return this._sq(x, y);
  }

  _place(el, sq, animate) {
    const [x, y] = this._xy(sq);
    el.classList.toggle('animating', !!animate && this.o.animMs > 0);
    el.style.transform = `translate(${x * 100}%, ${y * 100}%)`;
    el.style.zIndex = String(10 + y); // nearer rows overlap farther ones in 3D
  }

  // ---------- rendering ----------
  _renderSquares() {
    let html = '';
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const sq = this._sq(x, y);
        const light = (FILES.indexOf(sq[0]) + +sq[1]) % 2 === 1;
        let coords = '';
        if (x === 0) coords += `<span class="coord coord-rank">${sq[1]}</span>`;
        if (y === 7) coords += `<span class="coord coord-file">${sq[0]}</span>`;
        html += `<div class="sq ${light ? 'light' : 'dark'}" data-sq="${sq}">${coords}</div>`;
      }
    }
    this.squaresEl.innerHTML = html;
  }

  /**
   * Show a position. Pieces are matched to existing elements so that moves,
   * captures, castling, undo and history jumps all animate naturally.
   */
  setPosition(map, { lastMove = null, check = null, animate = true } = {}) {
    const prev = this.pieceEls;
    const next = new Map();
    const unmatchedNew = [];

    for (const [sq, code] of map) {
      const el = prev.get(sq);
      if (el && el.dataset.piece === code) {
        next.set(sq, el);
        prev.delete(sq);
      } else unmatchedNew.push([sq, code]);
    }

    const leftovers = [...prev.entries()];
    for (const [sq, code] of unmatchedNew) {
      // Reuse the nearest piece of the same kind that has left its square.
      let best = -1;
      let bestD = Infinity;
      const [tx, ty] = this._xy(sq);
      leftovers.forEach(([fsq, el], i) => {
        if (!el || el.dataset.piece !== code) return;
        const [fx, fy] = this._xy(fsq);
        const d = (fx - tx) ** 2 + (fy - ty) ** 2;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      });
      let el;
      if (best >= 0) {
        el = leftovers[best][1];
        leftovers[best][1] = null;
        const instant = !animate || this.skipAnimTo === sq;
        el.classList.remove('dragging');
        this._place(el, sq, !instant);
      } else {
        el = this._createPiece(code);
        this._place(el, sq, false);
        if (animate && this.o.animMs) el.classList.add('fade-in');
        this.piecesEl.append(el);
      }
      next.set(sq, el);
    }

    for (const [, el] of leftovers) {
      if (!el) continue;
      if (animate && this.o.animMs) {
        el.classList.add('fade-out');
        setTimeout(() => el.remove(), this.o.animMs);
      } else el.remove();
    }

    this.skipAnimTo = null;
    this.pieceEls = next;
    this.position = new Map(map);
    this.lastMove = lastMove;
    this.check = check;
    this.deselect(false);
    this._renderMarks();
  }

  _createPiece(code) {
    const el = document.createElement('div');
    el.className = 'piece';
    el.dataset.piece = code;
    this._skin(el);
    return el;
  }

  _mark(sq, cls) {
    const [x, y] = this._xy(sq);
    return `<div class="mark ${cls}" style="transform:translate(${x * 100}%,${y * 100}%)"></div>`;
  }

  _renderMarks() {
    let html = '';
    if (this.lastMove) {
      html += this._mark(this.lastMove.from, 'last');
      html += this._mark(this.lastMove.to, 'last');
    }
    if (this.check) html += this._mark(this.check, 'check');
    if (this.selected) html += this._mark(this.selected, 'selected');
    if (this.selected && this.o.showLegal) {
      for (const d of this.destList) html += this._mark(d.to, this.position.has(d.to) || d.captured ? 'dest capture' : 'dest');
    }
    if (this.hover && this.hover !== this.selected) html += this._mark(this.hover, 'hover');
    this.marksEl.innerHTML = html;
  }

  setArrows(arrows = []) {
    this.arrows = arrows;
    this._renderArrows();
  }

  _renderArrows() {
    const c = (sq) => {
      const [x, y] = this._xy(sq);
      return [x + 0.5, y + 0.5];
    };
    this.arrowsEl.innerHTML = this.arrows
      .map(({ from, to, color = 'good' }) => {
        const [x1, y1] = c(from);
        const [x2, y2] = c(to);
        const len = Math.hypot(x2 - x1, y2 - y1);
        const ux = (x2 - x1) / len;
        const uy = (y2 - y1) / len;
        const hx = x2 - ux * 0.32;
        const hy = y2 - uy * 0.32;
        const px = -uy * 0.2;
        const py = ux * 0.2;
        return `<g class="arrow arrow-${color}">
          <line x1="${x1 + ux * 0.2}" y1="${y1 + uy * 0.2}" x2="${hx}" y2="${hy}" stroke-width="0.16" stroke-linecap="round"/>
          <polygon points="${x2},${y2} ${hx + px},${hy + py} ${hx - px},${hy - py}"/></g>`;
      })
      .join('');
  }

  // ---------- selection & input ----------
  select(sq) {
    this.selected = sq;
    this.destList = this.o.dests(sq) || [];
    this._renderMarks();
    this.o.onSelect(sq);
  }

  deselect(render = true) {
    this.selected = null;
    this.destList = [];
    this.hover = null;
    if (render) this._renderMarks();
  }

  _canMovePiece(sq) {
    const code = this.position.get(sq);
    const movable = this.o.movable();
    if (!code || !movable) return false;
    return movable === 'both' || code[0] === movable;
  }

  _isDest(sq) {
    return this.destList.some((d) => d.to === sq);
  }

  _down(e) {
    if (this.promo || e.button > 0) return;
    const sq = this._eventSquare(e);
    if (!sq) return;
    e.preventDefault();

    if (this.selected && this._isDest(sq)) {
      const from = this.selected;
      this.deselect();
      this.o.onMove(from, sq);
      return;
    }
    if (this._canMovePiece(sq)) {
      const wasSelected = this.selected === sq;
      this.select(sq);
      const el = this.pieceEls.get(sq);
      this.drag = { sq, el, x: e.clientX, y: e.clientY, active: false, wasSelected, id: e.pointerId };
      try {
        this.el.setPointerCapture(e.pointerId);
      } catch {
        /* capture unsupported (synthetic events) */
      }
      return;
    }
    this.deselect();
  }

  _move(e) {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    if (!d.active) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) return;
      d.active = true;
      d.el.classList.remove('animating');
      d.el.classList.add('dragging');
    }
    const r = this.gridEl.getBoundingClientRect();
    const sw = r.width / 8;
    const sh = r.height / 8;
    const lift = e.pointerType === 'touch' ? sh * 0.35 : 0;
    const px = e.clientX - r.left - sw / 2;
    const py = e.clientY - r.top - sh / 2 - lift;
    d.el.style.transform = `translate(${px}px, ${py}px)`;
    d.el.style.zIndex = '100';
    const sq = this._sq(Math.floor((e.clientX - r.left) / sw), Math.floor((e.clientY - r.top - lift) / sh));
    if (sq !== this.hover) {
      this.hover = sq;
      this._renderMarks();
    }
  }

  _up(e) {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    this.drag = null;
    if (!d.active) {
      if (d.wasSelected) this.deselect(); // second tap on the same piece
      return;
    }
    const r = this.gridEl.getBoundingClientRect();
    const sw = r.width / 8;
    const sh = r.height / 8;
    const lift = e.pointerType === 'touch' ? sh * 0.35 : 0;
    const target = this._sq(Math.floor((e.clientX - r.left) / sw), Math.floor((e.clientY - r.top - lift) / sh));
    d.el.classList.remove('dragging');
    this.hover = null;
    if (target && target !== d.sq && this._isDest(target)) {
      this.skipAnimTo = target;
      this.deselect();
      this.o.onMove(d.sq, target);
      // If the owner rejected the move, the piece goes home.
      if (this.pieceEls.get(d.sq) === d.el) this._place(d.el, d.sq, true);
    } else {
      this._place(d.el, d.sq, true);
      if (target !== d.sq) this.deselect();
      else this._renderMarks();
    }
  }

  _cancelDrag() {
    if (!this.drag) return;
    const d = this.drag;
    this.drag = null;
    d.el.classList.remove('dragging');
    this._place(d.el, d.sq, true);
    this.deselect();
  }

  /** Ask the user which piece to promote to. Resolves 'q'|'r'|'b'|'n' or null. */
  promptPromotion(to, color) {
    return new Promise((resolve) => {
      const [x, y] = this._xy(to);
      const down = y === 7; // picker grows away from the board edge
      const wrap = document.createElement('div');
      wrap.className = 'promo-overlay';
      PROMO_PIECES.forEach((p, i) => {
        const b = document.createElement('button');
        b.className = 'promo-choice';
        b.setAttribute('aria-label', { q: 'Queen', n: 'Knight', r: 'Rook', b: 'Bishop' }[p]);
        b.style.transform = `translate(${x * 100}%, ${(down ? y - i : y + i) * 100}%)`;
        b.style.backgroundImage = `url(${this.o.view3d ? piece3dUrl(this.o.pieceSet3d, color + p.toUpperCase()) : pieceUrl(this.o.pieceSet, color + p.toUpperCase())})`;
        b.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          e.preventDefault();
          done(p);
        });
        wrap.append(b);
      });
      wrap.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        done(null);
      });
      const done = (v) => {
        wrap.remove();
        this.promo = null;
        resolve(v);
      };
      this.promo = wrap;
      this.gridEl.append(wrap);
    });
  }

  destroy() {
    this.el.remove();
  }
}
