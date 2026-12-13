// Results after a session, the answer review, and the progress dashboard.
import { clockString, fractionOf, isCorrect, levelFor, percentOf, starsFor } from '../checker.js';
import { loadIndex, loadTest, MODES, passageFor, RATING_LABELS, strandEmoji, strandTitle, SUBJECT_INFO, SUBJECTS, findEntry } from '../data.js';
import { Session } from '../session.js';
import { confetti, formatDate, h, icon, ring, scoreBar, sectionHeader, stars, statTile } from '../ui.js';
import { page } from './home.js';
import { explanationPanel, passageView, questionCard } from './question.js';

function missing(root, ctx) {
  root.append(page(ctx, { narrow: true },
    h('div', { class: 'card empty' },
      h('span', { class: 'empty-emoji', 'aria-hidden': 'true', text: '🔍' }),
      h('h1', { text: 'That result is not here' }),
      h('p', { text: 'It may have been reset, or it was saved in a different browser.' }),
      h('a', { class: 'btn btn-primary', href: '#/' }, 'Back to practice'))));
}

export async function resultsView(root, ctx, [attemptID], query) {
  const attempt = ctx.store.attempt(attemptID);
  if (!attempt) return missing(root, ctx);
  const test = await loadTest(attempt.testID);
  const subject = attempt.subject;
  const fraction = fractionOf(attempt);
  const level = levelFor(fraction);
  const starCount = starsFor(fraction);
  const isWriting = subject === 'writing';
  document.title = `Results: ${test.title} – NAPLAN Prep`;

  const tiles = [statTile('％', `${percentOf(attempt)}%`, isWriting ? 'Self score' : 'Score'),
    statTile('⏱️', clockString(attempt.secondsUsed), attempt.mode === 'test' ? `of ${test.durationMinutes} min used` : 'Time spent')];
  if (isWriting) tiles.push(statTile('🔡', String(attempt.writing?.wordCount ?? 0), 'Words written'));
  else tiles.push(statTile('⚡', `${Math.round(attempt.secondsUsed / Math.max(attempt.total, 1))}s`, 'Per question'));

  const strands = Object.entries(attempt.strands ?? {});
  const skillRows = isWriting
    ? h('section', { class: 'card' },
      sectionHeader('Your self-check', 'Pick one "Not yet" skill to focus on next time.'),
      h('ul', { class: 'skill-list' }, strands.map(([key, score]) => {
        const [label, emoji] = RATING_LABELS[Math.min(Math.max(score.correct, 0), 2)];
        return h('li', { class: 'skill-line' }, h('span', { text: strandTitle(key, subject) }), h('span', { class: 'rating-tag', text: `${emoji} ${label}` }));
      })))
    : h('section', { class: 'card' },
      sectionHeader('How you went by skill'),
      h('ul', { class: 'skill-list' }, strands
        .sort((a, b) => strandTitle(a[0], subject).localeCompare(strandTitle(b[0], subject)))
        .map(([key, score]) => h('li', {},
          h('div', { class: 'skill-line' },
            h('span', {}, h('span', { 'aria-hidden': 'true', text: `${strandEmoji(key)} ` }), strandTitle(key, subject)),
            h('strong', { text: `${score.correct}/${score.total}` })),
          scoreBar(score.total ? score.correct / score.total : 0)))));

  const retry = () => {
    Session.discard();
    ctx.navigate(`/session/${attempt.testID}/${attempt.mode}`);
  };

  root.append(page(ctx, { subject, narrow: true },
    h('section', { class: 'card result-hero' },
      h('h1', { text: attempt.mode === 'test' ? 'Test complete!' : 'Training complete!' }),
      h('p', { class: 'result-test', text: `${test.title} · ${test.subtitle}` }),
      ring(fraction, 190, 18, [h('strong', { text: String(attempt.correct) }), h('span', { text: `out of ${attempt.total}` })],
        { label: `${attempt.correct} out of ${attempt.total}` }),
      stars(starCount, 40),
      h('span', { class: 'level' }, h('span', { 'aria-hidden': 'true', text: level.emoji }), level.name),
      h('p', { class: 'level-message', text: level.message })),
    h('div', { class: 'stat-row' }, tiles),
    strands.length ? skillRows : null,
    isWriting && attempt.writing?.text
      ? h('details', { class: 'card fold' },
        h('summary', {}, icon('doc', 18), `My writing · ${attempt.writing.wordCount} words`, icon('down', 18)),
        h('p', { class: 'my-writing', text: attempt.writing.text }))
      : null,
    h('div', { class: 'result-actions' },
      isWriting ? null : h('a', { class: 'btn btn-primary', href: `#/review/${attempt.id}` }, icon('search', 18), 'Review answers & explanations'),
      h('div', { class: 'button-pair' },
        h('button', { class: 'btn btn-soft', type: 'button', onclick: retry }, icon('retry', 18), 'Try again'),
        h('a', { class: 'btn btn-soft', href: `#/subject/${subject}?mode=${attempt.mode}` }, 'Done')))));

  if (query.has('new')) {
    // Celebrate once: drop the marker so going back to this page does not replay it.
    history.replaceState(null, '', `#/results/${attempt.id}`);
    if (fraction >= 0.65) confetti();
  }
}

