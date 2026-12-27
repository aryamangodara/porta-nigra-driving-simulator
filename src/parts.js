// Merge many small coloured solids into one mesh.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const C = new THREE.Color();
export class Parts {
  constructor(uv = false) {
    this.list = [];
    this.uv = uv;
  } // uv: keep texture coordinates in metres
  add(g, color, m) {
    const keep = g.userData.uv;
    if (g.index) g = g.toNonIndexed();
    if (m) g.applyMatrix4(m);
    C.set(color);
    const n = g.attributes.position.count,
      a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([C.r, C.g, C.b], i * 3);
    for (const k of Object.keys(g.attributes))
      if (k !== 'position' && k !== 'normal' && !(this.uv && k === 'uv')) g.deleteAttribute(k);
    if (this.uv && !keep) planar(g);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    this.list.push(g);
    return this;
  }
  box(w, h, d, x, y, z, color, ry = 0) {
    return this.add(new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z), color);
  }
  cyl(r0, r1, h, x, y, z, color, n = 20) {
    return this.add(new THREE.CylinderGeometry(r0, r1, h, n).translate(x, y, z), color);
  }
  ball(r, x, y, z, color, n = 14) {
    return this.add(new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7)).translate(x, y, z), color);
  }
  rod(a, b, r, color, r1 = r, n = 10) {
    const A = new THREE.Vector3(...a),
      B = new THREE.Vector3(...b),
      d = B.clone().sub(A),
      l = d.length();
    return this.add(
      new THREE.CylinderGeometry(r1, r, l, n)
        .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()))
        .translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2),
      color,
    );
  }
  geometry() {
    return mergeGeometries(this.list);
  }
  /** Copy everything so far into world space at x, y, z turned by ry. */
  at(target, x, y, z, ry = 0, s = 1) {
    const m = new THREE.Matrix4()
      .makeRotationY(ry)
      .scale(new THREE.Vector3(s, s, s))
      .setPosition(x, y, z);
    for (const g of this.list) target.list.push(g.clone().applyMatrix4(m));
  }
  mesh(o = {}) {
    const m = new THREE.Mesh(
      this.geometry(),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, ...o }),
    );
    m.castShadow = m.receiveShadow = true;
    return m;
  }
}
/** Lay texture coordinates flat on each triangle, in metres. */
function planar(g) {
  const p = g.attributes.position,
    a = new Float32Array(p.count * 2),
    A = new THREE.Vector3(),
    B = new THREE.Vector3(),
    D = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    A.fromBufferAttribute(p, i);
    B.fromBufferAttribute(p, i + 1).sub(A);
    D.fromBufferAttribute(p, i + 2).sub(A);
    B.cross(D).normalize();
    const f = Math.abs(B.y) > 0.92,
      l = Math.hypot(B.x, B.z) || 1;
    for (let j = i; j < i + 3; j++) {
      const x = p.getX(j),
        y = p.getY(j),
        z = p.getZ(j);
      a[j * 2] = f ? x : (x * B.z - z * B.x) / l;
      a[j * 2 + 1] = f ? z : y / Math.max(0.3, l);
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(a, 2));
}
