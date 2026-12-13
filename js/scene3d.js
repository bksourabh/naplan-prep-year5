// 3D geometry teaching views: static SVG pictures and the interactive three.js explorer.
// Ported from NaplanPrep/Scene3D (Scene3DSupport, SolidScene, CubeStackScene, NetFold, Explorer3DView).
// Nothing here touches the DOM or WebGL at import time; the pure geometry lives in geometry3d.js.
// three.js (about 2 MB) is only fetched when the first explorer is mounted, so pages that just show
// the static SVG pictures never pay for it. Call preload3D() to warm it up earlier.

import * as G from './geometry3d.js';

/** The three.js module, once loaded. Everything below uses it only from inside functions. */
let THREE = null;
let loading = null;

/** Starts loading three.js (if it has not been loaded yet). Resolves when the explorer can be built without waiting. */
export function preload3D() {
  loading ??= import('../vendor/three.module.js').then((module) => {
    THREE = module;
  }, (error) => {
    loading = null; // let the next explorer try again
    throw error;
  });
  return loading;
}

export * as geometry3d from './geometry3d.js';

export const TYPES_3D = new Set(['solid', 'cubes', 'net']);

// MARK: - DOM helpers

const SVG_NS = 'http://www.w3.org/2000/svg';

function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else node.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of children.flat()) if (child) node.append(child);
  return node;
}

function s(tag, attrs = {}, ...children) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'text') node.textContent = value;
    else node.setAttribute(key, typeof value === 'number' ? fmt(value) : String(value));
  }
  for (const child of children.flat()) if (child) node.append(child);
  return node;
}

const fmt = (n) => String(Math.round(n * 100) / 100);
const pointList = (points) => points.map((p) => `${fmt(p[0])},${fmt(p[1])}`).join(' ');
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

const ICONS = {
  turn: ['M12 2.8l8 4.6v9.2l-8 4.6-8-4.6V7.4z', 'M12 12l8-4.6M12 12v9.2M12 12L4 7.4'],
  drag: ['M7.5 8l-4 4 4 4M16.5 8l4 4-4 4M3.5 12h17'],
  cube: ['M12 2.8l8 4.6v9.2l-8 4.6-8-4.6V7.4z', 'M12 12l8-4.6M12 12v9.2M12 12L4 7.4'],
  layers: ['M12 3.5l9 4.5-9 4.5L3 8z', 'M3 12l9 4.5 9-4.5M3 16l9 4.5 9-4.5'],
  unfold: ['M4 10V4h6M4 4l7 7M20 14v6h-6M20 20l-7-7'],
  check: ['M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19z', 'M7.5 12.4l3.1 3.1 5.9-6.6'],
  cross: ['M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19z', 'M8.6 8.6l6.8 6.8M15.4 8.6l-6.8 6.8'],
  pending: ['M4 4h11v11H4z', 'M9 9h11v11H9z'],
};

function icon(name, extraClass = '') {
  return s('svg', { class: `x3d-icon ${extraClass}`.trim(), viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' },
    ICONS[name].map((d) => s('path', { d })));
}

// MARK: - Static SVG pictures

const SIZES = {
  normal: { w: 320, h: 210, pad: 12, stroke: 2, font: 13 },
  compact: { w: 160, h: 112, pad: 8, stroke: 1.5, font: 10 },
};

let uid = 0;

/** A lit version of a model colour, as a CSS colour (b = 1 is the colour itself). */
function shade(variable, b) {
  const m = Math.pow(clamp(b, 0, 1.3), 0.45);
  if (m <= 1) return `color-mix(in srgb, var(${variable}) ${fmt(m * 100)}%, var(--s3d-shade))`;
  return `color-mix(in srgb, var(${variable}) ${fmt(100 - (m - 1) * 220)}%, white)`;
}

/**
 * Scales and centres a drawing in the view box. Items are points in drawing units (y down) that may
 * reserve extra space in px on each side (`l`, `r`, `t`, `b`), which is how fixed-size labels are fitted.
 */
function fitBox(items, size) {
  const availW = size.w - 2 * size.pad, availH = size.h - 2 * size.pad;
  let k = Infinity;
  for (const a of items) {
    for (const b of items) {
      if (a.x - b.x > 1e-6) k = Math.min(k, (availW - (a.r ?? 0) - (b.l ?? 0)) / (a.x - b.x));
      if (a.y - b.y > 1e-6) k = Math.min(k, (availH - (a.b ?? 0) - (b.t ?? 0)) / (a.y - b.y));
    }
  }
  if (!Number.isFinite(k) || k <= 0) k = 1;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const a of items) {
    minX = Math.min(minX, a.x * k - (a.l ?? 0)); maxX = Math.max(maxX, a.x * k + (a.r ?? 0));
    minY = Math.min(minY, a.y * k - (a.t ?? 0)); maxY = Math.max(maxY, a.y * k + (a.b ?? 0));
  }
  const ox = (size.w - (maxX - minX)) / 2 - minX, oy = (size.h - (maxY - minY)) / 2 - minY;
  return { k, at: (p) => [p[0] * k + ox, p[1] * k + oy] };
}

const bounds2 = (points) => {
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
};

const pillSize = (text, size) => ({ w: [...text].length * size.font * 0.6 + size.font * 1.3, h: size.font * 1.75 });

/** Layout items for the measurement labels of a box, at the spots the app uses. */
function labelItems(labels, spots, flat, size) {
  if (!labels) return [];
  return labels.flatMap((text, i) => {
    if (!text) return [];
    const [x, y] = flat(spots[i]);
    const { w, h: ph } = pillSize(text, size);
    return [{ text, x, y, l: w / 2, r: w / 2, t: ph / 2, b: ph / 2 }];
  });
}

function pill(item, fit, size) {
  const [x, y] = fit.at([item.x, item.y]);
  const { w, h: ph } = pillSize(item.text, size);
  return s('g', { class: 'fig3d-label' },
    s('rect', { x: x - w / 2, y: y - ph / 2, width: w, height: ph, rx: ph / 2, 'stroke-width': size.stroke * 0.75 }),
    s('text', { x, y, 'font-size': size.font, 'text-anchor': 'middle', 'dominant-baseline': 'central', text: item.text }));
}

function isoProjection() {
  const basis = G.viewBasis(G.ISO_DIRECTION);
  return { basis, flat: (p) => [G.dot(p, basis.x), -G.dot(p, basis.y)] };
}

function polyhedronSVG(poly, labels, dims, size) {
  const { basis, flat } = isoProjection();
  const v2 = poly.vertices.map(flat);
  const [w, hgt, depth] = dims ?? [1, 1, 1];
  const tags = labelItems(labels, G.boxLabelSpots(w, hgt, depth, G.polyRadius(poly)), flat, size);
  const fit = fitBox([...v2.map(([x, y]) => ({ x, y })), ...tags], size);
  const px = v2.map(fit.at);

  const normals = poly.faces.map((_, i) => G.faceNormal(poly, i));
  const front = normals.map((n) => G.dot(n, basis.z) > 1e-6);
  const faces = poly.faces.flatMap((f, i) => (front[i]
    ? [s('polygon', { points: pointList(f.map((v) => px[v])), style: `fill:${shade('--s3d-face', G.brightness(normals[i], basis))}` })]
    : []));
  const seen = [], hidden = [];
  G.edgeFaces(poly).forEach((pair, i) => {
    const [a, b] = poly.edges[i];
    const line = s('line', { x1: px[a][0], y1: px[a][1], x2: px[b][0], y2: px[b][1] });
    (pair.some((f) => front[f]) ? seen : hidden).push(line);
  });
  return [
    s('g', { class: 'fig3d-faces' }, faces),
    s('g', { class: 'fig3d-edge fig3d-edge--hidden', 'stroke-width': size.stroke * 0.7, 'stroke-dasharray': `${fmt(size.stroke * 2)} ${fmt(size.stroke * 2.2)}` }, hidden),
    s('g', { class: 'fig3d-edge', 'stroke-width': size.stroke }, seen),
    ...tags.map((tag) => pill(tag, fit, size)),
  ];
}

