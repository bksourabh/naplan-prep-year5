// Static facts about subjects, skills and the writing guide, plus loading of the practice tests.

export const SUBJECTS = ['numeracy', 'reading', 'language', 'writing'];

export const SUBJECT_INFO = {
  numeracy: { title: 'Numeracy', short: 'Numeracy', tagline: 'Number, measurement, shapes & data', emoji: '🧮', mark: '+/−' },
  reading: { title: 'Reading', short: 'Reading', tagline: 'Stories, facts & finding clues', emoji: '📖', mark: '📚' },
  language: { title: 'Language Conventions', short: 'Language', tagline: 'Spelling, grammar & punctuation', emoji: '🔤', mark: 'Abc' },
  writing: { title: 'Writing', short: 'Writing', tagline: 'Narrative & persuasive writing', emoji: '✏️', mark: '✎' },
};

/** Tests 1–10 of a subject are "standard"; the later, harder ones are "challenge". */
export const LEVELS = {
  standard: { title: 'Practice tests', blurb: 'Start here. Questions go from easy to hard.' },
  challenge: { title: 'Challenge tests', blurb: 'Harder, multi-step questions for when the practice tests feel comfortable.' },
};

export const isChallenge = (entry) => entry?.level === 'challenge';

/** "15 tests in each, including 5 challenge tests" – built from what the index actually lists. */
export function perSubjectSummary(index) {
  const lists = SUBJECTS.map((subject) => index.subjects[subject] ?? []);
  const most = Math.max(0, ...lists.map((list) => list.length));
  if (!most) return 'No tests installed';
  const size = lists.every((list) => list.length === most) ? `${most} tests in each` : `Up to ${most} tests in each`;
  const hard = Math.max(0, ...lists.map((list) => list.filter(isChallenge).length));
  return hard ? `${size}, including ${hard} challenge tests` : size;
}

export const MODES = {
  test: {
    title: 'Timed Test',
    blurb: 'Beat the clock, just like the real thing. Answers are revealed at the end.',
  },
  training: {
    title: 'Training',
    blurb: 'No clock. Check each answer and see a step-by-step explanation.',
  },
};

const STRANDS = {
  number: ['Number & Place Value', '🔢'],
  fractions: ['Fractions & Decimals', '🥧'],
  money: ['Money', '💰'],
  algebra: ['Patterns & Algebra', '🧩'],
  measurement: ['Measurement', '📏'],
  time: ['Time', '🕒'],
  geometry: ['Shapes & Geometry', '🧊'],
  location: ['Location & Movement', '🗺️'],
  statistics: ['Data & Graphs', '📊'],
  probability: ['Chance', '🎲'],
  spelling: ['Spelling', '🔤'],
  grammar: ['Grammar', '🧱'],
  punctuation: ['Punctuation', '❝'],
  literal: ['Finding Facts', '🔎'],
  inference: ['Reading Between the Lines', '🧠'],
  vocabulary: ['Word Meanings', '📖'],
  mainIdea: ['Main Idea & Purpose', '🎯'],
  language: ["Author's Craft", '🖌️'],
  // Writing criteria double as "strands" in saved results.
  audience: ['Audience', '👀'],
  structure: ['Text structure', '🧱'],
  ideas: ['Ideas', '💡'],
  character: ['Character & setting', '🧑‍🤝‍🧑'],
  devices: ['Persuasive devices', '📣'],
  cohesion: ['Cohesion', '🔗'],
  paragraphs: ['Paragraphing', '¶'],
  sentences: ['Sentence structure', '✍️'],
};

export function strandTitle(key, subject) {
  if (subject === 'writing') {
    if (key === 'vocabulary') return 'Vocabulary';
    if (key === 'spelling') return 'Spelling';
    if (key === 'punctuation') return 'Punctuation';
  }
  return STRANDS[key]?.[0] ?? key.charAt(0).toUpperCase() + key.slice(1);
}

export function strandEmoji(key) {
  return STRANDS[key]?.[1] ?? '•';
}

export const GENRE_LABELS = {
  narrative: 'Story', informative: 'Information', persuasive: 'Persuasive', poem: 'Poem', procedure: 'How-to',
  letter: 'Letter', review: 'Review', advertisement: 'Flyer', interview: 'Interview', diary: 'Diary',
};

