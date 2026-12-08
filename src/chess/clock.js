/**
 * Fischer chess clock. Pure logic with an injectable time source so it is
 * deterministic in tests. Times are in milliseconds.
 *
 * Convention (same as most online sites): no clock runs before White's first
 * move; after each move the mover receives the increment and the opponent's
 * clock starts.
 */
export class ChessClock {
  constructor({ initialMs, incrementMs = 0, now = () => performance.now() }) {
    if (!(initialMs > 0)) throw new Error('initialMs must be positive');
    this.initialMs = initialMs;
    this.incrementMs = incrementMs;
    this.now = now;
    this.remaining = { w: initialMs, b: initialMs };
    this.active = null; // colour whose time is running
    this.since = 0; // timestamp when the active clock last started
    this.paused = false;
  }

  /** Remaining time for `color` right now (never negative). */
  get(color) {
    let t = this.remaining[color];
    if (this.active === color && !this.paused) t -= this.now() - this.since;
    return Math.max(0, t);
  }

  /** Colour whose flag has fallen, or null. */
  flagged() {
    if (this.active && this.get(this.active) <= 0) return this.active;
    return null;
  }

  /**
   * Record that `mover` completed a move. Deducts the elapsed time, adds the
   * increment (only if the mover's clock was running) and starts the
   * opponent's clock. Returns false if the mover had already flagged.
   */
  press(mover) {
    const next = mover === 'w' ? 'b' : 'w';
    if (this.active === mover) {
      const left = this.get(mover);
      if (left <= 0) {
        this.remaining[mover] = 0;
        return false;
      }
      this.remaining[mover] = left + this.incrementMs;
    }
    this.active = next;
    this.since = this.now();
    this.paused = false;
    return true;
  }

  /** Start a specific side's clock (used when resuming or after undo). */
  startFor(color) {
    this._commit();
    this.active = color;
    this.since = this.now();
    this.paused = false;
  }

  pause() {
    if (this.paused || !this.active) return;
    this._commit();
    this.paused = true;
  }

  resume() {
    if (!this.paused) return;
    this.paused = false;
    this.since = this.now();
  }

  stop() {
    this._commit();
    this.active = null;
  }

  _commit() {
    if (this.active && !this.paused) {
      this.remaining[this.active] = this.get(this.active);
      this.since = this.now();
    }
  }

  toJSON() {
    return {
      initialMs: this.initialMs,
      incrementMs: this.incrementMs,
      remaining: { w: this.get('w'), b: this.get('b') },
      active: this.active,
    };
  }

  static fromJSON(data, now) {
    const c = new ChessClock({ initialMs: data.initialMs, incrementMs: data.incrementMs, now });
    c.remaining = { ...data.remaining };
    c.active = data.active;
    c.since = c.now();
    return c;
  }
}

/** Format milliseconds the way chess clocks do: h:mm:ss, m:ss, or s.t under 20s. */
export function formatClock(ms) {
  const total = Math.max(0, ms);
  if (total < 20_000) {
    const s = Math.floor(total / 1000);
    const tenths = Math.floor((total % 1000) / 100);
    return `0:${String(s).padStart(2, '0')}.${tenths}`;
  }
  const secs = Math.ceil(total / 1000);
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${m}:${String(s).padStart(2, '0')}`;
}

/** Standard time controls, grouped by FIDE/online category. */
export const TIME_CONTROLS = [
  { id: '1+0', category: 'Bullet', initial: 1, increment: 0 },
  { id: '2+1', category: 'Bullet', initial: 2, increment: 1 },
  { id: '3+0', category: 'Blitz', initial: 3, increment: 0 },
  { id: '3+2', category: 'Blitz', initial: 3, increment: 2 },
  { id: '5+0', category: 'Blitz', initial: 5, increment: 0 },
  { id: '5+3', category: 'Blitz', initial: 5, increment: 3 },
  { id: '10+0', category: 'Rapid', initial: 10, increment: 0 },
  { id: '10+5', category: 'Rapid', initial: 10, increment: 5 },
  { id: '15+10', category: 'Rapid', initial: 15, increment: 10 },
  { id: '30+0', category: 'Classical', initial: 30, increment: 0 },
  { id: '30+20', category: 'Classical', initial: 30, increment: 20 },
];

/** Category for an arbitrary control using estimated duration (initial + 40 × increment). */
export function categorize(initialMin, incrementSec) {
  const est = initialMin * 60 + 40 * incrementSec;
  if (est < 180) return 'Bullet';
  if (est < 600) return 'Blitz';
  if (est < 1800) return 'Rapid';
  return 'Classical';
}