export async function reviewView(root, ctx, [attemptID], query) {
  const attempt = ctx.store.attempt(attemptID);
  if (!attempt || attempt.subject === 'writing') return missing(root, ctx);
  const test = await loadTest(attempt.testID);
  const subject = attempt.subject;
  document.title = `Review: ${test.title} – NAPLAN Prep`;
  const all = test.questions.map((question, index) => ({ question, number: index + 1 }));
  const missed = all.filter(({ question }) => !isCorrect(question, attempt.answers[question.id]));
  let missedOnly = query.get('missed') === '1';
  let position = Math.max(0, (Number(query.get('q')) || 1) - 1);
  let cleanups = [];
  const release = () => cleanups.splice(0).forEach((fn) => fn());

  const reading = test.questions.some((question) => question.passageId);
  const body = h('div', { class: 'review-body' });
  const counter = h('span', { class: 'review-count' });
  const previous = h('button', { class: 'btn btn-soft square', type: 'button', 'aria-label': 'Previous', onclick: () => step(-1) }, icon('back'));
  const next = h('button', { class: 'btn btn-soft square', type: 'button', 'aria-label': 'Next', onclick: () => step(1) }, icon('next'));
  const filters = [['All', false], ['Missed', true]].map(([label, value]) => h('button', {
    class: 'segment', type: 'button', text: value ? `${label} (${missed.length})` : label,
    onclick: () => {
      missedOnly = value;
      position = 0;
      draw();
    },
  }));

  const step = (delta) => {
    const list = missedOnly ? missed : all;
    const target = position + delta;
    if (target < 0 || target >= list.length) return;
    position = target;
    draw();
    window.scrollTo({ top: 0 });
  };

  function draw() {
    release();
    const list = missedOnly ? missed : all;
    filters.forEach((button, i) => button.setAttribute('aria-pressed', String((i === 1) === missedOnly)));
    position = Math.min(position, Math.max(list.length - 1, 0));
    previous.disabled = position === 0;
    next.disabled = position >= list.length - 1;
    counter.textContent = list.length ? `${position + 1} of ${list.length}` : '';
    if (!list.length) {
      body.replaceChildren(h('div', { class: 'card empty' },
        h('span', { class: 'empty-emoji', 'aria-hidden': 'true', text: '🎉' }),
        h('h2', { text: 'Nothing missed!' }), h('p', { text: 'You got every question right.' })));
      return;
    }
    const { question, number } = list[position];
    const answer = attempt.answers[question.id];
    const passage = reading ? passageFor(test, question) : null;
    body.replaceChildren(
      passage ? h('details', { class: 'card fold passage-fold' },
        h('summary', {}, icon('book', 18), `Read the text: ${passage.title}`, icon('down', 18)), passageView(passage)) : '',
      questionCard(question, number, subject, { answer, locked: true, reveal: true }),
      explanationPanel(question, answer, (fn) => cleanups.push(fn), { explorerMode: query.get('mode3d') }));
  }

  const onKey = (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey || document.querySelector('dialog[open]')) return;
    if (event.key === 'ArrowRight') step(1);
    else if (event.key === 'ArrowLeft') step(-1);
  };
  document.addEventListener('keydown', onKey);

  root.append(h('div', { class: 'session review', dataset: { subject } },
    h('header', { class: 'session-top' },
      h('a', { class: 'round', href: `#/results/${attempt.id}`, 'aria-label': 'Back to results' }, icon('back')),
      h('div', { class: 'top-titles' }, h('strong', { class: 'top-title', text: 'Review' }), h('span', { text: test.title })),
      h('div', { class: 'segments small', role: 'group', 'aria-label': 'Which questions' }, filters)),
    h('main', { class: 'session-main' }, body),
    h('footer', { class: 'session-bottom' }, h('div', { class: 'bottom-inner spread' }, previous, counter, next))));
  draw();

  return () => {
    release();
    document.removeEventListener('keydown', onKey);
  };
}