export const TIPS = [
  ['Read the question twice', 'Underline what it is really asking before you look at the answers.'],
  ['Cross out the silly answers', 'If you can rule out two options, your chance of being right doubles.'],
  ['Stuck? Flag it and move on', 'Come back at the end. Every question is worth the same.'],
  ['Check your units', 'Is the answer in centimetres or metres? Dollars or cents?'],
  ['Go back to the text', 'In Reading, the answer is always in the text – find the proof.'],
  ['Plan before you write', 'Five minutes of planning makes the other 35 much easier.'],
  ['Say it in your head', 'In spelling, break the word into syllables and say each one.'],
];

export const AVATARS = ['🦘', '🐨', '🦜', '🐊', '🦈', '🐢', '🦉', '🐬', '🦄', '🚀', '⚽️', '🎨'];

export const RATING_LABELS = [['Not yet', '🌱'], ['Getting there', '🚀'], ['Nailed it', '⭐️']];
export const MAX_RATING = 2;

/** The self-marking guide used after a writing task, based on the ten NAPLAN writing criteria. */
export function writingCriteria(task) {
  const narrative = task.genre === 'narrative';
  return [
    { id: 'audience', title: 'Audience', question: 'Does my writing grab the reader and keep them interested?', emoji: '👀' },
    {
      id: 'structure', title: 'Text structure', emoji: '🧱',
      question: narrative ? 'Do I have an orientation, a complication and a resolution?' : 'Do I have an introduction, clear reasons and a conclusion?',
    },
    { id: 'ideas', title: 'Ideas', question: 'Are my ideas interesting and explained with details?', emoji: '💡' },
    narrative
      ? { id: 'character', title: 'Character & setting', question: 'Can the reader picture my characters and where the story happens?', emoji: '🧑‍🤝‍🧑' }
      : { id: 'devices', title: 'Persuasive devices', question: 'Did I use tricks like rhetorical questions, strong feelings or facts?', emoji: '📣' },
    { id: 'vocabulary', title: 'Vocabulary', question: 'Did I choose strong, precise words instead of plain ones?', emoji: '🔤' },
    { id: 'cohesion', title: 'Cohesion', question: 'Do my sentences link together with words like first, because, later, however?', emoji: '🔗' },
    { id: 'paragraphs', title: 'Paragraphing', question: 'Did I start a new paragraph for each new idea, time or place?', emoji: '¶' },
    { id: 'sentences', title: 'Sentence structure', question: 'Do I have a mix of short and long sentences that make sense?', emoji: '✍️' },
    { id: 'punctuation', title: 'Punctuation', question: 'Capital letters, full stops, commas, apostrophes and speech marks all correct?', emoji: '❞' },
    { id: 'spelling', title: 'Spelling', question: 'Did I check tricky words and fix any mistakes?', emoji: '✅' },
  ];
}

// ---------------------------------------------------------------------------------------------
// Content loading

let indexPromise = null;
const testCache = new Map();

async function getJSON(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load ${url} (${response.status})`);
  return response.json();
}

/** The list of every test (small file, loaded once). */
export function loadIndex() {
  indexPromise ??= getJSON('content/index.json').catch((error) => {
    indexPromise = null;
    throw error;
  });
  return indexPromise;
}

export function subjectOf(testID) {
  return testID.split('-')[0];
}

/** One full practice test with its questions. */
export function loadTest(testID) {
  if (!testCache.has(testID)) {
    const promise = getJSON(`content/${subjectOf(testID)}/${testID}.json`).catch((error) => {
      testCache.delete(testID);
      throw error;
    });
    testCache.set(testID, promise);
  }
  return testCache.get(testID);
}

export function findEntry(index, testID) {
  return (index.subjects[subjectOf(testID)] ?? []).find((entry) => entry.id === testID) ?? null;
}

export function paragraphs(passage) {
  return passage.text.split('\n\n').map((part) => part.trim()).filter(Boolean);
}

export function passageFor(test, question) {
  if (!question.passageId) return null;
  return (test.passages ?? []).find((passage) => passage.id === question.passageId) ?? null;
}
