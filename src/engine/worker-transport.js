import { UciEngine } from './uci-engine.js';

/**
 * Browser transport: runs the unmodified Stockfish.js build (GPL-3.0) as a
 * separate Web Worker served from /engine/. The single-threaded "lite" build
 * needs no cross-origin isolation headers and is ~1.9 MB.
 */
export const ENGINE_URL = `${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`;

export function createWorkerTransport(url = ENGINE_URL) {
  const worker = new Worker(url);
  let handler = () => {};
  worker.onmessage = (e) => handler(e.data);
  worker.onerror = (e) => console.error('[engine]', e.message || e);
  return {
    send: (cmd) => worker.postMessage(cmd),
    onLine: (cb) => (handler = cb),
    terminate: () => worker.terminate(),
  };
}

let shared = null;

/** One engine instance per page, created lazily on first use. */
export function getEngine() {
  if (!shared) shared = new UciEngine(createWorkerTransport());
  return shared;
}

export function disposeEngine() {
  if (shared) shared.terminate();
  shared = null;
}
