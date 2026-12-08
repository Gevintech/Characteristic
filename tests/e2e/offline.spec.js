import { test, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { tapMove, moveCount } from './helpers.js';

// Realistic offline check: serve the build from a dedicated server, let the
// service worker cache it, then shut the server down completely and verify
// the app (including Stockfish) still works.
const PORT = 4179;

function startServer() {
  const proc = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], {
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  });
  let log = '';
  proc.stdout.on('data', (d) => (log += d));
  proc.stderr.on('data', (d) => (log += d));
  return (async () => {
    for (let i = 0; i < 60; i++) {
      try {
        if ((await fetch(`http://localhost:${PORT}/`)).ok) return proc;
      } catch {
        /* not up yet */
      }
      await new Promise((r) => setTimeout(r, 500));
    }
    throw new Error(`server did not start:\n${log}`);
  })();
}

function stopServer(proc) {
  try {
    process.kill(-proc.pid, 'SIGTERM');
  } catch {
    /* already stopped */
  }
}

test('app and Stockfish work offline after the first visit (PWA)', async ({ page }) => {
  const server = await startServer();
  const base = `http://localhost:${PORT}`;
  try {
    await page.goto(`${base}/`);
    await page.waitForFunction(() => !!navigator.serviceWorker?.controller, null, { timeout: 30_000 });
    await page.waitForFunction(async () => {
      for (const k of await caches.keys()) {
        const reqs = await (await caches.open(k)).keys();
        if (reqs.some((r) => r.url.includes('stockfish-19-lite-single.wasm'))) return true;
      }
      return false;
    });
  } finally {
    stopServer(server);
  }

  // Server is gone: make sure it really is unreachable.
  await expect
    .poll(async () => {
      try {
        await fetch(`${base}/`);
        return 'up';
      } catch {
        return 'down';
      }
    })
    .toBe('down');

  await page.reload();
  await expect(page.locator('.play-big')).toBeVisible();
  await page.goto(`${base}/#/setup/ai`);
  await page.locator('.level-chip').nth(1).click();
  await page.getByRole('radio', { name: 'White', exact: true }).click();
  await page.getByRole('radio', { name: /^∞/ }).click();
  await page.getByRole('button', { name: 'Start game' }).click();
  await tapMove(page, 'e2', 'e4');
  await expect.poll(() => moveCount(page), { timeout: 30_000 }).toBe(2);
});
