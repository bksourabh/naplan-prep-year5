// The test / training screen for question-based subjects, and the shared top bar and clock.
import { clockString, durationString, isCorrect } from '../checker.js';
import { loadTest, passageFor, SUBJECT_INFO } from '../data.js';
import { Session } from '../session.js';
import { ask, h, icon, openSheet } from '../ui.js';
import { explanationPanel, hintCard, passageView, questionCard } from './question.js';
import { renderWriting } from './writing.js';

export async function sessionView(root, ctx, [testID, mode], query) {
  const test = await loadTest(testID);
  const saved = Session.restore(testID, mode);
  const session = new Session(test, mode, { saved });
  session.save();
  const subject = test.subject;
  document.title = `${test.title} – NAPLAN Prep`;

  const cleanups = [];
  const shell = h('div', { class: 'session', dataset: { subject } });
  root.append(shell);

  const leave = async () => {
    const writing = session.isWriting;
    const choice = await ask({
      title: writing ? 'Leave without saving?' : `Leave this ${mode === 'test' ? 'test' : 'session'}?`,
      message: writing ? 'Your writing will not be saved.' : 'Your answers so far will not be saved.',
      actions: [
        { label: writing ? 'Leave and lose my writing' : 'Leave without saving', value: 'leave', kind: 'danger' },
        { label: 'Stay', value: 'stay', kind: 'soft' },
      ],
    });
    if (choice === 'leave') {
      Session.discard();
      ctx.navigate(`/subject/${subject}?mode=${mode}`, { replace: true });
    }
  };

  // Saving happens the moment a test is handed in, so nothing is lost if the page is closed straight after.
  let recorded = false;
  const record = () => {
    if (recorded || !session.attempt) return;
    recorded = true;
    ctx.store.record(session.attempt);
    Session.discard();
  };
  const showResults = () => {
    record();
    ctx.navigate(`/results/${session.attempt.id}?new=1`, { replace: true });
  };

  const api = { session, test, subject, mode, shell, ctx, leave, record, showResults, query, keep: (fn) => cleanups.push(fn) };
  const controller = session.isWriting ? renderWriting(api) : renderQuestions(api);

  // The clock: based on a deadline, so it stays right even if the tab sleeps or the page reloads.
  const beat = () => {
    if (session.phase === 'finished') return;
    if (session.tick()) controller.timeUp();
    controller.updateClock();
  };
  const timer = setInterval(beat, 250);
  cleanups.push(() => clearInterval(timer));
  document.addEventListener('visibilitychange', beat);
  cleanups.push(() => document.removeEventListener('visibilitychange', beat));
  beat();

  return () => cleanups.splice(0).forEach((fn) => fn());
}

/** Close button, title, clock and (optionally) the all-questions button. */
export function topBar({ session, subject, mode, leave }, { title, onGrid = null }) {
  const clockText = h('span', { class: 'clock-text' });
  const clock = h('div', { class: 'clock', role: 'timer' }, icon('clock', 18), clockText);
  const heading = h('strong', { class: 'top-title', text: title });
  const bar = h('header', { class: 'session-top' },
    h('button', { class: 'round', type: 'button', 'aria-label': 'Close', onclick: leave }, icon('close')),
    h('div', { class: 'top-titles' }, heading,
      h('span', { text: `${SUBJECT_INFO[subject].short} Test ${session.test.number} · ${mode === 'test' ? 'Timed' : 'Training'}` })),
    clock,
    onGrid ? h('button', { class: 'round tinted', type: 'button', 'aria-label': 'All questions', onclick: onGrid }, icon('grid')) : null);
  let lastLabelMinute = null;
  const updateClock = () => {
    const remaining = session.remainingSeconds;
    const seconds = remaining ?? session.elapsedSeconds;
    clockText.textContent = clockString(seconds);
    clock.classList.toggle('low', remaining !== null && remaining <= 300 && remaining > 60);
    clock.classList.toggle('critical', remaining !== null && remaining <= 60);
    // Screen readers hear the time once a minute instead of every second.
    const minute = Math.floor(seconds / 60);
    if (minute !== lastLabelMinute) {
      lastLabelMinute = minute;
      clock.setAttribute('aria-label', remaining !== null ? `Time left: ${durationString(minute * 60)}` : `Time spent: ${durationString(minute * 60)}`);
    }
  };
  return { bar, heading, updateClock };
}

