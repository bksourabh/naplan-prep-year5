// 2D question figures drawn as inline SVG (the `table` type is plain HTML).
// A port of NaplanPrep/Figures/GeometryFigures.swift and DataFigures.swift – see docs/CONTENT_FORMAT.md, "2D figures".
//
//   render2D(figure, { explain, compact }) -> <figure class="fig fig-<type>"> | null
//
// Every colour is a CSS custom property from css/theme.css (plus three aliases declared in css/figures.css),
// so light and dark mode need no code here. No element ids are used, so figures can be cloned or repeated freely.

export const TYPES_2D = new Set([
  'shape2d', 'rectangle', 'polygon', 'angle', 'clock', 'barChart', 'lineGraph',
  'pictograph', 'table', 'numberLine', 'fraction', 'spinner', 'grid',
]);

/**
 * @param {object} figure raw figure JSON, e.g. {"type":"clock","hour":3,"minute":45}
 * @param {{explain?: boolean, compact?: boolean}} [opts]
 * @returns {HTMLElement|null} null for an unknown (or undrawable) figure
 */
export function render2D(figure, opts = {}) {
  if (!figure || typeof figure !== 'object' || !TYPES_2D.has(figure.type)) return null;
  const o = { explain: !!(opts && opts.explain), compact: !!(opts && opts.compact) };
  try {
    const spec = RENDERERS[figure.type](figure, o);
    return spec ? build(figure.type, o, spec) : null;
  } catch (error) {
    console.warn('figures2d: could not draw figure', figure, error);
    return null;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------------------------------------------

const RAD = Math.PI / 180;
const PINK = 'var(--p3)';
const NAMED = {
  red: 'var(--p8)', orange: 'var(--p1)', yellow: 'var(--p4)', green: 'var(--p6)', blue: 'var(--p5)',
  purple: 'var(--p7)', pink: 'var(--p3)', teal: 'var(--p2)',
};
const named = (name) => NAMED[name] || 'var(--fig-grey)';

const esc = (value) => String(value).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = (value, fallback) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);
const int = (value, fallback) => Math.round(num(value, fallback));
const arr = (value) => (Array.isArray(value) ? value : []);
const str = (value) => (value === null || value === undefined ? '' : String(value));
const r2 = (value) => +(+value).toFixed(2);
const pair = (p) => `${r2(p[0])},${r2(p[1])}`;
const points = (list) => list.map(pair).join(' ');

/** 12 -> "12", 2.5 -> "2.5", 0.25 -> "0.25" */
function fmt(value) {
  if (Number.isInteger(value)) return String(value);
  const fixed = value.toFixed(2);
  return fixed.endsWith('0') ? fixed.slice(0, -1) : fixed;
}

let measureContext;
let measureFamily = '';

/** Width of `text` at `size` px. Uses a canvas when there is one, otherwise a per-character estimate. */
function textWidth(text, size, weight = 600) {
  const value = String(text);
  if (!value) return 0;
  if (measureContext === undefined) {
    try { measureContext = document.createElement('canvas').getContext('2d') || null; } catch { measureContext = null; }
  }
  if (measureContext) {
    try {
      if (!measureFamily) {
        measureFamily = getComputedStyle(document.documentElement).getPropertyValue('--font').trim();
      }
      measureContext.font = `${weight} 20px ${measureFamily || 'system-ui, sans-serif'}`;
      if (!measureContext.font.includes('20px')) measureContext.font = `${weight} 20px system-ui, sans-serif`;
      const width = measureContext.measureText(value).width;
      if (width > 0) return (width * size) / 20;
    } catch { /* fall through to the estimate */ }
  }
  let units = 0;
  for (const ch of value) {
    if (/[ilI.,:;'|!]/.test(ch)) units += 0.3;
    else if (/[mwMW]/.test(ch)) units += 0.88;
    else if (ch === ' ' || ch === ' ') units += 0.3;
    else if (ch.codePointAt(0) > 0x2000) units += 1.1;
    else units += 0.6;
  }
  return units * size;
}

function text(x, y, value, { size = 12, anchor = 'middle', base = 'middle', cls = 'fig-t', weight = 600, extra = '' } = {}) {
  const dy = base === 'middle' ? size * 0.35 : base === 'top' ? size * 0.82 : base === 'bottom' ? -size * 0.2 : 0;
  return `<text x="${r2(x)}" y="${r2(y + dy)}" font-size="${r2(size)}" font-weight="${weight}" text-anchor="${anchor}" class="${cls}"${extra}>${esc(value)}</text>`;
}

const emoji = (x, y, value, size) => text(x, y, value, { size, cls: 'fig-emoji', weight: 400 });

const line = (a, b, cls, width, extra = '') =>
  `<line x1="${r2(a[0])}" y1="${r2(a[1])}" x2="${r2(b[0])}" y2="${r2(b[1])}" class="${cls}" stroke-width="${width}"${extra}/>`;

const polyline = (list, cls, width, extra = '') => `<polyline points="${points(list)}" class="${cls}" stroke-width="${width}"${extra}/>`;
const polygonEl = (list, cls, width, extra = '') => `<polygon points="${points(list)}" class="${cls}" stroke-width="${width}"${extra}/>`;
const circle = (c, r, cls, extra = '') => `<circle cx="${r2(c[0])}" cy="${r2(c[1])}" r="${r2(r)}" class="${cls}"${extra}/>`;
const pathEl = (d, cls, extra = '') => `<path d="${d}" class="${cls}"${extra}/>`;

/** Pie wedge from angle a0 to a1 (degrees, clockwise on screen, 0 = pointing right). */
function wedge(c, r, a0, a1) {
  const p0 = [c[0] + r * Math.cos(a0 * RAD), c[1] + r * Math.sin(a0 * RAD)];
  const p1 = [c[0] + r * Math.cos(a1 * RAD), c[1] + r * Math.sin(a1 * RAD)];
  return `M${pair(c)}L${pair(p0)}A${r2(r)} ${r2(r)} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${pair(p1)}Z`;
}

function unit(v) {
  const length = Math.max(Math.hypot(v[0], v[1]), 0.0001);
  return [v[0] / length, v[1] / length];
}

/** Splits a two-or-more-word label into the two most even lines. */
function splitLabel(label) {
  const words = label.trim().split(/\s+/);
  if (words.length < 2) return [label];
  let best = null;
  for (let i = 1; i < words.length; i += 1) {
    const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
    const longest = Math.max(a.length, b.length);
    if (!best || longest < best.longest) best = { longest, lines: [a, b] };
  }
  return best.lines;
}

function build(type, o, spec) {
  const el = document.createElement('figure');
  el.className = `fig fig-${type}${o.compact ? ' fig-compact' : ''}${o.explain ? ' fig-explain' : ''}`;
  if (spec.max) el.style.setProperty('--fig-max', `${Math.round(spec.max)}px`);
  let html = '';
  if (spec.title) html += `<div class="fig-title">${esc(spec.title)}</div>`;
  if (spec.html) html += spec.html;
  if (spec.body !== undefined) {
    html += `<svg class="fig-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r2(spec.w)} ${r2(spec.h)}" role="img" aria-label="${esc(spec.label || 'A diagram')}" focusable="false">${spec.body}</svg>`;
  }
  if (spec.after) html += spec.after;
  if (spec.caption && !o.compact) html += `<figcaption class="fig-caption">${esc(spec.caption)}</figcaption>`;
  el.innerHTML = html;
  return el;
}

// ---------------------------------------------------------------------------------------------------------------
// Named 2D shapes
// ---------------------------------------------------------------------------------------------------------------

function regular(sides, radius = 1, startDegrees = 90) {
  return Array.from({ length: sides }, (_, i) => {
    const a = (startDegrees + (360 * i) / sides) * RAD;
    return [radius * Math.cos(a), radius * Math.sin(a)];
  });
}

/** Corner points in a unit square (x right, y up, −1…1); null for curved shapes. */
const SHAPE_POINTS = {
  circle: null,
  oval: null,
  semicircle: null,
  heart: null,
  equilateralTriangle: () => regular(3),
  isoscelesTriangle: () => [[0, 1], [-0.6, -0.8], [0.6, -0.8]],
  scaleneTriangle: () => [[-1, -0.6], [0.9, -0.6], [0.5, 0.8]],
  rightTriangle: () => [[-0.8, -0.7], [0.9, -0.7], [-0.8, 0.8]],
  square: () => [[-0.85, -0.85], [0.85, -0.85], [0.85, 0.85], [-0.85, 0.85]],
  rectangle: () => [[-1, -0.6], [1, -0.6], [1, 0.6], [-1, 0.6]],
  rhombus: () => [[0, 0.95], [0.62, 0], [0, -0.95], [-0.62, 0]],
  parallelogram: () => [[-1, -0.55], [0.5, -0.55], [1, 0.55], [-0.5, 0.55]],
  trapezium: () => [[-1, -0.55], [1, -0.55], [0.5, 0.55], [-0.5, 0.55]],
  kite: () => [[0, 1], [0.6, 0.3], [0, -1], [-0.6, 0.3]],
  pentagon: () => regular(5),
  hexagon: () => regular(6, 1, 0),
  heptagon: () => regular(7),
  octagon: () => regular(8, 1, 22.5),
  star: () => {
    const outer = regular(5), inner = regular(5, 0.42, 126);
    return outer.flatMap((p, i) => [p, inner[i]]);
  },
  arrow: () => [[-1, 0.3], [0.2, 0.3], [0.2, 0.7], [1, 0], [0.2, -0.7], [0.2, -0.3], [-1, -0.3]],
  cross: () => {
    const a = 0.32, b = 0.95;
    return [[-a, b], [a, b], [a, a], [b, a], [b, -a], [a, -a], [a, -b], [-a, -b], [-a, -a], [-b, -a], [-b, a], [-a, a]];
  },
};

/** Directions (degrees) of the lines of symmetry through the centre; null means "infinitely many". */
function symmetryAngles(shape) {
  switch (shape) {
    case 'circle': return null;
    case 'oval': case 'rectangle': case 'rhombus': return [0, 90];
    case 'semicircle': case 'isoscelesTriangle': case 'trapezium': case 'kite': case 'heart': return [90];
    case 'equilateralTriangle': return [90, 30, 150];
    case 'scaleneTriangle': case 'rightTriangle': case 'parallelogram': return [];
    case 'square': case 'cross': return [0, 45, 90, 135];
    case 'pentagon': case 'star': return [0, 1, 2, 3, 4].map((i) => 90 + 36 * i);
    case 'hexagon': return [0, 1, 2, 3, 4, 5].map((i) => 30 * i);
    case 'heptagon': return [0, 1, 2, 3, 4, 5, 6].map((i) => 90 + (180 / 7) * i);
    case 'octagon': return [0, 1, 2, 3, 4, 5, 6, 7].map((i) => 22.5 * i);
    case 'arrow': return [0];
    default: return [];
  }
}

const SHAPE_NAMES = {
  equilateralTriangle: 'equilateral triangle',
  isoscelesTriangle: 'isosceles triangle',
  scaleneTriangle: 'scalene triangle',
  rightTriangle: 'right-angled triangle',
};
const shapeName = (shape) => SHAPE_NAMES[shape] || shape;

function shape2d(f, o) {
  const shape = f.shape;
  if (!Object.prototype.hasOwnProperty.call(SHAPE_POINTS, shape)) return null;
  const focus = f.focus === 'symmetry' || f.focus === 'sides' ? f.focus : null;
  const teach = o.explain && focus !== null;
  const [w, fullH] = o.compact ? [150, 100] : teach ? [300, 230] : [260, 170];
  const scale = (Math.min(w, fullH) / 2) * 0.8;
  const stroke = o.compact ? 2 : 2.5;
  const corners = SHAPE_POINTS[shape] ? SHAPE_POINTS[shape]() : null;
  const symmetry = o.explain && focus === 'symmetry' ? symmetryAngles(shape) || [0, 45, 90, 135] : [];

  // Option tiles keep one fixed size; elsewhere the picture is cropped to what is drawn so wide shapes waste no height.
  let top = 0, h = fullH;
  if (!o.compact) {
    const ys = corners ? corners.map((p) => p[1]) : shape === 'oval' ? [-0.62, 0.62] : shape === 'semicircle' ? [-0.5, 0.5]
      : shape === 'heart' ? [-0.9, 0.86] : [-1, 1];
    for (const degrees of symmetry) ys.push(1.2 * Math.sin(degrees * RAD), -1.2 * Math.sin(degrees * RAD));
    const pad = o.explain && focus === 'sides' ? 16 : 8;
    top = fullH / 2 - Math.max(...ys) * scale - pad;
    h = fullH / 2 - Math.min(...ys) * scale + pad - top;
  }
  const map = (p) => [w / 2 + p[0] * scale, fullH / 2 - top - p[1] * scale];
  const centre = map([0, 0]);
  let body = '';

  if (corners) {
    body += polygonEl(corners.map(map), 'fig-shape', stroke);
  } else if (shape === 'oval') {
    body += `<ellipse cx="${r2(centre[0])}" cy="${r2(centre[1])}" rx="${r2(scale)}" ry="${r2(scale * 0.62)}" class="fig-shape" stroke-width="${stroke}"/>`;
  } else if (shape === 'semicircle') {
    const a = map([-1, -0.5]), b = map([1, -0.5]);
    body += pathEl(`M${pair(a)}A${r2(scale)} ${r2(scale)} 0 0 1 ${pair(b)}Z`, 'fig-shape', ` stroke-width="${stroke}"`);
  } else if (shape === 'heart') {
    const m = (x, y) => pair(map([x, y]));
    body += pathEl(
      `M${m(0, -0.9)}C${m(-0.45, -0.55)} ${m(-1, -0.15)} ${m(-1, 0.35)}C${m(-1, 1)} ${m(-0.15, 1)} ${m(0, 0.5)}`
      + `C${m(0.15, 1)} ${m(1, 1)} ${m(1, 0.35)}C${m(1, -0.15)} ${m(0.45, -0.55)} ${m(0, -0.9)}Z`,
      'fig-shape', ` stroke-width="${stroke}"`,
    );
  } else {
    body += circle(centre, scale, 'fig-shape', ` stroke-width="${stroke}"`);
  }

  if (shape === 'rightTriangle') {
    const c = map(corners[0]), s = o.compact ? 8 : 12;
    body += polyline([[c[0] + s, c[1]], [c[0] + s, c[1] - s], [c[0], c[1] - s]], 'fig-line', 1.5);
  }

  let caption = null;
  if (o.explain && focus === 'symmetry') {
    const angles = symmetryAngles(shape);
    for (const degrees of symmetry) {
      const d = [Math.cos(degrees * RAD) * 1.2, Math.sin(degrees * RAD) * 1.2];
      body += line(map([-d[0], -d[1]]), map(d), 'fig-mirror', o.compact ? 2 : 2.5);
    }
    const name = shapeName(shape);
    if (!angles) caption = 'A circle has endless lines of symmetry – any line through the centre works.';
    else if (angles.length === 0) caption = `This ${name} has no lines of symmetry – no fold makes both halves match.`;
    else if (angles.length === 1) caption = `The dashed line is the only line of symmetry of this ${name}.`;
    else caption = `This ${name} has ${angles.length} lines of symmetry (the dashed lines).`;
  } else if (o.explain && focus === 'sides' && corners) {
    const radius = o.compact ? 7 : 10, size = o.compact ? 9 : 11.5;
    corners.forEach((a, i) => {
      const b = corners[(i + 1) % corners.length];
      const mid = map([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
      body += circle(mid, radius, 'fig-badge') + text(mid[0], mid[1], i + 1, { size, cls: 'fig-t-on', weight: 700 });
    });
    caption = `Count the numbered sides: ${corners.length} sides and ${corners.length} corners.`;
  }

  return {
    w, h, body, caption,
    max: o.compact ? 200 : teach ? 330 : 290,
    // The name is often the answer, so it is only announced inside the explanation.
    label: o.explain ? `A ${shapeName(shape)}` : 'A flat shape',
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Rectangle
// ---------------------------------------------------------------------------------------------------------------

function rectangle(f, o) {
  const fw = Math.max(num(f.width, 1), 0.001), fh = Math.max(num(f.height, 1), 0.001);
  const widthLabel = str(f.widthLabel), heightLabel = str(f.heightLabel);
  const w = o.compact ? 150 : 300;
  const maxH = o.compact ? 100 : 190;
  const size = o.compact ? 12 : 15;
  const padL = heightLabel ? Math.min(textWidth(heightLabel, size) + 14, w * 0.4) : 8;
  const padR = 8, padT = 8;
  const padB = widthLabel ? size + 13 : 8;
  const scale = Math.min((w - padL - padR) / fw, (maxH - padT - padB) / fh);
  const rw = fw * scale, rh = fh * scale;
  const h = padT + rh + padB;
  const x = padL + (w - padL - padR - rw) / 2, y = padT;
  let body = `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(rw)}" height="${r2(rh)}" class="fig-tint"/>`;
  if (f.grid === true) {
    for (let i = 1; i < Math.max(Math.floor(fw), 1); i += 1) {
      body += line([x + i * scale, y], [x + i * scale, y + rh], 'fig-unit', 1);
    }
    for (let i = 1; i < Math.max(Math.floor(fh), 1); i += 1) {
      body += line([x, y + i * scale], [x + rw, y + i * scale], 'fig-unit', 1);
    }
  }
  body += `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(rw)}" height="${r2(rh)}" class="fig-line" stroke-width="${o.compact ? 2 : 2.5}"/>`;
  if (widthLabel) body += text(x + rw / 2, y + rh + 6, widthLabel, { size, base: 'top' });
  if (heightLabel) body += text(x - 8, y + rh / 2, heightLabel, { size, anchor: 'end' });
  const sizes = [widthLabel, heightLabel].filter(Boolean).join(' by ');
  return { w, h, body, max: o.compact ? 200 : 360, label: sizes ? `A rectangle, ${sizes}` : 'A rectangle' };
}

// ---------------------------------------------------------------------------------------------------------------
// Polygon with side labels
// ---------------------------------------------------------------------------------------------------------------

function insidePolygon(pts, p) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
    const a = pts[i], b = pts[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

function onPolygonEdge(pts, p) {
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const lengthSq = dx * dx + dy * dy || 1e-12;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lengthSq));
    if (Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1]) < 1e-6) return true;
  }
  return false;
}

/** The pieces of the grid line `axis = at` (axis 0: x = at, axis 1: y = at) that lie strictly inside the polygon. */
function gridLineInside(pts, axis, at) {
  const other = 1 - axis;
  const cuts = [];
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const da = a[axis] - at, db = b[axis] - at;
    if (Math.abs(da) < 1e-9 && Math.abs(db) < 1e-9) cuts.push(a[other], b[other]);
    else if (da * db <= 0) cuts.push(a[other] + (da / (da - db)) * (b[other] - a[other]));
  }
  cuts.sort((p, q) => p - q);
  const pieces = [];
  for (let i = 0; i + 1 < cuts.length; i += 1) {
    const from = cuts[i], to = cuts[i + 1];
    if (to - from < 1e-6) continue;
    const mid = axis === 0 ? [at, (from + to) / 2] : [(from + to) / 2, at];
    if (!onPolygonEdge(pts, mid) && insidePolygon(pts, mid)) {
      pieces.push(axis === 0 ? [[at, from], [at, to]] : [[from, at], [to, at]]);
    }
  }
  return pieces;
}

function polygon(f, o) {
  const pts = arr(f.points)
    .filter((p) => Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]))
    .map((p) => [p[0], p[1]]);
  if (pts.length < 3) return null;
  const labels = Array.isArray(f.sideLabels) && f.sideLabels.some((label) => str(label)) ? f.sideLabels : null;
  const [w, h] = o.compact ? [150, 110] : [300, 230];
  const size = o.compact ? 11 : 14;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const pad = labels ? (o.compact ? 26 : 46) : (o.compact ? 8 : 12);
  const scale = Math.min((w - 2 * pad) / Math.max(maxX - minX, 0.001), (h - 2 * pad) / Math.max(maxY - minY, 0.001));
  const offX = (w - (maxX - minX) * scale) / 2, offY = (h - (maxY - minY) * scale) / 2;
  const map = (p) => [offX + (p[0] - minX) * scale, h - offY - (p[1] - minY) * scale];
  const screen = pts.map(map);
  const n = screen.length;
  let body = polygonEl(screen, 'fig-tint', 0);

  if (f.grid === true) {
    for (let x = Math.floor(minX); x <= maxX; x += 1) {
      for (const [a, b] of gridLineInside(pts, 0, x)) body += line(map(a), map(b), 'fig-unit', 1);
    }
    for (let y = Math.floor(minY); y <= maxY; y += 1) {
      for (const [a, b] of gridLineInside(pts, 1, y)) body += line(map(a), map(b), 'fig-unit', 1);
    }
  }

  // Screen-space winding decides which way is "outside".
  let area = 0;
  for (let i = 0; i < n; i += 1) {
    const a = screen[i], b = screen[(i + 1) % n];
    area += a[0] * b[1] - b[0] * a[1];
  }
  const outward = area > 0 ? 1 : -1;

  // Right-angle markers (not needed when the unit grid already shows the corners).
  if (f.grid !== true) {
    const s = o.compact ? 6 : 9;
    for (let i = 0; i < n; i += 1) {
      const prev = screen[(i + n - 1) % n], cur = screen[i], next = screen[(i + 1) % n];
      const u = unit([prev[0] - cur[0], prev[1] - cur[1]]), v = unit([next[0] - cur[0], next[1] - cur[1]]);
      if (Math.abs(u[0] * v[0] + u[1] * v[1]) >= 0.02) continue;
      const cross = (cur[0] - prev[0]) * (next[1] - cur[1]) - (cur[1] - prev[1]) * (next[0] - cur[0]);
      if (cross * outward <= 0) continue; // only convex (inside) corners
      body += polyline([
        [cur[0] + u[0] * s, cur[1] + u[1] * s],
        [cur[0] + (u[0] + v[0]) * s, cur[1] + (u[1] + v[1]) * s],
        [cur[0] + v[0] * s, cur[1] + v[1] * s],
      ], 'fig-line fig-faint', 1.2);
    }
  }
  body += polygonEl(screen, 'fig-line', o.compact ? 2 : 2.5);

  if (labels) {
    for (let i = 0; i < Math.min(n, labels.length); i += 1) {
      const label = str(labels[i]);
      if (!label) continue;
      const a = screen[i], b = screen[(i + 1) % n];
      const d = unit([b[0] - a[0], b[1] - a[1]]);
      const normal = [d[1] * outward, -d[0] * outward];
      const push = Math.abs(normal[0]) * (textWidth(label, size) / 2 + 7) + Math.abs(normal[1]) * (size * 0.6 + 5);
      const x = (a[0] + b[0]) / 2 + normal[0] * push, y = (a[1] + b[1]) / 2 + normal[1] * push;
      body += text(x, y, label, { size });
    }
  }
  return { w, h, body, max: o.compact ? 200 : 360, label: 'A straight-sided shape' };
}

