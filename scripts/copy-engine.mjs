// Copies the Stockfish.js engine (GPL-3.0) from node_modules into public/engine
// so it is served as a separate, unmodified Web Worker file.
import { copyFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'node_modules', 'stockfish');
const out = join(root, 'public', 'engine');

if (!existsSync(src)) {
  console.warn('[copy-engine] stockfish package not installed; skipping');
  process.exit(0);
}
mkdirSync(out, { recursive: true });
for (const f of ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm']) {
  copyFileSync(join(src, 'bin', f), join(out, f));
}
copyFileSync(join(src, 'Copying.txt'), join(out, 'COPYING-stockfish.txt'));
console.log('[copy-engine] Stockfish 19 lite (single-threaded) copied to public/engine');