function curvedSVG(shape, size) {
  const { basis } = isoProjection();
  const sinP = basis.z[1], cosP = Math.hypot(basis.z[0], basis.z[2]);
  const towards = G.normalize([basis.z[0], 0, basis.z[2]]);
  const id = `s3d-g${++uid}`;
  const fill = (b) => `fill:${shade('--s3d-face', b)}`;
  const stop = (offset, b) => s('stop', { offset, style: `stop-color:${shade('--s3d-face', b)}` });
  // Shading across a surface of revolution: `normalAt` gets the outward horizontal direction at each step.
  const sideGradient = (x1, x2, normalAt) => s('linearGradient', { id, gradientUnits: 'userSpaceOnUse', x1, y1: 0, x2, y2: 0 },
    Array.from({ length: 9 }, (_, i) => {
      const u = -1 + i / 4;
      const out = G.add(G.scale(basis.x, u), G.scale(towards, Math.sqrt(Math.max(0, 1 - u * u))));
      return stop(i / 8, G.brightness(G.normalize(normalAt(out)), basis));
    }));
  const dash = `${fmt(size.stroke * 2)} ${fmt(size.stroke * 2.2)}`;
  const edges = (...nodes) => s('g', { class: 'fig3d-edge', 'stroke-width': size.stroke }, nodes);
  const hiddenEdges = (...nodes) => s('g', { class: 'fig3d-edge fig3d-edge--hidden', 'stroke-width': size.stroke * 0.7, 'stroke-dasharray': dash }, nodes);

  if (shape === 'cylinder') {
    const R = 0.85, half = 0.9;
    const fit = fitBox(bounds2([[-R, -half * cosP - R * sinP], [R, half * cosP + R * sinP]]), size);
    const [cx, top] = fit.at([0, -half * cosP]);
    const [, bottom] = fit.at([0, half * cosP]);
    const rx = R * fit.k, ry = R * sinP * fit.k;
    const x0 = fmt(cx - rx), x1 = fmt(cx + rx), arc = `${fmt(rx)} ${fmt(ry)} 0 0`;
    return [
      s('defs', {}, sideGradient(cx - rx, cx + rx, (out) => out)),
      s('path', { d: `M${x0} ${fmt(top)}L${x0} ${fmt(bottom)}A${arc} 0 ${x1} ${fmt(bottom)}L${x1} ${fmt(top)}Z`, fill: `url(#${id})` }),
      s('ellipse', { cx, cy: top, rx, ry, style: fill(G.brightness([0, 1, 0], basis)) }),
      hiddenEdges(s('path', { d: `M${x0} ${fmt(bottom)}A${arc} 1 ${x1} ${fmt(bottom)}` })),
      edges(s('ellipse', { cx, cy: top, rx, ry }), s('path', { d: `M${x0} ${fmt(bottom)}A${arc} 0 ${x1} ${fmt(bottom)}` })),
    ];
  }
  if (shape === 'cone') {
    const R = 0.95, half = 0.95;
    const fit = fitBox(bounds2([[-R, -half * cosP], [R, half * cosP + R * sinP]]), size);
    const [cx, apexY] = fit.at([0, -half * cosP]);
    const [, baseY] = fit.at([0, half * cosP]);
    const rx = R * fit.k, ry = R * sinP * fit.k;
    // The slanted outline touches the base circle a little behind its widest points.
    const up = (ry * ry) / (baseY - apexY);
    const tx = rx * Math.sqrt(Math.max(0, 1 - (up / ry) ** 2));
    const left = `${fmt(cx - tx)} ${fmt(baseY - up)}`, right = `${fmt(cx + tx)} ${fmt(baseY - up)}`;
    const radii = `${fmt(rx)} ${fmt(ry)} 0`;
    return [
      s('defs', {}, sideGradient(cx - rx, cx + rx, (out) => G.add(G.scale(out, 2 * half), [0, R, 0]))),
      s('path', { d: `M${fmt(cx)} ${fmt(apexY)}L${right}A${radii} 1 1 ${left}Z`, fill: `url(#${id})` }),
      hiddenEdges(s('path', { d: `M${left}A${radii} 0 1 ${right}` })),
      edges(s('path', { d: `M${right}A${radii} 1 1 ${left}` })),
    ];
  }
  if (shape === 'sphere') {
    const R = 1.1;
    const fit = fitBox(bounds2([[-R, -R], [R, R]]), size);
    const [cx, cy] = fit.at([0, 0]);
    const r = R * fit.k;
    const [lx, ly] = G.LIGHT_IN_CAMERA;
    const reach = 1 + Math.hypot(lx, ly);
    const levels = [0, 0.25, 0.5, 0.75, 1].map((t) => {
      const p = Math.hypot(lx, ly) - t * reach;
      return stop(t, G.AMBIENT + G.KEY * Math.max(0, p * Math.hypot(lx, ly) + Math.sqrt(Math.max(0, 1 - p * p)) * G.LIGHT_IN_CAMERA[2]));
    });
    return [
      s('defs', {}, s('radialGradient', { id, gradientUnits: 'userSpaceOnUse', cx: cx + lx * r, cy: cy - ly * r, r: r * reach }, levels)),
      s('circle', { cx, cy, r, fill: `url(#${id})` }),
    ];
  }
  return null;
}

function cubesSVG(stack, labels, size) {
  if (stack.total === 0) return null;
  const { basis, flat } = isoProjection();
  const tall = (r, c) => stack.heights[r]?.[c] ?? 0;
  // The three faces the viewer can see, skipped when another cube sits against them.
  const sides = [
    { n: [0, 1, 0], corners: [[-0.5, 0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5]], covered: (c) => tall(c.row, c.col) > c.level + 1 },
    { n: [0, 0, 1], corners: [[-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5]], covered: (c) => tall(c.row + 1, c.col) > c.level },
    { n: [1, 0, 0], corners: [[0.5, -0.5, 0.5], [0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5]], covered: (c) => tall(c.row, c.col + 1) > c.level },
  ].map((side) => ({ ...side, fill: shade('--s3d-cube', G.brightness(side.n, basis)) }));
  // Painter's algorithm: far cubes first.
  const cubes = stack.cubes
    .map((cube) => ({ ...cube, p: stack.position(cube.row, cube.col, cube.level) }))
    .sort((a, b) => G.dot(a.p, basis.z) - G.dot(b.p, basis.z));
  const quads = [];
  for (const cube of cubes) {
    for (const side of sides) {
      if (!side.covered(cube)) quads.push({ fill: side.fill, points: side.corners.map((corner) => flat(G.add(cube.p, corner))) });
    }
  }
  const r = stack.boundingRadius(0);
  const tags = labelItems(labels, G.boxLabelSpots(stack.cols, stack.maxHeight, stack.rows, r, 0), flat, size);
  const fit = fitBox([...bounds2(quads.flatMap((q) => q.points)), ...tags], size);
  return [
    s('g', { class: 'fig3d-cubes', 'stroke-width': clamp(fit.k * 0.06, 0.8, size.stroke * 1.2) },
      quads.map((q) => s('polygon', { points: pointList(q.points.map(fit.at)), style: `fill:${q.fill}` }))),
    ...tags.map((tag) => pill(tag, fit, size)),
  ];
}

function netSVG(net, size) {
  const b = net.bounds;
  if (!(b.width > 0 && b.height > 0)) return null;
  const fit = fitBox(bounds2(net.faces.flatMap((f) => f.points)), size);
  return [s('g', { class: 'fig3d-net', 'stroke-width': size.stroke },
    net.faces.map((f) => s('polygon', { points: pointList(f.points.map(fit.at)) })))];
}

/**
 * A static, non-interactive picture (pure inline SVG) for use inside a question or as a small picture option.
 * `opts.compact` – true when used as one of four small picture options.
 * Returns a <figure class="fig3d …"> or null when the figure cannot be drawn.
 */
