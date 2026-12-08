import { h } from '../utils/dom.js';
import { icon } from '../components/icons.js';
import { tabBar } from '../components/tab-bar.js';
import { LineTrainer } from '../components/line-trainer.js';
import { miniBoard } from '../components/mini-board.js';
import { getSettings, piece3dUrl } from '../services/settings.js';
import { playSound } from '../services/sound.js';
import { getProgress, completeLesson } from '../services/progress.js';
import { LESSONS, LESSON_CATEGORIES, getLesson } from '../puzzles/lessons.js';
import { navigate } from '../router.js';

const CAT_ART = {
  basics: ['wood', 'wR'],
  special: ['ivory', 'wK'],
  mates: ['gilded', 'wQ'],
  tactics: ['metal', 'wN'],
  openings: ['modern-wood', 'wB'],
};

export function mountLearn(root) {
  const p = getProgress();
  const done = LESSONS.filter((l) => p.lessons[l.id]).length;
  const next = LESSONS.find((l) => !p.lessons[l.id]);
  let query = '';
  let cat = 'all';

  const list = h('div.cc-courses');
  const render = () => {
    list.replaceChildren();
    const q = query.trim().toLowerCase();
    for (const c of LESSON_CATEGORIES) {
      if (cat !== 'all' && c.id !== cat) continue;
      const lessons = LESSONS.filter((l) => l.category === c.id && (!q || l.title.toLowerCase().includes(q) || c.title.toLowerCase().includes(q)));
      if (!lessons.length) continue;
      const all = LESSONS.filter((l) => l.category === c.id);
      const cDone = all.filter((l) => p.lessons[l.id]).length;
      const [set, code] = CAT_ART[c.id] || ['wood', 'wK'];
      list.append(
        h(
          `article.cc-course.cat-${c.id}`,
          {},
          h(
            'div.cc-banner',
            {},
            h('div.cc-banner-text', {}, h('span.cc-banner-kicker', {}, c.sub), h('h2', {}, c.title)),
            h('img.cc-banner-art', { src: piece3dUrl(set, code), alt: '' }),
          ),
          h('div.cc-course-meta', {}, h('span', {}, `${cDone}/${all.length} completed`), h('span', {}, `${all.reduce((n, l) => n + l.steps.length, 0)} challenges`)),
          h(
            'div.cc-lessons',
            {},
            lessons.map((l) =>
              h(
                `button.cc-lesson${p.lessons[l.id] ? '.complete' : ''}`,
                { onclick: () => navigate(`lesson/${l.id}`) },
                h('span.cc-lesson-ic', { html: icon(p.lessons[l.id] ? 'check' : 'play') }),
                h('span.cc-lesson-text', {}, h('strong', {}, l.title), h('span', {}, `${l.steps.length} challenge${l.steps.length > 1 ? 's' : ''}`)),
                h('span.cc-mode-go', { html: icon('next') }),
              ),
            ),
          ),
        ),
      );
    }
    if (!list.children.length) list.append(h('p.cc-empty', {}, 'No lessons match your search.'));
  };

  const chips = h(
    'div.cc-chips',
    { role: 'tablist', 'aria-label': 'Category' },
    [{ id: 'all', title: 'All' }, ...LESSON_CATEGORIES].map((c) =>
      h(
        `button.cc-chip${c.id === cat ? '.on' : ''}`,
        {
          role: 'tab',
          'aria-selected': String(c.id === cat),
          onclick: (e) => {
            cat = c.id;
            for (const b of chips.children) {
              b.classList.toggle('on', b === e.currentTarget);
              b.setAttribute('aria-selected', String(b === e.currentTarget));
            }
            render();
          },
        },
        c.title,
      ),
    ),
  );

  const nextCard = next
    ? h(
        'button.cc-next',
        { onclick: () => navigate(`lesson/${next.id}`) },
        h('span.cc-next-board', {}, miniBoard(next.steps[0].fen, { orientation: next.steps[0].player || 'w' }), h('span.cc-next-play', { html: icon('play') })),
        h(
          'span.cc-next-text',
          {},
          h('span.cc-next-kicker', {}, done ? 'Next lesson' : 'Start here'),
          h('strong', {}, next.title),
          h('span.cc-next-meta', {}, `${next.steps.length} challenge${next.steps.length > 1 ? 's' : ''} · ${done}/${LESSONS.length} lessons done`),
        ),
      )
    : h('div.cc-next.all-done', {}, h('span.cc-next-text', {}, h('span.cc-next-kicker', {}, 'All done'), h('strong', {}, `You completed all ${LESSONS.length} lessons`)));

  const search = h('input.cc-search-input', {
    type: 'search',
    placeholder: 'Search lessons',
    'aria-label': 'Search lessons',
    oninput: (e) => {
      query = e.target.value;
      render();
    },
  });

  render();
  root.append(
    h(
      'div.screen.cc-page.cc-learn',
      {},
      h(
        'div.cc-page-body',
        {},
        nextCard,
        h('label.cc-search', {}, search, h('span', { html: icon('search') })),
        chips,
        list,
      ),
      tabBar('learn'),
    ),
  );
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
