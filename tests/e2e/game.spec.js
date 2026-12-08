import { test, expect } from '@playwright/test';
import { tapMove, dragMove, pieceAt, moveCount, startLocalGame, startAIGame, tap } from './helpers.js';

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (e) => {
    throw e;
  });
});

test('dashboard loads with working navigation and PWA manifest', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.play-big')).toBeVisible();
  await expect(page.locator('.tab-bar .tab')).toHaveCount(5);
  await expect(page.locator('.cc-tile')).not.toHaveCount(0);
  for (const [label, url] of [['Puzzles', /#\/puzzles$/], ['Lessons', /#\/learn$/], ['Games', /#\/games$/], ['More', /#\/settings$/], ['Play', /#\/$/]]) {
    await page.locator('.tab-bar').getByText(label, { exact: true }).click();
    await expect(page).toHaveURL(url);
  }
  const manifest = await page.locator('link[rel="manifest"]').getAttribute('href');
  const res = await page.request.get(manifest);
  expect(res.ok()).toBe(true);
  const json = await res.json();
  expect(json.display).toBe('standalone');
  expect(json.icons.length).toBeGreaterThanOrEqual(2);
  await page.getByRole('button', { name: 'Pass & Play' }).click();
  await expect(page).toHaveURL(/#\/setup\/local/);
});

test('time control picker and Play! start a timed game vs Stockfish', async ({ page }) => {
  await page.goto('/');
  await page.locator('.cc-tc').click();
  await page.locator('.tc-opt', { hasText: '3 | 2' }).click();
  await expect(page.locator('.cc-tc')).toContainText('3 | 2');
  await page.locator('.play-big').click();
  await expect(page).toHaveURL(/#\/game$/);
  await expect(page.locator('.game-screen .clock').first()).toHaveText('3:00');
  await expect(page.locator('.topbar-title')).toContainText('Stockfish');
});

test('finished games appear in Game History with a result', async ({ page }) => {
  await startLocalGame(page);
  await tapMove(page, 'f2', 'f3');
  await tapMove(page, 'e7', 'e5');
  await tapMove(page, 'g2', 'g4');
  await tapMove(page, 'd8', 'h4');
  await page.goto('/');
  await expect(page.locator('.cc-hist-row')).toHaveCount(1);
  await expect(page.locator('.cc-hist-row .cc-res')).toHaveText('0-1');
  await page.getByRole('button', { name: 'View All Games' }).click();
  await expect(page).toHaveURL(/#\/games$/);
  await expect(page.locator('.cc-hist-row')).toHaveCount(1);
});

test.describe('local two-player game', () => {
  test('tap-to-move, drag-and-drop and illegal-move rejection', async ({ page }) => {
    await startLocalGame(page);
    await tapMove(page, 'e2', 'e4');
    await expect.poll(() => pieceAt(page, 'e4')).toBe('wP');
    await dragMove(page, 'e7', 'e5');
    await expect.poll(() => pieceAt(page, 'e5')).toBe('bP');
    // Illegal: knight g1 to g3.
    await tapMove(page, 'g1', 'g3');
    expect(await pieceAt(page, 'g3')).toBeNull();
    expect(await pieceAt(page, 'g1')).toBe('wN');
    // Wrong side: black cannot move on white's turn.
    await tapMove(page, 'd7', 'd5');
    expect(await pieceAt(page, 'd7')).toBe('bP');
    expect(await moveCount(page)).toBe(2);
  });

  test('legal move dots are shown for the selected piece', async ({ page }) => {
    await startLocalGame(page);
    await tap(page, 'g1');
    await expect(page.locator('.game-screen .mark.dest')).toHaveCount(2);
    await expect(page.locator('.game-screen .mark.selected')).toHaveCount(1);
  });

  test("checkmate ends the game (fool's mate) with a result sheet", async ({ page }) => {
    await startLocalGame(page);
    await tapMove(page, 'f2', 'f3');
    await tapMove(page, 'e7', 'e5');
    await tapMove(page, 'g2', 'g4');
    await tapMove(page, 'd8', 'h4');
    await expect(page.locator('.sheet-title')).toHaveText('Black wins');
    await expect(page.locator('.result-reason')).toHaveText('Checkmate');
    await expect(page.locator('.game-screen .mark.check')).toHaveCount(1);
  });

  test('castling moves king and rook', async ({ page }) => {
    await startLocalGame(page);
    for (const [a, b] of [
      ['e2', 'e4'], ['e7', 'e5'], ['g1', 'f3'], ['b8', 'c6'], ['f1', 'c4'], ['g8', 'f6'],
    ]) await tapMove(page, a, b);
    await tapMove(page, 'e1', 'g1');
    await expect.poll(() => pieceAt(page, 'g1')).toBe('wK');
    await expect.poll(() => pieceAt(page, 'f1')).toBe('wR');
    await expect(page.locator('.game-screen .move').last()).toHaveText('O-O');
  });

  test('pawn promotion lets the player choose a piece', async ({ page }) => {
    await startLocalGame(page);
    for (const [a, b] of [
      ['a2', 'a4'], ['b7', 'b5'], ['a4', 'b5'], ['a7', 'a6'], ['b5', 'a6'], ['b8', 'c6'], ['a6', 'a7'], ['a8', 'b8'],
    ]) await tapMove(page, a, b);
    await tapMove(page, 'a7', 'a8');
    await expect(page.locator('.promo-choice')).toHaveCount(4);
    await page.getByRole('button', { name: 'Knight' }).click();
    await expect.poll(() => pieceAt(page, 'a8')).toBe('wN');
    await expect(page.locator('.game-screen .move').last()).toHaveText('a8=N');
  });

  test('en passant capture removes the passed pawn', async ({ page }) => {
    await startLocalGame(page);
    for (const [a, b] of [['e2', 'e4'], ['a7', 'a6'], ['e4', 'e5'], ['d7', 'd5']]) await tapMove(page, a, b);
    await tapMove(page, 'e5', 'd6');
    await expect.poll(() => pieceAt(page, 'd6')).toBe('wP');
    await expect.poll(() => pieceAt(page, 'd5')).toBeNull();
  });

  test('undo takes back one move; history navigation works; game resumes after reload', async ({ page }) => {
    await startLocalGame(page);
    await tapMove(page, 'd2', 'd4');
    await tapMove(page, 'd7', 'd5');
    await page.getByRole('button', { name: 'Undo' }).click();
    expect(await moveCount(page)).toBe(1);
    await expect.poll(() => pieceAt(page, 'd7')).toBe('bP');

    await page.getByRole('button', { name: 'Previous move' }).click();
    await expect.poll(() => pieceAt(page, 'd2')).toBe('wP');
    await expect(page.locator('.status-line')).toContainText('Viewing');
    await page.getByRole('button', { name: 'Next move' }).click();
    await expect.poll(() => pieceAt(page, 'd4')).toBe('wP');

    await page.reload();
    await expect.poll(() => pieceAt(page, 'd4')).toBe('wP');
    expect(await moveCount(page)).toBe(1);
  });

  test('chess clock counts down for the side to move', async ({ page }) => {
    await startLocalGame(page, '1+0');
    const clocks = page.locator('.game-screen .clock');
    await expect(clocks.first()).toHaveText('1:00');
    await tapMove(page, 'e2', 'e4'); // starts black's clock
    await page.waitForTimeout(2200);
    const top = await clocks.first().textContent(); // black is at the top
    expect(top).not.toBe('1:00');
    await expect(clocks.last()).toHaveText('1:00');
    await expect(page.locator('.game-screen .clock.active')).toHaveCount(1);
  });

  test('resign ends the game', async ({ page }) => {
    await startLocalGame(page);
    await tapMove(page, 'e2', 'e4');
    await page.getByRole('button', { name: 'Resign' }).click();
    await page.locator('.sheet').getByRole('button', { name: 'Resign' }).click();
    await expect(page.locator('.sheet-title')).toHaveText('White wins');
    await expect(page.locator('.result-reason')).toHaveText('Resignation');
  });
});

test.describe('versus Stockfish', () => {
  test('engine replies with a legal move', async ({ page }) => {
    await startAIGame(page, { level: 3 });
    await tapMove(page, 'e2', 'e4');
    await expect.poll(() => moveCount(page), { timeout: 30_000 }).toBe(2);
    await expect(page.locator('.status-line')).toHaveText('Your move');
  });

  test('engine plays first when the human is Black, and the board is flipped', async ({ page }) => {
    await startAIGame(page, { color: 'Black', level: 2 });
    await expect.poll(() => moveCount(page), { timeout: 30_000 }).toBe(1);
    expect(await page.locator('.game-screen .sq').first().getAttribute('data-sq')).toBe('h1');
  });

  test('undo takes back both the engine reply and the player move', async ({ page }) => {
    await startAIGame(page, { level: 1 });
    await tapMove(page, 'd2', 'd4');
    await expect.poll(() => moveCount(page), { timeout: 30_000 }).toBe(2);
    await page.getByRole('button', { name: 'Undo' }).click();
    expect(await moveCount(page)).toBe(0);
    await expect.poll(() => pieceAt(page, 'd2')).toBe('wP');
  });

  test('hint draws an arrow', async ({ page }) => {
    await startAIGame(page, { level: 1 });
    await page.getByRole('button', { name: 'Hint' }).click();
    await expect(page.locator('.game-screen .arrow-hint')).toHaveCount(1, { timeout: 30_000 });
  });
});

test('finished games can be analysed by Stockfish', async ({ page }) => {
  await startLocalGame(page);
  await tapMove(page, 'f2', 'f3');
  await tapMove(page, 'e7', 'e5');
  await tapMove(page, 'g2', 'g4');
  await tapMove(page, 'd8', 'h4');
  await page.locator('.sheet').getByRole('button', { name: 'Analyse' }).click();
  await expect(page).toHaveURL(/#\/analysis\//);
  await expect(page.locator('.summary .sum-col')).toHaveCount(2, { timeout: 45_000 });
  await expect(page.locator('.analysis .move.tag-blunder')).not.toHaveCount(0);
  await expect(page.locator('.eval-graph svg')).toBeVisible();
});

test('settings change the board theme and persist', async ({ page }) => {
  await page.goto('/#/settings');
  await page.getByRole('radio', { name: '2D classic' }).click();
  await page.getByRole('button', { name: /Marble/ }).click();
  await page.goto('/#/setup/local');
  await page.getByRole('button', { name: 'Start game' }).click();
  await expect(page.locator('.game-screen .board')).toHaveAttribute('data-theme', 'marble');
  await expect(page.locator('.game-screen .board')).not.toHaveClass(/is3d/);
  // Back to 3D with a different board render.
  await page.goto('/#/settings');
  await page.getByRole('radio', { name: '3D realistic' }).click();
  await page.getByRole('button', { name: /Rosewood/ }).click();
  await page.goto('/#/game');
  await expect(page.locator('.game-screen .board')).toHaveClass(/is3d/);
  expect(await page.locator('.game-screen .board').getAttribute('style')).toContain('rosewood.webp');
});