function renderQuestions(api) {
  const { session, test, subject, mode, shell, record, showResults, query, keep } = api;
  const questions = session.questions;
  const reading = questions.some((question) => question.passageId);
  let explanationCleanups = [];
  let shownPassage = null;
  let scrollToExplanation = false;

  const top = topBar(api, { title: '', onGrid: () => openNavigator() });
  const progress = h('i');
  const passageHost = h('div', { class: 'passage-host' });
  const questionColumn = h('div', { class: 'question-column' });
  const main = h('main', { class: reading ? 'session-main reading' : 'session-main' },
    reading ? passagePane(passageHost) : null, questionColumn);
  const bottom = h('footer', { class: 'session-bottom' });
  shell.append(top.bar, h('div', { class: 'progress-line', 'aria-hidden': 'true' }, progress), main, bottom);

  const releaseExplanation = () => explanationCleanups.splice(0).forEach((fn) => fn());
  keep(releaseExplanation);

  const handIn = async () => {
    const left = mode === 'test' ? session.unansweredCount : session.uncheckedCount;
    const parts = [left > 0
      ? `You still have ${left} question${left === 1 ? '' : 's'} to ${mode === 'test' ? 'answer' : 'check'}.`
      : 'You have answered every question.'];
    const remaining = session.remainingSeconds;
    if (remaining) parts.push(`There is ${clockString(remaining)} left on the clock.`);
    const choice = await ask({
      title: mode === 'test' ? 'Hand in your test?' : 'Finish training?',
      message: parts.join(' '),
      actions: [
        { label: mode === 'test' ? 'Hand in my test' : 'Finish training', value: 'finish', kind: 'primary' },
        { label: 'Keep going', value: 'stay', kind: 'soft' },
      ],
    });
    if (choice !== 'finish' || session.phase !== 'running') return;
    session.finish();
    showResults();
  };

  const move = (index) => {
    if (index < 0 || index >= questions.length || index === session.index) return;
    session.go(index);
    draw();
    window.scrollTo({ top: 0 });
  };

  const check = () => {
    const question = session.current;
    if (session.checked.has(question.id)) return;
    session.check(question);
    scrollToExplanation = true;
    draw();
  };

  const primary = () => {
    const question = session.current;
    if (mode === 'training' && !session.checked.has(question.id)) return check();
    return session.isLast ? handIn() : move(session.index + 1);
  };

  function draw() {
    const question = session.current;
    const number = session.index + 1;
    const checked = session.checked.has(question.id);
    top.heading.textContent = `Question ${number} of ${questions.length}`;
    progress.style.width = `${((mode === 'test' ? questions.length - session.unansweredCount : session.checked.size) / questions.length) * 100}%`;

    if (reading) {
      const passage = passageFor(test, question);
      if (passage?.id !== shownPassage) {
        shownPassage = passage?.id ?? null;
        passageHost.replaceChildren(passage ? passageView(passage) : '');
        passageHost.scrollTop = 0;
      }
    }

    releaseExplanation();
    const card = questionCard(question, number, subject, {
      answer: session.answers[question.id],
      locked: session.isLocked(question),
      reveal: checked,
      onAnswer: (value) => {
        session.setAnswer(question, session.answers[question.id] === value && mode === 'test' ? null : value);
        draw();
      },
      onInput: (value) => {
        session.setAnswer(question, value);
        drawBottom();
      },
      onSubmit: () => {
        if (mode === 'training') check();
      },
    });
    const pieces = [card];
    if (mode === 'training' && !checked && session.hinted.has(question.id)) pieces.push(hintCard(question));
    let explanation = null;
    if (checked) {
      explanation = explanationPanel(question, session.answers[question.id], (fn) => explanationCleanups.push(fn),
        { explorerMode: query.get('mode3d') });
      pieces.push(explanation);
    }
    questionColumn.replaceChildren(...pieces);
    drawBottom();

    if (scrollToExplanation && explanation) {
      scrollToExplanation = false;
      const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      requestAnimationFrame(() => explanation.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' }));
    }
  }

  function drawBottom() {
    const question = session.current;
    const checked = session.checked.has(question.id);
    const back = h('button', {
      class: 'btn btn-soft square', type: 'button', 'aria-label': 'Previous question', disabled: session.index === 0,
      onclick: () => move(session.index - 1),
    }, icon('back'));
    const buttons = [back];
    if (mode === 'test') {
      const flagged = session.flags.has(question.id);
      buttons.push(h('button', {
        class: `btn btn-soft square${flagged ? ' flagged' : ''}`, type: 'button', 'aria-pressed': String(flagged),
        'aria-label': flagged ? 'Remove flag' : 'Flag to check later',
        onclick: () => {
          session.toggleFlag(question);
          drawBottom();
        },
      }, icon('flag')));
      buttons.push(h('button', { class: 'btn btn-primary grow', type: 'button', onclick: primary },
        session.isLast ? 'Finish' : 'Next', icon(session.isLast ? 'check' : 'next')));
    } else if (checked) {
      buttons.push(h('button', { class: 'btn btn-primary grow', type: 'button', onclick: primary },
        session.isLast ? 'Finish' : 'Next question', icon(session.isLast ? 'check' : 'next')));
    } else {
      if (!session.hinted.has(question.id)) {
        buttons.push(h('button', {
          class: 'btn btn-soft square hint-button', type: 'button', 'aria-label': 'Show a hint',
          onclick: () => {
            session.showHint(question);
            draw();
          },
        }, icon('bulb')));
      }
      buttons.push(h('button', { class: 'btn btn-primary grow', type: 'button', onclick: primary },
        session.isAnswered(question) ? 'Check answer' : 'Show me the answer'));
    }
    bottom.replaceChildren(h('div', { class: 'bottom-inner' }, buttons));
  }

  function openNavigator() {
    openSheet((close) => {
      const legend = (className, text) => h('span', { class: 'legend-item' }, h('i', { class: `dot ${className}` }), text);
      return [
        h('div', { class: 'sheet-head' }, h('h2', { text: 'All questions' }),
          h('button', { class: 'round', type: 'button', 'aria-label': 'Close', onclick: () => close() }, icon('close'))),
        h('div', { class: 'legend' },
          mode === 'test'
            ? [legend('done', 'Answered'), legend('flag', 'Flagged'), legend('todo', 'To do')]
            : [legend('right', 'Correct'), legend('wrong', 'Not yet'), legend('todo', 'To do')]),
        h('div', { class: 'navigator' }, questions.map((question, index) => {
          const checked = session.checked.has(question.id);
          const state = mode === 'test'
            ? (session.isAnswered(question) ? 'done' : 'todo')
            : (checked ? (isCorrect(question, session.answers[question.id]) ? 'right' : 'wrong') : 'todo');
          const flagged = session.flags.has(question.id);
          const words = { done: 'answered', todo: 'to do', right: 'correct', wrong: 'not correct' }[state];
          return h('button', {
            class: `nav-cell ${state}${index === session.index ? ' current' : ''}${flagged ? ' flagged' : ''}`,
            type: 'button', 'aria-label': `Question ${index + 1}, ${words}${flagged ? ', flagged' : ''}`,
            onclick: () => {
              close();
              move(index);
            },
          }, String(index + 1));
        })),
        h('button', {
          class: 'btn btn-primary', type: 'button', text: mode === 'test' ? 'Hand in my test' : 'Finish training',
          onclick: () => {
            close();
            handIn();
          },
        }),
      ];
    }, { className: 'sheet-wide', label: 'All questions' });
  }

  // Keyboard: A–D or 1–4 choose, Enter moves on, arrows step through the questions.
  const onKey = (event) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    if (document.querySelector('dialog[open]')) return;
    const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName);
    if (typing) return;
    const question = session.current;
    const key = event.key.toLowerCase();
    const index = { a: 0, b: 1, c: 2, d: 3, 1: 0, 2: 1, 3: 2, 4: 3 }[key];
    if (index !== undefined && question.kind === 'choice' && !session.isLocked(question) && index < question.options.length) {
      session.setAnswer(question, index);
      draw();
    } else if (key === 'enter' && event.target.tagName !== 'BUTTON') {
      event.preventDefault();
      primary();
    } else if (key === 'arrowright') move(session.index + 1);
    else if (key === 'arrowleft') move(session.index - 1);
  };
  document.addEventListener('keydown', onKey);
  keep(() => document.removeEventListener('keydown', onKey));

  // Debug helpers for screenshots and tests: ?q=5 jumps to a question, ?check=1 checks it.
  if (query.has('q')) session.go(Math.min(Math.max(Number(query.get('q')) - 1 || 0, 0), questions.length - 1));
  if (query.has('check') && mode === 'training') session.check(session.current);
  draw();

  return {
    updateClock: top.updateClock,
    timeUp: async () => {
      // The test is already marked; close anything that is open and show where to go next.
      record();
      document.querySelectorAll('dialog[open]').forEach((dialog) => {
        dialog.close();
        dialog.remove();
      });
      draw();
      await ask({
        emoji: '⏰', title: "Time's up!",
        message: "The clock has run out, so your test has been handed in. Let's see how you went.",
        actions: [{ label: 'OK', value: 'ok', kind: 'primary' }],
      });
      showResults();
    },
  };
}

/** The reading text with a handle to make it taller or shorter on small screens. */
function passagePane(host) {
  const pane = h('div', { class: 'passage-pane' }, host);
  const handle = h('div', {
    class: 'passage-handle', role: 'separator', tabindex: '0', 'aria-orientation': 'horizontal',
    'aria-label': 'Drag to resize the text', title: 'Drag to resize',
  }, h('span', { 'aria-hidden': 'true', text: '⇕' }), 'Drag to resize');
  let height = null;
  const setHeight = (value) => {
    height = Math.min(Math.max(value, window.innerHeight * 0.16), window.innerHeight * 0.66);
    pane.style.setProperty('--passage-height', `${Math.round(height)}px`);
  };
  handle.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    handle.setPointerCapture(event.pointerId);
    const startY = event.clientY;
    const startHeight = host.getBoundingClientRect().height;
    const onMove = (moveEvent) => setHeight(startHeight + moveEvent.clientY - startY);
    const onUp = () => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onUp);
      handle.removeEventListener('pointercancel', onUp);
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onUp);
  });
  handle.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    setHeight((height ?? host.getBoundingClientRect().height) + (event.key === 'ArrowDown' ? 40 : -40));
  });
  pane.append(handle);
  return pane;
}
