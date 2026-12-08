// Runs the real Stockfish.js (same engine build the browser uses) under Node.
import { createRequire } from 'node:module';
import { UciEngine } from '../../src/engine/uci-engine.js';

const require = createRequire(import.meta.url);

export function createNodeEngine() {
  let handler = () => {};
  const sf = require('stockfish')('lite-single', (line) => handler(line));
  const sent = [];
  const transport = {
    send: (cmd) => {
      sent.push(cmd);
      sf.processCommand(cmd);
    },
    onLine: (cb) => (handler = cb),
    terminate: () => sf.terminate?.(),
  };
  const engine = new UciEngine(transport);
  engine.sent = sent;
  return engine;
}
