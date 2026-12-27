// Bake the clips the crowd needs from Quaternius' Universal Animation Library (CC0) into one small texture file.
//   node tools/build-people.mjs AnimationLibrary_Godot_Standard.glb public/data/people.bin
// Output: uint32 length of the JSON header, the JSON, then half floats. Each row is one frame; each bone takes two
// RGBA texels: position (x, y, z, 0) and rotation quaternion. People face +x and stand on y = 0.
import fs from 'node:fs';
import * as THREE from 'three';

const [src, out] = process.argv.slice(2);
const FPS = 15;
const CLIPS = {
  walk: 'Walk_Loop',
  stroll: 'Walk_Formal_Loop',
  jog: 'Jog_Fwd_Loop',
  idle: 'Idle_Loop',
  talk: 'Idle_Talking_Loop',
  sit: 'Sitting_Idle_Loop',
  sitTalk: 'Sitting_Talking_Loop',
  hold: 'Idle_Torch_Loop', // the raised arm carries the umbrella
};
const BONES = ['hips', 'spine.002', 'spine.003', 'head'];
for (const s of ['L', 'R']) BONES.push(`thigh.${s}`, `shin.${s}`, `foot.${s}`);
for (const s of ['L', 'R']) BONES.push(`upper_arm.${s}`, `forearm.${s}`, `hand.${s}`);

// ---- a minimal GLB reader: float accessors, nodes and linear channels
const file = fs.readFileSync(src),
  jsonLength = file.readUInt32LE(12),
  gltf = JSON.parse(file.subarray(20, 20 + jsonLength)),
  bin = file.subarray(28 + jsonLength);
const SIZE = { SCALAR: 1, VEC3: 3, VEC4: 4 };
const read = (index) => {
  const a = gltf.accessors[index],
    v = gltf.bufferViews[a.bufferView],
    n = a.count * SIZE[a.type],
    start = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
  if (a.componentType !== 5126 || v.byteStride) throw new Error('expected packed floats');
  return Float32Array.from({ length: n }, (_, i) => bin.readFloatLE(start + i * 4));
};
const nodes = gltf.nodes.map((n) => {
  const o = new THREE.Object3D();
  if (n.translation) o.position.fromArray(n.translation);
  if (n.rotation) o.quaternion.fromArray(n.rotation);
  if (n.scale) o.scale.fromArray(n.scale);
  return o;
});
gltf.nodes.forEach((n, i) => n.children?.forEach((c) => nodes[i].add(nodes[c])));
const root = new THREE.Object3D();
root.rotation.y = Math.PI / 2; // glTF characters face +z, the game's face +x
nodes.forEach((o) => !o.parent && root.add(o));
const bones = BONES.map((b) => nodes[gltf.nodes.findIndex((n) => n.name === `DEF-${b}`)]);

function pose(channels, time) {
  for (const { node, path, times, values } of channels) {
    let i = 0;
    while (i < times.length - 2 && times[i + 1] <= time) i++;
    const t = times.length > 1 ? THREE.MathUtils.clamp((time - times[i]) / (times[i + 1] - times[i]), 0, 1) : 0,
      j = Math.min(i + 1, times.length - 1);
    if (path === 'rotation')
      nodes[node].quaternion.fromArray(values, i * 4).slerp(new THREE.Quaternion().fromArray(values, j * 4), t);
    else {
      const target = path === 'translation' ? nodes[node].position : nodes[node].scale;
      target.fromArray(values, i * 3).lerp(new THREE.Vector3().fromArray(values, j * 3), t);
    }
  }
  root.updateMatrixWorld(true);
}

const rows = [],
  clips = {},
  P = new THREE.Vector3(),
  R = new THREE.Quaternion(),
  scale = new THREE.Vector3();
