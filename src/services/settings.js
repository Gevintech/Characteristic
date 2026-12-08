import { load, save } from './storage.js';

export const BOARD_THEMES = [
  { id: 'wood', name: 'Classic Wood' },
  { id: 'minimal', name: 'Modern Minimal' },
  { id: 'dark', name: 'Midnight' },
  { id: 'marble', name: 'Marble' },
  { id: 'tournament', name: 'Tournament' },
  { id: 'premium', name: 'Rosewood & Brass' },
];

export const PIECE_SETS = [
  { id: 'celtic', name: 'Celtic', credit: 'Maurizio Monge', license: 'MIT' },
  { id: 'chessnut', name: 'Chessnut', credit: 'Alexis Luengas', license: 'Apache-2.0' },
  { id: 'spatial', name: 'Spatial', credit: 'Maurizio Monge', license: 'MIT' },
  { id: 'fantasy', name: 'Fantasy', credit: 'Maurizio Monge', license: 'MIT' },
];

export const BOARDS_3D = [
  { id: 'light-wood', name: 'Oak' },
  { id: 'rosewood', name: 'Rosewood' },
  { id: 'maple-glass', name: 'Maple & Frost' },
  { id: 'aluminium', name: 'Graphite' },
  { id: 'jade', name: 'Jade' },
  { id: 'china-green', name: 'Club Green' },
  { id: 'classic-blue', name: 'Ocean' },
  { id: 'gold-silver', name: 'Gold & Silver' },
];

export const PIECE_SETS_3D = [
  { id: 'wood', name: 'Boxwood & Walnut' },
  { id: 'ivory', name: 'Ivory & Slate' },
  { id: 'gilded', name: 'Gilded' },
  { id: 'metal', name: 'Steel' },
  { id: 'modern-wood', name: 'Maple & Cherry' },
  { id: 'tournament', name: 'Tournament' },
];

export const ANIMATION_SPEEDS = { off: 0, fast: 120, normal: 220, slow: 360 };

const DEFAULTS = {
  view3d: true,
  board3d: 'light-wood',
  pieceSet3d: 'wood',
  playerName: 'Player',
  boardTheme: 'tournament',
  pieceSet: 'chessnut',
  sound: true,
  volume: 0.7,
  animation: 'normal',
  showLegal: true,
  showCoords: true,
  autoQueen: false,
  autoFlip: false,
  haptics: true,
  confirmResign: true,
};

let current = { ...DEFAULTS, ...load('settings', {}) };
const listeners = new Set();

export function getSettings() {
  return current;
}

export function updateSettings(patch) {
  current = { ...current, ...patch };
  save('settings', current);
  for (const cb of listeners) cb(current);
}

export function onSettingsChange(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export const animMs = () => ANIMATION_SPEEDS[current.animation] ?? 220;

// Absolute URLs: these are used inside CSS custom properties, where a relative
// url() would resolve against the stylesheet instead of the page.
const asset = (path) => {
  const rel = `${import.meta.env.BASE_URL}${path}`;
  return typeof document === 'undefined' ? rel : new URL(rel, document.baseURI).href;
};

export function pieceUrl(set, code) {
  return asset(`assets/pieces/${set}/${code}.svg`);
}

export function piece3dUrl(set, code, mirror = false) {
  return asset(`assets/pieces3d/${set}/${code}${mirror ? '-f' : ''}.webp`);
}

export function board3dUrl(id) {
  return asset(`assets/boards/${id}.webp`);
}

/** Board options derived from current settings (used by every screen). */
export function boardOptions(s = current) {
  return {
    theme: s.boardTheme,
    pieceSet: s.pieceSet,
    coords: s.showCoords,
    showLegal: s.showLegal,
    view3d: s.view3d,
    board3d: s.board3d,
    pieceSet3d: s.pieceSet3d,
    animMs: ANIMATION_SPEEDS[s.animation] ?? 220,
  };
}
