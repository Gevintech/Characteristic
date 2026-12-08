/**
 * Minimal UCI client for Stockfish. Transport-agnostic so the same code runs
 * against a browser Web Worker (worker-transport.js) or the Node build of
 * Stockfish in tests.
 *
 * A transport is { send(cmd: string), onLine(cb: (line) => void), terminate() }.
 * Searches are serialised: starting a new search stops the current one first.
 */
export class UciEngine {
  constructor(transport) {
    this.t = transport;
    this.waiters = [];
    this.infoListeners = new Set();
    this.queue = Promise.resolve();
    this.searching = false;
    this.options = {};
    this.t.onLine((line) => this._onLine(String(line)));
    this.ready = this._init();
  }

  _onLine(line) {
    if (line.startsWith('info')) for (const cb of this.infoListeners) cb(line);
    for (const w of [...this.waiters]) {
      if (w.test(line)) {
        this.waiters.splice(this.waiters.indexOf(w), 1);
        w.resolve(line);
      }
    }
  }

  _waitFor(test, timeoutMs = 30_000) {
    return new Promise((resolve, reject) => {
      const w = { test, resolve };
      this.waiters.push(w);
      if (timeoutMs) {
        setTimeout(() => {
          const i = this.waiters.indexOf(w);
          if (i >= 0) {
            this.waiters.splice(i, 1);
            reject(new Error('Engine timed out'));
          }
        }, timeoutMs);
      }
    });
  }

  async _init() {
    const ok = this._waitFor((l) => l === 'uciok', 60_000);
    this.t.send('uci');
    await ok;
    await this.isReady();
  }

  async isReady() {
    const r = this._waitFor((l) => l === 'readyok', 60_000);
    this.t.send('isready');
    await r;
  }

  /** Run `fn` after all previously queued engine work has finished. */
  _enqueue(fn) {
    const p = this.queue.then(fn, fn);
    this.queue = p.catch(() => {});
    return p;
  }

  /** Set UCI options (queued, never sent during a search). */
  setOptions(opts) {
    return this._enqueue(() => this._setOptions(opts));
  }

  async _setOptions(opts) {
    await this.ready;
    let changed = false;
    for (const [name, value] of Object.entries(opts)) {
      if (this.options[name] === value) continue;
      this.options[name] = value;
      this.t.send(`setoption name ${name} value ${value}`);
      changed = true;
    }
    if (changed) await this.isReady();
  }

  newGame() {
    return this._enqueue(async () => {
      await this.ready;
      this.t.send('ucinewgame');
      await this.isReady();
    });
  }

  /** Abort the running search (its promise resolves with the best move so far). */
  stop() {
    if (this.searching) this.t.send('stop');
  }

  /**
   * Search a position. Resolves with
   *   { bestmove, ponder, lines: [{ multipv, depth, score: {cp}|{mate}, pv: [] }] }
   * Scores are from the side-to-move's point of view (UCI convention).
   */
  search({ fen, depth, movetime, nodes, multipv = 1, onInfo } = {}) {
    const run = async () => {
      await this.ready;
      await this._setOptions({ MultiPV: multipv });
      const lines = new Map();
      const listener = (line) => {
        const info = parseInfo(line);
        if (!info || !info.pv) return;
        lines.set(info.multipv || 1, info);
        if (onInfo) onInfo(info);
      };
      this.infoListeners.add(listener);
      this.t.send(`position fen ${fen}`);
      const parts = ['go'];
      if (depth) parts.push('depth', depth);
      if (movetime) parts.push('movetime', Math.max(1, Math.round(movetime)));
      if (nodes) parts.push('nodes', nodes);
      if (parts.length === 1) parts.push('depth', 12);
      const done = this._waitFor((l) => l.startsWith('bestmove'), 0);
      this.searching = true;
      this.t.send(parts.join(' '));
      try {
        const bm = await done;
        const [, bestmove, , ponder] = bm.split(/\s+/);
        return {
          bestmove: bestmove === '(none)' ? null : bestmove,
          ponder: ponder || null,
          lines: [...lines.values()].sort((a, b) => a.multipv - b.multipv),
        };
      } finally {
        this.searching = false;
        this.infoListeners.delete(listener);
      }
    };
    // Serialise searches; a failed search must not block later ones.
    return this._enqueue(run);
  }

  terminate() {
    this.waiters = [];
    this.t.terminate();
  }
}

/** Parse a UCI "info" line into an object; returns null for non-search info. */
export function parseInfo(line) {
  if (!line.startsWith('info ') || !line.includes(' pv ')) return null;
  const tok = line.split(/\s+/);
  const out = { multipv: 1 };
  for (let i = 1; i < tok.length; i++) {
    const k = tok[i];
    if (k === 'depth') out.depth = +tok[++i];
    else if (k === 'seldepth') out.seldepth = +tok[++i];
    else if (k === 'multipv') out.multipv = +tok[++i];
    else if (k === 'nodes') out.nodes = +tok[++i];
    else if (k === 'score') {
      const type = tok[++i];
      const val = +tok[++i];
      out.score = type === 'mate' ? { mate: val } : { cp: val };
      if (tok[i + 1] === 'lowerbound' || tok[i + 1] === 'upperbound') out.bound = tok[++i];
    } else if (k === 'pv') {
      out.pv = tok.slice(i + 1);
      break;
    }
  }
  return out;
}

/** Convert a UCI move string (e2e4, e7e8q) into {from, to, promotion}. */
export function uciToMove(uci) {
  if (!uci || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return null;
  return { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined };
}
