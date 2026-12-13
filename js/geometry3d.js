// Pure geometry for the 3D figures (solid, cubes, net). No DOM, no WebGL: safe to import in Node.
// Ported from NaplanPrep/Scene3D (SolidScene.swift, CubeStackScene.swift, NetFold.swift) and Models/Figure.swift.
// Vectors are plain [x, y, z] arrays. Right-handed, y up, the viewer looks down −z (same as SceneKit and three.js).

// MARK: Vectors

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const length = (a) => Math.hypot(a[0], a[1], a[2]);
export const normalize = (a) => {
  const l = length(a);
  return l > 1e-9 ? scale(a, 1 / l) : [0, 0, 0];
};
export const lerp3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

// MARK: Camera

export const ISO_DIRECTION = [0.85, 0.72, 1.2];
export const TOP_DIRECTION = [0, 1, 0];
export const FRONT_DIRECTION = [0, 0, 1];
export const SIDE_DIRECTION = [1, 0, 0];
export const NET_DIRECTION = [0.35, 1.0, 0.8];

/** The key light, in camera space (it travels with the camera, from the viewer's upper right). */
export const LIGHT_IN_CAMERA = normalize([0.43, 0.435, 0.79]);
export const AMBIENT = 0.52;
export const KEY = 0.65;

/** Screen axes of an orthographic camera looking at the model from `direction`: x right, y up, z towards the viewer. */
export function viewBasis(direction, up = [0, 1, 0]) {
  const z = normalize(direction);
  let x = cross(up, z);
  if (length(x) < 1e-4) x = [1, 0, 0];
  x = normalize(x);
  const y = cross(z, x);
  return { x, y, z };
}

/** Turntable angles for a camera basis: `theta` around the vertical axis, `phi` above the horizon. */
export function orbitAngles(direction) {
  const d = normalize(direction);
  const phi = Math.asin(Math.max(-1, Math.min(1, d[1])));
  const theta = Math.hypot(d[0], d[2]) < 1e-6 ? 0 : Math.atan2(d[0], d[2]);
  return { theta, phi };
}

/** The camera basis for turntable angles. At phi = 90° (top view) "up" on screen is −z, so the back row is at the top. */
export function orbitBasis(theta, phi) {
  const st = Math.sin(theta), ct = Math.cos(theta), sp = Math.sin(phi), cp = Math.cos(phi);
  return {
    x: [ct, 0, -st],
    y: [-sp * st, cp, -sp * ct],
    z: [cp * st, sp, cp * ct],
  };
}

/** How brightly a surface with unit `normal` is lit (1 = its own colour) for a camera `basis`. */
export function brightness(normal, basis) {
  const light = add(add(scale(basis.x, LIGHT_IN_CAMERA[0]), scale(basis.y, LIGHT_IN_CAMERA[1])), scale(basis.z, LIGHT_IN_CAMERA[2]));
  return AMBIENT + KEY * Math.max(0, dot(normal, light));
}

// MARK: Solids

export const SOLID_SHAPES = {
  cube: { displayName: 'Cube', baseSides: 4 },
  cuboid: { displayName: 'Rectangular prism', baseSides: 4 },
  sphere: { displayName: 'Sphere', curved: true },
  cylinder: { displayName: 'Cylinder', curved: true },
  cone: { displayName: 'Cone', curved: true },
  triangularPrism: { displayName: 'Triangular prism', baseSides: 3 },
  pentagonalPrism: { displayName: 'Pentagonal prism', baseSides: 5 },
  hexagonalPrism: { displayName: 'Hexagonal prism', baseSides: 6 },
  octagonalPrism: { displayName: 'Octagonal prism', baseSides: 8 },
  triangularPyramid: { displayName: 'Triangular pyramid', baseSides: 3, pyramid: true },
  squarePyramid: { displayName: 'Square pyramid', baseSides: 4, pyramid: true },
  pentagonalPyramid: { displayName: 'Pentagonal pyramid', baseSides: 5, pyramid: true },
  hexagonalPyramid: { displayName: 'Hexagonal pyramid', baseSides: 6, pyramid: true },
};

