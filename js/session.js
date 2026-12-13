// One run through a test: answers, flags, the clock and handing in. No page code, so Node can test it.
import { isBlank, isCorrect, mark, markWriting, wordCount } from './checker.js';
import { writingCriteria, MAX_RATING } from './data.js';

const KEY = 'naplanprep.session.v1';

function sessionStore() {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

export class Session {
  /**
   * @param test   the full practice test
   * @param mode   'test' (timed) or 'training'
   * @param saved  state from an interrupted run of the same test (see `restore`)
   * @param now    clock function, replaceable in tests
   */
  constructor(test, mode, { saved = null, now = () => Date.now(), persist = true } = {}) {
    this.test = test;
    this.mode = mode;
    this.now = now;
    this.persist = persist;
    this.questions = test.questions ?? [];
    this.isWriting = test.subject === 'writing';
    this.index = 0;
    this.answers = {};
    this.flags = new Set();
    this.checked = new Set();
    this.hinted = new Set();
    this.writingText = '';
    this.phase = 'running'; // running → (selfAssessing, writing only) → finished
    this.timedOut = false;
    this.attempt = null;
    this.startedAt = now();
    this.deadline = mode === 'test' ? this.startedAt + test.durationMinutes * 60000 : null;
    this.stoppedAt = null;
    if (saved) this.apply(saved);
  }

  // --- persistence across a page reload ----------------------------------------------------

  apply(saved) {
    this.index = Math.min(Math.max(saved.index ?? 0, 0), Math.max(this.questions.length - 1, 0));
    this.answers = { ...(saved.answers ?? {}) };
    this.flags = new Set(saved.flags ?? []);
    this.checked = new Set(saved.checked ?? []);
    this.hinted = new Set(saved.hinted ?? []);
    this.writingText = saved.writingText ?? '';
    this.phase = saved.phase === 'selfAssessing' ? 'selfAssessing' : 'running';
    this.timedOut = Boolean(saved.timedOut);
    this.startedAt = saved.startedAt ?? this.startedAt;
    this.deadline = this.mode === 'test' ? (saved.deadline ?? this.deadline) : null;
    this.stoppedAt = saved.stoppedAt ?? null;
  }

  save() {
    if (!this.persist) return;
    const storage = sessionStore();
    if (!storage) return;
    try {
      if (this.phase === 'finished') {
        storage.removeItem(KEY);
        return;
      }
      storage.setItem(KEY, JSON.stringify({
        testID: this.test.id, mode: this.mode, index: this.index, answers: this.answers, flags: [...this.flags],
        checked: [...this.checked], hinted: [...this.hinted], writingText: this.writingText, phase: this.phase,
        timedOut: this.timedOut, startedAt: this.startedAt, deadline: this.deadline, stoppedAt: this.stoppedAt,
      }));
    } catch {
      // Not being able to save only means a reload starts the test again.
    }
  }

  /** The saved state of an interrupted run of this test and mode, if there is one. */
  static restore(testID, mode) {
    try {
      const saved = JSON.parse(sessionStore()?.getItem(KEY) ?? 'null');
      return saved && saved.testID === testID && saved.mode === mode ? saved : null;
    } catch {
      return null;
    }
  }

  /** Any interrupted run, whichever test it belongs to. */
  static peek() {
    try {
      const saved = JSON.parse(sessionStore()?.getItem(KEY) ?? 'null');
      return saved && saved.testID && saved.mode ? saved : null;
    } catch {
      return null;
    }
  }

  static discard() {
    try {
      sessionStore()?.removeItem(KEY);
    } catch {
      // nothing to discard
    }
  }

  // --- the clock ---------------------------------------------------------------------------

  get elapsedSeconds() {
    const end = this.stoppedAt ?? this.now();
    const elapsed = Math.floor((end - this.startedAt) / 1000);
    const limit = this.mode === 'test' ? this.test.durationMinutes * 60 : Infinity;
    return Math.max(0, Math.min(elapsed, limit));
  }

  /** Seconds left in a timed test, or `null` when there is no clock. */
  get remainingSeconds() {
    if (this.deadline === null) return null;
    const end = this.stoppedAt ?? this.now();
    return Math.max(0, Math.ceil((this.deadline - end) / 1000));
  }

  /** Call regularly. Hands the test in when time runs out; returns true if that just happened. */
  tick() {
    if (this.phase !== 'running' || this.deadline === null || this.now() < this.deadline) return false;
    this.timedOut = true;
    this.finish();
    return true;
  }

  // --- answering ---------------------------------------------------------------------------

  get current() {
    return this.questions[this.index];
  }

  get isLast() {
    return this.index >= this.questions.length - 1;
  }

  go(index) {
    if (index < 0 || index >= this.questions.length) return;
    this.index = index;
    this.save();
  }

  isLocked(question) {
    return this.phase !== 'running' || this.checked.has(question.id);
  }

  setAnswer(question, answer) {
    if (this.isLocked(question)) return;
    if (isBlank(answer)) delete this.answers[question.id];
    else this.answers[question.id] = answer;
    this.save();
  }

  isAnswered(question) {
    return !isBlank(this.answers[question.id]);
  }

  toggleFlag(question) {
    if (this.flags.has(question.id)) this.flags.delete(question.id);
    else this.flags.add(question.id);
    this.save();
  }

  showHint(question) {
    this.hinted.add(question.id);
    this.save();
  }

  /** Training: lock the answer in and reveal the explanation. Returns whether it was right. */
  check(question) {
    if (this.mode !== 'training' || this.phase !== 'running') return false;
    this.checked.add(question.id);
    this.save();
    return isCorrect(question, this.answers[question.id]);
  }

  get unansweredCount() {
    return this.questions.filter((question) => !this.isAnswered(question)).length;
  }

  get uncheckedCount() {
    return this.questions.length - this.checked.size;
  }

  get wordCount() {
    return wordCount(this.writingText);
  }

  setWriting(text) {
    if (this.phase !== 'running') return;
    this.writingText = text;
    this.save();
  }

  // --- finishing ---------------------------------------------------------------------------

  /** Hands in. Question tests are marked straight away; writing moves on to the self-assessment. */
  finish() {
    if (this.phase !== 'running') return;
    this.stoppedAt = this.deadline === null ? this.now() : Math.min(this.now(), this.deadline);
    if (this.isWriting) {
      this.phase = 'selfAssessing';
    } else {
      this.attempt = mark(this.test, this.mode, this.answers, this.elapsedSeconds, new Date(this.now()));
      this.phase = 'finished';
    }
    this.save();
  }

  completeWriting(ratings) {
    if (!this.isWriting || this.phase !== 'selfAssessing') return;
    const criteria = writingCriteria(this.test.writing);
    this.attempt = markWriting(this.test, this.mode, this.writingText, ratings, criteria, MAX_RATING, this.elapsedSeconds, new Date(this.now()));
    this.phase = 'finished';
    this.save();
  }
}
