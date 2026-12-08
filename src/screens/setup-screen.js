import { h } from '../utils/dom.js';
import { icon } from '../components/icons.js';
import { TIME_CONTROLS, categorize } from '../chess/clock.js';
import { LEVELS } from '../engine/levels.js';
import { getEngine } from '../engine/worker-transport.js';
import { load, save } from '../services/storage.js';
import { pieceUrl, piece3dUrl, getSettings } from '../services/settings.js';
import { navigate } from '../router.js';
import { startNewGame } from './game-screen.js';

export function mountSetup(root, { mode }) {
  const isAI = mode === 'ai';
  if (isAI) getEngine(); // start downloading/initialising Stockfish early

  const prefs = { color: 'w', level: 3, tc: 'none', customMin: 10, customInc: 0, ...load(`setup.${mode}`, {}) };
  const gs = getSettings();
  const kingImg = (c) => (gs.view3d ? piece3dUrl(gs.pieceSet3d, c + 'K') : pieceUrl(gs.pieceSet, c + 'K'));

  const el = h(
    'div.screen.setup',
    {},
    h(
      'header.topbar',
      {},
      h('button.icon-btn', { 'aria-label': 'Back', onclick: () => navigate('play'), html: icon('back') }),
      h('div.topbar-title', {}, h('div.t1', {}, isAI ? 'Play the computer' : 'Pass & play')),
      h('span.icon-btn-spacer'),
    ),
  );
  const form = h('div.setup-body');

  if (isAI) {
    form.append(
      section(
        'Play as',
        segmented(
          'color',
          [
            { v: 'w', label: 'White', img: kingImg('w') },
            { v: 'random', label: 'Random', img: null },
            { v: 'b', label: 'Black', img: kingImg('b') },
          ],
          prefs.color,
          (v) => (prefs.color = v),
        ),
      ),
    );

    const levelInfo = h('p.level-info');
    const showLevel = () => {
      const L = LEVELS[prefs.level - 1];
      levelInfo.textContent = `${L.name}: Stockfish skill ${L.skill}/20, searches up to ${L.depth} ply / ${L.movetime} ms${L.randomness ? `, ${Math.round(L.randomness * 100)}% random moves` : ''}.`;
    };
    const grid = h('div.level-grid', { role: 'radiogroup', 'aria-label': 'Difficulty' });
    for (const L of LEVELS) {
      grid.append(
        h(
          'button.level-chip',
          {
            role: 'radio',
            'aria-checked': String(L.level === prefs.level),
            onclick: (e) => {
              prefs.level = L.level;
              grid.querySelectorAll('.level-chip').forEach((b) => b.setAttribute('aria-checked', 'false'));
              e.currentTarget.setAttribute('aria-checked', 'true');
              showLevel();
            },
          },
          h('span.level-n', {}, String(L.level)),
          h('span.level-name', {}, L.name),
        ),
      );
    }
    showLevel();
    form.append(section('Difficulty', grid, levelInfo));
  }

  // Time control
  const tcGrid = h('div.tc-grid', { role: 'radiogroup', 'aria-label': 'Time control' });
  const custom = h('div.custom-tc', { hidden: prefs.tc !== 'custom' });
  const tcOptions = [{ id: 'none', label: '∞', cat: 'No clock' }, ...TIME_CONTROLS.map((t) => ({ id: t.id, label: t.id, cat: t.category })), { id: 'custom', label: 'Custom', cat: '…' }];
  for (const t of tcOptions) {
    tcGrid.append(
      h(
        'button.tc-chip',
        {
          role: 'radio',
          'aria-checked': String(prefs.tc === t.id),
          onclick: (e) => {
            prefs.tc = t.id;
            tcGrid.querySelectorAll('.tc-chip').forEach((b) => b.setAttribute('aria-checked', 'false'));
            e.currentTarget.setAttribute('aria-checked', 'true');
            custom.hidden = t.id !== 'custom';
          },
        },
        h('span.tc-main', {}, t.label),
        h('span.tc-cat', {}, t.cat),
      ),
    );
  }
  const minOut = h('output');
  const incOut = h('output');
  const catOut = h('span.custom-cat');
  const updateCustom = () => {
    minOut.textContent = `${prefs.customMin} min`;
    incOut.textContent = `+${prefs.customInc} s`;
    catOut.textContent = categorize(prefs.customMin, prefs.customInc);
  };
  custom.append(
    h('label.slider', {}, h('span', {}, 'Minutes per side'), minOut,
      h('input', { type: 'range', min: 1, max: 90, step: 1, value: prefs.customMin, oninput: (e) => ((prefs.customMin = +e.target.value), updateCustom()) })),
    h('label.slider', {}, h('span', {}, 'Increment per move'), incOut,
      h('input', { type: 'range', min: 0, max: 60, step: 1, value: prefs.customInc, oninput: (e) => ((prefs.customInc = +e.target.value), updateCustom()) })),
    catOut,
  );
  updateCustom();
  form.append(section('Time control', tcGrid, custom));

  const start = h(
    'button.btn.btn-primary.btn-block.start-btn',
    {
      onclick: () => {
        save(`setup.${mode}`, prefs);
        let tc = null;
        if (prefs.tc === 'custom') tc = { initial: prefs.customMin, increment: prefs.customInc };
        else if (prefs.tc !== 'none') {
          const t = TIME_CONTROLS.find((x) => x.id === prefs.tc);
          tc = { initial: t.initial, increment: t.increment };
        }
        startNewGame({
          mode,
          level: isAI ? prefs.level : null,
          playerColor: isAI ? prefs.color : null,
          randomColor: isAI && prefs.color === 'random',
          tc,
        });
      },
    },
    'Start game',
  );

  el.append(form, h('div.sticky-cta', {}, start));
  root.append(el);
}

function section(title, ...content) {
  return h('section.setup-section', {}, h('h2.section-title', {}, title), ...content);
}

function segmented(name, options, value, onChange) {
  const wrap = h('div.segmented', { role: 'radiogroup', 'aria-label': name });
  for (const o of options) {
    wrap.append(
      h(
        'button.seg',
        {
          role: 'radio',
          'aria-checked': String(o.v === value),
          onclick: (e) => {
            wrap.querySelectorAll('.seg').forEach((b) => b.setAttribute('aria-checked', 'false'));
            e.currentTarget.setAttribute('aria-checked', 'true');
            onChange(o.v);
          },
        },
        o.img ? h('img', { src: o.img, alt: '' }) : h('span.seg-random', { 'aria-hidden': 'true' }),
        h('span', {}, o.label),
      ),
    );
  }
  return wrap;
}
