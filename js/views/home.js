// Home, subject list, settings and the shared page frame.
import { percentOf, starsFor, fractionOf } from '../checker.js';
import { AVATARS, findEntry, isChallenge, LEVELS, loadIndex, MODES, perSubjectSummary, SUBJECT_INFO, SUBJECTS, TIPS } from '../data.js';
import { Session } from '../session.js';
import { ask, h, icon, openSheet, ring, scoreBar, sectionHeader, stars } from '../ui.js';

const DISCLAIMER = 'Practice questions are original and written for this site. NAPLAN is run by ACARA, which is not connected with this site.';

/** The frame around every non-test screen: brand, Practice / Progress tabs and the profile button. */
export function page(ctx, { active = 'practice', subject = null, narrow = false }, ...children) {
  const tab = (key, label, name, href) => h('a', {
    class: 'nav-tab', href, 'aria-current': active === key ? 'page' : null,
  }, icon(name, 18), label);
  return h('div', { class: `page${narrow ? ' page-narrow' : ''}`, dataset: subject ? { subject } : {} },
    h('header', { class: 'site-header' },
      h('a', { class: 'brand', href: '#/', 'aria-label': 'NAPLAN Prep home' },
        h('img', { src: 'icon-180.png', alt: '', width: '34', height: '34' }),
        h('span', {}, 'NAPLAN Prep', h('small', { text: 'Year 5' }))),
      h('nav', { class: 'nav-tabs', 'aria-label': 'Main' },
        tab('practice', 'Practice', 'home', '#/'), tab('progress', 'Progress', 'chart', '#/progress')),
      h('button', {
        class: 'avatar', type: 'button', 'aria-label': 'Profile and settings', text: ctx.store.avatar,
        onclick: () => openSettings(ctx),
      })),
    h('main', { class: 'page-main' }, children),
    h('footer', { class: 'site-footer' },
      h('p', { text: DISCLAIMER }),
      h('p', { text: ctx.store.persistent ? 'Your progress is saved only in this browser.' : 'This browser is not saving progress, so it will be lost when you close the tab.' })));
}

function nextUp(index, store) {
  const tried = store.completedTestIDs();
  const last = Math.max(0, ...SUBJECTS.flatMap((subject) => (index.subjects[subject] ?? []).map((item) => item.number)));
  for (let number = 1; number <= last; number += 1) {
    for (const subject of SUBJECTS) {
      const entry = (index.subjects[subject] ?? []).find((item) => item.number === number);
      if (entry && !tried.has(entry.id)) return entry;
    }
  }
  return index.subjects.numeracy?.[0] ?? null;
}

