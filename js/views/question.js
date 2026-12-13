// The pieces of a question that the test, training and review screens share.
import { correctAnswerText, figureForExplanation, isBlank, isCorrect } from '../checker.js';
import { GENRE_LABELS, paragraphs, strandEmoji, strandTitle } from '../data.js';
import { is3D, mountFigure3D, renderFigure } from '../figures.js';
import { chip, difficultyDots, h, icon, pick, plain, rich } from '../ui.js';

export const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

/**
 * The question card.
 * @param state { answer, locked, reveal, onAnswer(value), onInput(value), onSubmit() }
 *   `reveal` marks the right and wrong answers (training after checking, and review).
 */
export function questionCard(question, number, subject, state) {
  const card = h('section', { class: 'card question', 'aria-label': `Question ${number}` },
    h('div', { class: 'question-meta' },
      h('span', { class: 'question-number', text: String(number), 'aria-hidden': 'true' }),
      chip(strandTitle(question.strand, subject), strandEmoji(question.strand)),
      difficultyDots(question.difficulty)),
    rich(question.prompt, 'h1', 'prompt'),
    question.sentence ? rich(question.sentence, 'p', 'sentence') : null,
    question.figure ? h('div', { class: 'figure-panel' }, renderFigure(question.figure)) : null,
    question.kind === 'choice' ? choiceOptions(question, state) : entryField(question, state));
  return card;
}

function optionState(question, index, state) {
  const chosen = state.answer === index;
  if (!state.reveal) return chosen ? 'chosen' : '';
  if (index === question.answer) return 'right';
  return chosen ? 'wrong' : 'dim';
}

function choiceOptions(question, state) {
  const pictures = Array.isArray(question.optionFigures);
  return h('div', { class: pictures ? 'options options-pictures' : 'options', role: 'group', 'aria-label': 'Answers' },
    question.options.map((option, index) => {
      const mode = optionState(question, index, state);
      const badge = h('span', { class: 'letter', 'aria-hidden': 'true' },
        mode === 'right' ? icon('check', 16) : mode === 'wrong' ? icon('close', 16) : LETTERS[index]);
      const status = mode === 'right' ? ' (correct answer)' : mode === 'wrong' ? ' (your answer, not correct)' : '';
      return h('button', {
        class: `option ${mode}`.trim(),
        type: 'button',
        disabled: state.locked,
        'aria-pressed': String(state.answer === index),
        'aria-label': pictures ? `Option ${LETTERS[index]}${status}` : `Option ${LETTERS[index]}: ${plain(option)}${status}`,
        dataset: { option: String(index) },
        onclick: () => state.onAnswer?.(index),
      }, badge, pictures ? h('span', { class: 'option-picture' }, renderFigure(question.optionFigures[index], { compact: true })) : rich(option, 'span', 'option-text'));
    }));
}

function entryField(question, state) {
  const numeric = question.entryKind === 'number';
  const typed = typeof state.answer === 'string' ? state.answer : '';
  const right = state.reveal && isCorrect(question, state.answer);
  const input = h('input', {
    class: 'entry-input',
    type: 'text',
    inputmode: numeric ? 'decimal' : 'text',
    value: typed,
    placeholder: state.locked ? '–' : numeric ? '0' : 'answer',
    disabled: state.locked,
    // A spelling test is no use if the browser fixes the spelling.
    autocomplete: 'off', autocorrect: 'off', autocapitalize: 'none', spellcheck: 'false',
    'aria-label': `${numeric ? 'Type your answer' : 'Type the word'}${question.unit ? ` in ${question.unit}` : ''}`,
    enterkeyhint: 'done',
    maxlength: '40',
    oninput: (event) => state.onInput?.(event.target.value),
    onkeydown: (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        event.target.blur();
        state.onSubmit?.();
      }
    },
  });
  return h('div', { class: 'entry' },
    h('span', { class: 'entry-label', text: numeric ? 'Type your answer' : 'Type the word' }),
    h('div', { class: `entry-box${state.reveal ? (right ? ' right' : ' wrong') : ''}` },
      question.prefix ? h('span', { class: 'entry-affix', text: question.prefix }) : null,
      input,
      question.unit ? h('span', { class: 'entry-affix', text: question.unit }) : null,
      state.reveal ? h('span', { class: 'entry-mark', 'aria-hidden': 'true' }, icon(right ? 'check' : 'close', 16)) : null));
}

