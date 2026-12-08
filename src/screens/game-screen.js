import { h } from '../utils/dom.js';
import { icon } from '../components/icons.js';
import { BoardView, boardToMap } from '../components/board.js';
import { MoveList } from '../components/move-list.js';
import { PlayerBar } from '../components/player-bar.js';
import { showModal, confirmDialog, toast } from '../components/modal.js';
import { ChessGame } from '../chess/game.js';
import { ChessClock } from '../chess/clock.js';
import { materialSummary, RESULT_REASONS } from '../chess/rules.js';
import { AIPlayer } from '../engine/ai-player.js';
import { getEngine } from '../engine/worker-transport.js';
import { getLevel } from '../engine/levels.js';
import { getSettings, onSettingsChange, animMs, boardOptions } from '../services/settings.js';
import { playSound, soundForMove, haptic, unlockAudio } from '../services/sound.js';
import * as store from '../services/storage.js';
import { navigate } from '../router.js';
import { markActive } from '../services/progress.js';

const AVATAR_ENGINE = icon('cpu');
const AVATAR_W = '<span class="dot-w"></span>';
const AVATAR_B = '<span class="dot-b"></span>';
const other = (c) => (c === 'w' ? 'b' : 'w');
const LANDSCAPE = window.matchMedia('(orientation: landscape) and (min-aspect-ratio: 5/4)');

/** Create a fresh in-progress game record and open it. */
export function startNewGame(config) {
  const cfg = { ...config, id: store.newId(), createdAt: Date.now() };
  if (cfg.mode === 'ai' && cfg.playerColor === 'random') cfg.playerColor = Math.random() < 0.5 ? 'w' : 'b';
  store.setCurrent({ config: cfg, sans: [], clock: null, result: null, hints: 0 });
  navigate('game');
}

export function mountGame(root) {
  const saved = store.getCurrent();
  if (!saved) {
    navigate('');
    return () => {};
  }
  const session = new GameScreen(root, saved);
  return () => session.destroy();
}

class GameScreen {
  constructor(root, saved) {
    this.cfg = saved.config;
    this.hints = saved.hints || 0;
    this.destroyed = false;
    this.aiToken = 0;
    this.viewPly = null; // null = live position
    this.lowTimeWarned = { w: false, b: false };

    // Rebuild game state from the saved move list.
    try {
      this.game = ChessGame.fromSan(saved.sans);
    } catch {
      this.game = new ChessGame();
    }
    if (saved.result) this.game.result = saved.result;

    if (this.cfg.tc) {
      this.clock = saved.clock
        ? ChessClock.fromJSON(saved.clock)
        : new ChessClock({ initialMs: this.cfg.tc.initial * 60_000, incrementMs: this.cfg.tc.increment * 1000 });
    }

    this.isAI = this.cfg.mode === 'ai';
    this.human = this.isAI ? this.cfg.playerColor : null;
    this.aiColor = this.isAI ? other(this.human) : null;
    if (this.isAI) this.ai = new AIPlayer(getEngine(), { level: this.cfg.level });

    this.build(root);
    this.render({ animate: false });

    this.tick = setInterval(() => this.onTick(), 100);
    this.onVisibility = () => {
      if (!this.clock || this.game.isOver) return;
      if (document.hidden) {
        this.clock.pause();
        this.persist();
      } else this.clock.resume();
    };
    document.addEventListener('visibilitychange', this.onVisibility);
    this.unsubSettings = onSettingsChange((s) => {
      this.board.set(boardOptions(s));
      this.el.classList.toggle('view3d', !!s.view3d);
      this.fitBoard();
      this.renderBars();
    });

    if (this.game.isOver) setTimeout(() => this.showResult(false), 300);
    else {
      if (saved.sans.length === 0) playSound('start');
      this.maybeAIMove();
    }
  }