export async function homeView(root, ctx) {
  const index = await loadIndex();
  const store = ctx.store;
  document.title = 'NAPLAN Prep – Year 5 practice tests';
  const tried = store.completedTestIDs().size;
  const next = nextUp(index, store);
  const streak = store.streak();
  const tip = TIPS[Math.floor(Date.now() / 86400000) % TIPS.length];
  const saved = Session.peek();
  const savedEntry = saved ? findEntry(index, saved.testID) : null;

  const hero = h('section', { class: 'hero' },
    h('div', { class: 'hero-top' },
      ring(tried / index.totalTests, 96, 10, [h('strong', { text: String(tried) }), h('span', { text: `of ${index.totalTests}` })],
        { label: `${tried} of ${index.totalTests} tests tried`, onColor: true }),
      h('div', { class: 'hero-text' },
        h('h2', { text: tried === 0 ? "Let's get started!" : 'Keep it up!' }),
        h('div', { class: 'pills' },
          h('span', { class: 'pill' }, '🔥 ', `${streak} day streak`),
          h('span', { class: 'pill' }, '⭐ ', `${store.totalStars} star${store.totalStars === 1 ? '' : 's'}`)))),
    savedEntry
      ? h('a', { class: 'hero-next', href: `#/session/${saved.testID}/${saved.mode}` },
        icon('play', 18), h('span', {}, h('small', { text: 'Carry on where you left off' }), h('strong', { text: savedEntry.title })), icon('next', 18))
      : next
        ? h('a', { class: 'hero-next', href: `#/subject/${next.id.split('-')[0]}?open=${next.id}` },
          icon('play', 18), h('span', {}, h('small', { text: 'Next up' }), h('strong', { text: next.title })), icon('next', 18))
        : null);

  const cards = SUBJECTS.map((subject) => {
    const info = SUBJECT_INFO[subject];
    const total = (index.subjects[subject] ?? []).length;
    const done = store.completedTestIDs(subject).size;
    return h('a', {
      class: 'subject-card', href: `#/subject/${subject}`, dataset: { subject },
      'aria-label': `${info.title}. ${done} of ${total} tests tried`,
    },
      h('span', { class: 'subject-mark', 'aria-hidden': 'true', text: info.mark }),
      h('span', { class: 'subject-emoji', 'aria-hidden': 'true', text: info.emoji }),
      h('strong', { text: info.short }),
      h('span', { class: 'subject-tagline', text: info.tagline }),
      scoreBar(total ? done / total : 0, 'on-color'),
      h('small', { text: `${done} of ${total} tests tried` }));
  });

  root.append(page(ctx, { active: 'practice' },
    h('div', { class: 'greeting' },
      h('h1', { text: `G'day, ${store.greetingName}! 👋` }),
      h('p', { text: 'Year 5 NAPLAN practice' })),
    hero,
    sectionHeader('Pick a subject', perSubjectSummary(index)),
    h('div', { class: 'subject-grid' }, cards),
    h('aside', { class: 'card tip' },
      h('span', { class: 'tip-icon', 'aria-hidden': 'true', text: '💡' }),
      h('div', {}, h('strong', { text: `Test tip: ${tip[0]}` }), h('p', { text: tip[1] })))));
}

