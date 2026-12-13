// Small building blocks shared by every screen: element helper, icons, rich text, dialogs, rings, stars, confetti.

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Creates an element. Props: `class`, `text`, `html` is deliberately not supported (content is never injected as HTML),
 * `on<event>` handlers, `dataset`, `style` (object) and plain attributes. `null`/`false` children and attributes are skipped.
 */
export function h(tag, props = {}, ...children) {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') element.className = value;
    else if (key === 'text') element.textContent = value;
    else if (key === 'dataset') Object.assign(element.dataset, value);
    else if (key === 'style' && typeof value === 'object') {
      for (const [name, v] of Object.entries(value)) {
        if (name.startsWith('--')) element.style.setProperty(name, v);
        else element.style[name] = v;
      }
    } else if (key.startsWith('on') && typeof value === 'function') element.addEventListener(key.slice(2).toLowerCase(), value);
    else if (value === true) element.setAttribute(key, '');
    else element.setAttribute(key, String(value));
  }
  append(element, children);
  return element;
}

export function append(parent, children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    parent.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return parent;
}

export function clear(element) {
  element.replaceChildren();
  return element;
}

// ---------------------------------------------------------------------------------------------
// Icons (24 × 24 line icons)

const ICONS = {
  close: 'M18 6 6 18M6 6l12 12',
  back: 'm15 18-6-6 6-6',
  next: 'm9 18 6-6-6-6',
  down: 'm6 9 6 6 6-6',
  flag: 'M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zM4 22v-7',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
  check: 'M20 6 9 17l-5-5',
  play: 'M6 3.5 19 12 6 20.5z',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  eye: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  cube: 'M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16zM3.27 6.96 12 12.01l8.73-5.05M12 22.08V12',
  retry: 'M1 4v6h6M3.51 15a9 9 0 1 0 2.13-9.36L1 10',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.35-4.35',
  chart: 'M12 20V10M18 20V4M6 20v-4',
  bulb: 'M9 18h6M10 22h4M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14z',
  sparkle: 'M12 3l1.9 5.6 5.6 1.9-5.6 1.9L12 18l-1.9-5.6-5.6-1.9 5.6-1.9zM19 16l.7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7z',
  pencil: 'M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z',
  book: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z',
  home: 'M3 9.5 12 2l9 7.5V20a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM9 22V12h6v10',
  minus: 'M5 12h14',
  doc: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M16 13H8M16 17H8M10 9H8',
  expand: 'M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M16 21h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3',
  trend: 'M23 6l-9.5 9.5-5-5L1 18M17 6h6v6',
};

export function icon(name, size = 20) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('fill', name === 'play' ? 'currentColor' : 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2.2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('icon');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', ICONS[name] ?? '');
  svg.append(path);
  return svg;
}

// ---------------------------------------------------------------------------------------------
// Rich text: **bold**, __underline__, ____ (a blank) and line breaks. Built as DOM nodes, never as HTML strings.

const MARKUP = /\*\*(.+?)\*\*|____|__(.+?)__|\n/g;

export function rich(text, tag = 'span', className = '') {
  const element = h(tag, { class: className || null });
  const source = String(text ?? '');
  let last = 0;
  for (const match of source.matchAll(MARKUP)) {
    if (match.index > last) element.append(source.slice(last, match.index));
    if (match[0] === '\n') element.append(h('br'));
    else if (match[0] === '____') element.append(h('span', { class: 'blank', role: 'img', 'aria-label': 'blank' }));
    else if (match[1] !== undefined) element.append(h('strong', { text: match[1] }));
    else element.append(h('u', { class: 'marked', text: match[2] }));
    last = match.index + match[0].length;
  }
  if (last < source.length) element.append(source.slice(last));
  return element;
}

export function plain(text) {
  return String(text ?? '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/____/g, 'blank').replace(/__(.+?)__/g, '$1').replace(/\n/g, ' ');
}

// ---------------------------------------------------------------------------------------------
// Dialogs

/**
 * Shows a modal sheet. `build(close)` returns the content; the promise resolves with whatever is passed to `close`
 * (or `undefined` when dismissed with Escape or a click outside).
 */
export function openSheet(build, { className = '', label = '', dismissable = true } = {}) {
  return new Promise((resolve) => {
    const dialog = h('dialog', { class: `sheet ${className}`.trim(), 'aria-label': label || null });
    let settled = false;
    const close = (value) => {
      if (settled) return;
      settled = true;
      dialog.close();
      dialog.remove();
      resolve(value);
    };
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      if (dismissable) close(undefined);
    });
    dialog.addEventListener('click', (event) => {
      if (dismissable && event.target === dialog) close(undefined);
    });
    const subject = document.querySelector('#app [data-subject]')?.dataset.subject;
    if (subject) dialog.dataset.subject = subject;
    dialog.append(h('div', { class: 'sheet-body' }, build(close)));
    document.body.append(dialog);
    dialog.showModal();
  });
}

/** A question with buttons. `actions`: [{ label, value, kind: 'primary' | 'danger' | 'soft' }]. */
export function ask({ title, message, actions, emoji = '' }) {
  return openSheet((close) => [
    emoji ? h('div', { class: 'ask-emoji', text: emoji, 'aria-hidden': 'true' }) : null,
    h('h2', { class: 'ask-title', text: title }),
    message ? h('p', { class: 'ask-message', text: message }) : null,
    h('div', { class: 'ask-actions' }, actions.map((action) => h('button', {
      class: `btn ${action.kind === 'primary' ? 'btn-primary' : action.kind === 'danger' ? 'btn-danger' : 'btn-soft'}`,
      type: 'button',
      text: action.label,
      onclick: () => close(action.value),
    }))),
  ], { className: 'sheet-ask', label: title });
}