export function renderStatic3D(figure, opts = {}) {
  if (!figure || !TYPES_3D.has(figure.type)) return null;
  const size = opts.compact ? SIZES.compact : SIZES.normal;
  let nodes = null, label = 'A 3D shape', kind = figure.type;
  try {
    if (figure.type === 'solid') {
      const dims = G.cleanDims(figure.dims);
      const labels = figure.shape === 'cube' || figure.shape === 'cuboid' ? G.cleanLabels(figure.labels) : null;
      if (figure.unitCubes === true && dims) {
        nodes = cubesSVG(G.cubeStack(G.blockHeights(dims)), labels, size);
        label = 'A block made of small cubes';
        kind = 'cubes';
      } else if (G.isCurved(figure.shape)) {
        nodes = curvedSVG(figure.shape, size);
      } else {
        const poly = G.makePolyhedron(figure.shape, dims);
        nodes = poly ? polyhedronSVG(poly, labels, dims, size) : null;
      }
    } else if (figure.type === 'cubes') {
      nodes = cubesSVG(G.cubeStack(figure.heights), null, size);
      label = 'A building made of cubes';
    } else {
      nodes = netSVG(G.FoldableNet.make(figure), size);
      label = 'A flat net';
    }
  } catch (error) {
    console.warn('scene3d: could not draw figure', error);
    nodes = null;
  }
  if (!nodes) return null;
  const svg = s('svg', { viewBox: `0 0 ${size.w} ${size.h}`, role: 'img', 'aria-label': label, preserveAspectRatio: 'xMidYMid meet' }, nodes);
  return h('figure', { class: `fig3d fig3d--${kind}${opts.compact ? ' fig3d--compact' : ''}` }, svg);
}

// MARK: - Theme colours for WebGL

function parseCssColor(text) {
  const value = (text ?? '').trim();
  let m = /^rgba?\(([^)]+)\)/i.exec(value);
  if (m) {
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat);
    if (p.length >= 3 && p.slice(0, 3).every(Number.isFinite)) return [p[0] / 255, p[1] / 255, p[2] / 255];
  }
  m = /^color\(\s*srgb\s+([^)]+)\)/i.exec(value);
  if (m) {
    const p = m[1].split(/[\s/]+/).filter(Boolean).map(parseFloat);
    if (p.length >= 3 && p.slice(0, 3).every(Number.isFinite)) return [p[0], p[1], p[2]];
  }
  return null;
}

const FALLBACK_PALETTE = ['#6366f1', '#f97316', '#14b8a6', '#ec4899', '#facc15', '#3b82f6', '#22c55e', '#a855f7', '#ef4444', '#06b6d4'];

/** Reads the model colours from CSS custom properties (resolved in the element's light or dark theme). */
function readTheme(element) {
  const probe = document.createElement('span');
  probe.hidden = true;
  element.append(probe);
  const read = (variable, fallback) => {
    probe.style.color = fallback;
    probe.style.color = `var(${variable}, ${fallback})`;
    const rgb = parseCssColor(getComputedStyle(probe).color) ?? [0.5, 0.5, 0.5];
    return new THREE.Color().setRGB(clamp(rgb[0], 0, 1), clamp(rgb[1], 0, 1), clamp(rgb[2], 0, 1), THREE.SRGBColorSpace);
  };
  const palette = FALLBACK_PALETTE.map((hex, i) => read(`--p${i}`, hex));
  const theme = {
    face: read('--s3d-face', '#818cf8'),
    ghost: read('--s3d-ghost', '#a5b4fc'),
    edge: read('--s3d-edge', '#312e81'),
    edgeGhost: read('--s3d-edge-ghost', '#312e81'),
    badge: read('--s3d-badge', '#312e81'),
    cube: read('--s3d-cube', '#60a5fa'),
    overlap: read('--s3d-overlap', '#ef4444'),
    palette,
    groups: [palette[1], palette[2], palette[3]],
    font: getComputedStyle(element).getPropertyValue('--font').trim() || getComputedStyle(element).fontFamily || 'system-ui, sans-serif',
  };
  probe.remove();
  return theme;
}

const css = (color) => `#${color.getHexString()}`;

// MARK: - Stage: renderer, camera rig, render-on-demand, turntable

const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2);
const backOut = (t) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2; // overshoots, like the app's "pop"
const linear = (t) => t;

const TILT_MIN = -1.48, TILT_MAX = Math.PI / 2;

class Stage {
  constructor(host, canvas) {
    this.host = host;
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setClearColor(0x000000, 0);
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 400);
    this.scene.add(this.camera);
    this.scene.add(new THREE.AmbientLight(0xffffff, G.AMBIENT * Math.PI));
    // The key light rides on the camera, shining from the viewer's upper right.
    const key = new THREE.DirectionalLight(0xffffff, G.KEY * Math.PI);
    key.position.set(...G.LIGHT_IN_CAMERA);
    this.camera.add(key, key.target);
    this.content = new THREE.Group();
    this.scene.add(this.content);

