import { describe, it, expect } from 'vitest';
import { ChessClock, formatClock, categorize, TIME_CONTROLS } from '../../src/chess/clock.js';

function fakeTime() {
  let t = 0;
  return { now: () => t, advance: (ms) => (t += ms) };
}

describe('ChessClock', () => {
  it('does not run before White’s first move', () => {
    const time = fakeTime();
    const c = new ChessClock({ initialMs: 60_000, now: time.now });
    time.advance(5000);
    expect(c.get('w')).toBe(60_000);
    expect(c.get('b')).toBe(60_000);
  });

  it('runs only the side to move and switches on press', () => {
    const time = fakeTime();
    const c = new ChessClock({ initialMs: 60_000, now: time.now });
    c.press('w'); // White's first move: Black's clock starts
    time.advance(3000);
    expect(c.get('b')).toBe(57_000);
    expect(c.get('w')).toBe(60_000);
    c.press('b');
    time.advance(2000);
    expect(c.get('w')).toBe(58_000);
    expect(c.get('b')).toBe(57_000);
  });

  it('adds Fischer increment after each timed move', () => {
    const time = fakeTime();
    const c = new ChessClock({ initialMs: 180_000, incrementMs: 2000, now: time.now });
    c.press('w');
    time.advance(10_000);
    c.press('b');
    expect(c.get('b')).toBe(172_000);
    time.advance(1000);
    c.press('w');
    expect(c.get('w')).toBe(181_000);
  });

  it('detects a flag and refuses a late press', () => {
    const time = fakeTime();
    const c = new ChessClock({ initialMs: 1000, incrementMs: 5000, now: time.now });
    c.press('w');
    time.advance(1500);
    expect(c.flagged()).toBe('b');
    expect(c.get('b')).toBe(0);
    expect(c.press('b')).toBe(false); // no increment rescue after the flag
    expect(c.get('b')).toBe(0);
  });

  it('pause and resume freeze the running clock', () => {
    const time = fakeTime();
    const c = new ChessClock({ initialMs: 60_000, now: time.now });
    c.press('w');
    time.advance(1000);
    c.pause();
    time.advance(10_000);
    expect(c.get('b')).toBe(59_000);
    c.resume();
    time.advance(1000);
    expect(c.get('b')).toBe(58_000);
  });

  it('serialises and restores', () => {
    const time = fakeTime();
    const c = new ChessClock({ initialMs: 60_000, incrementMs: 1000, now: time.now });
    c.press('w');
    time.advance(4000);
    const r = ChessClock.fromJSON(JSON.parse(JSON.stringify(c)), time.now);
    expect(r.get('b')).toBe(56_000);
    expect(r.active).toBe('b');
    expect(r.incrementMs).toBe(1000);
  });

  it('startFor commits elapsed time before switching', () => {
    const time = fakeTime();
    const c = new ChessClock({ initialMs: 60_000, now: time.now });
    c.press('w');
    time.advance(2000);
    c.startFor('w'); // e.g. after an undo
    time.advance(1000);
    expect(c.get('b')).toBe(58_000);
    expect(c.get('w')).toBe(59_000);
  });
});

describe('formatClock', () => {
  it('formats minutes, hours and tenths', () => {
    expect(formatClock(300_000)).toBe('5:00');
    expect(formatClock(61_000)).toBe('1:01');
    expect(formatClock(3_600_000)).toBe('1:00:00');
    expect(formatClock(19_950)).toBe('0:19.9');
    expect(formatClock(-5)).toBe('0:00.0');
  });
});

describe('time control categories', () => {
  it('classifies presets consistently', () => {
    for (const tc of TIME_CONTROLS) expect(categorize(tc.initial, tc.increment)).toBe(tc.category);
  });
});