// ---------------------------------------------------------------------------------------------------------------
// Angle
// ---------------------------------------------------------------------------------------------------------------

function angleType(degrees) {
  if (degrees < 90) return 'acute';
  if (degrees === 90) return 'right';
  if (degrees < 180) return 'obtuse';
  if (degrees === 180) return 'straight';
  return 'reflex';
}

function angle(f, o) {
  const degrees = Math.min(Math.max(num(f.degrees, 45), 0), 360);
  const shown = Number.isInteger(degrees) ? String(degrees) : degrees.toFixed(1);
  const radians = degrees * RAD;
  const end = [Math.cos(radians), Math.sin(radians)];
  const w = o.compact ? 150 : 300;
  const maxH = o.compact ? 100 : (o.explain ? 240 : 170);

  // Fit the vertex and both arms (plus the protractor when explaining) in the picture.
  let minX = Math.min(0, end[0]), maxX = 1, minY = Math.min(0, end[1]), maxY = Math.max(0, end[1]);
  const protractor = o.explain && degrees <= 180;
  if (protractor) { minX = -1; maxY = 1; }
  if (degrees > 180) { minX = Math.min(minX, -0.45); maxY = Math.max(maxY, 0.45); }
  minX -= 0.12; maxX += 0.05; minY -= 0.22; maxY += 0.12;
  const scale = Math.min(w / (maxX - minX), maxH / (maxY - minY));
  const h = Math.min(maxH, Math.max((maxY - minY) * scale, o.compact ? 70 : 110));
  const offX = (w - (maxX - minX) * scale) / 2, offY = (h - (maxY - minY) * scale) / 2;
  const map = (p) => [offX + (p[0] - minX) * scale, h - offY - (p[1] - minY) * scale];
  const vertex = map([0, 0]);
  let body = '';

  if (protractor) {
    const radius = scale * 0.98;
    body += pathEl(`M${r2(vertex[0] - radius)},${r2(vertex[1])}A${r2(radius)} ${r2(radius)} 0 0 1 ${r2(vertex[0] + radius)},${r2(vertex[1])}Z`, 'fig-protractor');
    const size = o.compact ? 7 : 10.5;
    for (let tick = 0; tick <= 180; tick += 10) {
      const a = tick * RAD, major = tick % 30 === 0, inner = major ? 0.88 : 0.93;
      body += line(map([Math.cos(a) * 0.98, Math.sin(a) * 0.98]), map([Math.cos(a) * inner, Math.sin(a) * inner]), 'fig-line fig-soft', major ? 1.5 : 1);
      // A number the arm would run straight through is left out.
      if (major && (tick === 0 || tick === 180 || Math.abs(tick - degrees) >= 8)) {
        const spot = map([Math.cos(a) * 0.77, Math.sin(a) * 0.77]);
        if (tick === 0 || tick === 180) spot[1] -= size * 0.9; // keep clear of the base line
        body += text(spot[0], spot[1], tick, { size, cls: 'fig-t-soft' });
      }
    }
  }

  const arcRadius = Math.min(scale * 0.26, 44);
  const arcWidth = o.compact ? 2 : 2.5;
  if (degrees === 90) {
    const s = arcRadius * 0.6;
    body += polyline([[vertex[0] + s, vertex[1]], [vertex[0] + s, vertex[1] - s], [vertex[0], vertex[1] - s]], 'fig-line fig-accent', arcWidth);
  } else if (degrees > 0) {
    const a = [vertex[0] + arcRadius, vertex[1]];
    const b = [vertex[0] + arcRadius * end[0], vertex[1] - arcRadius * end[1]];
    const arc = degrees >= 360
      ? `M${pair(a)}A${r2(arcRadius)} ${r2(arcRadius)} 0 1 0 ${r2(vertex[0] - arcRadius)},${r2(vertex[1])}A${r2(arcRadius)} ${r2(arcRadius)} 0 1 0 ${pair(a)}`
      : `M${pair(a)}A${r2(arcRadius)} ${r2(arcRadius)} 0 ${degrees > 180 ? 1 : 0} 0 ${pair(b)}`;
    body += pathEl(`${arc}L${pair(vertex)}Z`, 'fig-wedge');
    body += pathEl(arc, 'fig-line fig-accent', ` stroke-width="${arcWidth}"`);
  }

  body += polyline([map([1, 0]), vertex, map(end)], 'fig-line', o.compact ? 2.5 : 3);
  body += circle(vertex, o.compact ? 3 : 4, 'fig-fill-ink');

  const label = o.explain ? `${shown}°` : str(f.label);
  if (label) {
    const size = o.compact ? 12 : 16;
    // Far enough out along the bisector that the text clears the arc whatever its width.
    const half = radians / 2;
    const reach = Math.abs(Math.cos(half)) * (textWidth(label, size, 700) / 2) + Math.abs(Math.sin(half)) * size * 0.5;
    const distance = arcRadius + Math.max(o.compact ? 14 : 20, reach + (o.compact ? 4 : 6));
    body += text(vertex[0] + Math.cos(half) * distance, vertex[1] - Math.sin(half) * distance, label, { size, cls: 'fig-t-accent fig-halo', weight: 700 });
  }

  let caption = null;
  if (o.explain) {
    switch (angleType(degrees)) {
      case 'acute': caption = `${shown}° is an acute angle – smaller than a right angle (90°).`; break;
      case 'right': caption = '90° is a right angle – a perfect square corner.'; break;
      case 'obtuse': caption = `${shown}° is an obtuse angle – bigger than 90° but smaller than a straight line (180°).`; break;
      case 'straight': caption = '180° is a straight angle – a straight line.'; break;
      default: caption = `${shown}° is a reflex angle – bigger than a straight line (180°).`;
    }
  }
  return { w, h, body, caption, max: o.compact ? 200 : 360, label: o.explain ? `An angle of ${shown} degrees` : 'An angle' };
}