export const isCurved = (shape) => SOLID_SHAPES[shape]?.curved === true;
export const displayName = (shape) => SOLID_SHAPES[shape]?.displayName ?? 'Solid';

/** { faces, edges, vertices }. Curved solids count flat faces + curved surfaces the way primary maths does. */
export function solidCounts(shape) {
  if (shape === 'sphere') return { faces: 1, edges: 0, vertices: 0 };
  if (shape === 'cylinder') return { faces: 3, edges: 2, vertices: 0 };
  if (shape === 'cone') return { faces: 2, edges: 1, vertices: 1 };
  const info = SOLID_SHAPES[shape] ?? {};
  const n = info.baseSides ?? 4;
  return info.pyramid ? { faces: n + 1, edges: 2 * n, vertices: n + 1 } : { faces: n + 2, edges: 3 * n, vertices: 2 * n };
}

const PRISM_NAMES = {
  ends: {
    faces: ['Matching ends', 'Rectangle sides'],
    edges: ['Around one end', 'Around the other end', 'Joining the ends'],
    vertices: ['At one end', 'At the other end'],
  },
  box: {
    faces: ['Top and bottom', 'Around the sides'],
    edges: ['Around the bottom', 'Around the top', 'Upright edges'],
    vertices: ['Bottom corners', 'Top corners'],
  },
};

const range = (n) => Array.from({ length: n }, (_, i) => i);

/** A prism: `base` polygon pushed along `offset`. Parts are sorted into teachable groups. */
export function prism(base, offset, names = PRISM_NAMES.ends) {
  const n = base.length;
  const vertices = [...base, ...base.map((p) => add(p, offset))];
  const faces = [range(n), range(n).map((i) => n + i)];
  const faceGroups = [0, 0];
  const edges = [];
  const edgeGroups = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    faces.push([i, j, n + j, n + i]);
    faceGroups.push(1);
  }
  for (let i = 0; i < n; i++) { edges.push([i, (i + 1) % n]); edgeGroups.push(0); }
  for (let i = 0; i < n; i++) { edges.push([n + i, n + ((i + 1) % n)]); edgeGroups.push(1); }
  for (let i = 0; i < n; i++) { edges.push([i, n + i]); edgeGroups.push(2); }
  return {
    vertices, faces, faceGroups, faceGroupNames: names.faces,
    edges, edgeGroups, edgeGroupNames: names.edges,
    vertexGroups: [...range(n).map(() => 0), ...range(n).map(() => 1)],
    vertexGroupNames: names.vertices,
  };
}

/** A pyramid: `base` polygon joined to an `apex`. */
export function pyramid(base, apex) {
  const n = base.length;
  const faces = [range(n)];
  const faceGroups = [0];
  const edges = [];
  const edgeGroups = [];
  for (let i = 0; i < n; i++) { faces.push([i, (i + 1) % n, n]); faceGroups.push(1); }
  for (let i = 0; i < n; i++) { edges.push([i, (i + 1) % n]); edgeGroups.push(0); }
  for (let i = 0; i < n; i++) { edges.push([i, n]); edgeGroups.push(1); }
  return {
    vertices: [...base, apex], faces, faceGroups, faceGroupNames: ['Base', 'Triangle sides'],
    edges, edgeGroups, edgeGroupNames: ['Around the base', 'Up to the top point'],
    vertexGroups: [...range(n).map(() => 0), 1],
    vertexGroupNames: ['Around the base', 'Top point (apex)'],
  };
}

/** Points of a regular polygon in the horizontal plane at height `y`. */
export function ring(sides, radius, y, rotation = 0) {
  return range(sides).map((i) => {
    const angle = rotation + (2 * Math.PI * i) / sides;
    return [radius * Math.cos(angle), y, radius * Math.sin(angle)];
  });
}

/** `[width, height, depth]` as positive numbers, or null when the figure has no usable dims. */
export function cleanDims(dims) {
  if (!Array.isArray(dims) || dims.length !== 3) return null;
  const d = dims.map((v) => Number(v));
  return d.every((v) => Number.isFinite(v) && v > 0) ? d : null;
}

