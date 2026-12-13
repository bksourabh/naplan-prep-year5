// Start-up and navigation. Routes live in the URL hash so the site works from any folder on any static host.
import { homeView, subjectView } from './views/home.js';
import { progressView, resultsView, reviewView } from './views/results.js';
import { sessionView } from './views/session.js';
import { ProgressStore } from './store.js';
import { h } from './ui.js';

const ROUTES = [
  [/^\/$/, homeView],
  [/^\/subject\/([a-z]+)$/, subjectView],
  [/^\/session\/([a-z]+-\d+)\/(test|training)$/, sessionView],
  [/^\/results\/([\w-]+)$/, resultsView],
  [/^\/review\/([\w-]+)$/, reviewView],
  [/^\/progress$/, progressView],
];

const root = document.getElementById('app');
const store = new ProgressStore();
let cleanup = null;
let generation = 0;

const ctx = {
  store,
  navigate(path, { replace = false } = {}) {
    const target = `#${path}`;
    if (location.hash === target) return render();
    if (replace) {
      history.replaceState(null, '', target);
      return render();
    }
    location.hash = target;
    return undefined;
  },
  refresh: () => render({ keepScroll: true }),
};

function parse() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [path, search = ''] = raw.split('?');
  return { path: path || '/', query: new URLSearchParams(search) };
}

async function render({ keepScroll = false } = {}) {
  const mine = ++generation;
  const { path, query } = parse();
  try {
    cleanup?.();
  } catch (error) {
    console.error(error);
  }
  cleanup = null;
  document.querySelectorAll('dialog').forEach((dialog) => dialog.remove());
  const match = ROUTES.map(([pattern, view]) => [path.match(pattern), view]).find(([found]) => found);
  if (!match) {
    history.replaceState(null, '', '#/');
    return render();
  }
  // The new screen is attached before it is filled, so views can measure themselves (the 3D views need a size).
  const stage = document.createElement('div');
  stage.className = 'stage';
  root.replaceChildren(stage);
  const slow = setTimeout(() => {
    if (mine === generation && !stage.firstChild) stage.append(h('div', { class: 'loading', role: 'status', text: 'Loading…' }));
  }, 250);
  try {
    const result = await match[1](stage, ctx, match[0].slice(1), query);
    stage.querySelector(':scope > .loading')?.remove();
    clearTimeout(slow);
    if (mine !== generation) {
      result?.();
      return undefined;
    }
    cleanup = typeof result === 'function' ? result : null;
    if (!keepScroll) window.scrollTo({ top: 0 });
  } catch (error) {
    console.error(error);
    clearTimeout(slow);
    if (mine !== generation) return undefined;
    root.replaceChildren(h('div', { class: 'page page-narrow' }, h('div', { class: 'card empty' },
      h('span', { class: 'empty-emoji', 'aria-hidden': 'true', text: '🛠️' }),
      h('h1', { text: 'Something went wrong' }),
      h('p', { text: 'The page could not be loaded. Check your connection and try again.' }),
      h('button', { class: 'btn btn-primary', type: 'button', text: 'Try again', onclick: () => render() }),
      h('a', { class: 'btn btn-soft', href: '#/' }, 'Back to practice'))));
  }
  return undefined;
}

window.addEventListener('hashchange', () => render());
render();