// ---------------------------------------------------------------------------------------------------------------
// Clock
// ---------------------------------------------------------------------------------------------------------------

function clock(f, o) {
  const hour = int(f.hour, 12), minute = int(f.minute, 0);
  const w = o.compact ? 110 : 190;
  const radius = w / 2 - (o.compact ? 4 : 6);
  const c = [w / 2, w / 2];
  const at = (degrees, r) => {
    const a = (degrees - 90) * RAD;
    return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r];
  };
  let body = circle(c, radius, 'fig-clock-face', ` stroke-width="${o.compact ? 3.5 : 5}"`);
  for (let m = 0; m < 60; m += 1) {
    const major = m % 5 === 0;
    if (o.compact && !major) continue;
    const from = radius - (o.compact ? 3.5 : 5), to = radius - (o.compact ? (major ? 8 : 6) : (major ? 13 : 9));
    body += line(at(m * 6, from), at(m * 6, to), major ? 'fig-line' : 'fig-line fig-soft', major ? (o.compact ? 1.5 : 2) : 1);
  }
  const numeral = radius * (o.compact ? 0.25 : 0.2);
  for (let i = 1; i <= 12; i += 1) {
    const p = at(i * 30, radius * (o.compact ? 0.7 : 0.74));
    body += text(p[0], p[1], i, { size: numeral, weight: 700 });
  }
  const hourAngle = ((((hour % 12) + 12) % 12) + minute / 60) * 30;
  body += line(c, at(hourAngle, radius * 0.44), 'fig-line', o.compact ? 4.5 : 6);
  // Stops just short of the numerals so it never hides one (the iOS hand runs over them).
  body += line(c, at(minute * 6, radius * (o.compact ? 0.58 : 0.63)), 'fig-line fig-accent', o.compact ? 3 : 4);
  body += circle(c, o.compact ? 4.5 : 6, 'fig-fill-ink');
  const time = `${((hour + 11) % 12) + 1}:${String(((minute % 60) + 60) % 60).padStart(2, '0')}`;
  return { w, h: w, body, max: o.compact ? 140 : 210, label: o.explain ? `An analogue clock showing ${time}` : 'An analogue clock' };
}