/** The model used for each straight-edged solid; null for curved or unknown shapes. */
export function makePolyhedron(shape, dims = null) {
  const info = SOLID_SHAPES[shape];
  if (!info || info.curved) return null;
  if (shape === 'cube' || shape === 'cuboid') {
    const [w, h, depth] = cleanDims(dims) ?? [1, 1, 1];
    const base = [[-w / 2, -h / 2, depth / 2], [w / 2, -h / 2, depth / 2], [w / 2, -h / 2, -depth / 2], [-w / 2, -h / 2, -depth / 2]];
    return prism(base, [0, h, 0], PRISM_NAMES.box);
  }
  if (shape === 'triangularPrism') {
    // Lying on a rectangle face, like a tent.
    const s = 1.5, len = 2.2;
    const hgt = (s * Math.sqrt(3)) / 2;
    const base = [[-len / 2, -hgt / 2, s / 2], [-len / 2, -hgt / 2, -s / 2], [-len / 2, hgt / 2, 0]];
    return prism(base, [len, 0, 0]);
  }
  const n = info.baseSides ?? (info.pyramid ? 4 : 6);
  const rotation = Math.PI / 2 - Math.PI / n;
  if (info.pyramid) return pyramid(ring(n, 1.1, -0.8, rotation), [0, 1.0, 0]);
  return prism(ring(n, 1, -0.85, rotation), [0, 1.7, 0]);
}

export function polyCentroid(poly) {
  const sum = poly.vertices.reduce(add, [0, 0, 0]);
  return scale(sum, 1 / Math.max(poly.vertices.length, 1));
}

export function polyRadius(poly) {
  const c = polyCentroid(poly);
  return poly.vertices.reduce((m, v) => Math.max(m, length(sub(v, c))), 0) || 1;
}

export function faceCentroid(poly, index) {
  const f = poly.faces[index];
  return scale(f.reduce((s, i) => add(s, poly.vertices[i]), [0, 0, 0]), 1 / f.length);
}

/** Outward unit normal of a face. */
export function faceNormal(poly, index) {
  const f = poly.faces[index];
  let n = [0, 0, 0];
  for (let i = 0; i < f.length; i++) {
    n = add(n, cross(poly.vertices[f[i]], poly.vertices[f[(i + 1) % f.length]]));
  }
  n = length(n) > 1e-6 ? normalize(n) : [0, 1, 0];
  return dot(n, sub(faceCentroid(poly, index), polyCentroid(poly))) < 0 ? scale(n, -1) : n;
}

/** For every edge, the indexes of the (two) faces that meet along it. */
export function edgeFaces(poly) {
  return poly.edges.map(([a, b]) => {
    const result = [];
    poly.faces.forEach((f, index) => {
      for (let i = 0; i < f.length; i++) {
        const p = f[i], q = f[(i + 1) % f.length];
        if ((p === a && q === b) || (p === b && q === a)) { result.push(index); break; }
      }
    });
    return result;
  });
}

/** Where the `[width, height, depth]` measurement labels of a box sit (same spots as the app). */
export function boxLabelSpots(w, h, depth, r, baseY = -h / 2) {
  return [
    [0, baseY - r * 0.16, depth / 2 + r * 0.08],
    [-w / 2 - r * 0.2, baseY + h / 2, depth / 2],
    [w / 2 + r * 0.18, baseY - r * 0.1, 0],
  ];
}

/** `labels` as three strings (or nulls), or null when the figure has no labels. */
export function cleanLabels(labels) {
  if (!Array.isArray(labels) || labels.length !== 3) return null;
  return labels.map((l) => (typeof l === 'string' && l.length > 0 ? l : null));
}

// MARK: Cube buildings