    this.view = { theta: 0, phi: 0, radius: 1, center: [0, 0, 0] };
    this.width = 0;
    this.height = 0;
    this.tweens = new Set();
    this.textures = new Set();
    this.raf = 0;
    this.spin = null;
    this.angleTween = null;
    this.boundsTween = null;
    this.disposed = false;
    this.reducedMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    this.abort = new AbortController();
    this.tick = this.tick.bind(this);
    this.listen();
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.resize();
  }

  // Camera

  /** Fits the camera to a sphere around the model, looking from `direction`. */
  frame(radius, center = [0, 0, 0], direction = G.ISO_DIRECTION) {
    this.cancelCamera();
    this.view = { ...G.orbitAngles(direction), radius: Math.max(radius, 0.1), center: [...center] };
    this.applyView();
  }

  /** Changes what the camera fits, immediately (used while a net folds). */
  setBounds(radius, center) {
    this.boundsTween?.cancel();
    this.view.radius = Math.max(radius, 0.1);
    this.view.center = [...center];
    this.applyView();
  }

  /** Turns the camera to look from `direction` and fit `radius` around `center`. */
  pointCamera(direction, radius = this.view.radius, center = this.view.center, animated = true) {
    this.cancelCamera();
    const target = G.orbitAngles(direction);
    const from = { ...this.view, center: [...this.view.center] };
    // Take the short way round.
    const turn = Math.atan2(Math.sin(target.theta - from.theta), Math.cos(target.theta - from.theta));
    const toRadius = Math.max(radius, 0.1), toCenter = [...center];
    const duration = animated ? 0.8 : 0;
    this.angleTween = this.tween({
      duration, ease: easeInOut,
      update: (k) => {
        this.view.theta = from.theta + turn * k;
        this.view.phi = from.phi + (target.phi - from.phi) * k;
        this.applyView();
      },
    });
    this.boundsTween = this.tween({
      duration, ease: easeInOut,
      update: (k) => {
        this.view.radius = from.radius + (toRadius - from.radius) * k;
        this.view.center = G.lerp3(from.center, toCenter, k);
        this.applyView();
      },
    });
  }

  cancelCamera() {
    this.angleTween?.cancel();
    this.boundsTween?.cancel();
    this.spin = null;
  }

  applyView() {
    const { theta, phi, radius, center } = this.view;
    const basis = G.orbitBasis(theta, phi);
    const distance = Math.max(radius * 6, 20);
    const matrix = new THREE.Matrix4().makeBasis(new THREE.Vector3(...basis.x), new THREE.Vector3(...basis.y), new THREE.Vector3(...basis.z));
    this.camera.quaternion.setFromRotationMatrix(matrix);
    this.camera.position.set(center[0] + basis.z[0] * distance, center[1] + basis.z[1] * distance, center[2] + basis.z[2] * distance);
    // The model's sphere fits the smaller side of the canvas.
    const half = radius * 1.12;
    const aspect = this.height > 0 ? this.width / this.height : 1;
    const halfW = aspect >= 1 ? half * aspect : half;
    const halfH = aspect >= 1 ? half : half / aspect;
    Object.assign(this.camera, { left: -halfW, right: halfW, top: halfH, bottom: -halfH, far: distance * 2 + 50 });
    this.camera.updateProjectionMatrix();
    this.invalidate();
  }

  // Rendering

  resize() {
    if (this.disposed) return;
    const width = Math.floor(this.host.clientWidth), height = Math.floor(this.host.clientHeight);
    if (width <= 0 || height <= 0) return;
    const ratio = Math.min(globalThis.devicePixelRatio || 1, 2);
    if (width === this.width && height === this.height && ratio === this.renderer.getPixelRatio()) return;
    this.width = width;
    this.height = height;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.applyView();
    this.render(); // straight away, so the canvas never shows a cleared frame
  }

  invalidate() {
    if (this.disposed || this.raf) return;
    this.raf = requestAnimationFrame(this.tick);
  }

  tick() {
    this.raf = 0;
    if (this.disposed) return;
    const now = performance.now();
    for (const tween of [...this.tweens]) {
      if (now < tween.start) continue;
      const k = tween.duration <= 0 ? 1 : clamp((now - tween.start) / tween.duration, 0, 1);
      tween.update(tween.ease(k));
      if (k >= 1) {
        this.tweens.delete(tween);
        tween.done?.();
      }
    }
    if (this.spin) {
      // Keep turning for a moment after a flick.
      const dt = Math.min(now - this.spin.time, 50);
      this.spin.time = now;
      this.view.theta += this.spin.vx * dt;
      this.view.phi = clamp(this.view.phi + this.spin.vy * dt, TILT_MIN, TILT_MAX);
      const decay = Math.exp(-dt / 220);
      this.spin.vx *= decay;
      this.spin.vy *= decay;
      if (Math.hypot(this.spin.vx, this.spin.vy) < 0.00004) this.spin = null;
      this.applyView();
    }
    this.render();
    if (this.tweens.size > 0 || this.spin) this.invalidate();
  }

  render() {
    if (this.disposed || this.width <= 0) return;
    this.renderer.render(this.scene, this.camera);
  }

  /**
   * Runs `update(k)` with k easing from 0 to 1. Returns { cancel() }.
   * `always` keeps the animation even when the user prefers reduced motion (use for motion they asked for).
   */
  tween({ duration = 0.3, delay = 0, ease = linear, update, done, always = false }) {
    if (this.reducedMotion && !always) { duration = 0; delay = 0; }
    if (duration <= 0 && delay <= 0) {
      update(ease(1));
      done?.();
      this.invalidate();
      return { cancel() {} };
    }
    const tween = { start: performance.now() + delay * 1000, duration: duration * 1000, ease, update, done };
    update(ease(0));
    this.tweens.add(tween);
    this.invalidate();
    return { cancel: () => this.tweens.delete(tween) };
  }

  // Turntable: drag sideways to orbit, up and down to tilt; arrow keys when focused.

  listen() {
    const { canvas } = this;
    const options = { signal: this.abort.signal };
    const SPEED = 0.01;
    let drag = null;
    canvas.addEventListener('pointerdown', (event) => {
      if ((drag && !event.isPrimary) || (event.pointerType === 'mouse' && event.button !== 0)) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, time: performance.now(), vx: 0, vy: 0 };
      try { canvas.setPointerCapture(event.pointerId); } catch { /* the pointer is already gone */ }
      this.angleTween?.cancel();
      this.spin = null;
      canvas.classList.add('is-dragging');
    }, options);
    canvas.addEventListener('pointermove', (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      const now = performance.now();
      const dx = (event.clientX - drag.x) * SPEED, dy = (event.clientY - drag.y) * SPEED;
      const dt = Math.max(now - drag.time, 1);
      drag.vx = 0.6 * drag.vx + 0.4 * (-dx / dt);
      drag.vy = 0.6 * drag.vy + 0.4 * (dy / dt);
      Object.assign(drag, { x: event.clientX, y: event.clientY, time: now });
      this.view.theta -= dx;
      this.view.phi = clamp(this.view.phi + dy, TILT_MIN, TILT_MAX);
      this.applyView();
    }, options);
    const release = (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      const idle = performance.now() - drag.time;
      if (event.type === 'pointerup' && idle < 80 && !this.reducedMotion && Math.hypot(drag.vx, drag.vy) > 0.0006) {
        this.spin = { vx: drag.vx, vy: drag.vy, time: performance.now() };
        this.invalidate();
      }
      drag = null;
      canvas.classList.remove('is-dragging');
    };
    canvas.addEventListener('pointerup', release, options);
    canvas.addEventListener('pointercancel', release, options);
    canvas.addEventListener('lostpointercapture', release, options);
    canvas.addEventListener('keydown', (event) => {
      const step = { ArrowLeft: [0.2, 0], ArrowRight: [-0.2, 0], ArrowUp: [0, 0.15], ArrowDown: [0, -0.15] }[event.key];
      if (!step || event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      this.angleTween?.cancel();
      this.spin = null;
      this.view.theta += step[0];
      this.view.phi = clamp(this.view.phi + step[1], TILT_MIN, TILT_MAX);
      this.applyView();
    }, options);
    canvas.addEventListener('webglcontextlost', (event) => event.preventDefault(), options);
    canvas.addEventListener('webglcontextrestored', () => this.invalidate(), options);
  }

  // Textures

  track(texture) {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = this.maxAnisotropy;
    this.textures.add(texture);
    return texture;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (this.raf > 0) cancelAnimationFrame(this.raf);
    this.tweens.clear();
    this.spin = null;
    this.abort.abort();
    this.observer.disconnect();
    this.scene.traverse((object) => {
      object.geometry?.dispose();
      object.userData.spare?.dispose();
      for (const material of [].concat(object.material ?? [])) material.dispose();
    });
    for (const texture of this.textures) texture.dispose();
    this.textures.clear();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

// MARK: - Node factories (ports of SceneKitHelpers)

function faceMaterial(color, doubleSided = false) {
  return new THREE.MeshLambertMaterial({ color: color.clone(), side: doubleSided ? THREE.DoubleSide : THREE.FrontSide });
}

function paint(material, color, alpha = 1) {
  material.color.copy(color);
  const transparent = alpha < 1;
  if (material.transparent !== transparent) material.needsUpdate = true;
  material.transparent = transparent;
  material.opacity = alpha;
  material.depthWrite = !transparent;
}

/** A flat convex polygon. Points must be coplanar; the fan starts at the first point. */
function polygonGeometry(points, normal) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(points.flatMap(() => normal), 3));
  // Wind the triangles to agree with the normal so both sides are lit correctly.
  const flip = points.length >= 3 && G.dot(G.cross(G.sub(points[1], points[0]), G.sub(points[2], points[0])), normal) < 0;
  const index = [];
  for (let i = 1; i < points.length - 1; i++) index.push(0, flip ? i + 1 : i, flip ? i : i + 1);
  geometry.setIndex(index);
  return geometry;
}

const flatMaterial = (color) => new THREE.MeshBasicMaterial({ color: color.clone() });

/** A thin rod between two points (used for edges). */
function rod(a, b, radius, material) {
  const delta = G.sub(b, a);
  const len = G.length(delta);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, Math.max(len, 1e-6), 10, 1), material);
  mesh.position.set(...G.scale(G.add(a, b), 0.5));
  if (len > 1e-6) mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...G.scale(delta, 1 / len)));
  return mesh;
}

function ball(position, radius, material) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 20, 14), material);
  mesh.position.set(...position);
  return mesh;
}

function billboard(stage, canvas, width, height, alwaysVisible) {
  const texture = stage.track(new THREE.CanvasTexture(canvas));
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: !alwaysVisible, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(width, height, 1);
  sprite.userData.size = [width, height];
  sprite.userData.texture = texture;
  sprite.renderOrder = alwaysVisible ? 200 : 100;
  return sprite;
}

function drawCentered(context, text, x, y, fontSize, font, color) {
  context.font = `700 ${fontSize}px ${font}`;
  context.textAlign = 'center';
  context.textBaseline = 'alphabetic';
  context.fillStyle = color;
  const m = context.measureText(text);
  const ascent = m.actualBoundingBoxAscent || fontSize * 0.72, descent = m.actualBoundingBoxDescent || 0;
  context.fillText(text, x, y + (ascent - descent) / 2);
}