// ---------------------------------------------------------------------------------------------------------------
// Bar chart and line graph
// ---------------------------------------------------------------------------------------------------------------

function chart(f, o, isLine) {
  const categories = arr(f.categories).map(str);
  const values = arr(f.values).map((v) => num(v, 0));
  let yMax = num(f.yMax, 0);
  if (!(yMax > 0)) yMax = Math.max(1, ...values);
  let yStep = num(f.yStep, 0);
  if (!(yStep > 0)) yStep = yMax / 4;
  let steps = Math.max(1, Math.round(yMax / yStep));
  if (steps > 24) { steps = 24; yStep = yMax / steps; }
  const title = str(f.title), xLabel = str(f.xLabel), yLabel = str(f.yLabel);

  const w = o.compact ? 190 : 310;
  const plotH = o.compact ? 96 : 168;
  const tickSize = o.compact ? 9.5 : 12, axisSize = o.compact ? 9.5 : 12;
  const ticks = Array.from({ length: steps + 1 }, (_, i) => fmt(r2(i * yStep)));
  const left = (yLabel ? axisSize + 8 : 2) + Math.max(...ticks.map((t) => textWidth(t, tickSize, 500))) + 8;
  const right = 8, top = 10;
  const plotW = w - left - right;
  const count = categories.length;
  const slot = count > 0 ? plotW / count : plotW;

  // Category labels: one line if they fit, otherwise two lines, otherwise smaller type.
  let catSize = tickSize, catLines = categories.map((c) => [c]);
  // Neighbouring labels must not touch (a long name between two short ones is fine).
  const fits = (lines, size) => {
    const widths = lines.map((group) => Math.max(...group.map((part) => textWidth(part, size))));
    return widths.every((width, i) => (i + 1 < widths.length ? (width + widths[i + 1]) / 2 + 7 <= slot : true)
      && width / 2 <= slot / 2 + (i === 0 || i === widths.length - 1 ? 6 : slot));
  };
  if (!fits(catLines, catSize)) {
    const wrapped = categories.map(splitLabel);
    catLines = wrapped;
    for (const size of [tickSize, 11, 10, 9, 8].filter((v) => v <= tickSize)) {
      catSize = size;
      if (fits(wrapped, size)) break;
    }
    if (fits(categories.map((c) => [c]), catSize)) catLines = categories.map((c) => [c]);
  }
  const catRows = Math.max(1, ...catLines.map((group) => group.length));
  const lineHeight = catSize * 1.2;
  const bottom = 7 + catRows * lineHeight + (xLabel ? axisSize + 9 : 4);
  const h = top + plotH + bottom;
  const baseY = top + plotH;
  const y = (value) => baseY - (Math.max(0, Math.min(value, yMax)) / yMax) * plotH;

  // Every grid line is numbered unless the numbers would pile up (small option tiles only).
  const tickEvery = Math.max(1, Math.ceil((tickSize + 1) / (plotH / steps)));
  let body = '';
  for (let i = 0; i <= steps; i += 1) {
    const py = y(i * yStep);
    body += line([left, py], [w - right, py], i === 0 ? 'fig-line' : 'fig-gridline', i === 0 ? 1.5 : 1);
    if (i % tickEvery === 0) body += text(left - 5, py, ticks[i], { size: tickSize, anchor: 'end', cls: 'fig-t-soft', weight: 500 });
  }
  body += line([left, top], [left, baseY], 'fig-line', 1.5);

  const dots = [];
  for (let i = 0; i < count; i += 1) {
    const cx = left + slot * (i + 0.5);
    const value = i < values.length ? values[i] : null;
    if (value !== null) {
      dots.push([cx, y(value)]);
      if (!isLine && y(value) < baseY) {
        const bw = Math.min(slot * 0.62, 46), x0 = cx - bw / 2, y0 = y(value);
        const rr = Math.min(5, bw / 2, baseY - y0);
        body += pathEl(`M${r2(x0)},${r2(baseY)}V${r2(y0 + rr)}Q${r2(x0)},${r2(y0)} ${r2(x0 + rr)},${r2(y0)}H${r2(x0 + bw - rr)}Q${r2(x0 + bw)},${r2(y0)} ${r2(x0 + bw)},${r2(y0 + rr)}V${r2(baseY)}Z`, 'fig-bar');
      }
    }
    catLines[i].forEach((part, row) => {
      body += text(cx, baseY + 7 + row * lineHeight, part, { size: catSize, base: 'top' });
    });
  }
  if (isLine && dots.length) {
    body += polyline(dots, 'fig-line fig-accent', 3);
    for (const dot of dots) body += circle(dot, 5, 'fig-dot', ' stroke-width="3"');
  }
  if (!isLine) body += line([left, baseY], [w - right, baseY], 'fig-line', 1.5);
  if (xLabel) body += text(left + plotW / 2, h - 5, xLabel, { size: axisSize, base: 'bottom', cls: 'fig-t-soft' });
  if (yLabel) {
    const cy = top + plotH / 2;
    body += text(axisSize * 0.5 + 2, cy, yLabel, { size: axisSize, cls: 'fig-t-soft', extra: ` transform="rotate(-90 ${r2(axisSize * 0.5 + 2)} ${r2(cy)})"` });
  }

  const kind = isLine ? 'Line graph' : 'Bar chart';
  let label = title ? `${kind}: ${title}` : kind;
  if (o.explain) label += `. ${categories.map((c, i) => `${c}: ${fmt(values[i] ?? 0)}`).join(', ')}`;
  return { w, h, body, title, max: o.compact ? 260 : 440, label };
}

