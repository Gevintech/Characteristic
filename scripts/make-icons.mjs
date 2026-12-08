// Renders PWA/Android icons from public/assets/icons/favicon.svg using Playwright.
// Run: npm run icons   (only needed when the icon design changes)
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'assets', 'icons');
const svg = readFileSync(join(dir, 'favicon.svg'), 'utf8');
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const page = await browser.newPage();

async function render(file, size, { maskable = false } = {}) {
  // Maskable icons need the artwork inside the central 80% "safe zone".
  const inner = maskable ? svg.replace('rx="14"', 'rx="0"').replace('scale(0.72)', 'scale(0.56)') : svg;
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{width:${size}px;height:${size}px;display:block}</style>${inner}`);
  await page.screenshot({ path: join(dir, file), omitBackground: !maskable });
  console.log('wrote', file);
}

await render('icon-192.png', 192);
await render('icon-512.png', 512);
await render('icon-maskable-512.png', 512, { maskable: true });
await render('apple-touch-icon.png', 180, { maskable: true });
await browser.close();