export async function subjectView(root, ctx, [subject], query) {
  const index = await loadIndex();
  const info = SUBJECT_INFO[subject];
  const tests = index.subjects[subject];
  if (!info || !tests) {
    ctx.navigate('/', { replace: true });
    return;
  }
  const store = ctx.store;
  let mode = query.get('mode') === 'training' ? 'training' : 'test';
  document.title = `${info.title} – NAPLAN Prep`;
  const average = store.averageFraction(subject);
  const tried = store.completedTestIDs(subject).size;

  const blurb = h('p', { class: 'mode-blurb' });
  const list = h('div', { class: 'test-list' });
  const modeButtons = Object.entries(MODES).map(([key, value]) => h('button', {
    class: 'mode', type: 'button', onclick: () => setMode(key),
  }, icon(key === 'test' ? 'clock' : 'bulb', 18), value.title));

  const setMode = (value) => {
    mode = value;
    history.replaceState(null, '', `#/subject/${subject}?mode=${mode}`);
    drawList();
  };

  function drawList() {
    modeButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(Object.keys(MODES)[i] === mode)));
    blurb.textContent = MODES[mode].blurb;
    const done = store.completedTestIDs(subject);
    const row = (entry) => {
      const best = store.best(entry.id);
      const size = subject === 'writing' ? '1 task' : `${entry.questionCount} questions`;
      const detail = mode === 'test' ? `Test ${entry.number} · ${size} · ${entry.durationMinutes} min` : `Test ${entry.number} · ${size} · no clock`;
      const badge = best
        ? ring(fractionOf(best), 52, 5, h('strong', { text: String(entry.number) }))
        : h('span', { class: 'test-number', text: String(entry.number), 'aria-hidden': 'true' });
      return h('button', {
        class: 'card test-row', type: 'button',
        'aria-label': `${entry.title}, ${entry.subtitle}${isChallenge(entry) ? ', challenge test' : ''}. ${best ? `Best score ${percentOf(best)} percent` : 'Not tried yet'}`,
        onclick: () => openIntro(ctx, entry, subject, mode),
      },
        badge,
        h('span', { class: 'test-titles' },
          h('strong', { text: entry.subtitle || entry.title }),
          isChallenge(entry) ? h('em', { class: 'badge-challenge' }, h('span', { 'aria-hidden': 'true', text: '🔥' }), 'Challenge') : null,
          h('span', { text: detail })),
        best
          ? h('span', { class: 'test-score' }, h('strong', { text: `${percentOf(best)}%` }), stars(starsFor(fractionOf(best)), 13))
          : h('span', { class: 'test-play', 'aria-hidden': 'true' }, icon('play', 16)));
    };
    list.replaceChildren(...Object.entries(LEVELS).flatMap(([level, info]) => {
      const group = tests.filter((entry) => (entry.level ?? 'standard') === level);
      if (!group.length) return [];
      const tried = group.filter((entry) => done.has(entry.id)).length;
      return [h('section', { class: 'test-group', dataset: { level } },
        h('div', { class: 'level-header' },
          h('div', {},
            h('h2', {}, level === 'challenge' ? h('span', { 'aria-hidden': 'true', text: '🔥 ' }) : null, info.title),
            h('p', { text: info.blurb })),
          h('span', { class: 'level-count', 'aria-label': `${tried} of ${group.length} tried`, text: `${tried}/${group.length}` })),
        group.map(row))];
    }));
  }
  drawList();

  root.append(page(ctx, { active: 'practice', subject, narrow: true },
    h('section', { class: 'subject-hero' },
      h('a', { class: 'round on-color', href: '#/', 'aria-label': 'Back' }, icon('back')),
      h('span', { class: 'subject-hero-emoji', 'aria-hidden': 'true', text: info.emoji }),
      h('h1', { text: info.title }),
      h('p', { text: info.tagline }),
      h('div', { class: 'pills' },
        h('span', { class: 'pill' }, icon('check', 14), `${tried}/${tests.length} tried`),
        average !== null ? h('span', { class: 'pill' }, icon('trend', 14), `Average ${Math.round(average * 100)}%`) : null)),
    h('div', { class: 'modes', role: 'group', 'aria-label': 'Mode' }, modeButtons),
    blurb,
    list));

  const open = tests.find((entry) => entry.id === query.get('open'));
  if (open) openIntro(ctx, open, subject, mode);
}

function challengeNote(subject) {
  if (subject === 'writing') return 'Challenge task: the prompt asks for something extra, so read it carefully before you plan.';
  if (subject === 'reading') return 'Challenge test: longer texts and questions that make you read between the lines.';
  return 'Challenge test: harder questions with more steps than tests 1 to 10. Take your time and check each step.';
}

function introPoints(entry, subject, mode) {
  if (subject === 'writing') {
    return mode === 'test'
      ? [`You have ${entry.durationMinutes} minutes: about 5 to plan, 30 to write and 5 to check.`,
        'The clock keeps running, even if you leave the page.',
        'When you finish you will mark your own writing with a checklist.']
      : ['No clock – take your time.',
        'Tap Coach for a plan, sentence starters, a word bank and a model answer.',
        'When you finish you will mark your own writing with a checklist.'];
  }
  return mode === 'test'
    ? ['The clock starts straight away and keeps running, even if you leave the page.',
      'You can flag a question and come back to it.',
      'Answers and explanations are shown when you finish.']
    : ['No clock – take your time.',
      'Stuck? Tap the light bulb for a hint.',
      entry.has3D ? 'Check each answer to see the steps, and explore shapes in 3D.' : 'Check each answer to see why it is right.'];
}

