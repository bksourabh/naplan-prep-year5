// Marks answers. Free of any page code so it can be tested with Node (see web/dev/tests.mjs).
// An answer is a number (the index of the chosen option) or a string (what was typed).

export function normalise(raw) {
  return String(raw).toLowerCase().replaceAll('’', "'").replace(/[\s,]/g, '');
}

export function asNumber(raw) {
  const s = normalise(raw);
  if (!s || !/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const value = Number(s);
  return Number.isFinite(value) ? value : null;
}

/** Removes a typed "$" or unit that the entry box already shows. */
export function stripAffixes(raw, prefix, unit) {
  let s = normalise(raw);
  const p = prefix ? normalise(prefix) : '';
  const u = unit ? normalise(unit) : '';
  if (p && s.startsWith(p)) s = s.slice(p.length);
  if (u && s.endsWith(u) && s.length > u.length) s = s.slice(0, -u.length);
  while (s.endsWith('.') && s.length > 1) s = s.slice(0, -1);
  return s;
}

export function matches(typed, accepted, prefix, unit) {
  const candidates = [normalise(typed), stripAffixes(typed, prefix, unit)];
  for (const candidate of candidates) {
    if (!candidate) continue;
    for (const answer of accepted) {
      const target = normalise(answer);
      if (candidate === target) return true;
      const a = asNumber(candidate);
      const b = asNumber(target);
      if (a !== null && b !== null && Math.abs(a - b) < 1e-9) return true;
    }
  }
  return false;
}

export function isBlank(answer) {
  if (answer === undefined || answer === null) return true;
  return typeof answer === 'string' && answer.trim() === '';
}

export function isCorrect(question, answer) {
  if (isBlank(answer)) return false;
  if (question.kind === 'choice') return typeof answer === 'number' && answer === question.answer;
  if (question.kind === 'entry') return typeof answer === 'string' && matches(answer, question.accepted ?? [], question.prefix, question.unit);
  return false;
}

/** The correct answer written out for display. */
export function correctAnswerText(question) {
  if (question.kind === 'choice') {
    const option = question.options?.[question.answer];
    if (option === undefined) return '';
    return question.optionFigures ? `Option ${option}` : option;
  }
  return `${question.prefix ?? ''}${question.accepted?.[0] ?? ''}${question.unit ? ` ${question.unit}` : ''}`;
}

/** The figure best suited to the explanation: the dedicated one, else the question's own, else the correct option's. */
export function figureForExplanation(question) {
  if (question.explainFigure) return question.explainFigure;
  if (question.figure) return question.figure;
  if (question.optionFigures && Number.isInteger(question.answer)) return question.optionFigures[question.answer] ?? null;
  return null;
}

export function starsFor(fraction) {
  if (fraction >= 0.85) return 3;
  if (fraction >= 0.65) return 2;
  if (fraction >= 0.4) return 1;
  return 0;
}

const LEVELS = [
  { min: 0.85, name: 'Exceeding', emoji: '🏆', message: 'Outstanding! You really know your stuff.' },
  { min: 0.65, name: 'Strong', emoji: '💪', message: "Great work! A little more practice and you'll be unstoppable." },
  { min: 0.4, name: 'Developing', emoji: '🚀', message: "You're building real skills. Review the ones you missed and go again!" },
  { min: -1, name: 'Warming up', emoji: '🌱', message: 'Every expert started here. Try Training mode to see how each answer works.' },
];

/** A friendly practice level, loosely modelled on the NAPLAN proficiency names. */
export function levelFor(fraction) {
  return LEVELS.find((level) => fraction >= level.min);
}

export function fractionOf(attempt) {
  return attempt.total ? attempt.correct / attempt.total : 0;
}

export function percentOf(attempt) {
  return Math.round(fractionOf(attempt) * 100);
}

function newID() {
  return globalThis.crypto?.randomUUID?.() ?? `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

/** Builds the stored result for a set of answers. */
export function mark(test, mode, answers, secondsUsed, date = new Date()) {
  const strands = {};
  let correct = 0;
  const kept = {};
  for (const question of test.questions) {
    const answer = answers[question.id];
    if (!isBlank(answer)) kept[question.id] = answer;
    const strand = (strands[question.strand] ??= { correct: 0, total: 0 });
    strand.total += 1;
    if (isCorrect(question, answer)) {
      strand.correct += 1;
      correct += 1;
    }
  }
  return {
    id: newID(), testID: test.id, subject: test.subject, mode, date: date.toISOString(), secondsUsed,
    total: test.questions.length, correct, answers: kept, strands,
  };
}

/** Writing: the self-assessment is stored as the score. */
export function markWriting(test, mode, text, ratings, criteria, maxRating, secondsUsed, date = new Date()) {
  const strands = {};
  let score = 0;
  for (const criterion of criteria) {
    const value = Math.min(Math.max(ratings[criterion.id] ?? 0, 0), maxRating);
    score += value;
    strands[criterion.id] = { correct: value, total: maxRating };
  }
  return {
    id: newID(), testID: test.id, subject: 'writing', mode, date: date.toISOString(), secondsUsed,
    total: criteria.length * maxRating, correct: score, answers: {}, strands,
    writing: { text, wordCount: wordCount(text), ratings: { ...ratings } },
  };
}

export function wordCount(text) {
  return (text.trim().match(/\S+/g) ?? []).length;
}

/** 125 → "2:05" */
export function clockString(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** 125 → "2 minutes 5 seconds" (for screen readers). */
export function durationString(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const parts = [];
  if (m) parts.push(`${m} minute${m === 1 ? '' : 's'}`);
  if (s % 60 || !m) parts.push(`${s % 60} second${s % 60 === 1 ? '' : 's'}`);
  return parts.join(' ');
}