for (const [key, name] of Object.entries(CLIPS)) {
  const a = gltf.animations.find((q) => q.name === name),
    channels = a.channels.map((c) => ({
      node: c.target.node,
      path: c.target.path,
      times: read(a.samplers[c.sampler].input),
      values: read(a.samplers[c.sampler].output),
    })),
    length = Math.max(...channels.map((c) => c.times.at(-1))),
    frames = Math.round(length * FPS),
    first = rows.length;
  for (let f = 0; f <= frames; f++) {
    // the last row equals the first, so that loops interpolate cleanly
    pose(channels, (f / frames) * length);
    const row = [];
    bones.forEach((b, i) => {
      b.matrixWorld.decompose(P, R, scale);
      const before = rows.length > first ? rows.at(-1).slice(i * 8 + 4, i * 8 + 8) : null;
      if (before && before[0] * R.x + before[1] * R.y + before[2] * R.z + before[3] * R.w < 0)
        R.set(-R.x, -R.y, -R.z, -R.w);
      row.push(P.x, P.y, P.z, 0, R.x, R.y, R.z, R.w);
    });
    rows.push(row);
  }
  // ground speed: how fast the planted (lower) foot slides backwards
  const L = BONES.indexOf('foot.L') * 8,
    K = BONES.indexOf('foot.R') * 8,
    slide = [];
  for (let f = first; f < first + frames; f++) {
    const s = rows[f][L + 1] < rows[f][K + 1] ? L : K;
    slide.push(((rows[f][s] - rows[f + 1][s]) * frames) / length);
  }
  slide.sort((p, q) => p - q);
  clips[key] = { first, frames, length: +length.toFixed(3), speed: +slide[slide.length >> 1].toFixed(2) };
}
// rest orientation (T-pose) of every bone, so that body parts can be modelled in upright, +x facing axes
{
  const a = gltf.animations.find((q) => q.name === 'A_TPose');
  pose(
    a.channels.map((c) => ({
      node: c.target.node,
      path: c.target.path,
      times: read(a.samplers[c.sampler].input),
      values: read(a.samplers[c.sampler].output),
    })),
    0,
  );
}
const rest = bones.map((b) =>
  b
    .getWorldQuaternion(new THREE.Quaternion())
    .toArray()
    .map((v) => +v.toFixed(4)),
);
// joint lengths, so that the body in people.js can be built to fit
const joint = (n) => new THREE.Vector3().fromArray(rows[clips.idle.first], BONES.indexOf(n) * 8),
  round = (v) => +v.toFixed(3),
  gap = (a, b) => round(joint(a).distanceTo(joint(b)));
const size = {
  thigh: gap('thigh.L', 'shin.L'),
  shin: gap('shin.L', 'foot.L'),
  upperArm: gap('upper_arm.L', 'forearm.L'),
  forearm: gap('forearm.L', 'hand.L'),
};
const holding = ['hand.L', 'hand.R'].map((n) =>
    rows[clips.hold.first].slice(BONES.indexOf(n) * 8, BONES.indexOf(n) * 8 + 3),
  ),
  up = +(holding[1][1] > holding[0][1]), // which arm is raised
  hand = holding[up].map(round),
  arm = BONES.indexOf(up ? 'upper_arm.R' : 'upper_arm.L'); // first of its three bones
const header = Buffer.from(JSON.stringify({ bones: BONES, rows: rows.length, clips, size, rest, hand, arm }));
const pad = Buffer.alloc((4 - (header.length % 4)) % 4, ' '),
  data = new Uint16Array(rows.flat().map((v) => THREE.DataUtils.toHalfFloat(v))),
  length = Buffer.alloc(4);
length.writeUInt32LE(header.length + pad.length);
fs.writeFileSync(out, Buffer.concat([length, header, pad, Buffer.from(data.buffer)]));
console.log(header.toString(), fs.statSync(out).size, 'bytes');
for (const c of ['idle', 'sit'])
  console.log(c, BONES.map((b, i) => `${b} ${rows[clips[c].first].slice(i * 8, i * 8 + 3).map(round)}`).join(' | '));
