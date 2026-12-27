import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { weldGeometry } from '../src/weld.js';
test('weld: fewer vertices, exactly the same triangles', () => {
  for (const make of [new THREE.SphereGeometry(1, 12, 8), new THREE.BoxGeometry(1, 2, 3)]) {
    const flat = make.toNonIndexed(),
      g = flat.clone();
    weldGeometry(g, THREE.BufferAttribute);
    assert.ok(g.attributes.position.count <= make.attributes.position.count);
    const back = g.toNonIndexed();
    for (const k of ['position', 'normal', 'uv']) assert.deepEqual(back.attributes[k].array, flat.attributes[k].array);
  }
});

test('a buffer that is written to later keeps its full size', () => {
  // tyre marks start as zeros; merging them once left no room for a single mark and stopped the picture
  const attribute = { array: new Float32Array(180), itemSize: 3, count: 60, usage: 35048 },
    g = { index: null, attributes: { position: attribute }, setAttribute: assert.fail, setIndex: assert.fail };
  weldGeometry(g, class {});
  assert.equal(g.attributes.position.array.length, 180);
});
