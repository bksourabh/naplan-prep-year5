// The writing task: prompt, editor, coach, then marking your own work against the ten criteria.
import { MAX_RATING, RATING_LABELS, writingCriteria } from '../data.js';
import { ask, h, icon, openSheet, sectionHeader } from '../ui.js';
import { topBar } from './session.js';

export function renderWriting(api) {
  const { session, test, mode, shell, showResults } = api;
  const task = test.writing;
  const genreTitle = task.genre === 'narrative' ? 'Narrative' : 'Persuasive';
  const top = topBar(api, { title: `${genreTitle} writing` });
  const main = h('main', { class: 'session-main writing-main' });
  const bottom = h('footer', { class: 'session-bottom' });
  shell.append(top.bar, main, bottom);

  const draw = () => (session.phase === 'selfAssessing' ? drawAssessment() : drawEditor());

  function drawEditor() {
    const count = h('span', { class: 'chip word-count', 'aria-live': 'off' });
    const updateCount = () => {
      const words = session.wordCount;
      count.textContent = `${words} word${words === 1 ? '' : 's'}`;
    };
    const editor = h('textarea', {
      class: 'editor',
      placeholder: 'Start writing here…\n\nTip: spend the first 5 minutes planning.',
      'aria-label': 'Your writing',
      spellcheck: 'false', autocorrect: 'off', autocapitalize: 'sentences',
      oninput: (event) => {
        session.setWriting(event.target.value);
        updateCount();
      },
    });
    editor.value = session.writingText;
    updateCount();
    main.replaceChildren(
      promptCard(task, genreTitle),
      h('section', { class: 'card editor-card' },
        h('div', { class: 'editor-head' }, h('strong', {}, icon('pencil', 18), 'Your writing'), count),
        editor));

    const finish = async () => {
      const words = session.wordCount;
      const choice = await ask({
        title: 'Finished writing?',
        message: words < 150
          ? `You have written ${words} words. A strong Year 5 response is usually 200 words or more.`
          : `You have written ${words} words. Did you read it through to check spelling and punctuation?`,
        actions: [
          { label: "Yes, I'm finished", value: 'finish', kind: 'primary' },
          { label: 'Keep writing', value: 'stay', kind: 'soft' },
        ],
      });
      if (choice !== 'finish' || session.phase !== 'running') return;
      session.finish();
      draw();
      window.scrollTo({ top: 0 });
    };
    bottom.replaceChildren(h('div', { class: 'bottom-inner' },
      mode === 'training'
        ? h('button', { class: 'btn btn-warm', type: 'button', onclick: () => openCoach(task) }, icon('bulb'), 'Coach')
        : null,
      h('button', { class: 'btn btn-primary grow', type: 'button', onclick: finish }, "I'm finished", icon('check'))));
  }

  function drawAssessment() {
    const criteria = writingCriteria(task);
    const ratings = {};
    const done = h('button', { class: 'btn btn-primary grow', type: 'button', disabled: true });
    const updateDone = () => {
      const rated = Object.keys(ratings).length;
      done.disabled = rated < criteria.length;
      done.textContent = rated < criteria.length ? `Rate all ${criteria.length} to finish (${rated} done)` : 'See my results';
    };
    done.addEventListener('click', () => {
      session.completeWriting(ratings);
      if (session.attempt) showResults();
    });
    updateDone();

    main.replaceChildren(
      h('div', { class: 'assess-intro' },
        h('h1', { text: 'Be your own marker ✏️' }),
        h('p', { text: 'Read your writing again, then rate yourself on the ten things NAPLAN markers look for. Be honest – it shows you what to practise next.' })),
      h('details', { class: 'card fold' },
        h('summary', {}, icon('doc', 18), `My writing · ${session.wordCount} words`, icon('down', 18)),
        h('p', { class: 'my-writing', text: session.writingText.trim() || '(nothing written)' })),
      h('details', { class: 'card fold tinted' },
        h('summary', {}, icon('book', 18), 'Compare with a model answer', icon('down', 18)),
        sectionHeader('Model answer', task.promptTitle),
        modelAnswer(task)),
      ...criteria.map((criterion) => {
        const buttons = RATING_LABELS.map(([label, emoji], value) => h('button', {
          class: 'rate', type: 'button', 'aria-pressed': 'false',
          onclick: () => {
            ratings[criterion.id] = Math.min(value, MAX_RATING);
            buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === value)));
            updateDone();
          },
        }, h('span', { 'aria-hidden': 'true', text: emoji }), label));
        return h('section', { class: 'card criterion' },
          h('div', { class: 'criterion-head' },
            h('span', { class: 'criterion-icon', 'aria-hidden': 'true', text: criterion.emoji }),
            h('div', {}, h('h2', { text: criterion.title }), h('p', { text: criterion.question }))),
          h('div', { class: 'rates', role: 'group', 'aria-label': `Rate: ${criterion.title}` }, buttons));
      }));
    bottom.replaceChildren(h('div', { class: 'bottom-inner' }, done));
  }

  draw();

  return {
    updateClock: top.updateClock,
    timeUp: async () => {
      document.querySelectorAll('dialog[open]').forEach((dialog) => {
        dialog.close();
        dialog.remove();
      });
      draw();
      window.scrollTo({ top: 0 });
      await ask({
        emoji: '⏰', title: "Time's up!", message: 'Pencils down! Now have a look back over your writing.',
        actions: [{ label: 'OK', value: 'ok', kind: 'primary' }],
      });
    },
  };
}