// ---------------------------------------------------------------------------------------------------------------
// Pictograph
// ---------------------------------------------------------------------------------------------------------------

function pictograph(f, o) {
  const categories = arr(f.categories).map(str);
  const values = arr(f.values);
  const symbol = str(f.symbol) || '●';
  const keyValue = Math.max(num(f.keyValue, 1), 0.0001);
  const keyLabel = str(f.keyLabel);
  const title = str(f.title);
  const rows = categories.map((name, i) => {
    const units = Math.max(0, num(values[i], 0)) / keyValue;
    const whole = Math.floor(units + 1e-9);
    return { name, whole, half: units - whole >= 0.25 };
  });

  const w = o.compact ? 170 : 320;
  const nameSize = o.compact ? 10.5 : 13.5;
  const nameW = Math.min(Math.max(0, ...rows.map((row) => textWidth(row.name, nameSize))), w * 0.36);
  const startX = nameW + 14;
  const most = Math.max(1, ...rows.map((row) => row.whole + (row.half ? 0.5 : 0)));
  const slot = Math.min(o.compact ? 18 : 29, (w - startX - 4) / most);
  const size = slot * 0.8;
  const rowH = Math.max(slot + 10, nameSize + 14);
  const h = Math.max(rows.length, 1) * rowH;

  let body = '';
  rows.forEach((row, i) => {
    const cy = i * rowH + rowH / 2;
    if (i > 0) body += line([0, i * rowH], [w, i * rowH], 'fig-gridline', 1);
    body += text(2, cy, row.name, { size: nameSize, anchor: 'start' });
    for (let k = 0; k < row.whole; k += 1) body += emoji(startX + slot * (k + 0.5), cy, symbol, size);
    if (row.half) {
      // Left half of a symbol: a nested viewport clips it without needing a clip-path id.
      const x0 = startX + slot * row.whole;
      body += `<svg x="${r2(x0)}" y="${r2(i * rowH)}" width="${r2(slot / 2)}" height="${r2(rowH)}" overflow="hidden">${emoji(slot / 2, rowH / 2, symbol, size)}</svg>`;
    }
  });

  const after = `<div class="fig-key"><span class="fig-key-word">Key:</span> <span class="fig-key-symbol" aria-hidden="true">${esc(symbol)}</span> <span>${esc(keyLabel)}</span></div>`;
  return {
    w, h, body, title, after, max: o.compact ? 230 : 440,
    label: `Pictograph${title ? `: ${title}` : ''}. Each symbol ${keyLabel}`,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Table (HTML)
// ---------------------------------------------------------------------------------------------------------------

function table(f) {
  const headers = arr(f.headers).map(str);
  const rows = arr(f.rows).map((row) => arr(row).map(str));
  const title = str(f.title);
  if (!headers.length && !rows.length) return null;
  let html = `<div class="fig-table-wrap"><table${title ? ` aria-label="${esc(title)}"` : ''}>`;
  if (headers.length) html += `<thead><tr>${headers.map((cell) => `<th scope="col">${esc(cell)}</th>`).join('')}</tr></thead>`;
  html += '<tbody>';
  for (const row of rows) {
    html += `<tr>${row.map((cell, column) => (column === 0 ? `<th scope="row">${esc(cell)}</th>` : `<td>${esc(cell)}</td>`)).join('')}</tr>`;
  }
  html += '</tbody></table></div>';
  return { title, html, max: 520 };
}

// ---------------------------------------------------------------------------------------------------------------
// Number line
// ---------------------------------------------------------------------------------------------------------------

function numberLine(f, o) {
  const min = num(f.min, 0);
  const max = num(f.max, min + 10);
  const span = Math.max(max - min, 0.0001);
  let major = num(f.majorStep, 0);
  if (!(major > 0)) major = span;
  const minor = num(f.minorStep, 0);
  const pts = arr(f.points).filter((p) => p && Number.isFinite(p.value));
  const hasLabels = pts.some((p) => str(p.label));

  const w = o.compact ? 170 : 320;
  const inset = o.compact ? 16 : 24;
  const size = o.compact ? 11 : 13;
  const y = hasLabels ? 50 : 22;
  const h = y + 14 + size + 8;
  const x = (value) => inset + ((value - min) / span) * (w - 2 * inset);

  let body = line([6, y], [w - 6, y], 'fig-line', 2.5);
  for (const [tip, dir] of [[6, 1], [w - 6, -1]]) {
    body += polyline([[tip + 7 * dir, y - 5], [tip, y], [tip + 7 * dir, y + 5]], 'fig-line', 2.5);
  }
  if (minor > 0) {
    const count = Math.min(Math.round(span / minor), 400);
    for (let i = 0; i <= count; i += 1) {
      const px = x(min + i * minor);
      body += line([px, y - 6], [px, y + 6], 'fig-line fig-soft', 1.2);
    }
  }
  const majors = Math.min(Math.round(span / major), 60);
  // Every major tick is labelled unless the numbers would run into each other.
  const widest = Math.max(textWidth(fmt(r2(min)), size), textWidth(fmt(r2(min + majors * major)), size));
  const every = Math.max(1, Math.ceil((widest + 5) / ((w - 2 * inset) / Math.max(majors, 1))));
  for (let i = 0; i <= majors; i += 1) {
    const value = r2(min + i * major), px = x(min + i * major);
    body += line([px, y - 11], [px, y + 11], 'fig-line', 2);
    if (i % every === 0) body += text(px, y + 15, fmt(value), { size, base: 'top' });
  }
  for (const point of pts) {
    const px = x(point.value), label = str(point.label);
    body += circle([px, y], 6, 'fig-fill-accent');
    if (!label) continue;
    body += line([px, y - 8], [px, y - 20], 'fig-line fig-accent', 2);
    const bubbleW = textWidth(label, size, 700) + 16, bubbleH = size + 9;
    const bx = Math.max(2, Math.min(w - 2 - bubbleW, px - bubbleW / 2));
    body += `<rect x="${r2(bx)}" y="${r2(y - 22 - bubbleH)}" width="${r2(bubbleW)}" height="${r2(bubbleH)}" rx="${r2(bubbleH / 2)}" class="fig-fill-accent"/>`;
    body += text(bx + bubbleW / 2, y - 22 - bubbleH / 2, label, { size, cls: 'fig-t-on-accent', weight: 700 });
  }
  return { w, h, body, max: o.compact ? 230 : 500, label: `A number line from ${fmt(min)} to ${fmt(max)}` };
}

// ---------------------------------------------------------------------------------------------------------------
// Fraction models
// ---------------------------------------------------------------------------------------------------------------

function fraction(f, o) {
  const shaded = Math.max(0, int(f.shaded, 0));
  const style = f.style === 'circle' || f.style === 'grid' ? f.style : 'bar';
  let w, h, max, total, body = '';
  const cls = (i) => (i < shaded ? 'fig-part fig-part-on' : 'fig-part');

  if (style === 'bar') {
    const parts = Math.max(int(f.parts, 1), 1);
    total = parts;
    [w, h] = o.compact ? [150, 48] : [300, 72];
    max = o.compact ? 200 : 380;
    const part = (w - 8) / parts;
    for (let i = 0; i < parts; i += 1) {
      body += `<rect x="${r2(4 + i * part)}" y="4" width="${r2(part)}" height="${h - 8}" class="${cls(i)}" stroke-width="2"/>`;
    }
  } else if (style === 'grid') {
    const rows = Math.max(int(f.rows, 1), 1), cols = Math.max(int(f.cols, 1), 1);
    total = rows * cols;
    const side = o.compact ? Math.min(142 / cols, 92 / rows) : Math.min(292 / cols, 152 / rows, 56);
    w = side * cols + 8; h = side * rows + 8;
    max = o.compact ? w * 1.3 : Math.max(w * 1.25, 150);
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        body += `<rect x="${r2(4 + c * side)}" y="${r2(4 + r * side)}" width="${r2(side)}" height="${r2(side)}" class="${cls(r * cols + c)}" stroke-width="1.5"/>`;
      }
    }
  } else {
    const parts = Math.max(int(f.parts, 1), 1);
    total = parts;
    w = h = o.compact ? 96 : 156;
    max = o.compact ? 130 : 180;
    const c = [w / 2, h / 2], radius = w / 2 - 4;
    if (parts === 1) body += circle(c, radius, cls(0), ' stroke-width="2"');
    for (let i = 0; parts > 1 && i < parts; i += 1) {
      body += pathEl(wedge(c, radius, -90 + (360 * i) / parts, -90 + (360 * (i + 1)) / parts), cls(i), ' stroke-width="2"');
    }
  }
  return {
    w, h, body, max,
    label: o.explain ? `A fraction diagram with ${Math.min(shaded, total)} of ${total} parts shaded` : 'A fraction diagram',
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Spinner
// ---------------------------------------------------------------------------------------------------------------

function spinner(f, o) {
  const sectors = arr(f.sectors)
    .filter((s) => s && typeof s === 'object')
    .map((s) => ({ label: str(s.label), color: str(s.color), size: Math.max(num(s.size, 1), 0) }));
  const w = o.compact ? 120 : 220;
  const radius = w / 2 - (o.compact ? 4 : 6);
  const c = [w / 2, w / 2];
  const total = Math.max(sectors.reduce((sum, s) => sum + s.size, 0), 0.0001);
  let body = '', labels = '';
  let start = -90;
  for (const sector of sectors) {
    const sweep = (360 * sector.size) / total;
    if (sweep <= 0) continue;
    const fill = ` style="fill:${named(sector.color)}" stroke-width="${o.compact ? 1.5 : 2.5}"`;
    body += sweep >= 359.99 ? circle(c, radius, 'fig-sector', fill) : pathEl(wedge(c, radius, start, start + sweep), 'fig-sector', fill);
    const mid = (start + sweep / 2) * RAD;
    const size = o.compact ? (sweep < 40 ? 7 : 9) : (sweep < 40 ? 9.5 : 12.5);
    labels += text(c[0] + Math.cos(mid) * radius * 0.64, c[1] + Math.sin(mid) * radius * 0.64, sector.label,
      { size, cls: sector.color === 'yellow' ? 'fig-t-deep' : 'fig-t-on', weight: 700 });
    start += sweep;
  }
  body += labels;
  body += circle(c, radius, 'fig-line', ` stroke-width="${o.compact ? 2 : 2.5}"`);
  // Pointer
  const k = o.compact ? 0.6 : 1;
  body += polygonEl([[c[0] - 5 * k, c[1]], [c[0] + radius * 0.34, c[1] - radius * 0.3], [c[0] + 3 * k, c[1] + 5 * k]], 'fig-pointer', 1);
  body += circle(c, 7 * k, 'fig-pointer', ' stroke-width="1"');
  body += circle(c, 3 * k, 'fig-fill-on');
  return { w, h: w, body, max: o.compact ? 160 : 240, label: `A spinner with ${sectors.length} sections` };
}

// ---------------------------------------------------------------------------------------------------------------
// Grid maps and coordinate grids
// ---------------------------------------------------------------------------------------------------------------

function grid(f, o) {
  const cols = Math.min(Math.max(int(f.cols, 1), 1), 40), rows = Math.min(Math.max(int(f.rows, 1), 1), 40);
  const isMap = f.style !== 'coordinates';
  const pts = arr(f.points).filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y));
  const polys = arr(f.polygons).filter((p) => p && Array.isArray(p.points));
  const mirror = f.mirror && typeof f.mirror === 'object' && Number.isFinite(f.mirror.at) ? f.mirror : null;

  const targetW = o.compact ? 150 : 320, targetH = o.compact ? 130 : 300;
  const gutter = o.compact ? 15 : 22; // room for the row and column labels
  const padRight = isMap && !o.compact ? 14 : 12;
  const cell = Math.min((targetW - gutter - padRight) / cols, (targetH - gutter - 10) / rows);
  const pointSize = o.compact ? 10 : 13;

  let padTop = isMap ? 8 : 10;
  if (mirror) padTop = Math.max(padTop, cell * 0.2 + 4);
  if (!isMap) {
    for (const p of pts) {
      if (p.y >= rows && str(p.emoji)) padTop = Math.max(padTop, cell * 0.7 + 2);
      else if (p.y >= rows && str(p.label)) padTop = Math.max(padTop, pointSize + 10);
    }
  }
  const width = cell * cols, height = cell * rows;
  const w = gutter + width + padRight, h = padTop + height + gutter;
  const origin = [gutter, padTop + height];
  const map = (x, y) => [origin[0] + x * cell, origin[1] - y * cell];
  const labelSize = Math.max(Math.min(o.compact ? 10 : 13, cell * 0.5), 6);
  const labelGap = gutter / 2;

  let body = `<rect x="${r2(origin[0])}" y="${r2(padTop)}" width="${r2(width)}" height="${r2(height)}" class="fig-fill-card"/>`;
  let gridPath = '';
  for (let c = 0; c <= cols; c += 1) gridPath += `M${pair(map(c, 0))}V${r2(padTop)}`;
  for (let r = 0; r <= rows; r += 1) gridPath += `M${pair(map(0, r))}H${r2(origin[0] + width)}`;
  body += pathEl(gridPath, 'fig-line fig-cellline', ' stroke-width="1"');
  body += polyline([map(0, rows), map(0, 0), map(cols, 0)], 'fig-line', 2);

  if (isMap) {
    for (let c = 0; c < cols; c += 1) {
      body += text(map(c + 0.5, 0)[0], origin[1] + labelGap, String.fromCharCode(65 + (c % 26)), { size: labelSize });
    }
    for (let r = 0; r < rows; r += 1) body += text(origin[0] - labelGap, map(0, r + 0.5)[1], r + 1, { size: labelSize });
  } else {
    for (let c = 0; c <= cols; c += 1) body += text(map(c, 0)[0], origin[1] + labelGap, c, { size: labelSize });
    for (let r = 1; r <= rows; r += 1) body += text(origin[0] - labelGap, map(0, r)[1], r, { size: labelSize });
  }

  for (const poly of polys) {
    const corners = poly.points.filter((p) => Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1])).map((p) => map(p[0], p[1]));
    if (corners.length < 3) continue;
    body += polygonEl(corners, 'fig-poly', o.compact ? 2 : 2.5, ` style="fill:${named(poly.color)};stroke:${named(poly.color)}"`);
    const label = str(poly.label);
    if (label) {
      const cx = corners.reduce((sum, p) => sum + p[0], 0) / corners.length;
      const cy = corners.reduce((sum, p) => sum + p[1], 0) / corners.length;
      body += text(cx, cy, label, { size: o.compact ? 11 : 14, weight: 800, cls: 'fig-t fig-halo' });
    }
  }

  if (mirror) {
    const ends = mirror.orientation === 'vertical'
      ? [map(mirror.at, -0.2), map(mirror.at, rows + 0.2)]
      : [map(-0.2, mirror.at), map(cols + 0.2, mirror.at)];
    body += line(ends[0], ends[1], 'fig-mirror', o.compact ? 2 : 2.5);
  }

  const taken = new Set(pts.map((p) => `${p.x},${p.y}`));
  for (const point of pts) {
    const label = str(point.label), symbol = str(point.emoji);
    if (isMap) {
      const at = map(point.x - 0.5, point.y - 0.5);
      // Fit the name to its cell: one line if possible, then two lines, then smaller type. A name may spill a
      // little into an empty neighbouring cell (or the margin) rather than shrink further.
      let lines = [], size = 0;
      if (label) {
        const options = [[label]];
        if (/\s/.test(label.trim())) options.push(splitLabel(label));
        const sizes = [Math.min(10.5, cell * 0.25), Math.min(9.5, cell * 0.225), Math.min(8.5, cell * 0.2)];
        const widest = (group, s) => Math.max(...group.map((part) => textWidth(part, s, 700)));
        const room = (dx, edge) => {
          const nx = point.x + dx;
          if (nx < 1 || nx > cols) return edge;
          return taken.has(`${nx},${point.y}`) ? 0 : cell * 0.4;
        };
        const spill = 2 * Math.min(room(-1, 3), room(1, padRight - 3));
        search: {
          for (const extra of [0, spill]) {
            for (const s of extra ? sizes : sizes.slice(0, 2)) {
              for (const group of options) {
                lines = group; size = s;
                if (widest(group, s) <= cell - 2 + extra) break search;
              }
            }
          }
          lines = options[options.length - 1]; size = sizes[sizes.length - 1];
        }
      }
      const two = lines.length > 1;
      if (symbol) {
        const emojiSize = cell * (label ? (two ? 0.4 : 0.44) : 0.6);
        body += emoji(at[0], at[1] - (label ? cell * (two ? 0.21 : 0.13) : 0), symbol, emojiSize);
      } else {
        const r = cell * 0.14;
        body += circle([at[0], at[1] - (label ? cell * (two ? 0.2 : 0.14) : 0)], r, 'fig-fill-accent');
      }
      lines.forEach((part, i) => {
        const offset = two ? cell * 0.14 + i * size * 1.08 : cell * 0.3;
        body += text(at[0], at[1] + offset, part, { size, weight: 700, cls: 'fig-t fig-halo' });
      });
    } else {
      const at = map(point.x, point.y);
      body += circle(at, o.compact ? 3.5 : 5, 'fig-fill-accent');
      if (symbol) body += emoji(at[0], at[1] - cell * 0.4, symbol, cell * 0.5);
      if (label) {
        const gap = symbol ? Math.max(7, cell * 0.27 + 2) : 7;
        const labelW = textWidth(label, pointSize, 800);
        const flip = at[0] + gap + labelW > w - 2 && at[0] - gap - labelW > 2;
        body += text(at[0] + (flip ? -gap : gap), at[1] - 7, label,
          { size: pointSize, weight: 800, anchor: flip ? 'end' : 'start', base: 'bottom', cls: 'fig-t fig-halo' });
      }
    }
  }
  return { w, h, body, max: o.compact ? w * 1.3 : w * 1.2, label: isMap ? 'A grid map' : 'A coordinate grid' };
}

const RENDERERS = {
  shape2d,
  rectangle,
  polygon,
  angle,
  clock,
  barChart: (f, o) => chart(f, o, false),
  lineGraph: (f, o) => chart(f, o, true),
  pictograph,
  table,
  numberLine,
  fraction,
  spinner,
  grid,
};