/** A round numbered badge that always faces the camera. */
function badge(stage, theme, text, color, diameter, alwaysVisible = false) {
  const side = 192;
  const canvas = Object.assign(document.createElement('canvas'), { width: side, height: side });
  const context = canvas.getContext('2d');
  context.beginPath();
  context.arc(side / 2, side / 2, side / 2 - 10, 0, Math.PI * 2);
  context.fillStyle = css(color);
  context.fill();
  context.lineWidth = 12;
  context.strokeStyle = '#ffffff';
  context.stroke();
  drawCentered(context, text, side / 2, side / 2, text.length > 1 ? 88 : 108, theme.font, '#ffffff');
  return billboard(stage, canvas, diameter, diameter, alwaysVisible);
}

/** A pill-shaped text label that always faces the camera (used for measurements). */
function measureLabel(stage, theme, text, height) {
  const fontSize = 88, tall = 144;
  const probe = document.createElement('canvas').getContext('2d');
  probe.font = `700 ${fontSize}px ${theme.font}`;
  const wide = Math.ceil(probe.measureText(text).width) + 88;
  const canvas = Object.assign(document.createElement('canvas'), { width: wide, height: tall });
  const context = canvas.getContext('2d');
  const inset = 6, r = (tall - inset * 2) / 2;
  context.beginPath();
  context.moveTo(inset + r, inset);
  context.arcTo(wide - inset, inset, wide - inset, tall - inset, r);
  context.arcTo(wide - inset, tall - inset, inset, tall - inset, r);
  context.arcTo(inset, tall - inset, inset, inset, r);
  context.arcTo(inset, inset, wide - inset, inset, r);
  context.closePath();
  context.fillStyle = '#ffffff';
  context.fill();
  context.lineWidth = 8;
  context.strokeStyle = css(theme.badge);
  context.stroke();
  drawCentered(context, text, wide / 2, tall / 2, fontSize, theme.font, css(theme.badge));
  return billboard(stage, canvas, height * (wide / tall), height, true);
}

function addMeasureLabels(stage, theme, parent, labels, spots, height) {
  if (!labels) return;
  labels.forEach((text, i) => {
    if (!text) return;
    const sprite = measureLabel(stage, theme, text, height);
    sprite.position.set(...spots[i]);
    parent.add(sprite);
  });
}

function removeSprite(stage, sprite) {
  sprite.removeFromParent();
  sprite.material.dispose();
  sprite.userData.texture?.dispose();
  stage.textures.delete(sprite.userData.texture);
}

// MARK: - Solid scene (port of SolidScene)

export const SOLID_MODES = ['plain', 'faces', 'edges', 'vertices'];

function buildSolidScene(stage, theme, figure) {
  const content = stage.content;
  const badges = new THREE.Group();
  const shape = figure.shape;
  const dims = G.cleanDims(figure.dims);
  const labels = shape === 'cube' || shape === 'cuboid' ? G.cleanLabels(figure.labels) : null;
  let faceParts = [], edgeParts = [], vertexParts = [];
  let faceGroupNames = [], edgeGroupNames = [], vertexGroupNames = [];
  let modelRadius = 1;
  let running = [];

  const poly = G.makePolyhedron(shape, dims);
  if (poly) {
    modelRadius = G.polyRadius(poly);
    const r = modelRadius;
    ({ faceGroupNames, edgeGroupNames, vertexGroupNames } = poly);
    poly.faces.forEach((f, i) => {
      const normal = G.faceNormal(poly, i);
      const material = faceMaterial(theme.face, true);
      content.add(new THREE.Mesh(polygonGeometry(f.map((v) => poly.vertices[v]), normal), material));
      faceParts.push({ group: poly.faceGroups[i], material, badgeAt: G.add(G.faceCentroid(poly, i), G.scale(normal, r * 0.1)) });
    });
    poly.edges.forEach(([a, b], i) => {
      const material = flatMaterial(theme.edge);
      const node = rod(poly.vertices[a], poly.vertices[b], r * 0.012, material);
      content.add(node);
      edgeParts.push({ group: poly.edgeGroups[i], node, material, isRod: true, setThick: (thick) => node.scale.set(thick ? 3 : 1, 1, thick ? 3 : 1) });
    });
    const c = G.polyCentroid(poly);
    poly.vertices.forEach((vertex, i) => {
      const material = flatMaterial(theme.edge);
      const node = ball(vertex, r * 0.05, material);
      node.visible = false;
      content.add(node);
      const away = G.sub(vertex, c);
      const outward = G.length(away) > 1e-5 ? G.normalize(away) : [0, 1, 0];
      vertexParts.push({ group: poly.vertexGroups[i], node, material, badgeAt: G.add(vertex, G.scale(outward, r * 0.17)) });
    });
    if (labels) {
      const [w, hgt, depth] = dims ?? [1, 1, 1];
      addMeasureLabels(stage, theme, content, labels, G.boxLabelSpots(w, hgt, depth, r), r * 0.2);
    }
  } else {
    const curvedRing = (y, radius) => {
      const material = flatMaterial(theme.edge);
      const thin = new THREE.TorusGeometry(radius, 0.014, 8, 72), thick = new THREE.TorusGeometry(radius, 0.04, 10, 72);
      for (const geometry of [thin, thick]) geometry.rotateX(Math.PI / 2);
      const node = new THREE.Mesh(thin, material);
      node.position.set(0, y, 0);
      node.userData.spare = thick; // swapped in for the highlighted edge; freed with the stage
      content.add(node);
      return {
        group: edgeParts.length, node, material,
        setThick: (on) => { node.geometry = on ? thick : thin; node.userData.spare = on ? thin : thick; },
      };
    };
    if (shape === 'cylinder') {
      const [side, top, bottom] = [faceMaterial(theme.face), faceMaterial(theme.face), faceMaterial(theme.face)];
      content.add(new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 1.8, 64), [side, top, bottom]));
      faceParts = [
        { group: 0, material: top, badgeAt: [0, 1.0, 0] },
        { group: 0, material: bottom, badgeAt: [0, -1.0, 0] },
        { group: 1, material: side, badgeAt: [0.62, 0, 0.72] },
      ];
      faceGroupNames = ['Flat circles', 'Curved surface'];
      edgeParts.push(curvedRing(0.9, 0.85));
      edgeParts.push(curvedRing(-0.9, 0.85));
      edgeGroupNames = ['Curved edge (top)', 'Curved edge (bottom)'];
      modelRadius = 1.3;
    } else if (shape === 'cone') {
      const [side, unused, bottom] = [faceMaterial(theme.face), faceMaterial(theme.face), faceMaterial(theme.face)];
      content.add(new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.9, 64), [side, unused, bottom]));
      faceParts = [
        { group: 0, material: bottom, badgeAt: [0, -1.05, 0] },
        { group: 1, material: side, badgeAt: [0.38, 0, 0.44] },
      ];
      faceGroupNames = ['Flat circle', 'Curved surface'];
      edgeParts.push(curvedRing(-0.95, 0.95));
      edgeGroupNames = ['Curved edge'];
      const material = flatMaterial(theme.edge);
      const apex = ball([0, 0.95, 0], 0.07, material);
      apex.visible = false;
      content.add(apex);
      vertexParts = [{ group: 0, node: apex, material, badgeAt: [0, 1.2, 0] }];
      vertexGroupNames = ['Top point (apex)'];
      modelRadius = 1.35;
    } else {
      const surface = faceMaterial(theme.face);
      content.add(new THREE.Mesh(new THREE.SphereGeometry(1.1, 64, 40), surface));
      faceParts = [{ group: 0, material: surface, badgeAt: [0.55, 0.5, 0.85] }];
      faceGroupNames = ['Curved surface'];
      modelRadius = 1.15;
    }
  }
  content.add(badges);
  stage.frame(modelRadius * (labels ? 1.25 : 1.08));

  /** Scales a node up from nothing after a delay. */
  const pop = (node, delay, to = [1, 1, 1]) => {
    running.push(stage.tween({
      duration: 0.28, delay, ease: backOut,
      update: (k) => { const e = Math.max(k, 0.001); node.scale.set(to[0] * e, to[1] * e, to[2] * e); },
    }));
  };

  function apply(mode, animated = true) {
    for (const tween of running) tween.cancel();
    running = [];
    for (const sprite of [...badges.children]) removeSprite(stage, sprite);
    const ghost = mode === 'edges' || mode === 'vertices';
    const badgeSize = modelRadius * 0.22;

    faceParts.forEach((part, i) => {
      paint(part.material, mode === 'faces' ? theme.palette[i % theme.palette.length] : (ghost ? theme.ghost : theme.face), ghost ? 0.22 : 1);
      if (mode === 'faces' && part.badgeAt) {
        const sprite = badge(stage, theme, String(i + 1), theme.badge, badgeSize);
        sprite.position.set(...part.badgeAt);
        badges.add(sprite);
        if (animated) pop(sprite, i * 0.14, [badgeSize, badgeSize, 1]);
      }
    });
    edgeParts.forEach((part, i) => {
      const highlighted = mode === 'edges';
      part.material.color.copy(highlighted ? theme.groups[part.group % 3] : (ghost ? theme.edgeGhost : theme.edge));
      part.setThick(highlighted);
      if (highlighted && animated && part.isRod) pop(part.node, i * 0.09, [3, 1, 3]);
    });
    vertexParts.forEach((part, i) => {
      part.node.scale.set(1, 1, 1);
      part.node.visible = mode === 'vertices';
      part.material.color.copy(theme.groups[part.group % 3]);
      if (mode !== 'vertices') return;
      if (animated) pop(part.node, i * 0.12);
      if (part.badgeAt) {
        const size = badgeSize * 0.85;
        const sprite = badge(stage, theme, String(i + 1), theme.groups[part.group % 3], size, true);
        sprite.position.set(...part.badgeAt);
        badges.add(sprite);
        if (animated) pop(sprite, i * 0.12, [size, size, 1]);
      }
    });
    stage.invalidate();
  }

  /** The counted groups shown under the model for a mode: [{ name, count, color, ring }] (color is a CSS value). */
  function legend(mode) {
    const grouped = (parts, names, color, ring = false) => names.flatMap((name, index) => {
      const count = parts.filter((part) => part.group === index).length;
      return count > 0 ? [{ name, count, color: color(index), ring }] : [];
    });
    const groupColor = (index) => `var(--p${(index % 3) + 1})`;
    // Faces are keyed by their numbered badges, so the dot looks like a badge.
    if (mode === 'faces') return grouped(faceParts, faceGroupNames, () => 'var(--s3d-badge)', true);
    if (mode === 'edges') return grouped(edgeParts, edgeGroupNames, groupColor);
    if (mode === 'vertices') return grouped(vertexParts, vertexGroupNames, groupColor);
    return [];
  }

  apply('plain', false);
  return { apply, legend };
}

