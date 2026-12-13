// The student's profile and every finished attempt, saved in this browser only (localStorage).
import { fractionOf, starsFor } from './checker.js';

const KEY = 'naplanprep.progress.v1';

function memoryStorage() {
  const map = new Map();
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
}

function pickStorage() {
  try {
    const probe = '__naplanprep_probe__';
    globalThis.localStorage.setItem(probe, '1');
    globalThis.localStorage.removeItem(probe);
    return globalThis.localStorage;
  } catch {
    return memoryStorage(); // private browsing or storage switched off: progress lasts until the tab closes
  }
}

function dayKey(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export class ProgressStore {
  constructor(storage = pickStorage()) {
    this.storage = storage;
    this.name = '';
    this.avatar = '🦘';
    this.attempts = [];
    this.persistent = storage === globalThis.localStorage;
    this.load();
  }

  load() {
    try {
      const snapshot = JSON.parse(this.storage.getItem(KEY) ?? 'null');
      if (!snapshot || typeof snapshot !== 'object') return;
      this.name = typeof snapshot.name === 'string' ? snapshot.name : '';
      this.avatar = typeof snapshot.avatar === 'string' && snapshot.avatar ? snapshot.avatar : '🦘';
      this.attempts = Array.isArray(snapshot.attempts) ? snapshot.attempts.filter((a) => a && a.id && a.testID) : [];
    } catch {
      // A damaged save should never stop the site from opening.
    }
  }

  save() {
    try {
      this.storage.setItem(KEY, JSON.stringify({ name: this.name, avatar: this.avatar, attempts: this.attempts }));
    } catch {
      // Storage full or blocked – keep going with what is in memory.
    }
  }

  rename(name) {
    this.name = name.slice(0, 24);
    this.save();
  }

  chooseAvatar(avatar) {
    this.avatar = avatar;
    this.save();
  }

  record(attempt) {
    this.attempts.push(attempt);
    this.save();
  }

  resetAll() {
    this.attempts = [];
    this.save();
  }

  get greetingName() {
    return this.name.trim() || 'Champion';
  }

  attempt(id) {
    return this.attempts.find((a) => a.id === id) ?? null;
  }

  attemptsFor(testID, mode = null) {
    return this.attempts.filter((a) => a.testID === testID && (!mode || a.mode === mode));
  }

  best(testID, mode = null) {
    let best = null;
    for (const attempt of this.attemptsFor(testID, mode)) {
      if (!best || fractionOf(attempt) > fractionOf(best)) best = attempt;
    }
    return best;
  }

  completedTestIDs(subject = null, mode = null) {
    return new Set(this.attempts.filter((a) => (!subject || a.subject === subject) && (!mode || a.mode === mode)).map((a) => a.testID));
  }

  averageFraction(subject = null) {
    const list = this.attempts.filter((a) => !subject || a.subject === subject);
    if (!list.length) return null;
    return list.reduce((sum, a) => sum + fractionOf(a), 0) / list.length;
  }

  /** Best star count for each test, added up. */
  get totalStars() {
    const best = new Map();
    for (const attempt of this.attempts) {
      best.set(attempt.testID, Math.max(best.get(attempt.testID) ?? 0, starsFor(fractionOf(attempt))));
    }
    return [...best.values()].reduce((sum, stars) => sum + stars, 0);
  }

  /** Number of days in a row (ending today or yesterday) with at least one attempt. */
  streak(today = new Date()) {
    const days = new Set(this.attempts.map((a) => dayKey(a.date)));
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    if (!days.has(dayKey(day))) {
      day.setDate(day.getDate() - 1);
      if (!days.has(dayKey(day))) return 0;
    }
    let count = 0;
    while (days.has(dayKey(day))) {
      count += 1;
      day.setDate(day.getDate() - 1);
    }
    return count;
  }

  /** Accuracy per skill across every attempt in a subject, weakest first. */
  strandMastery(subject) {
    const totals = {};
    for (const attempt of this.attempts) {
      if (attempt.subject !== subject) continue;
      for (const [strand, score] of Object.entries(attempt.strands ?? {})) {
        const sum = (totals[strand] ??= { correct: 0, total: 0 });
        sum.correct += score.correct;
        sum.total += score.total;
      }
    }
    return Object.entries(totals)
      .map(([strand, score]) => ({ strand, ...score, fraction: score.total ? score.correct / score.total : 0 }))
      .sort((a, b) => a.fraction - b.fraction || a.strand.localeCompare(b.strand));
  }
}