export async function progressView(root, ctx) {
  const index = await loadIndex();
  const store = ctx.store;
  document.title = 'My Progress – NAPLAN Prep';
  if (!store.attempts.length) {
    root.append(page(ctx, { active: 'progress', narrow: true },
      h('h1', { class: 'page-title', text: 'My Progress' }),
      h('div', { class: 'card empty' },
        h('span', { class: 'empty-emoji', 'aria-hidden': 'true', text: '📈' }),
        h('h2', { text: 'Nothing here yet' }),
        h('p', { text: 'Finish a test or a training session and your scores, stars and strongest skills will show up here.' }),
        h('a', { class: 'btn btn-primary', href: '#/' }, 'Start practising'))));
    return;
  }

  const average = store.averageFraction();
  const chart = h('div', { class: 'subject-chart', role: 'img', 'aria-label': 'Average score by subject' },
    SUBJECTS.map((subject) => {
      const value = store.averageFraction(subject);
      return h('div', { class: 'chart-col', dataset: { subject } },
        h('span', { class: 'chart-value', text: value === null ? '–' : `${Math.round(value * 100)}%` }),
        h('div', { class: 'chart-track' }, h('div', { class: 'chart-bar', style: { height: `${Math.round((value ?? 0) * 100)}%` } })),
        h('span', { class: 'chart-label', text: SUBJECT_INFO[subject].short }));
    }));

  const skills = h('div', { class: 'skills' });
  let skillSubject = SUBJECTS.find((subject) => store.strandMastery(subject).length) ?? 'numeracy';
  const skillTabs = SUBJECTS.map((subject) => h('button', {
    class: 'segment', type: 'button', text: SUBJECT_INFO[subject].short,
    onclick: () => {
      skillSubject = subject;
      drawSkills();
    },
  }));
  function drawSkills() {
    skillTabs.forEach((button, i) => button.setAttribute('aria-pressed', String(SUBJECTS[i] === skillSubject)));
    skills.dataset.subject = skillSubject;
    const mastery = store.strandMastery(skillSubject);
    skills.replaceChildren(mastery.length
      ? h('ul', { class: 'skill-list' }, mastery.map((item) => h('li', {},
        h('div', { class: 'skill-line' },
          h('span', {}, h('span', { 'aria-hidden': 'true', text: `${strandEmoji(item.strand)} ` }), strandTitle(item.strand, skillSubject)),
          h('strong', { text: `${Math.round(item.fraction * 100)}%` })),
        scoreBar(item.fraction))))
      : h('p', { class: 'muted', text: `No ${SUBJECT_INFO[skillSubject].short.toLowerCase()} sessions yet.` }));
  }
  drawSkills();

  const recent = [...store.attempts].reverse().slice(0, 12).map((attempt) => {
    const entry = findEntry(index, attempt.testID);
    return h('a', { class: 'recent', href: `#/results/${attempt.id}`, dataset: { subject: attempt.subject } },
      h('span', { class: 'recent-emoji', 'aria-hidden': 'true', text: SUBJECT_INFO[attempt.subject]?.emoji ?? '📝' }),
      h('span', { class: 'test-titles' },
        h('strong', { text: entry?.title ?? attempt.testID }),
        h('span', { text: `${MODES[attempt.mode]?.title ?? attempt.mode} · ${formatDate(attempt.date)}` })),
      h('span', { class: 'test-score' }, h('strong', { text: `${attempt.correct}/${attempt.total}` }), stars(starsFor(fractionOf(attempt)), 13)));
  });

  root.append(page(ctx, { active: 'progress', narrow: true },
    h('h1', { class: 'page-title', text: 'My Progress' }),
    h('div', { class: 'stat-row four' },
      statTile('✅', String(store.attempts.length), 'Sessions finished'),
      statTile('％', `${Math.round((average ?? 0) * 100)}%`, 'Average score'),
      statTile('⭐', String(store.totalStars), 'Stars earned'),
      statTile('🔥', String(store.streak()), 'Day streak')),
    h('section', { class: 'card' }, sectionHeader('Average by subject'), chart),
    h('section', { class: 'card' },
      sectionHeader('Skills', 'Weakest first – these are the ones to practise.'),
      h('div', { class: 'segments', role: 'group', 'aria-label': 'Subject' }, skillTabs), skills),
    h('section', { class: 'card' }, sectionHeader('Recent sessions'), h('div', { class: 'recent-list' }, recent))));
}
