import { expect } from '@playwright/test';

/** Centre of a square in page coordinates, respecting board orientation. */
export const BOARD = '.game-screen .board';

export async function squareCenter(page, sq, boardSel = BOARD) {
  const grid = page.locator(`${boardSel} .board-grid`);
  const box = await grid.boundingBox();
  const flipped = (await page.locator(`${boardSel} .sq`).first().getAttribute('data-sq')) !== 'a8';
  const f = 'abcdefgh'.indexOf(sq[0]);
  const r = +sq[1] - 1;
  const x = flipped ? 7 - f : f;
  const y = flipped ? r : 7 - r;
  const sw = box.width / 8;
  const sh = box.height / 8;
  return { x: box.x + (x + 0.5) * sw, y: box.y + (y + 0.5) * sh };
}

export async function tap(page, sq, boardSel = BOARD) {
  const { x, y } = await squareCenter(page, sq, boardSel);
  await page.mouse.click(x, y);
}

/** Make a move by tapping origin then destination. */
export async function tapMove(page, from, to, boardSel = BOARD) {
  await tap(page, from, boardSel);
  await tap(page, to, boardSel);
}

/** Make a move by dragging the piece. */
export async function dragMove(page, from, to) {
  const a = await squareCenter(page, from);
  const b = await squareCenter(page, to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 });
  await page.mouse.move(b.x, b.y, { steps: 4 });
  await page.mouse.up();
}

export async function pieceAt(page, sq, boardSel = BOARD) {
  return page.evaluate(
    ([sq, boardSel]) => {
      const board = document.querySelector(boardSel);
      const flipped = board.querySelector('.sq').dataset.sq !== 'a8';
      const f = 'abcdefgh'.indexOf(sq[0]);
      const r = +sq[1] - 1;
      const x = flipped ? 7 - f : f;
      const y = flipped ? r : 7 - r;
      for (const el of board.querySelectorAll('.piece:not(.fade-out)')) {
        const m = el.style.transform.match(/translate\((-?[\d.]+)%, (-?[\d.]+)%\)/);
        if (m && Math.round(+m[1] / 100) === x && Math.round(+m[2] / 100) === y) return el.dataset.piece;
      }
      return null;
    },
    [sq, boardSel],
  );
}

export async function moveCount(page) {
  return page.locator('.game-screen .move').count();
}

export async function startLocalGame(page, tcLabel = '∞') {
  await page.goto('/#/setup/local');
  await page.getByRole('radio', { name: new RegExp(`^${tcLabel.replace('+', '\\+')}`) }).click();
  await page.getByRole('button', { name: 'Start game' }).click();
  await expect(page.locator('.game-screen .board')).toBeVisible();
}

export async function startAIGame(page, { color = 'White', level = 1, tc = '∞' } = {}) {
  await page.goto('/#/setup/ai');
  await page.getByRole('radio', { name: color, exact: true }).click();
  await page.locator('.level-chip').nth(level - 1).click();
  await page.getByRole('radio', { name: new RegExp(`^${tc.replace('+', '\\+')}`) }).click();
  await page.getByRole('button', { name: 'Start game' }).click();
  await expect(page.locator('.game-screen .board')).toBeVisible();
}