function openIntro(ctx, entry, subject, mode) {
  const best = ctx.store.best(entry.id);
  const fact = (emoji, title, value) => h('div', { class: 'fact' },
    h('span', { 'aria-hidden': 'true', text: emoji }), h('strong', { text: value }), h('small', { text: title }));
  openSheet((close) => [
    h('div', { class: 'sheet-head' },
      h('div', {}, h('small', { class: 'eyebrow', text: entry.title }), h('h2', { text: entry.subtitle || entry.title })),
      h('button', { class: 'round', type: 'button', 'aria-label': 'Close', onclick: () => close() }, icon('close'))),
    h('div', { class: 'facts' },
      fact(mode === 'test' ? '⏱️' : '💡', MODES[mode].title, mode === 'test' ? `${entry.durationMinutes} min` : 'No clock'),
      fact('📋', subject === 'writing' ? 'Task' : 'Questions', subject === 'writing' ? '1' : String(entry.questionCount)),
      fact('🏆', 'Best', best ? `${percentOf(best)}%` : '–')),
    isChallenge(entry)
      ? h('p', { class: 'challenge-note' }, h('span', { 'aria-hidden': 'true', text: '🔥' }), challengeNote(subject))
      : null,
    h('ul', { class: 'intro-points' }, introPoints(entry, subject, mode).map((point) => h('li', { text: point }))),
    h('button', {
      class: 'btn btn-primary', type: 'button',
      onclick: () => {
        close();
        Session.discard();
        ctx.navigate(`/session/${entry.id}/${mode}`);
      },
    }, icon('play', 16), mode === 'test' ? 'Start the clock' : 'Start training'),
  ], { className: 'sheet-wide', label: entry.title });
}

function openSettings(ctx) {
  const store = ctx.store;
  openSheet((close) => {
    const avatars = AVATARS.map((avatar) => h('button', {
      class: 'avatar-choice', type: 'button', text: avatar, 'aria-label': `Buddy ${avatar}`, 'aria-pressed': String(store.avatar === avatar),
      onclick: () => {
        store.chooseAvatar(avatar);
        avatars.forEach((button, i) => button.setAttribute('aria-pressed', String(AVATARS[i] === avatar)));
      },
    }));
    const finished = h('strong', { text: String(store.attempts.length) });
    return [
      h('div', { class: 'sheet-head' }, h('h2', { text: 'About you' }),
        h('button', { class: 'round', type: 'button', 'aria-label': 'Close', onclick: () => close() }, icon('close'))),
      h('label', { class: 'field' }, h('span', { text: 'Your first name' }),
        h('input', {
          type: 'text', value: store.name, maxlength: '24', placeholder: 'Champion', autocomplete: 'off',
          oninput: (event) => store.rename(event.target.value),
        })),
      h('div', { class: 'field' }, h('span', { text: 'Choose your buddy' }), h('div', { class: 'avatar-grid' }, avatars)),
      h('dl', { class: 'facts-list' }, h('dt', { text: 'Sessions finished' }), h('dd', {}, finished)),
      h('button', {
        class: 'btn btn-danger-soft', type: 'button', text: 'Reset all progress',
        onclick: async () => {
          const choice = await ask({
            title: 'Reset all progress?', message: 'This cannot be undone.',
            actions: [{ label: 'Delete every score and star', value: 'reset', kind: 'danger' }, { label: 'Cancel', value: 'cancel', kind: 'soft' }],
          });
          if (choice === 'reset') {
            store.resetAll();
            finished.textContent = '0';
          }
        },
      }),
      h('p', { class: 'fine-print', text: 'Practice questions on this site are original and were written for practice only. NAPLAN is run by the Australian Curriculum, Assessment and Reporting Authority (ACARA), which has no connection with this site. Scores and levels are a practice guide only. Your name and progress never leave this browser.' }),
      h('button', { class: 'btn btn-primary', type: 'button', text: 'Done', onclick: () => close() }),
    ];
  }, { className: 'sheet-wide', label: 'Profile and settings' }).then(() => ctx.refresh());
}