/** A building of unit cubes. heights[row][col]; row 0 is the back row, columns run left → right. */
export function cubeStack(rawHeights) {
  const heights = (Array.isArray(rawHeights) ? rawHeights : []).map((row) =>
    (Array.isArray(row) ? row : []).map((h) => Math.max(0, Math.floor(Number(h) || 0))));
  const rows = heights.length;
  const cols = heights.reduce((m, row) => Math.max(m, row.length), 0);
  const maxHeight = heights.reduce((m, row) => Math.max(m, ...row, 0), 0);
  const cubes = [];
  heights.forEach((row, r) => row.forEach((h, c) => {
    for (let level = 0; level < h; level++) cubes.push({ row: r, col: c, level });
  }));
  const layerCounts = range(maxHeight).map((level) => cubes.filter((cube) => cube.level === level).length);
  return {
    heights, rows, cols, maxHeight, cubes, layerCounts,
    total: cubes.length,
    /** Centre of a cube; `gap` pulls the layers apart. */
    position: (row, col, level, gap = 0) => [col - (cols - 1) / 2, level * (1 + gap) + 0.5, row - (rows - 1) / 2],
    boundingRadius: (gap = 0) => length([cols, maxHeight * (1 + gap), rows]) / 2,
    center: (gap = 0) => [0, (maxHeight * (1 + gap)) / 2, 0],
    /** Tallest stack in each column, left → right (the front view). */
    frontView: () => range(cols).map((c) => heights.reduce((m, row) => Math.max(m, row[c] ?? 0), 0)),
    /** Tallest stack in each row as seen from the right: the front row is on the viewer's left. */
    sideView: () => heights.map((row) => Math.max(0, ...row)).reverse(),
    /** One entry per row (back row first): true where a stack stands. */
    topView: () => heights.map((row) => range(cols).map((c) => (row[c] ?? 0) > 0)),
  };
}

/** heights for a solid `width × height × depth` block of unit cubes. */
export function blockHeights(dims) {
  const [w, h, d] = dims.map((v) => Math.max(Math.floor(Number(v) || 1), 1));
  return range(d).map(() => range(w).map(() => h));
}

export function layerName(level, maxHeight) {
  if (level === 0) return 'Bottom layer';
  return level === maxHeight - 1 ? 'Top layer' : `Layer ${level + 1}`;
}

// MARK: Nets

// 4×4 matrices are column-major arrays of 16 numbers (the layout three.js uses).
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

export function multiply(a, b) {
  const out = new Array(16);
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += a[k * 4 + row] * b[col * 4 + k];
      out[col * 4 + row] = sum;
    }
  }
  return out;
}

export function translation(v) {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, v[0], v[1], v[2], 1];
}

/** Right-handed rotation by `angle` radians about a unit `axis`. */
export function rotation(axis, angle) {
  const [x, y, z] = axis;
  const c = Math.cos(angle), s = Math.sin(angle), t = 1 - c;
  return [
    t * x * x + c, t * x * y + s * z, t * x * z - s * y, 0,
    t * x * y - s * z, t * y * y + c, t * y * z + s * x, 0,
    t * x * z + s * y, t * y * z - s * x, t * z * z + c, 0,
    0, 0, 0, 1,
  ];
}

export function transformPoint(m, p) {
  return [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
  ];
}

/** A point of the flat net (x right, y down) laid on the ground. */
export const lift = (p) => [p[0], 0, p[1]];

const centroid2 = (points) => {
  const n = Math.max(points.length, 1);
  return [points.reduce((s, p) => s + p[0], 0) / n, points.reduce((s, p) => s + p[1], 0) / n];
};

const face = (points, parent = null, hingeA = [0, 0], hingeB = [0, 0], angle = 0) => ({ points, parent, hingeA, hingeB, angle });

/**
 * A flat net: polygons joined along hinge edges, each with the angle it must turn to close the solid.
 * `faces` are ordered so that every parent comes before its children.
 */
export class FoldableNet {
  constructor(faces, shape) {
    this.faces = faces;
    this.shape = shape;
  }

