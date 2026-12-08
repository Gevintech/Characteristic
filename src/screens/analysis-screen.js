import { h } from '../utils/dom.js';
import { icon } from '../components/icons.js';
import { BoardView, boardToMap } from '../components/board.js';
import { MoveList } from '../components/move-list.js';
import { toast } from '../components/modal.js';
import { ChessGame } from '../chess/game.js';
import { RESULT_REASONS } from '../chess/rules.js';
import { analyseGame, formatEval, winPercent } from '../engine/analysis.js';
import { getEngine } from '../engine/worker-transport.js';
import { getLevel } from '../engine/levels.js';
import { getSettings, boardOptions } from '../services/settings.js';
import { playSound, soundForMove } from '../services/sound.js';
import * as store from '../services/storage.js';
import { navigate } from '../router.js';
import { resultTitle } from './game-screen.js';

const ANALYSIS_VERSION = 1;

export function mountAnalysis(root, { id }) {
  const rec = store.getGame(id);
  if (!rec) {
    navigate('');
    return;
  }
  const game = ChessGame.fromSan(rec.sans);
  game.result = rec.result;
  const s = getSettings();
  let ply = game.ply;
  let analysis = rec.analysis?.v === ANALYSIS_VERSION ? rec.analysis : null;
  const abort = new AbortController();

  const opp = rec.mode === 'ai' ? `Stockfish Lv ${rec.level} (${getLevel(rec.level).name})` : 'Pass & play';
  const { title } = resultTitle(rec.result, rec.mode === 'ai' ? rec.playerColor : null);

  const el = h(
    'div.screen.analysis',
    {},
    h(
      'header.topbar',
      {},
      h('button.icon-btn', { 'aria-label': 'Back', onclick: () => (history.length > 1 ? history.back() : navigate('')), html: icon('back') }),
      h('div.topbar-title', {}, h('div.t1', {}, 'Game review'), h('div.t2', {}, `${title} · ${RESULT_REASONS[rec.result?.reason] || ''} · ${opp}`)),
      h('button.icon-btn', { 'aria-label': 'Copy PGN', onclick: () => copyPgn(), html: icon('share') }),
    ),
  );

  const layout = h('div.analysis-layout');
  const boardCol = h('div.analysis-board');
  const evalBar = h('div.eval-bar', {}, h('div.eval-fill'), h('span.eval-text'));
  const slot = h('div.analysis-slot');
  boardCol.append(evalBar, slot);

  const board = new BoardView(slot, {
    ...boardOptions(s),
    orientation: rec.mode === 'ai' ? rec.playerColor : 'w',
  });
  if (s.view3d) el.classList.add('view3d');

  const panel = h('div.analysis-panel');
  const graph = h('div.eval-graph', { 'aria-label': 'Evaluation graph' });
  const progress = h('div.progress', { hidden: true }, h('div.progress-fill'), h('span.progress-text'));
  const summary = h('div.summary');
  const bestLine = h('div.best-line');
  const listWrap = h('div.movelist-wrap.tall');
  const moveList = new MoveList(listWrap, { layout: 'table', onJump: (p) => go(p) });
  const nav = h(
    'div.nav-row',
    {},
    h('button.icon-btn', { 'aria-label': 'First move', onclick: () => go(0), html: icon('first') }),
    h('button.icon-btn', { 'aria-label': 'Previous move', onclick: () => go(ply - 1, true), html: icon('prev') }),
    h('button.icon-btn', { 'aria-label': 'Next move', onclick: () => go(ply + 1, true), html: icon('next') }),
    h('button.icon-btn', { 'aria-label': 'Last move', onclick: () => go(game.ply), html: icon('last') }),
    h('button.icon-btn', { 'aria-label': 'Flip board', onclick: () => board.flip(), html: icon('flip') }),
  );
  const runBtn = h('button.btn.btn-primary.btn-block', { onclick: () => run() }, 'Analyse with Stockfish');
  panel.append(progress, graph, summary, bestLine, nav, listWrap, runBtn);
  layout.append(boardCol, panel);
  el.append(layout);
  root.append(el);

  function go(p, sound = false) {
    p = Math.max(0, Math.min(game.ply, p));
    if (p === ply && sound) return;
    ply = p;
    const pos = game.positionAt(ply);
    const mv = ply ? game.moves[ply - 1] : null;
    const check = pos.inCheck() ? pos.findPiece({ type: 'k', color: pos.turn() })[0] : null;
    board.setPosition(boardToMap(pos.board()), { lastMove: mv && { from: mv.from, to: mv.to }, check, animate: true });
    if (sound && mv) playSound(soundForMove(mv));
    renderInfo();
  }

  function renderInfo() {
    moveList.render(game.sanHistory(), ply, analysis ? analysis.moves.map((m) => m.tag) : []);
    if (!analysis) {
      evalBar.hidden = true;
      bestLine.textContent = '';
      board.setArrows([]);
      return;
    }
    evalBar.hidden = false;
    const e = analysis.evals[ply];
    const pct = winPercent(e.cp);
    const whiteBottom = board.o.orientation === 'w';
    evalBar.querySelector('.eval-fill').style.height = `${whiteBottom ? pct : 100 - pct}%`;
    evalBar.classList.toggle('flipped', !whiteBottom);
    evalBar.querySelector('.eval-text').textContent = formatEval(e.cp, e.mate);

    const arrows = [];
    const best = analysis.moves[ply]; // advice for the move to be played from this position
    const playedHere = analysis.moves[ply - 1];
    if (best?.best && ply < game.ply) arrows.push({ from: best.best.from, to: best.best.to, color: 'good' });
    board.setArrows(arrows);

    bestLine.replaceChildren();
    if (playedHere) {
      const tagText = playedHere.tag ? ` is ${article(playedHere.tag)} ${playedHere.tag}` : playedHere.playedBest ? ' was the engine’s top choice' : '';
      bestLine.append(
        h('span', {}, h('strong', {}, `${Math.ceil(ply / 2)}${playedHere.mover === 'w' ? '.' : '…'} ${playedHere.san}`), tagText),
        playedHere.tag && playedHere.bestSan ? h('span.muted', {}, ` · Best was ${playedHere.bestSan}`) : null,
      );
    } else bestLine.append(h('span.muted', {}, 'Starting position'));
    drawGraph();
  }

  function drawGraph() {
    const n = analysis.evals.length;
    const W = 300;
    const H = 64;
    const pts = analysis.evals.map((e, i) => [(i / Math.max(1, n - 1)) * W, H - (winPercent(e.cp) / 100) * H]);
    const line = pts.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ');
    const area = `0,${H} ${line} ${W},${H}`;
    const cx = (ply / Math.max(1, n - 1)) * W;
    const marks = analysis.moves
      .map((m, i) => (m.tag === 'blunder' || m.tag === 'mistake' ? `<circle class="g-${m.tag}" cx="${pts[i + 1][0]}" cy="${pts[i + 1][1]}" r="2.6"/>` : ''))
      .join('');
    graph.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
      <rect width="${W}" height="${H}" class="g-bg"/>
      <polygon points="${area}" class="g-area"/>
      <line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" class="g-mid"/>
      <polyline points="${line}" class="g-line"/>
      ${marks}
      <line x1="${cx}" x2="${cx}" y1="0" y2="${H}" class="g-cursor"/>
    </svg>`;
  }

  graph.addEventListener('pointerdown', (e) => {
    if (!analysis) return;
    const r = graph.getBoundingClientRect();
    go(Math.round(((e.clientX - r.left) / r.width) * game.ply));
  });

  function renderSummary() {
    if (!analysis) {
      summary.replaceChildren();
      return;
    }
    const row = (c, label) => {
      const t = analysis.summary[c];
      return h(
        'div.sum-col',
        {},
        h('div.sum-name', {}, label),
        h('div.sum-acc', {}, t.accuracy == null ? '—' : `${t.accuracy}%`),
        h('div.sum-label', {}, 'accuracy'),
        h('div.sum-tags', {}, h('span.tag-inaccuracy', {}, `${t.inaccuracy} ?!`), h('span.tag-mistake', {}, `${t.mistake} ?`), h('span.tag-blunder', {}, `${t.blunder} ??`)),
      );
    };
    const nameOf = (c) => (rec.mode === 'ai' ? (c === rec.playerColor ? 'You' : 'Stockfish') : c === 'w' ? 'White' : 'Black');
    summary.replaceChildren(row('w', nameOf('w')), row('b', nameOf('b')));
  }

  async function run() {
    runBtn.hidden = true;
    progress.hidden = false;
    const fill = progress.querySelector('.progress-fill');
    const text = progress.querySelector('.progress-text');
    text.textContent = 'Loading Stockfish…';
    try {
      const engine = getEngine();
      await engine.ready;
      const res = await analyseGame(engine, game.fens, game.sanHistory(), {
        depth: 12,
        movetime: 1200,
        signal: abort.signal,
        onProgress: (p) => {
          fill.style.width = `${Math.round(p * 100)}%`;
          text.textContent = `Analysing… ${Math.round(p * 100)}%`;
        },
      });
      analysis = { ...res, v: ANALYSIS_VERSION };
      store.updateGame(rec.id, { analysis });
      progress.hidden = true;
      renderSummary();
      renderInfo();
    } catch (err) {
      if (err.name === 'AbortError') return;
      console.error(err);
      progress.hidden = true;
      runBtn.hidden = false;
      toast('Analysis failed. Please try again.');
    }
  }

  async function copyPgn() {
    const pgn = game.pgn({
      White: rec.mode === 'ai' ? (rec.playerColor === 'w' ? 'Player' : `Stockfish Lv ${rec.level}`) : 'White',
      Black: rec.mode === 'ai' ? (rec.playerColor === 'b' ? 'Player' : `Stockfish Lv ${rec.level}`) : 'Black',
      Date: new Date(rec.createdAt).toISOString().slice(0, 10).replace(/-/g, '.'),
      TimeControl: rec.tc ? `${rec.tc.initial * 60}+${rec.tc.increment}` : '-',
    });
    try {
      await navigator.clipboard.writeText(pgn);
      toast('PGN copied to clipboard');
    } catch {
      toast('Could not access the clipboard');
    }
  }

  board.setPosition(boardToMap(game.positionAt(ply).board()), { animate: false });
  go(ply);
  renderSummary();
  if (analysis) runBtn.hidden = true;
  else run();

  const onKey = (e) => {
    if (e.key === 'ArrowLeft') go(ply - 1, true);
    if (e.key === 'ArrowRight') go(ply + 1, true);
  };
  document.addEventListener('keydown', onKey);

  return () => {
    abort.abort();
    getEngine().stop();
    document.removeEventListener('keydown', onKey);
  };
}

const article = (w) => (/^[aeiou]/.test(w) ? 'an' : 'a');
