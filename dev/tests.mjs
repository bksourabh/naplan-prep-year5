// Logic checks that run without a browser:  node web/dev/tests.mjs
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as checker from '../js/checker.js';
import { writingCriteria, MAX_RATING } from '../js/data.js';
import { Session } from '../js/session.js';
import { ProgressStore } from '../js/store.js';

const here = dirname(fileURLToPath(import.meta.url));
const contentDir = join(here, '..', 'content');
const index = JSON.parse(readFileSync(join(contentDir, 'index.json'), 'utf8'));
const load = (id) => JSON.parse(readFileSync(join(contentDir, id.split('-')[0], `${id}.json`), 'utf8'));
const memory = () => {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k) };
};

let passed = 0;
const test = (name, fn) => {
  try {
    fn();
    passed += 1;
  } catch (error) {
    console.error(`FAIL ${name}\n`, error);
    process.exitCode = 1;
  }
};

test('index lists 10 practice + 5 challenge tests per subject and matches the files', () => {
  assert.equal(index.totalTests, 60);
  for (const subject of ['numeracy', 'reading', 'language', 'writing']) {
    const list = index.subjects[subject];
    assert.equal(list.length, 15);
    assert.equal(readdirSync(join(contentDir, subject)).length, 15);
    assert.deepEqual(list.map((entry) => entry.number), Array.from({ length: 15 }, (_, i) => i + 1));
    assert.deepEqual(list.map((entry) => entry.level), [...Array(10).fill('standard'), ...Array(5).fill('challenge')]);
  }
});

test('challenge tests have no easy questions and are mostly hard', () => {
  for (const subject of ['numeracy', 'reading', 'language']) {
    for (const entry of index.subjects[subject].filter((item) => item.level === 'challenge')) {
      const t = load(entry.id);
      assert.equal(t.level, 'challenge', entry.id);
      assert.ok(t.questions.every((q) => q.difficulty >= 2), `${entry.id} has an easy question`);
      assert.ok(t.questions.filter((q) => q.difficulty === 3).length * 3 >= t.questions.length * 2, `${entry.id} is not mostly hard`);
    }
  }
});

test('every stored answer marks as correct, so a perfect run scores 100%', () => {
  let questions = 0;
  for (const subject of ['numeracy', 'reading', 'language']) {
    for (const entry of index.subjects[subject]) {
      const t = load(entry.id);
      const answers = {};
      for (const q of t.questions) {
        answers[q.id] = q.kind === 'choice' ? q.answer : q.accepted[0];
        assert.ok(checker.correctAnswerText(q), `${q.id} has a displayable answer`);
        questions += 1;
      }
      const attempt = checker.mark(t, 'test', answers, 60);
      assert.equal(attempt.correct, attempt.total, entry.id);
      assert.equal(checker.mark(t, 'test', {}, 60).correct, 0, `${entry.id} blank run`);
    }
  }
  assert.equal(questions, index.totalQuestions);
});

test('answer matching', () => {
  assert.ok(checker.matches('0.50', ['0.5']));
  assert.ok(checker.matches(' 1,200 ', ['1200']));
  assert.ok(checker.matches('$6.50', ['6.5'], '$'));
  assert.ok(checker.matches('80mm', ['80'], null, 'mm'));
  assert.ok(checker.matches('80 MM', ['80'], null, 'mm'));
  assert.ok(checker.matches('Library', ['library']));
  assert.ok(checker.matches('don’t', ["don't"]));
  assert.ok(checker.matches('12.', ['12']));
  assert.ok(!checker.matches('libary', ['library']));
  assert.ok(!checker.matches('', ['0']));
  assert.ok(!checker.matches('1.2.3', ['1.2']));
  assert.ok(!checker.matches('13', ['12']));
});

test('stars, levels and clock text', () => {
  assert.deepEqual([0.39, 0.4, 0.65, 0.85, 1].map(checker.starsFor), [0, 1, 2, 3, 3]);
  assert.equal(checker.levelFor(0.2).name, 'Warming up');
  assert.equal(checker.levelFor(0.9).name, 'Exceeding');
  assert.equal(checker.clockString(125), '2:05');
  assert.equal(checker.wordCount('  One  two\nthree '), 3);
});