  static make(figure) {
    switch (figure?.shape) {
      case 'squarePyramid': return FoldableNet.squarePyramid();
      case 'triangularPyramid': return FoldableNet.triangularPyramid();
      case 'triangularPrism': return FoldableNet.triangularPrism();
      default: return FoldableNet.cube(Array.isArray(figure?.cells) ? figure.cells : [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2], [1, 3]]);
    }
  }

  /** Unit squares on a grid, hinged wherever two squares share an edge (tree built breadth-first). */
  static cube(raw) {
    const key = (c, r) => `${c},${r}`;
    const seen = new Set();
    const cells = [];
    for (const cell of raw ?? []) {
      if (!Array.isArray(cell) || cell.length !== 2) continue;
      const c = Math.trunc(Number(cell[0])), r = Math.trunc(Number(cell[1]));
      if (!Number.isFinite(c) || !Number.isFinite(r) || seen.has(key(c, r))) continue;
      seen.add(key(c, r));
      cells.push({ c, r });
    }
    if (cells.length === 0) return new FoldableNet([], 'cube');
    const neighbours = (cell) => [
      { c: cell.c + 1, r: cell.r }, { c: cell.c - 1, r: cell.r },
      { c: cell.c, r: cell.r + 1 }, { c: cell.c, r: cell.r - 1 },
    ].filter((n) => seen.has(key(n.c, n.r)));
    const square = ({ c, r }) => [[c, r], [c + 1, r], [c + 1, r + 1], [c, r + 1]];
    // The best-connected square stays on the ground (the first one wins a tie, like Swift's max(by:)).
    let root = cells[0];
    for (const cell of cells) if (neighbours(cell).length > neighbours(root).length) root = cell;
    const faces = [face(square(root))];
    const index = new Map([[key(root.c, root.r), 0]]);
    const queue = [root];
    while (queue.length > 0) {
      const cell = queue.shift();
      for (const next of neighbours(cell)) {
        if (index.has(key(next.c, next.r))) continue;
        const x = cell.c, y = cell.r;
        let hinge;
        if (next.c > cell.c) hinge = [[x + 1, y], [x + 1, y + 1]];
        else if (next.c < cell.c) hinge = [[x, y], [x, y + 1]];
        else if (next.r > cell.r) hinge = [[x, y + 1], [x + 1, y + 1]];
        else hinge = [[x, y], [x + 1, y]];
        index.set(key(next.c, next.r), faces.length);
        faces.push(face(square(next), index.get(key(cell.c, cell.r)), hinge[0], hinge[1], Math.PI / 2));
        queue.push(next);
      }
    }
    return new FoldableNet(faces, 'cube');
  }

  static squarePyramid(slant = 1.0) {
    const angle = Math.PI - Math.acos(0.5 / slant);
    return new FoldableNet([
      face([[0, 0], [1, 0], [1, 1], [0, 1]]),
      face([[0, 0], [1, 0], [0.5, -slant]], 0, [0, 0], [1, 0], angle),
      face([[1, 0], [1, 1], [1 + slant, 0.5]], 0, [1, 0], [1, 1], angle),
      face([[1, 1], [0, 1], [0.5, 1 + slant]], 0, [1, 1], [0, 1], angle),
      face([[0, 1], [0, 0], [-slant, 0.5]], 0, [0, 1], [0, 0], angle),
    ], 'squarePyramid');
  }

  static triangularPyramid() {
    const h = Math.sqrt(3) / 2;
    const angle = Math.PI - Math.acos(1 / 3);
    const a = [0, 0], b = [1, 0], c = [0.5, h];
    return new FoldableNet([
      face([a, b, c]),
      face([a, b, [0.5, -h]], 0, a, b, angle),
      face([b, c, [1.5, h]], 0, b, c, angle),
      face([c, a, [-0.5, h]], 0, c, a, angle),
    ], 'triangularPyramid');
  }

  static triangularPrism(len = 1.3) {
    const t = Math.sqrt(3) / 2;
    return new FoldableNet([
      face([[1, 0], [2, 0], [2, len], [1, len]]),
      face([[0, 0], [1, 0], [1, len], [0, len]], 0, [1, 0], [1, len], (2 * Math.PI) / 3),
      face([[2, 0], [3, 0], [3, len], [2, len]], 0, [2, 0], [2, len], (2 * Math.PI) / 3),
      face([[1, 0], [2, 0], [1.5, -t]], 0, [1, 0], [2, 0], Math.PI / 2),
      face([[1, len], [2, len], [1.5, len + t]], 0, [1, len], [2, len], Math.PI / 2),
    ], 'triangularPrism');
  }

  /** { minX, minY, maxX, maxY, width, height, midX, midY } of the flat net. */
  get bounds() {
    const all = this.faces.flatMap((f) => f.points);
    if (all.length === 0) return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0, midX: 0, midY: 0 };
    const minX = Math.min(...all.map((p) => p[0])), maxX = Math.max(...all.map((p) => p[0]));
    const minY = Math.min(...all.map((p) => p[1])), maxY = Math.max(...all.map((p) => p[1]));
    return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY, midX: (minX + maxX) / 2, midY: (minY + maxY) / 2 };
  }

  /** Unit axis of a face's hinge, and the signed angle that lifts the face upwards. */
  hinge(index) {
    const f = this.faces[index];
    const origin = lift(f.hingeA);
    const delta = sub(lift(f.hingeB), origin);
    if (length(delta) <= 1e-6) return { origin, axis: [1, 0, 0], angle: 0 };
    const axis = normalize(delta);
    const up = cross(axis, sub(lift(centroid2(f.points)), origin))[1];
    return { origin, axis, angle: f.angle * (up >= 0 ? 1 : -1) };
  }

  /** World transform of every face when folded by fraction `t` (0 flat … 1 closed). */
  transforms(t = 1) {
    const result = this.faces.map(() => IDENTITY);
    this.faces.forEach((f, i) => {
      if (f.parent === null || f.parent === undefined || f.parent >= i) return;
      const h = this.hinge(i);
      const turn = multiply(multiply(translation(h.origin), rotation(h.axis, h.angle * t)), translation(scale(h.origin, -1)));
      result[i] = multiply(result[f.parent], turn);
    });
    return result;
  }

  /** Where each face's centre ends up when folded by `t`. */
  foldedCentroids(t = 1) {
    const matrices = this.transforms(t);
    return this.faces.map((f, i) => transformPoint(matrices[i], lift(centroid2(f.points))));
  }

  /** Every corner of every face when folded by `t`. */
  foldedPoints(t = 1) {
    const matrices = this.transforms(t);
    return this.faces.flatMap((f, i) => f.points.map((p) => transformPoint(matrices[i], lift(p))));
  }

  /** Faces that land on top of another face when the net is fully folded. */
  get overlappingFaces() {
    const centres = this.foldedCentroids();
    const result = new Set();
    for (let i = 0; i < centres.length; i++) {
      for (let j = i + 1; j < centres.length; j++) {
        if (length(sub(centres[i], centres[j])) < 0.05) { result.add(i); result.add(j); }
      }
    }
    return result;
  }

  /** { kind: 'closed', name } | { kind: 'openBox' } | { kind: 'overlaps' } */
  get outcome() {
    switch (this.shape) {
      case 'cube':
        if (this.overlappingFaces.size > 0) return { kind: 'overlaps' };
        return this.faces.length === 6 ? { kind: 'closed', name: 'cube' } : { kind: 'openBox' };
      case 'squarePyramid': return { kind: 'closed', name: 'square pyramid' };
      case 'triangularPyramid': return { kind: 'closed', name: 'triangular pyramid' };
      default: return { kind: 'closed', name: 'triangular prism' };
    }
  }

  /** True when a cube net does what its `folds` flag claims: a closed cube (6 squares) or an open box (5), no overlaps. */
  get foldsCleanly() {
    return this.outcome.kind !== 'overlaps';
  }

  /** A phrase describing the faces in the net. */
  get recipe() {
    switch (this.shape) {
      case 'cube': return `${this.faces.length} squares`;
      case 'squarePyramid': return '1 square + 4 triangles';
      case 'triangularPyramid': return '4 triangles';
      default: return '3 rectangles + 2 triangles';
    }
  }
}
