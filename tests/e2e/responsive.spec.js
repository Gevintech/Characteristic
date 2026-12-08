import { test, expect } from '@playwright/test';
import { startLocalGame } from './helpers.js';

// Screen sizes of common (including budget) Android phones, portrait and landscape.
const SIZES = [
  { name: 'small 320x568', width: 320, height: 568 },
  { name: 'budget 360x640', width: 360, height: 640 },
  { name: 'common 360x780', width: 360, height: 780 },
  { name: 'large 412x915', width: 412, height: 915 },
  { name: 'tablet 800x1280', width: 800, height: 1280 },
  { name: 'landscape 780x360', width: 780, height: 360 },
  { name: 'landscape 915x412', width: 915, height: 412 },
];

for (const size of SIZES) {
  test(`game screen fits ${size.name}`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await startLocalGame(page, '5+0');
    const board = await page.locator('.game-screen .board').boundingBox();
    const grid = await page.locator('.game-screen .board-grid').boundingBox();
    // 3D render: squares are slightly wider than tall; 2D: exactly square.
    expect(grid.height / grid.width).toBeGreaterThan(0.85);
    expect(grid.height / grid.width).toBeLessThanOrEqual(1.001);
    expect(board.x).toBeGreaterThanOrEqual(0);
    expect(board.y).toBeGreaterThanOrEqual(0);
    expect(board.x + board.width).toBeLessThanOrEqual(size.width + 0.5);
    expect(board.y + board.height).toBeLessThanOrEqual(size.height + 0.5);
    // Board should use most of the short side of the screen.
    expect(board.width).toBeGreaterThan(Math.min(size.width, size.height) * 0.6);
    // Player bars must not overlap the board.
    const bars = await page.locator('.game-screen .player-bar').all();
    const top = await bars[0].boundingBox();
    const bottom = await bars[1].boundingBox();
    if (top.x + top.width <= board.x + 1 || top.x >= board.x + board.width - 1) {
      // landscape: bars sit beside the board
    } else {
      expect(top.y + top.height).toBeLessThanOrEqual(board.y + 1);
      expect(bottom.y).toBeGreaterThanOrEqual(board.y + board.height - 1);
    }

    // Both clocks and all action buttons are on-screen and tappable.
    for (const el of await page.locator('.game-screen .clock').all()) {
      const b = await el.boundingBox();
      expect(b.y + b.height).toBeLessThanOrEqual(size.height + 0.5);
    }
    for (const el of await page.locator('.action:visible, .nav-row .icon-btn:visible').all()) {
      const b = await el.boundingBox();
      expect(b.x + b.width, 'button inside viewport').toBeLessThanOrEqual(size.width + 0.5);
      expect(b.y + b.height).toBeLessThanOrEqual(size.height + 0.5);
      expect(b.height).toBeGreaterThanOrEqual(44); // touch target
    }
    // No horizontal page scroll.
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test('home and setup screens have no horizontal overflow on a 320px phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  for (const path of ['/', '/#/play', '/#/puzzles', '/#/learn', '/#/games', '/#/setup/ai', '/#/settings']) {
    await page.goto(path);
    await page.waitForTimeout(200);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});