// MARK: - Cube building scene (port of CubeStackScene)

export const CUBES_MODES = ['plain', 'layers', 'top', 'front', 'side'];

function cubeTexture(stage) {
  // White with a darker outline so each cube can be told apart; the material's colour tints it.
  const side = 128;
  const canvas = Object.assign(document.createElement('canvas'), { width: side, height: side });
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, side, side);
  context.strokeStyle = 'rgba(0, 0, 0, 0.42)';
  context.lineWidth = 6;
  context.strokeRect(3, 3, side - 6, side - 6);
  return stage.track(new THREE.CanvasTexture(canvas));
}

function buildCubesScene(stage, theme, stack, labels) {
  const content = stage.content;
  const texture = cubeTexture(stage);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const matrix = new THREE.Matrix4();
  const levels = Array.from({ length: stack.maxHeight }, (_, level) => {
    const cubes = stack.cubes.filter((cube) => cube.level === level);
    const material = new THREE.MeshLambertMaterial({ map: texture, color: theme.cube.clone() });
    const mesh = new THREE.InstancedMesh(box, material, cubes.length);
    cubes.forEach((cube, i) => {
      const [x, , z] = stack.position(cube.row, cube.col, 0);
      mesh.setMatrixAt(i, matrix.makeTranslation(x, 0, z));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.frustumCulled = false;
    mesh.position.y = level + 0.5;
    content.add(mesh);
    return { mesh, material };
  });
  const labelNodes = new THREE.Group();
  content.add(labelNodes);
  const r0 = stack.boundingRadius(0);
  addMeasureLabels(stage, theme, labelNodes, labels, G.boxLabelSpots(stack.cols, stack.maxHeight, stack.rows, r0, 0), r0 * 0.2);
  const roomy = labels ? 1.2 : 1.05;
  stage.frame(r0 * roomy, stack.center(0));

  let gap = 0;
  let spread = null;
  const DIRECTIONS = { plain: G.ISO_DIRECTION, layers: G.ISO_DIRECTION, top: G.TOP_DIRECTION, front: G.FRONT_DIRECTION, side: G.SIDE_DIRECTION };

  function apply(mode, animated = true) {
    const toGap = mode === 'layers' ? 0.7 : 0;
    const fromGap = gap;
    const fromColors = levels.map(({ material }) => material.color.clone());
    const toColors = levels.map((_, level) => (mode === 'layers' ? theme.palette[level % theme.palette.length] : theme.cube));
    spread?.cancel();
    spread = stage.tween({
      duration: animated ? 0.7 : 0, ease: easeInOut,
      update: (k) => {
        gap = fromGap + (toGap - fromGap) * k;
        levels.forEach(({ mesh, material }, level) => {
          mesh.position.y = level * (1 + gap) + 0.5;
          material.color.copy(fromColors[level]).lerp(toColors[level], k);
        });
      },
    });
    labelNodes.visible = mode === 'plain';
    const radius = stack.boundingRadius(toGap) * (mode === 'plain' ? roomy : 1.05);
    stage.pointCamera(DIRECTIONS[mode] ?? G.ISO_DIRECTION, radius, stack.center(toGap), animated);
  }

  const layerLegend = () => stack.layerCounts.map((count, level) => ({
    name: G.layerName(level, stack.maxHeight), count, color: `var(--p${level % 10})`,
  }));

  return { apply, layerLegend, total: stack.total };
}

// MARK: - Net scene (port of NetScene)

function buildNetScene(stage, theme, net) {
  const content = stage.content;
  const overlaps = net.overlappingFaces;
  const edgeMaterial = flatMaterial(theme.edge);
  const faces = net.faces.map((f, i) => {
    const points = f.points.map(G.lift);
    const material = faceMaterial(theme.palette[i % theme.palette.length], true);
    const mesh = new THREE.Mesh(polygonGeometry(points, [0, 1, 0]), material);
    points.forEach((p, k) => mesh.add(rod(p, points[(k + 1) % points.length], 0.018, edgeMaterial)));
    mesh.matrixAutoUpdate = false;
    content.add(mesh);
    return { mesh, material };
  });
  const b = net.bounds;
  const flatRadius = (Math.hypot(b.width, b.height) / 2) * 1.02;
  const flatCenter = [b.midX, 0, b.midY];
  // Bounding sphere of the folded solid, so the camera can close in as the net folds.
  const folded = net.foldedPoints(1);
  const foldedCenter = G.scale(folded.reduce(G.add, [0, 0, 0]), 1 / Math.max(folded.length, 1));
  const foldedRadius = (folded.reduce((m, p) => Math.max(m, G.length(G.sub(p, foldedCenter))), 0) || 1) * 1.25;
  stage.frame(flatRadius, flatCenter, G.NET_DIRECTION);

  let fold = 0;
  /** Folds every hinge to fraction `t` (0 flat … 1 closed). */
  function setFold(t) {
    fold = clamp(Number(t) || 0, 0, 1);
    const matrices = net.transforms(fold);
    const showOverlap = fold > 0.97;
    faces.forEach(({ mesh, material }, i) => {
      mesh.matrix.fromArray(matrices[i]);
      mesh.matrixWorldNeedsUpdate = true;
      material.color.copy(showOverlap && overlaps.has(i) ? theme.overlap : theme.palette[i % theme.palette.length]);
    });
    // Ease the camera from the whole flat net to the smaller folded solid.
    const k = fold * fold * (3 - 2 * fold);
    stage.setBounds(flatRadius + (foldedRadius - flatRadius) * k, G.lerp3(flatCenter, foldedCenter, k));
  }
  setFold(0);
  return { setFold, get fold() { return fold; } };
}

// MARK: - Explorer UI (port of Explorer3DView)

function explorerFrame(title, kind, canvasLabel) {
  const canvas = h('canvas', { class: 'x3d-canvas', tabindex: '0', role: 'img', 'aria-label': canvasLabel });
  const stage = h('div', { class: 'x3d-stage' }, canvas);
  const hint = h('span', { class: 'x3d-hint' }, icon('drag'), h('span', { text: 'Drag to turn' }));
  const head = h('div', { class: 'x3d-head' }, icon('turn', 'x3d-icon--accent'), h('span', { class: 'x3d-title', text: title }), hint);
  const controls = h('div', { class: 'x3d-controls' });
  const details = h('div', { class: 'x3d-details', 'aria-live': 'polite' });
  const root = h('div', { class: `x3d x3d--${kind}` }, head, stage, controls, details);
  return { root, head, hint, stage, canvas, controls, details };
}

function modeChips(options, onPick) {
  const buttons = new Map();
  const row = h('div', { class: 'x3d-chips', role: 'group', 'aria-label': 'What to show' }, options.map((option) => {
    const button = h('button', { type: 'button', class: 'x3d-chip', 'aria-pressed': 'false' },
      options.length <= 3 && option.icon ? icon(option.icon) : null, h('span', { text: option.title }));
    button.addEventListener('click', () => onPick(option.mode));
    buttons.set(option.mode, button);
    return button;
  }));
  const select = (mode) => buttons.forEach((button, key) => button.setAttribute('aria-pressed', String(key === mode)));
  return { row, select };
}

const caption = (text) => h('p', { class: 'x3d-caption', text });

function legendList(items, noun, singular, showTotal = true) {
  const list = h('ul', { class: 'x3d-legend' }, items.map((item) => {
    const dot = h('span', { class: `x3d-dot${item.ring ? ' x3d-dot--ring' : ''}` });
    dot.style.background = item.color;
    return h('li', {}, dot, h('span', { class: 'x3d-name', text: item.name }), h('span', { class: 'x3d-count', text: String(item.count) }));
  }));
  if (!showTotal || items.length === 0) return [list];
  const total = items.reduce((sum, item) => sum + item.count, 0);
  const label = `${total} ${total === 1 ? singular : noun}`;
  const equation = items.length > 1 ? `${items.map((item) => item.count).join(' + ')} = ${label}` : label;
  return [list, h('p', { class: 'x3d-total', text: equation })];
}

const normalizeMode = (mode, modes) => {
  const name = { shape: 'plain', whole: 'plain' }[mode] ?? mode;
  return modes.includes(name) ? name : null;
};

/** Shows the picture in plain mode, then switches to the starting mode a moment later (like the app). */
function startMode(explorer, start, opts, delay = 450) {
  if (opts.animate === false) {
    explorer.setMode(start, false);
    return () => {};
  }
  if (start === 'plain') return () => {};
  const timer = setTimeout(() => explorer.setMode(start, true), delay);
  return () => clearTimeout(timer);
}

function solidExplorer(ui, stage, theme, figure, opts) {
  const scene = buildSolidScene(stage, theme, figure);
  const name = G.displayName(figure.shape).toLowerCase();
  const curved = G.isCurved(figure.shape);
  const chips = modeChips([
    { mode: 'plain', title: 'Shape' }, { mode: 'faces', title: 'Faces' },
    { mode: 'edges', title: 'Edges' }, { mode: 'vertices', title: 'Vertices' },
  ], (mode) => explorer.setMode(mode));
  ui.controls.append(chips.row);

  const details = (mode) => {
    const items = scene.legend(mode);
    switch (mode) {
      case 'faces':
        if (items.length === 0) return [caption('No flat faces here.')];
        return [...legendList(items, 'faces', 'face', !curved), caption(curved
          ? 'A face is a flat surface. Curved surfaces are counted separately.'
          : 'A face is a flat surface. Turn the shape to find the numbered faces hiding at the back.')];
      case 'edges':
        if (items.length === 0) return [caption(`A ${name} has no edges.`)];
        return [...legendList(items, 'edges', 'edge', !curved), caption('An edge is a line where two surfaces meet.')];
      case 'vertices':
        if (items.length === 0) return [caption(`A ${name} has no vertices (corners).`)];
        return [...legendList(items, 'vertices', 'vertex', !curved || items.length > 1), caption('A vertex is a corner point where edges meet.')];
      default:
        return [caption(`Turn the ${name} around, then tap Faces, Edges or Vertices to count them.`)];
    }
  };

  const explorer = {
    mode: 'plain',
    setMode(value, animated = true) {
      const mode = normalizeMode(value, SOLID_MODES);
      if (!mode) return;
      explorer.mode = mode;
      scene.apply(mode, animated);
      chips.select(mode);
      ui.details.replaceChildren(...details(mode));
    },
  };
  explorer.setMode('plain', false);
  const focus = normalizeMode(figure.focus, ['faces', 'edges', 'vertices']) ?? 'plain';
  explorer.stop = startMode(explorer, normalizeMode(opts.mode, SOLID_MODES) ?? focus, opts);
  return explorer;
}

function cubesExplorer(ui, stage, theme, figure, opts) {
  const blockDims = figure.type === 'solid' ? G.cleanDims(figure.dims).map((v) => Math.max(Math.floor(v), 1)) : null;
  const stack = G.cubeStack(blockDims ? G.blockHeights(blockDims) : figure.heights);
  const scene = buildCubesScene(stage, theme, stack, blockDims ? G.cleanLabels(figure.labels) : null);
  const options = [{ mode: 'plain', title: 'Whole', icon: 'cube' }, { mode: 'layers', title: 'Layers', icon: 'layers' }];
  if (!blockDims) options.push({ mode: 'top', title: 'Top' }, { mode: 'front', title: 'Front' }, { mode: 'side', title: 'Side' });
  const modes = options.map((option) => option.mode);
  const chips = modeChips(options, (mode) => explorer.setMode(mode));
  ui.controls.append(chips.row);

  const details = (mode) => {
    switch (mode) {
      case 'layers': {
        const list = legendList(scene.layerLegend(), 'cubes', 'cube');
        if (!blockDims) return [...list, caption('Count one layer at a time, then add the layers together.')];
        const [w, hgt, d] = blockDims;
        return [...list, caption(`Each layer has ${w} × ${d} = ${w * d} cubes and there are ${hgt} layers, so the volume is ${w * d} × ${hgt} = ${scene.total} cubes.`)];
      }
      case 'top': return [caption('Top view: looking straight down. You see one square for every stack, no matter how tall it is.')];
      case 'front': return [caption('Front view: looking from the front. In each column you see the tallest stack.')];
      case 'side': return [caption('Side view: looking from the right-hand side. In each row you see the tallest stack.')];
      default: return [caption('Some cubes are hidden behind or underneath others. Tap Layers to pull the building apart.')];
    }
  };

  const explorer = {
    mode: 'plain',
    setMode(value, animated = true) {
      const mode = normalizeMode(value, modes);
      if (!mode) return;
      explorer.mode = mode;
      scene.apply(mode, animated);
      chips.select(mode);
      ui.details.replaceChildren(...details(mode));
    },
  };
  chips.select('plain');
  ui.details.replaceChildren(...details('plain'));
  const focus = normalizeMode(figure.focus, modes.filter((mode) => mode !== 'plain')) ?? 'plain';
  explorer.stop = startMode(explorer, normalizeMode(opts.mode, modes) ?? focus, opts);
  return explorer;
}

function netExplorer(ui, stage, theme, figure, opts) {
  const net = G.FoldableNet.make(figure);
  const scene = buildNetScene(stage, theme, net);
  const outcome = net.outcome;

  const buttonIcon = h('span', { class: 'x3d-fold-icon' });
  const buttonText = h('span', { text: 'Fold' });
  const button = h('button', { type: 'button', class: 'x3d-fold-button' }, buttonIcon, buttonText);
  const slider = h('input', { type: 'range', class: 'x3d-slider', min: '0', max: '1', step: '0.001', value: '0', 'aria-label': 'Fold amount' });
  const message = h('div', { class: 'x3d-outcome' });
  ui.controls.append(h('div', { class: 'x3d-fold' }, button, slider));
  ui.details.append(message);

  let target = 0, shownDone = null, shownTarget = null, running = null;

  const describe = (done) => {
    const pending = { icon: 'pending', tone: 'soft' };
    if (outcome.kind === 'closed') {
      return done
        ? { icon: 'check', tone: 'correct', text: `${net.recipe.charAt(0).toUpperCase()}${net.recipe.slice(1)} fold into a ${outcome.name} with no gaps and no overlaps.` }
        : { ...pending, text: `This net has ${net.recipe}. Fold it to see which solid it makes.` };
    }
    if (outcome.kind === 'openBox') {
      return done
        ? { icon: 'cube', tone: 'correct', text: '5 squares fold into an open box: a cube with one face missing.' }
        : { ...pending, text: 'This net has 5 squares. Fold it to see what it makes.' };
    }
    return done
      ? { icon: 'cross', tone: 'wrong', text: 'The red squares land on top of each other, which leaves a hole somewhere else. This net cannot make a cube.' }
      : { ...pending, text: `This net has ${net.recipe}. Fold it and watch whether every face finds its own place.` };
  };

  const show = (value) => {
    scene.setFold(value);
    slider.value = String(scene.fold);
    const done = scene.fold > 0.97;
    if (done !== shownDone) {
      shownDone = done;
      const { icon: name, tone, text } = describe(done);
      message.replaceChildren(icon(name, `x3d-icon--${tone}`), caption(text));
    }
    const folded = target > 0.5;
    if (folded !== shownTarget) {
      shownTarget = folded;
      buttonText.textContent = folded ? 'Unfold' : 'Fold';
      buttonIcon.replaceChildren(icon(folded ? 'unfold' : 'cube'));
    }
  };

  const animateTo = (value, duration, always) => {
    running?.cancel();
    target = value;
    const from = scene.fold;
    running = stage.tween({ duration, ease: easeInOut, always, update: (k) => show(from + (value - from) * k) });
  };

  button.addEventListener('click', () => animateTo(target > 0.5 ? 0 : 1, 2.2, true));
  slider.addEventListener('input', () => {
    running?.cancel();
    target = Number(slider.value);
    show(target);
  });

  const explorer = {
    mode: null,
    setMode() {},
    /** Sets the fold (0 flat … 1 closed) straight away. */
    setFold(value) {
      running?.cancel();
      target = clamp(Number(value) || 0, 0, 1);
      show(target);
    },
    stop: () => {},
  };
  show(0);
  if (Number.isFinite(opts.fold)) {
    explorer.setFold(opts.fold);
  } else if (opts.animate === false) {
    explorer.setFold(1);
  } else if (!stage.reducedMotion) {
    const timer = setTimeout(() => animateTo(1, 2.4, false), 700);
    explorer.stop = () => clearTimeout(timer);
  }
  return explorer;
}

/** Which explorer a figure gets and what it is called, or null when it cannot be shown. */
function explorerKind(figure) {
  if (figure.type === 'solid') {
    if (!G.SOLID_SHAPES[figure.shape]) return null;
    if (figure.unitCubes === true && G.cleanDims(figure.dims)) return { kind: 'block', title: 'Block of cubes', label: 'a block made of small cubes' };
    const name = G.displayName(figure.shape);
    return { kind: 'solid', title: name, label: `a ${name.toLowerCase()}` };
  }
  if (figure.type === 'cubes') {
    return G.cubeStack(figure.heights).total > 0 ? { kind: 'cubes', title: 'Cube building', label: 'a building made of cubes' } : null;
  }
  return G.FoldableNet.make(figure).faces.length > 0 ? { kind: 'net', title: 'Fold the net', label: 'a net that folds up' } : null;
}

/** The modes an explorer for this figure offers (empty for nets, which have a fold slider instead). */
export function modesFor(figure) {
  const info = figure && TYPES_3D.has(figure.type) ? explorerKind(figure) : null;
  if (!info || info.kind === 'net') return [];
  if (info.kind === 'solid') return [...SOLID_MODES];
  return info.kind === 'block' ? ['plain', 'layers'] : [...CUBES_MODES];
}

/**
 * The interactive explorer ("See it in 3D"). Builds its whole UI inside `container`.
 * opts.mode    – initial mode override: solids 'plain' | 'faces' | 'edges' | 'vertices';
 *                cube buildings 'plain' | 'layers' | 'top' | 'front' | 'side' (blocks of cubes: 'plain' | 'layers').
 *                'shape' and 'whole' are accepted for 'plain'. Default comes from figure.focus, like the app.
 * opts.fold    – nets only: start at this fold (0 flat … 1 closed) instead of playing the fold animation.
 * opts.animate – false to show the starting state straight away with no intro animation.
 * Returns { dispose(), setMode(mode), setFold(t), mode }. The header and the panel appear straight away; the model
 * and its controls follow as soon as three.js has loaded (immediately, once it has been loaded before).
 */
export function mountExplorer(container, figure, opts = {}) {
  const nothing = { dispose() {}, setMode() {}, setFold() {}, mode: null };
  if (!container || !figure || !TYPES_3D.has(figure.type)) return nothing;
  let info = null;
  try { info = explorerKind(figure); } catch { info = null; }
  if (!info) return nothing;

  const ui = explorerFrame(info.title, info.kind, `3D model of ${info.label}. Drag, or use the arrow keys, to turn it.`);
  container.append(ui.root);

  const fallback = (error) => {
    if (error) console.warn('scene3d: showing a flat picture instead of 3D.', error);
    const picture = renderStatic3D(figure);
    ui.root.classList.add('x3d--fallback');
    ui.hint.remove();
    ui.controls.remove();
    ui.stage.replaceChildren(...(picture ? [picture] : []));
    ui.details.replaceChildren(caption('3D is not available in this browser, so here is a flat picture instead.'));
  };

  let disposed = false, failed = false, stage = null, explorer = null;
  const start = () => {
    if (disposed) return;
    try {
      stage = new Stage(ui.stage, ui.canvas);
    } catch (error) {
      failed = true;
      fallback(error);
      return;
    }
    try {
      const theme = readTheme(ui.root);
      if (info.kind === 'solid') explorer = solidExplorer(ui, stage, theme, figure, opts);
      else if (info.kind === 'net') explorer = netExplorer(ui, stage, theme, figure, opts);
      else explorer = cubesExplorer(ui, stage, theme, figure, opts);
      stage.render();
    } catch (error) {
      stage.dispose();
      stage = null;
      explorer = null;
      failed = true;
      fallback(error);
    }
  };
  if (THREE) start();
  else preload3D().then(start, (error) => { if (!disposed) { failed = true; fallback(error); } });

  return {
    get mode() { return explorer?.mode ?? null; },
    setMode(mode, animated = true) {
      if (disposed || failed) return;
      if (explorer) explorer.setMode(mode, animated);
      else opts = { ...opts, mode }; // three.js is still loading: start in this mode instead
    },
    setFold(value) {
      if (disposed || failed) return;
      if (explorer) explorer.setFold?.(value);
      else opts = { ...opts, fold: Number(value) };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      explorer?.stop?.();
      stage?.dispose();
      ui.root.remove();
    },
  };
}
