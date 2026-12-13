// Geometry checks for js/geometry3d.js, plus a check of every 3D figure and cube net in the content:  node dev/geometry-tests.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const G = await import('../js/geometry3d.js');
const { FoldableNet } = G;
const close = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ''} expected ${b}, got ${a}`);
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('ok  ', name); };

test('cross net folds into a cube', () => {
  const net = FoldableNet.cube([[1, 0], [0, 1], [1, 1], [2, 1], [1, 2], [1, 3]]);
  assert.equal(net.faces.length, 6);
  assert.deepEqual(net.outcome, { kind: 'closed', name: 'cube' });
  const centres = net.foldedCentroids();
  const middle = G.scale(centres.reduce(G.add, [0, 0, 0]), 1 / centres.length);
  for (const c of centres) close(G.length(G.sub(c, middle)), 0.5, 0.001);
  assert.ok(middle[1] > 0.4, 'The net should fold upwards');
});

test('known cube nets', () => {
  const good = [
    [[0, 0], [1, 0], [2, 0], [2, 1], [3, 1], [4, 1]],
    [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2], [3, 2]],
    [[0, 0], [0, 1], [1, 1], [2, 1], [3, 1], [3, 2]],
  ];
  const bad = [
    [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0]],
    [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]],
    [[0, 0], [1, 0], [2, 0], [3, 0], [0, 1], [1, 1]],
  ];
  for (const cells of good) assert.deepEqual(FoldableNet.cube(cells).outcome, { kind: 'closed', name: 'cube' }, JSON.stringify(cells));
  for (const cells of bad) assert.deepEqual(FoldableNet.cube(cells).outcome, { kind: 'overlaps' }, JSON.stringify(cells));
  assert.deepEqual(FoldableNet.cube([[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]]).outcome, { kind: 'openBox' });
});

test('pyramid and prism nets close', () => {
  for (const net of [FoldableNet.squarePyramid(), FoldableNet.triangularPyramid()]) {
    const m = net.transforms(1);
    const tips = net.faces.slice(1).map((f, k) => G.transformPoint(m[k + 1], G.lift(f.points[2])));
    for (const tip of tips) close(G.length(G.sub(tip, tips[0])), 0, 0.001);
    assert.ok(tips[0][1] > 0.5);
  }
  const prism = FoldableNet.triangularPrism();
  const m = prism.transforms(1);
  const world = (f, p) => G.transformPoint(m[f], G.lift(prism.faces[f].points[p]));
  close(G.length(G.sub(world(1, 0), world(2, 1))), 0, 0.001);
  close(G.length(G.sub(world(1, 0), world(3, 2))), 0, 0.001);
});

test('polyhedra match the counts taught to students', () => {
  for (const shape of Object.keys(G.SOLID_SHAPES)) {
    if (G.isCurved(shape)) { assert.equal(G.makePolyhedron(shape), null); continue; }
    const poly = G.makePolyhedron(shape, shape === 'cuboid' ? [4, 2, 3] : null);
    assert.ok(poly, shape);
    const counts = G.solidCounts(shape);
    assert.equal(poly.faces.length, counts.faces, shape);
    assert.equal(poly.edges.length, counts.edges, shape);
    assert.equal(poly.vertices.length, counts.vertices, shape);
    assert.equal(poly.vertices.length - poly.edges.length + poly.faces.length, 2, shape);
    poly.faces.forEach((_, i) => {
      assert.ok(G.dot(G.faceNormal(poly, i), G.sub(G.faceCentroid(poly, i), G.polyCentroid(poly))) > 0, shape);
    });
    // Every edge is shared by exactly two faces, and the groups cover every part.
    for (const pair of G.edgeFaces(poly)) assert.equal(pair.length, 2, shape);
    assert.equal(poly.faceGroups.length, poly.faces.length);
    assert.equal(poly.edgeGroups.length, poly.edges.length);
    assert.equal(poly.vertexGroups.length, poly.vertices.length);
  }
  assert.deepEqual(G.solidCounts('sphere'), { faces: 1, edges: 0, vertices: 0 });
  assert.deepEqual(G.solidCounts('cylinder'), { faces: 3, edges: 2, vertices: 0 });
  assert.deepEqual(G.solidCounts('cone'), { faces: 2, edges: 1, vertices: 1 });
});

test('cube stack counts', () => {
  const stack = G.cubeStack([[3, 2, 1], [2, 1, 0]]);
  assert.equal(stack.total, 9);
  assert.deepEqual(stack.layerCounts, [5, 3, 1]);
  assert.equal(G.cubeStack(G.blockHeights([4, 2, 3])).total, 24);
  assert.deepEqual(G.cubeStack(G.blockHeights([4, 2, 3])).layerCounts, [12, 12]);
  assert.deepEqual([0, 1, 2].map((l) => G.layerName(l, 3)), ['Bottom layer', 'Layer 2', 'Top layer']);
});

test('view conventions', () => {
  // numeracy-05-q23: side view (from the right) shows columns 1, 2, 3 from left to right.
  const stack = G.cubeStack([[3, 2], [2, 1], [1, 1]]);
  assert.deepEqual(stack.sideView(), [1, 2, 3]);
  assert.deepEqual(stack.frontView(), [3, 2]);
  // Camera: from the side, screen-right is −z (the back row); from the top, screen-up is −z.
  const side = G.viewBasis(G.SIDE_DIRECTION);
  assert.deepEqual(side.x.map((v) => Math.round(v) + 0), [0, 0, -1]);
  const top = G.viewBasis(G.TOP_DIRECTION, [0, 0, -1]);
  assert.deepEqual(top.x.map((v) => Math.round(v) + 0), [1, 0, 0]);
  assert.deepEqual(top.y.map((v) => Math.round(v) + 0), [0, 0, -1]);
  // The turntable angles reproduce each preset camera.
  for (const [dir, up] of [[G.ISO_DIRECTION], [G.FRONT_DIRECTION], [G.SIDE_DIRECTION], [G.NET_DIRECTION], [G.TOP_DIRECTION, [0, 0, -1]]]) {
    const a = G.viewBasis(dir, up);
    const { theta, phi } = G.orbitAngles(dir);
    const b = G.orbitBasis(theta, phi);
    for (const k of ['x', 'y', 'z']) close(G.length(G.sub(a[k], b[k])), 0, 1e-9, `${dir} ${k}`);
  }
});

test('every 3D figure in the content', () => {
  let nets = 0, figures = 0;
  const dir = path.join(root, 'content/numeracy');
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    const data = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
    for (const q of data.questions) {
      const list = [q.figure, q.explainFigure, ...(q.optionFigures ?? [])].filter((f) => f && ['solid', 'cubes', 'net'].includes(f.type));
      for (const f of list) {
        figures++;
        if (f.type === 'net') {
          const net = FoldableNet.make(f);
          if (f.shape === 'cube') {
            nets++;
            assert.equal(net.faces.length, f.cells.length, `${q.id}: every cell must be reachable`);
            assert.equal(net.foldsCleanly, f.folds, `${q.id} ${JSON.stringify(f.cells)}`);
            if (f.folds) assert.equal(net.outcome.kind, f.cells.length === 6 ? 'closed' : 'openBox', q.id);
          } else {
            assert.equal(net.outcome.kind, 'closed');
          }
        } else if (f.type === 'solid') {
          assert.ok(G.SOLID_SHAPES[f.shape], `${q.id}: ${f.shape}`);
          if (f.unitCubes) assert.equal(G.cubeStack(G.blockHeights(f.dims)).total, f.dims[0] * f.dims[1] * f.dims[2]);
        } else {
          const stack = G.cubeStack(f.heights);
          assert.equal(stack.total, f.heights.flat().reduce((a, b) => a + b, 0));
          assert.equal(stack.layerCounts.reduce((a, b) => a + b, 0), stack.total);
        }
      }
    }
  }
  console.log(`     ${figures} figures, ${nets} cube nets checked against their folds flag`);
  assert.ok(nets >= 20);
});

console.log(`${passed} tests passed`);