// ---------------------------------------------------------------------------------------------
// Score pieces

export function ring(fraction, size, stroke, content, { label = '', onColor = false } = {}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('aria-hidden', 'true');
  const track = document.createElementNS(SVG_NS, 'circle');
  const bar = document.createElementNS(SVG_NS, 'circle');
  for (const circle of [track, bar]) {
    circle.setAttribute('cx', size / 2);
    circle.setAttribute('cy', size / 2);
    circle.setAttribute('r', r);
    circle.setAttribute('fill', 'none');
    circle.setAttribute('stroke-width', stroke);
  }
  track.setAttribute('class', 'ring-track');
  bar.setAttribute('class', 'ring-bar');
  bar.setAttribute('stroke-linecap', 'round');
  bar.setAttribute('stroke-dasharray', `${c}`);
  bar.setAttribute('stroke-dashoffset', `${c}`);
  bar.setAttribute('transform', `rotate(-90 ${size / 2} ${size / 2})`);
  svg.append(track, bar);
  // Animate from empty to the score once the element is on the page.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    bar.setAttribute('stroke-dashoffset', `${c * (1 - Math.min(Math.max(fraction, 0), 1))}`);
  }));
  return h('div', {
    class: `ring${onColor ? ' ring-on-color' : ''}`, role: label ? 'img' : null, 'aria-label': label || null,
    style: { width: `${size}px`, height: `${size}px` },
  }, svg, h('div', { class: 'ring-content' }, content));
}

export function stars(count, size = 18, max = 3) {
  return h('span', { class: 'stars', role: 'img', 'aria-label': `${count} of ${max} stars`, style: { fontSize: `${size}px` } },
    Array.from({ length: max }, (_, i) => h('span', { class: i < count ? 'star on' : 'star', text: '★', 'aria-hidden': 'true' })));
}

export function scoreBar(fraction, className = '') {
  return h('div', { class: `bar ${className}`.trim(), 'aria-hidden': 'true' },
    h('div', { class: 'bar-fill', style: { width: `${Math.round(Math.min(Math.max(fraction, 0), 1) * 100)}%` } }));
}

export function chip(text, emoji = '') {
  return h('span', { class: 'chip' }, emoji ? h('span', { 'aria-hidden': 'true', text: emoji }) : null, text);
}

export function difficultyDots(level) {
  const names = ['', 'Easy', 'Medium', 'Hard'];
  return h('span', { class: 'dots', role: 'img', 'aria-label': `Difficulty: ${names[level] ?? level}` },
    [1, 2, 3].map((i) => h('i', { class: i <= level ? 'on' : null })));
}

export function sectionHeader(title, subtitle = '') {
  return h('div', { class: 'section-header' }, h('h2', { text: title }), subtitle ? h('p', { text: subtitle }) : null);
}

export function statTile(emoji, value, caption) {
  return h('div', { class: 'card stat' },
    h('span', { class: 'stat-icon', 'aria-hidden': 'true', text: emoji }),
    h('strong', { text: value }),
    h('span', { text: caption }));
}

/** A short burst of confetti over the page (skipped when the visitor prefers reduced motion). */
export function confetti() {
  if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = h('canvas', { class: 'confetti', 'aria-hidden': 'true' });
  document.body.append(canvas);
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
  const width = globalThis.innerWidth;
  const height = globalThis.innerHeight;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  ctx.scale(dpr, dpr);
  const colors = ['#6366f1', '#f97316', '#14b8a6', '#ec4899', '#facc15', '#3b82f6', '#22c55e'];
  const pieces = Array.from({ length: 110 }, (_, i) => ({
    x: width / 2 + (Math.random() - 0.5) * width * 0.5,
    y: height * 0.32,
    vx: (Math.random() - 0.5) * 11,
    vy: -Math.random() * 12 - 3,
    size: 6 + Math.random() * 7,
    spin: Math.random() * Math.PI,
    spinSpeed: (Math.random() - 0.5) * 0.4,
    color: colors[i % colors.length],
    round: i % 4 === 0,
  }));
  const started = performance.now();
  const frame = (now) => {
    const age = now - started;
    ctx.clearRect(0, 0, width, height);
    ctx.globalAlpha = Math.max(0, 1 - Math.max(0, age - 1900) / 700);
    for (const p of pieces) {
      p.vy += 0.28;
      p.vx *= 0.992;
      p.x += p.vx;
      p.y += p.vy;
      p.spin += p.spinSpeed;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.spin);
      ctx.fillStyle = p.color;
      if (p.round) {
        ctx.beginPath();
        ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      }
      ctx.restore();
    }
    if (age < 2600) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}

/** Stable pick from a list based on a string, so the same question always gets the same praise. */
export function pick(list, seed) {
  let hash = 0;
  for (const char of String(seed)) hash = (hash * 31 + char.codePointAt(0)) >>> 0;
  return list[hash % list.length];
}

export function formatDate(iso) {
  try {
    return new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
  } catch {
    return '';
  }
}