  // ---------------- layout ----------------
  build(root) {
    const s = getSettings();
    const title = this.isAI ? `Stockfish · Level ${this.cfg.level}` : 'Pass & Play';
    const tcLabel = this.cfg.tc ? `${this.cfg.tc.initial}+${this.cfg.tc.increment}` : 'No clock';

    this.el = h(
      'div.screen.game-screen',
      {},
      h(
        'header.topbar',
        {},
        h('button.icon-btn', { 'aria-label': 'Home', onclick: () => navigate(''), html: icon('back') }),
        h('div.topbar-title', {}, h('div.t1', {}, title), h('div.t2', {}, `${getLevelName(this.cfg)}${tcLabel}`)),
        h('button.icon-btn', { 'aria-label': 'Settings', onclick: () => navigate('settings'), html: icon('settings') }),
      ),
    );

    const layout = h('div.game-layout');
    this.layout = layout;
    const boardArea = h('div.board-area');
    const top = h('div.bar-slot');
    this.slot = h('div.board-slot');
    const bottom = h('div.bar-slot');
    boardArea.append(top, this.slot, bottom);
    this.boardArea = boardArea;
    this.barSlots = [top, bottom];

    const orientation = this.isAI ? this.human : s.autoFlip ? this.game.turn() : 'w';
    this.board = new BoardView(this.slot, {
      orientation,
      ...boardOptions(s),
      movable: () => this.movableColor(),
      dests: (sq) => this.game.legalMovesFrom(sq),
      onMove: (from, to) => this.onUserMove(from, to),
      onSelect: () => {
        unlockAudio();
        this.board.setArrows([]);
      },
    });

    this.topBar = new PlayerBar(top, { name: '', color: 'b' });
    this.bottomBar = new PlayerBar(bottom, { name: '', color: 'w' });

    const panel = h('div.side-panel');
    this.status = h('div.status-line', { 'aria-live': 'polite' });
    const listWrap = h('div.movelist-wrap');
    this.moveList = new MoveList(listWrap, { onJump: (ply) => this.view(ply) });

    const nav = h(
      'div.nav-row',
      {},
      h('button.icon-btn', { 'aria-label': 'First move', onclick: () => this.view(0), html: icon('first') }),
      h('button.icon-btn', { 'aria-label': 'Previous move', onclick: () => this.step(-1), html: icon('prev') }),
      h('button.icon-btn', { 'aria-label': 'Next move', onclick: () => this.step(1), html: icon('next') }),
      h('button.icon-btn', { 'aria-label': 'Latest move', onclick: () => this.view(null), html: icon('last') }),
    );

    this.btn = {
      undo: this.actionBtn('undo', 'Undo', () => this.undo()),
      flip: this.actionBtn('flip', 'Flip', () => this.board.flip() || this.renderBars()),
      hint: this.isAI ? this.actionBtn('hint', 'Hint', () => this.hint()) : null,
      draw: this.isAI ? null : this.actionBtn('draw', 'Draw', () => this.offerDraw()),
      resign: this.actionBtn('flag', 'Resign', () => this.resign()),
      analyse: this.actionBtn('chart', 'Analyse', () => this.openAnalysis()),
      rematch: this.actionBtn('refresh', 'New game', () => this.rematch()),
    };
    const actions = h('div.action-row', {}, Object.values(this.btn).filter(Boolean));

    panel.append(this.status, listWrap, nav, actions);
    layout.append(boardArea, panel);
    this.el.append(layout);
    this.el.classList.toggle('view3d', !!s.view3d);
    root.append(this.el);

    // Size the board to the largest square that fits (multiple of 8 for crisp edges).
    this.ro = new ResizeObserver(() => this.fitBoard());
    this.ro.observe(boardArea);
    this.ro.observe(layout);

    this.onKey = (e) => {
      if (e.target.closest?.('input, textarea')) return;
      if (e.key === 'ArrowLeft') this.step(-1);
      else if (e.key === 'ArrowRight') this.step(1);
      else if (e.key === 'f') this.board.flip();
    };
    document.addEventListener('keydown', this.onKey);
  }

  actionBtn(ic, label, fn) {
    return h('button.action', { onclick: fn, 'aria-label': label }, h('span', { html: icon(ic) }), h('span.action-label', {}, label));
  }

  fitBoard() {
    // Largest board that fits, snapped to a multiple of 8 for crisp square edges.
    let w;
    let hgt;
    if (LANDSCAPE.matches) {
      // Board on the left; bars, moves and controls in a column on the right.
      const cs = getComputedStyle(this.layout);
      hgt = this.layout.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      w = this.layout.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 12 - 260;
    } else {
      w = this.boardArea.clientWidth;
      hgt = this.boardArea.clientHeight - this.barSlots.reduce((s, b) => s + b.offsetHeight, 0);
    }
    const aspect = this.board.o.view3d ? 958 / 1024 : 1; // 3D render is slightly wider than tall
    const size = Math.max(160, Math.floor(Math.min(w, hgt / aspect) / 8) * 8);
    this.el.style.setProperty('--board-size', `${size}px`);
    this.el.style.setProperty('--board-h', `${Math.round(size * aspect)}px`);
  }

  // ---------------- state helpers ----------------
  movableColor() {
    if (this.game.isOver || this.viewPly !== null) return null;
    if (this.isAI) return this.game.turn() === this.human && !this.thinking ? this.human : null;
    return this.game.turn();
  }