export function hintCard(question) {
  return h('aside', { class: 'card hint', 'aria-label': 'Hint' },
    h('span', { class: 'hint-icon', 'aria-hidden': 'true', text: '💡' }),
    h('div', {}, h('strong', { text: 'Hint' }), rich(question.hint, 'p')));
}

const PRAISE = ['Correct!', 'Nailed it!', 'Spot on!', 'You got it!', 'Great thinking!', 'Bonza!'];

/**
 * Feedback and teaching for one question: the verdict, why, worked steps and a picture or 3D model.
 * `keep(dispose)` is called with a clean-up function for anything that must be released later.
 */
export function explanationPanel(question, answer, keep, { explorerMode = null } = {}) {
  const correct = isCorrect(question, answer);
  const skipped = isBlank(answer);
  const tone = correct ? 'right' : skipped ? 'skipped' : 'wrong';
  const panel = h('section', { class: `card explanation ${tone}`, 'aria-label': 'Explanation' },
    h('div', { class: 'verdict' },
      h('span', { class: 'verdict-icon', 'aria-hidden': 'true' }, icon(correct ? 'check' : skipped ? 'minus' : 'close', 20)),
      h('div', {},
        h('h2', { text: correct ? pick(PRAISE, question.id) : skipped ? 'Not answered' : 'Not quite' }),
        correct ? null : h('p', {}, 'The answer is ', h('strong', { text: correctAnswerText(question) })))),
    h('h3', { class: 'explain-heading' }, icon('sparkle', 18), 'Why?'),
    rich(question.explanation, 'p', 'explain-text'));

  if (question.steps?.length) {
    panel.append(
      h('h3', { class: 'explain-heading' }, icon('list', 18), 'Step by step'),
      h('ol', { class: 'steps' }, question.steps.map((step) => h('li', {}, rich(step)))));
  }

  const options3D = question.optionFigures?.some(is3D) && Number.isInteger(question.answer);
  const figure = figureForExplanation(question);
  if (options3D) {
    panel.append(h('h3', { class: 'explain-heading' }, icon('cube', 18), 'See it in 3D'), optionExplorer(question, keep, explorerMode));
  } else if (is3D(figure)) {
    const host = h('div', { class: 'explorer-host' });
    panel.append(h('h3', { class: 'explain-heading' }, icon('cube', 18), 'See it in 3D'), host);
    keep(mountFigure3D(host, figure, explorerMode ? { mode: explorerMode } : {}));
  } else if (figure) {
    panel.append(h('h3', { class: 'explain-heading' }, icon('eye', 18), 'Picture it'),
      h('div', { class: 'figure-panel' }, renderFigure(figure, { explain: true })));
  }
  return panel;
}

/** For "which net folds into a cube?" questions: pick any option and fold it. */
function optionExplorer(question, keep, explorerMode) {
  const host = h('div', { class: 'explorer-host' });
  let release = () => {};
  let selected = question.answer;
  const buttons = question.optionFigures.map((_, index) => h('button', {
    class: 'pick', type: 'button', 'aria-label': `Explore option ${LETTERS[index]}${index === question.answer ? ' (the answer)' : ''}`,
    onclick: () => show(index),
  }, LETTERS[index], index === question.answer ? icon('check', 14) : null));
  const show = (index) => {
    selected = index;
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === selected)));
    release();
    host.replaceChildren();
    const figure = question.optionFigures[index];
    if (is3D(figure)) release = mountFigure3D(host, figure, explorerMode ? { mode: explorerMode } : {});
    else {
      release = () => {};
      host.append(h('div', { class: 'figure-panel' }, renderFigure(figure, { explain: true })));
    }
  };
  keep(() => release());
  show(selected);
  return h('div', {}, h('div', { class: 'picks', role: 'group', 'aria-label': 'Choose an option to explore' }, buttons), host);
}

/** A reading text with numbered paragraphs. */
export function passageView(passage) {
  const poem = passage.genre === 'poem';
  return h('article', { class: `passage${poem ? ' poem' : ''}`, 'aria-label': `Text: ${passage.title}` },
    chip(GENRE_LABELS[passage.genre] ?? passage.genre, '📖'),
    h('h2', { text: passage.title }),
    paragraphs(passage).map((text, i) => h('div', { class: 'para' },
      poem ? null : h('span', { class: 'para-number', text: String(i + 1), 'aria-label': `Paragraph ${i + 1}` }),
      rich(text, 'p'))));
}