/** The stimulus the student writes about. */
function promptCard(task, genreTitle) {
  return h('details', { class: 'prompt-card', open: true },
    h('summary', {},
      h('span', { class: 'prompt-emoji', 'aria-hidden': 'true', text: task.emoji }),
      h('span', { class: 'prompt-titles' }, h('small', { text: genreTitle.toUpperCase() }), h('strong', { text: task.promptTitle })),
      icon('down')),
    h('p', { class: 'prompt-stimulus', text: task.stimulus }),
    h('ul', { class: 'prompt-ideas' }, task.ideas.map((idea) => h('li', { text: idea }))));
}

function openCoach(task) {
  const tabs = ['Plan', 'Starters', 'Words', 'Model'];
  openSheet((close) => {
    const body = h('div', { class: 'coach-body' });
    const buttons = tabs.map((name) => h('button', {
      class: 'segment', type: 'button', role: 'tab', text: name, onclick: () => show(name),
    }));
    const show = (name) => {
      buttons.forEach((button, i) => button.setAttribute('aria-selected', String(tabs[i] === name)));
      body.replaceChildren(...coachTab(task, name));
      body.scrollTop = 0;
    };
    show('Plan');
    return [
      h('div', { class: 'sheet-head' }, h('h2', { text: 'Writing coach' }),
        h('button', { class: 'round', type: 'button', 'aria-label': 'Close', onclick: () => close() }, icon('close'))),
      h('div', { class: 'segments', role: 'tablist' }, buttons),
      body,
    ];
  }, { className: 'sheet-wide sheet-coach', label: 'Writing coach' });
}

function coachTab(task, name) {
  if (name === 'Plan') {
    return [
      sectionHeader(`Plan your ${task.genre === 'narrative' ? 'story' : 'argument'}`, 'Spend about 5 minutes planning before you write.'),
      h('ol', { class: 'plan' }, task.structure.map((part) => h('li', {}, h('div', {}, h('strong', { text: part.part }), h('p', { text: part.tip }))))),
    ];
  }
  if (name === 'Starters') {
    return [
      sectionHeader('Sentence starters', 'Borrow one to get going.'),
      h('ul', { class: 'starters' }, task.sentenceStarters.map((starter) => h('li', { text: starter }))),
    ];
  }
  if (name === 'Words') {
    return [
      sectionHeader('Word bank', 'Strong words make strong writing.'),
      h('div', { class: 'word-bank' }, task.wordBank.map((word) => h('span', { class: 'word', text: word }))),
    ];
  }
  return [sectionHeader('Model answer', 'Read it for ideas, then write your own.'), modelAnswer(task)];
}

/** The model response with the annotated phrases highlighted, followed by why each one works. */
export function modelAnswer(task) {
  const notes = task.sampleNotes ?? [];
  const marks = [];
  notes.forEach((note, index) => {
    const at = task.sample.indexOf(note.quote);
    if (at >= 0) marks.push({ start: at, end: at + note.quote.length, index });
  });
  marks.sort((a, b) => a.start - b.start);
  const paragraphsOut = [];
  let offset = 0;
  for (const paragraph of task.sample.split('\n\n')) {
    const start = offset;
    const end = start + paragraph.length;
    offset = end + 2;
    const p = h('p');
    let cursor = start;
    for (const mark of marks) {
      if (mark.end <= cursor || mark.start >= end) continue;
      const from = Math.max(mark.start, cursor);
      const to = Math.min(mark.end, end);
      if (from > cursor) p.append(task.sample.slice(cursor, from));
      p.append(h('mark', { class: `note-${mark.index % 6}`, text: task.sample.slice(from, to) }));
      cursor = to;
    }
    if (cursor < end) p.append(task.sample.slice(cursor, end));
    paragraphsOut.push(p);
  }
  return h('div', { class: 'model' },
    h('div', { class: 'model-text' }, paragraphsOut),
    notes.length ? h('h3', { text: 'What makes it work' }) : null,
    h('ul', { class: 'model-notes' }, notes.map((note, index) => h('li', { class: `note-${index % 6}` },
      h('q', { text: note.quote }), h('p', { text: note.note })))));
}