  persist() {
    store.setCurrent({
      config: this.cfg,
      sans: this.game.sanHistory(),
      clock: this.clock ? this.clock.toJSON() : null,
      result: this.game.result,
      hints: this.hints,
    });
  }

  // ---------------- moves ----------------
  async onUserMove(from, to) {
    if (!this.movableColor()) return;
    let promotion;
    if (this.game.isPromotionMove(from, to)) {
      if (getSettings().autoQueen) promotion = 'q';
      else {
        promotion = await this.board.promptPromotion(to, this.game.turn());
        if (!promotion) {
          this.render({ animate: true });
          return;
        }
      }
    }
    this.applyMove({ from, to, promotion });
  }

  applyMove(input, { animate = true } = {}) {
    const mover = this.game.turn();
    if (this.clock && this.game.ply > 0 && this.clock.flagged() === mover) return this.onFlag(mover);
    const mv = this.game.move(input);
    if (!mv) {
      playSound('illegal');
      this.render({ animate: true });
      return false;
    }
    if (this.clock && !this.game.isOver) {
      if (!this.clock.press(mover)) return this.onFlag(mover);
    }
    this.viewPly = null;
    playSound(soundForMove(mv));
    haptic();
    this.board.setArrows([]);
    this.render({ animate });
    this.persist();

    if (this.game.isOver) return this.finish();
    if (!this.isAI && getSettings().autoFlip) {
      setTimeout(() => {
        if (!this.destroyed) {
          this.board.set({ orientation: this.game.turn() });
          this.renderBars();
        }
      }, animMs() + 250);
    }
    this.maybeAIMove();
    return true;
  }

  async maybeAIMove() {
    if (!this.isAI || this.game.isOver || this.game.turn() !== this.aiColor) return;
    const token = ++this.aiToken;
    this.thinking = true;
    this.renderStatus();
    const started = performance.now();
    let mv = null;
    try {
      const engine = getEngine();
      if (!this.engineReady) {
        this.status.textContent = 'Loading Stockfish…';
        await engine.ready;
        this.engineReady = true;
      }
      mv = await this.ai.chooseMove(this.game.fen(), {
        remainingMs: this.clock ? this.clock.get(this.aiColor) : undefined,
        incrementMs: this.clock ? this.clock.incrementMs : 0,
      });
    } catch (err) {
      console.error(err);
      if (token === this.aiToken) {
        this.thinking = false;
        this.renderStatus();
        toast('The engine failed to respond. Tap Undo or start a new game.');
      }
      return;
    }
    // A short, natural pause so instant replies don't feel jarring.
    const minDelay = this.clock ? 150 : 450;
    const wait = minDelay - (performance.now() - started);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    if (token !== this.aiToken || this.destroyed) return;
    this.thinking = false;
    if (mv) this.applyMove(mv);
  }

  cancelAI() {
    this.aiToken++;
    if (this.thinking) getEngine().stop();
    this.thinking = false;
  }

  // ---------------- actions ----------------
  undo() {
    const r = this.game.result;
    if (r && ['timeout', 'timeoutVsInsufficient', 'resign', 'agreement'].includes(r.reason)) {
      toast('This game is finished.');
      return;
    }
    if (this.game.ply === 0) return;
    this.cancelAI();
    if (this.isAI) {
      // Take back to the human's turn (the engine's reply and the human move).
      this.game.undo();
      while (this.game.ply > 0 && this.game.turn() !== this.human) this.game.undo();
      if (this.game.turn() !== this.human) {
        // Human is Black and only the engine's first move remains: let it replay.
        this.game.undo();
      }
    } else this.game.undo();

    if (this.clock) {
      if (this.game.ply === 0) this.clock.stop();
      else this.clock.startFor(this.game.turn());
    }
    this.viewPly = null;
    this.board.setArrows([]);
    this.render({ animate: true });
    this.persist();
    this.maybeAIMove();
  }

  async hint() {
    if (this.movableColor() !== this.human) return;
    this.btn.hint.disabled = true;
    try {
      const fen = this.game.fen();
      const mv = await this.ai.hint(fen);
      if (mv && this.game.fen() === fen) {
        this.hints++;
        this.board.setArrows([{ from: mv.from, to: mv.to, color: 'hint' }]);
        this.persist();
      }
    } finally {
      this.btn.hint.disabled = false;
    }
  }

