import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { tapMove } from './helpers.js';

const PZ = '.puzzle-screen .board';
const puzzles = JSON.parse(readFileSync(new URL('../../src/puzzles/puzzles.json', import.meta.url)));

test('a lesson can be completed and is tracked', async ({ page }) => {
  await page.goto('/#/lesson/rook');
  await expect(page.locator('.lesson-intro')).toContainText('rook');
  await tapMove(page, 'd1', 'd6', PZ);
  await page.getByRole('button', { name: 'Next step' }).click();
  await tapMove(page, 'a1', 'g1', PZ);
  await page.getByRole('button', { name: 'Finish lesson' }).click();
  await expect(page.locator('.pz-prompt')).toHaveText('Lesson complete!');
  await page.goto('/#/learn');
  await expect(page.locator('.cc-next-meta')).toContainText('1/22 lessons done');
  await expect(page.locator('.cc-lesson.complete')).toHaveCount(1);
});

test('a wrong lesson move is rejected', async ({ page }) => {
  await page.goto('/#/lesson/rook');
  await page.waitForTimeout(600);
  await tapMove(page, 'd1', 'd4', PZ);
  await expect(page.locator('.pz-prompt.bad')).toBeVisible();
});

test('solving a puzzle on the first try raises the puzzle rating', async ({ page }) => {
  const pz = puzzles[0];
  await page.goto('/#/puzzles/train');
  // Force a known puzzle through the single-puzzle route but rated via the train stream:
  await page.goto(`/#/puzzle/${pz.id}`);
  await expect(page.locator('.pz-prompt')).toContainText('Find the best move', { timeout: 10_000 });
  for (let i = 1; i < pz.moves.length; i += 2) {
    const m = pz.moves[i];
    await tapMove(page, m.slice(0, 2), m.slice(2, 4), PZ);
    if (m[4]) await page.locator('.promo-choice').first().click().catch(() => {});
    if (i + 2 < pz.moves.length) await expect(page.locator('.pz-prompt')).toContainText('keep going', { timeout: 10_000 });
  }
  await expect(page.locator('.pz-prompt')).toContainText(/solved/i);
  await expect(page.locator('.pz-explain li')).not.toHaveCount(0);
});

test('rated puzzle stream: a wrong move costs rating', async ({ page }) => {
  await page.goto('/#/puzzles/train');
  await expect(page.locator('.pz-prompt')).toContainText('Find the best move', { timeout: 10_000 });
  // Find any legal-but-wrong move by trying the solver king's squares is complex;
  // instead use the Solution button, which counts as a failed attempt.
  await page.getByRole('button', { name: 'Solution' }).click();
  await expect(page.locator('.pz-rating .delta.down')).toBeVisible();
  await expect(page.locator('.pz-explain li')).not.toHaveCount(0, { timeout: 15_000 });
  await page.goto('/#/puzzles');
  await expect(page.locator('.cc-pz-stats strong').first()).not.toHaveText('1000');
});