test('timed session: answers, flags, expiry hands the test in', () => {
  const t = load('numeracy-01');
  let now = 1_000_000;
  const s = new Session(t, 'test', { now: () => now, persist: false });
  assert.equal(s.remainingSeconds, 30 * 60);
  const q = t.questions[0];
  s.setAnswer(q, q.kind === 'choice' ? q.answer : q.accepted[0]);
  s.toggleFlag(q);
  assert.ok(s.flags.has(q.id));
  assert.equal(s.unansweredCount, t.questions.length - 1);
  now += 10 * 60 * 1000;
  assert.equal(s.tick(), false);
  assert.equal(s.remainingSeconds, 20 * 60);
  now += 25 * 60 * 1000;
  assert.equal(s.tick(), true);
  assert.equal(s.phase, 'finished');
  assert.ok(s.timedOut);
  assert.equal(s.attempt.correct, 1);
  assert.equal(s.attempt.secondsUsed, 30 * 60);
  s.setAnswer(t.questions[1], 0);
  assert.equal(s.answers[t.questions[1].id], undefined, 'locked after hand-in');
});

test('training session: checking locks the answer; no clock', () => {
  const t = load('language-01');
  const s = new Session(t, 'training', { persist: false });
  assert.equal(s.remainingSeconds, null);
  const q = t.questions[0];
  s.setAnswer(q, 'zzz');
  assert.equal(s.check(q), false);
  s.setAnswer(q, q.accepted[0]);
  assert.equal(s.answers[q.id], 'zzz');
  s.setAnswer(t.questions[1], '   ');
  assert.ok(!s.isAnswered(t.questions[1]));
  s.finish();
  assert.equal(s.attempt.total, 24);
});

test('a saved session resumes with the same deadline', () => {
  const t = load('reading-01');
  let now = 5_000_000;
  const first = new Session(t, 'test', { now: () => now, persist: false });
  first.setAnswer(t.questions[0], 2);
  first.go(3);
  const saved = JSON.parse(JSON.stringify({
    testID: t.id, mode: 'test', index: first.index, answers: first.answers, flags: [], checked: [], hinted: [],
    writingText: '', phase: first.phase, startedAt: first.startedAt, deadline: first.deadline, stoppedAt: null,
  }));
  now += 60_000;
  const second = new Session(t, 'test', { saved, now: () => now, persist: false });
  assert.equal(second.index, 3);
  assert.equal(second.answers[t.questions[0].id], 2);
  assert.equal(second.remainingSeconds, 24 * 60);
});

test('writing: finish → self-assessment → score out of 20', () => {
  const t = load('writing-01');
  const s = new Session(t, 'training', { persist: false });
  s.setWriting('Once upon a time there was a door.');
  s.finish();
  assert.equal(s.phase, 'selfAssessing');
  const criteria = writingCriteria(t.writing);
  assert.equal(criteria.length, 10);
  s.completeWriting(Object.fromEntries(criteria.map((c, i) => [c.id, i % 3])));
  assert.equal(s.phase, 'finished');
  assert.equal(s.attempt.total, 10 * MAX_RATING);
  assert.equal(s.attempt.correct, 0 + 1 + 2 + 0 + 1 + 2 + 0 + 1 + 2 + 0);
  assert.equal(s.attempt.writing.wordCount, 8);
  for (const note of t.writing.sampleNotes) assert.ok(t.writing.sample.includes(note.quote));
});

test('progress store: best, stars, streak, mastery, survives reload and damage', () => {
  const storage = memory();
  const store = new ProgressStore(storage);
  const day = (offset) => new Date(2026, 11, 14 + offset, 10).toISOString();
  const attempt = (id, testID, correct, date) => ({
    id, testID, subject: testID.split('-')[0], mode: 'test', date, secondsUsed: 100, total: 10, correct, answers: {},
    strands: { number: { correct, total: 10 } },
  });
  store.record(attempt('a', 'numeracy-01', 5, day(-2)));
  store.record(attempt('b', 'numeracy-01', 9, day(-1)));
  store.record(attempt('c', 'numeracy-02', 7, day(0)));
  assert.equal(store.best('numeracy-01').id, 'b');
  assert.equal(store.totalStars, 3 + 2);
  assert.equal(store.streak(new Date(2026, 11, 14, 18)), 3);
  assert.equal(store.streak(new Date(2026, 11, 15, 9)), 3);
  assert.equal(store.streak(new Date(2026, 11, 16, 9)), 0);
  assert.equal(store.completedTestIDs('numeracy').size, 2);
  assert.equal(Math.round(store.averageFraction('numeracy') * 100), 70);
  assert.equal(store.strandMastery('numeracy')[0].total, 30);
  store.rename('Sam');
  const again = new ProgressStore(storage);
  assert.equal(again.attempts.length, 3);
  assert.equal(again.greetingName, 'Sam');
  storage.setItem('naplanprep.progress.v1', '{not json');
  assert.equal(new ProgressStore(storage).attempts.length, 0);
});

console.log(`${passed} checks passed${process.exitCode ? ', some FAILED' : ''}`);