  async resign() {
    if (this.game.isOver) return;
    const who = this.isAI ? this.human : this.game.turn();
    if (getSettings().confirmResign) {
      const ok = await confirmDialog({
        title: 'Resign this game?',
        body: this.isAI ? 'Stockfish will be awarded the win.' : `${who === 'w' ? 'White' : 'Black'} resigns.`,
        okLabel: 'Resign',
        danger: true,
      });
      if (!ok || this.game.isOver) return;
    }
    this.cancelAI();
    this.game.resign(who);
    this.finish();
  }

  async offerDraw() {
    if (this.game.isOver) return;
    const ok = await confirmDialog({
      title: 'Agree to a draw?',
      body: 'Both players should agree before confirming.',
      okLabel: 'Draw',
    });
    if (!ok || this.game.isOver) return;
    this.game.agreeDraw();
    this.finish();
  }

  rematch() {
    const go = () => {
      const { mode, level, tc, playerColor, randomColor } = this.cfg;
      startNewGame({ mode, level, tc, playerColor: randomColor ? 'random' : playerColor, randomColor });
    };
    if (this.game.isOver || this.game.ply === 0) return go();
    confirmDialog({ title: 'Start a new game?', body: 'The current game will be abandoned.', okLabel: 'New game' }).then(
      (ok) => ok && go(),
    );
  }

  openAnalysis() {
    if (!this.game.isOver) {
      toast('Analysis is available when the game ends.');
      return;
    }
    navigate(`analysis/${this.cfg.id}`);
  }

  onFlag(color) {
    this.game.flag(color);
    this.render({ animate: false });
    this.finish();
    return false;
  }

  finish() {
    this.cancelAI();
    this.clock?.stop();
    this.render({ animate: true });
    this.persist();
    store.saveGame({
      id: this.cfg.id,
      mode: this.cfg.mode,
      level: this.cfg.level,
      playerColor: this.human,
      tc: this.cfg.tc,
      sans: this.game.sanHistory(),
      result: this.game.result,
      createdAt: this.cfg.createdAt,
      endedAt: Date.now(),
      hints: this.hints,
    });
    markActive();
    const w = this.game.result.winner;
    playSound(!w ? 'draw' : this.isAI ? (w === this.human ? 'win' : 'loss') : 'win');
    setTimeout(() => this.showResult(true), animMs() + 350);
  }

  showResult() {
    if (this.destroyed) return;
    const r = this.game.result;
    const { title, tone } = resultTitle(r, this.isAI ? this.human : null);
    const body = h(
      'div.result',
      {},
      h(`div.result-badge.${tone}`, {}, r.winner ? (r.winner === 'w' ? '1 – 0' : '0 – 1') : '½ – ½'),
      h('p.result-reason', {}, RESULT_REASONS[r.reason] || ''),
      h('p.result-meta', {}, `${Math.ceil(this.game.ply / 2)} moves${this.hints ? ` · ${this.hints} hint${this.hints > 1 ? 's' : ''}` : ''}`),
    );
    showModal({
      title,
      body,
      className: 'result-sheet',
      actions: [
        { label: 'View board', kind: 'ghost' },
        { label: 'Analyse', kind: 'ghost', onClick: () => this.openAnalysis() },
        { label: 'Rematch', kind: 'primary', onClick: () => this.rematch() },
      ],
    });
  }

  // ---------------- history navigation ----------------
  view(ply) {
    if (ply !== null && (ply < 0 || ply >= this.game.ply)) ply = null;
    if (ply === this.viewPly) return;
    this.viewPly = ply;
    this.render({ animate: true });
  }

  step(d) {
    const cur = this.viewPly ?? this.game.ply;
    const next = cur + d;
    if (next < 0 || next > this.game.ply) return;
    this.view(next === this.game.ply ? null : next);
    playSound('move');
  }

  // ---------------- rendering ----------------
  render({ animate = true } = {}) {
    const ply = this.viewPly ?? this.game.ply;
    const pos = this.game.positionAt(ply);
    const mv = ply > 0 ? this.game.moves[ply - 1] : null;
    let check = null;
    if (pos.inCheck()) {
      const k = pos.findPiece({ type: 'k', color: pos.turn() })[0];
      check = k || null;
    }
    this.board.setPosition(boardToMap(pos.board()), {
      lastMove: mv ? { from: mv.from, to: mv.to } : null,
      check,
      animate,
    });
    this.board.el.classList.toggle('viewing-history', this.viewPly !== null);
    this.moveList.render(this.game.sanHistory(), ply);
    this.renderBars(pos);
    this.renderStatus();
  }

