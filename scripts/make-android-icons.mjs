// Renders the Android launcher icons and splash screens from
// public/assets/icons/favicon.svg. Run: npm run android:icons
// (only needed when the icon design changes; the output is committed).
import { chromium } from '@playwright/test';
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const res = join(root, 'android/app/src/main/res');
const svg = readFileSync(join(root, 'public/assets/icons/favicon.svg'), 'utf8');
const BG = '#120f0d';

// Only the rook (no rounded background), for adaptive-icon foregrounds and splash.
const rookOnly = svg.replace(/<rect width="64" height="64"[^>]*\/>/, '');
const square = svg.replace('rx="14"', 'rx="0"');

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const page = await browser.newPage();

async function shot(file, w, h, html, transparent) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<style>html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden;background:${transparent ? 'transparent' : BG}}</style>${html}`);
  await page.screenshot({ path: file, omitBackground: !!transparent });
}

const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [d, k] of Object.entries(DENSITIES)) {
  const dir = join(res, `mipmap-${d}`);
  const s = Math.round(48 * k);
  // Legacy square icon (Android 7 and older) and round icon.
  await shot(join(dir, 'ic_launcher.png'), s, s,
    `<div style="width:${s}px;height:${s}px;border-radius:${s * 0.18}px;overflow:hidden">${square.replace('<svg ', `<svg width="${s}" height="${s}" `)}</div>`, true);
  await shot(join(dir, 'ic_launcher_round.png'), s, s,
    `<div style="width:${s}px;height:${s}px;border-radius:50%;overflow:hidden">${square.replace('<svg ', `<svg width="${s}" height="${s}" `)}</div>`, true);
  // Adaptive foreground: 108dp canvas, artwork inside the central 66dp safe zone.
  const f = Math.round(108 * k), art = Math.round(66 * k), off = (f - art) / 2;
  await shot(join(dir, 'ic_launcher_foreground.png'), f, f,
    `<div style="position:absolute;left:${off}px;top:${off}px">${rookOnly.replace('<svg ', `<svg width="${art}" height="${art}" `)}</div>`, true);
}

// Splash screens: dark background with the rook centred, same sizes Capacitor generated.
for (const name of readdirSync(res).filter((n) => n.startsWith('drawable'))) {
  const file = join(res, name, 'splash.png');
  if (!existsSync(file)) continue;
  const buf = readFileSync(file);
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  const a = Math.round(Math.min(w, h) * 0.45);
  await shot(file, w, h,
    `<div style="display:grid;place-items:center;width:${w}px;height:${h}px">${rookOnly.replace('<svg ', `<svg width="${a}" height="${a}" `)}</div>`);
}

writeFileSync(join(res, 'values/ic_launcher_background.xml'),
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${BG}</color>\n</resources>\n`);
await browser.close();
console.log('Android icons and splash screens written');
