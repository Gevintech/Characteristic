import { h } from '../utils/dom.js';
import { icon } from '../components/icons.js';
import { tabBar } from '../components/tab-bar.js';
import { LineTrainer } from '../components/line-trainer.js';
import { getSettings, piece3dUrl } from '../services/settings.js';
import { playSound } from '../services/sound.js';
import { getProgress, completeLesson } from '../services/progress.js';
import { LESSONS, LESSON_CATEGORIES, getLesson } from '../puzzles/lessons.js';
import { navigate } from '../router.js';

export function mountLearn(root) {
  const p = getProgress();
  const done = LESSONS.filter((l) => p.lessons[l.id]).length;
  const body = h(
    'div.page-body',
    {},
    h(
      'section.learn-hero',
      {},
      h('div', {}, h('div.rh-label', {}, 'Your progress'), h('div.rh-value', {}, `${done}/${LESSONS.length}`), h('div.rh-sub', {}, 'lessons completed')),
      h('div.hc-bar.wide', {}, h('i', { style: { width: `${(done / LESSONS.length) * 100}%` } })),
    ),
  );
  for (const cat of LESSON_CATEGORIES) {
    const lessons = LESSONS.filter((l) => l.category === cat.id);
    const row = h('div.lesson-grid');
    for (const l of lessons) {
      const complete = !!p.lessons[l.id];
      row.append(
        h(
          `button.lesson-card${complete ? '.complete' : ''}`,
          { onclick: () => navigate(`lesson/${l.id}`) },
          h('img', { src: piece3dUrl(cat.id === 'openings' ? 'ivory' : 'wood', 'w' + l.piece), alt: '' }),
          h('strong', {}, l.title),
          h('span', {}, `${l.steps.length} step${l.steps.length > 1 ? 's' : ''}`),
          complete ? h('span.done-badge', { html: icon('check') }) : null,
        ),
      );
    }
    body.append(h('section.dash-section', {}, h('h2.dash-h', {}, cat.title), h('p.muted.small.cat-sub', {}, cat.sub), row));
  }
  root.append(h('div.screen.page', {}, h('header.page-head', {}, h('h1.page-title', {}, 'Learn')), body, tabBar('learn')));
}

export function mountLesson(root, { id }) {
  const lesson = getLesson(id);
  if (!lesson) return navigate('learn');
  const s = getSettings();
  let stepIndex = 0;
  let trainer = null;
  let lessonDone = false;

  const counter = h('div.t2');
  const slot = h('div.pz-board');
  const intro = h('p.lesson-intro');
  const note = h('div.pz-prompt', { 'aria-live': 'polite' });
  const btnHint = h('button.action', { onclick: () => trainer?.hint() }, h('span', { html: icon('hint') }), h('span.action-label', {}, 'Hint'));
  const btnRetry = h('button.action', { onclick: () => load() }, h('span', { html: icon('refresh') }), h('span.action-label', {}, 'Restart'));
  const btnNext = h('button.btn.btn-primary.pz-next', { hidden: true, onclick: () => advance() }, 'Next');

  const el = h(
    'div.screen.puzzle-screen.lesson-screen',
    { class: s.view3d ? 'view3d' : '' },
    h(
      'header.topbar',
      {},
      h('button.icon-btn', { 'aria-label': 'Back', onclick: () => navigate('learn'), html: icon('back') }),
      h('div.topbar-title', {}, h('div.t1', {}, lesson.title), counter),
      h('span.icon-btn-spacer'),
    ),
    h('div.pz-board-wrap', {}, slot),
    h('div.pz-panel', {}, intro, note, h('div.pz-actions', {}, btnHint, btnRetry, btnNext)),
  );
  root.append(el);

  const fit = () => {
    const wrap = el.querySelector('.pz-board-wrap');
    const aspect = s.view3d ? 958 / 1024 : 1;
    slot.style.width = `${Math.floor(Math.min(wrap.clientWidth, wrap.clientHeight / aspect) / 8) * 8}px`;
  };
  const ro = new ResizeObserver(fit);
  ro.observe(el.querySelector('.pz-board-wrap'));

  function load() {
    trainer?.destroy();
    const step = lesson.steps[stepIndex];
    counter.textContent = `Step ${stepIndex + 1} of ${lesson.steps.length}`;
    intro.textContent = step.intro;
    note.textContent = '';
    note.className = 'pz-prompt';
    btnNext.hidden = true;
    btnHint.hidden = false;
    trainer = new LineTrainer(slot, {
      fen: step.fen,
      moves: step.moves,
      playerColor: step.player,
      acceptMate: lesson.category === 'mates',
      onEvent: (e) => {
        const n = step.notes?.[e.index];
        if (e.type === 'wrong') {
          note.className = 'pz-prompt bad';
          note.textContent = 'Not quite — try another move. Tap Hint if you are stuck.';
        } else if ((e.type === 'correct' || e.type === 'opponent') && n) {
          note.className = 'pz-prompt good';
          note.textContent = n;
        } else if (e.type === 'correct') {
          note.className = 'pz-prompt good';
          note.textContent = 'Correct!';
        } else if (e.type === 'solved') {
          btnHint.hidden = true;
          btnNext.hidden = false;
          btnNext.textContent = stepIndex + 1 < lesson.steps.length ? 'Next step' : 'Finish lesson';
          if (!step.notes?.[step.moves.length - 1]) {
            note.className = 'pz-prompt good';
            note.textContent = 'Well done!';
          }
          playSound('promote');
        }
      },
    });
    fit();
  }

  function advance() {
    const idx = LESSONS.indexOf(lesson);
    const nextLesson = LESSONS[idx + 1];
    if (lessonDone) return navigate(nextLesson ? `lesson/${nextLesson.id}` : 'learn');
    if (stepIndex + 1 < lesson.steps.length) {
      stepIndex++;
      load();
      return;
    }
    lessonDone = true;
    completeLesson(lesson.id);
    playSound('win');
    note.className = 'pz-prompt good';
    note.textContent = 'Lesson complete!';
    btnNext.textContent = nextLesson ? `Next: ${nextLesson.title}` : 'Back to lessons';
  }

  load();
  return () => {
    ro.disconnect();
    trainer?.destroy();
  };
}
