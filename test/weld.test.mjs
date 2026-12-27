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