  renderBars(pos = this.game.positionAt(this.viewPly ?? this.game.ply)) {
    const bottomColor = this.board.o.orientation;
    const topColor = other(bottomColor);
    const label = (c) => {
      if (this.isAI) {
        return c === this.human
          ? ['You', c === 'w' ? 'White' : 'Black', c === 'w' ? AVATAR_W : AVATAR_B]
          : ['Stockfish', `Level ${this.cfg.level} · ${getLevel(this.cfg.level).name}`, AVATAR_ENGINE];
      }
      return [c === 'w' ? 'White' : 'Black', '', c === 'w' ? AVATAR_W : AVATAR_B];
    };
    const { captured, balance } = materialSummary(pos);
    for (const [bar, c] of [
      [this.topBar, topColor],
      [this.bottomBar, bottomColor],
    ]) {
      const [name, sub, av] = label(c);
      bar.setColor(c);
      bar.setName(name, sub);
      bar.avatar.innerHTML = av;
      bar.setCaptured(captured[c], c === 'w' ? balance : -balance);
      bar.setTurn(!this.game.isOver && this.game.turn() === c);
      bar.setThinking(this.thinking && c === this.aiColor);
    }
    this.renderClocks();
  }

  renderClocks() {
    for (const bar of [this.topBar, this.bottomBar]) {
      if (!this.clock) bar.setClock(0, { visible: false });
      else bar.setClock(this.clock.get(bar.color), { active: this.clock.active === bar.color && !this.game.isOver });
    }
  }

  renderStatus() {
    const g = this.game;
    let text;
    if (g.isOver) {
      text = `${resultTitle(g.result, this.human).title} · ${RESULT_REASONS[g.result.reason]}`;
    } else if (this.viewPly !== null) {
      text = `Viewing move ${Math.ceil(this.viewPly / 2) || 0} — tap ▸▸ to return`;
    } else if (this.thinking) {
      text = 'Stockfish is thinking…';
    } else {
      const side = g.turn() === 'w' ? 'White' : 'Black';
      text = this.isAI ? (g.turn() === this.human ? 'Your move' : `${side} to move`) : `${side} to move`;
      if (g.inCheck()) text += ' · Check!';
    }
    this.status.textContent = text;
    this.status.classList.toggle('is-check', !g.isOver && g.inCheck());

    const live = this.viewPly === null;
    const canUndo =
      g.ply > 0 && !(g.result && ['timeout', 'timeoutVsInsufficient', 'resign', 'agreement'].includes(g.result.reason));
    this.btn.undo.disabled = !canUndo;
    if (this.btn.hint) this.btn.hint.disabled = g.isOver || !live || g.turn() !== this.human || this.thinking;
    this.btn.resign.hidden = g.isOver;
    if (this.btn.draw) this.btn.draw.hidden = g.isOver;
    if (this.btn.hint) this.btn.hint.hidden = g.isOver;
    this.btn.analyse.hidden = !g.isOver;
    this.btn.rematch.hidden = !g.isOver;
    this.topBar.setThinking(this.thinking && this.topBar.color === this.aiColor);
    this.bottomBar.setThinking(this.thinking && this.bottomBar.color === this.aiColor);
  }

  onTick() {
    if (!this.clock || this.game.isOver) return;
    this.renderClocks();
    const flagged = this.clock.flagged();
    if (flagged) {
      this.cancelAI();
      this.onFlag(flagged);
      return;
    }
    const a = this.clock.active;
    if (a && !this.lowTimeWarned[a] && this.clock.get(a) < 10_000 && this.clock.initialMs >= 60_000) {
      this.lowTimeWarned[a] = true;
      if (!this.isAI || a === this.human) playSound('lowtime');
    }
  }

  destroy() {
    this.destroyed = true;
    this.cancelAI();
    if (this.clock && !this.game.isOver) this.clock.pause();
    this.persist();
    clearInterval(this.tick);
    this.ro?.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibility);
    document.removeEventListener('keydown', this.onKey);
    this.unsubSettings?.();
    document.querySelectorAll('.modal-root').forEach((m) => m.remove());
    this.el.remove();
  }
}

function getLevelName(cfg) {
  return cfg.mode === 'ai' ? `${getLevel(cfg.level).name} · ` : '';
}

export function resultTitle(r, human) {
  if (!r) return { title: '', tone: 'draw' };
  if (!r.winner) return { title: 'Draw', tone: 'draw' };
  if (human) return r.winner === human ? { title: 'You won!', tone: 'win' } : { title: 'Stockfish wins', tone: 'loss' };
  return { title: `${r.winner === 'w' ? 'White' : 'Black'} wins`, tone: 'win' };
}
