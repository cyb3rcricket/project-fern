import * as T from 'three';
import { Batch, randomSequence, type XYZ } from './geometry';
import { height, sections, shoreStones } from './terrain';
import { clamp, mix, stages } from './stages';

export function waterExtent(flow: number, level: number) {
  // Below the main bank, the channel was sculpted through the existing
  // (water, depth) keyframes. Higher water climbs the shallow outer shelf.
  return flow + Math.max(0, level - stages[2].depth) / 0.75;
}

export function water(root: T.Scene, stones: ReturnType<typeof shoreStones>) {
  const body = new Batch(), glints = new Batch(), wakes = new Batch();
  const rand = randomSequence(119);
  const white = new T.Color();
  const lanes = [-1, -0.89, -0.62, -0.28, 0, 0.28, 0.62, 0.89, 1];
  const sample = sections.map(({ z, center, left, right }) =>
    lanes.map(u => {
      const offset = u * (u < 0 ? left : right);
      const ripple = 0.5 + 0.5 * Math.sin(15 * z + 2.6 * u + 3 * Math.sin(5 * z));
      const shallows = Math.abs(u) ** 4;
      const shine = Math.exp(-(((u - 0.12 - 0.18 * Math.sin(2 * z)) * 3) ** 2));
      return { z, center, offset, shallows, shine, ripple, far: (5.5 - z) / 11,
        tone: 0.76 + 0.15 * ripple + 0.09 * rand() };
    }));
  const order: (typeof sample)[number] = [];
  for (let r = 1; r < sample.length; r++) {
    for (let c = 1; c < lanes.length; c++) {
      const a = sample[r - 1], b = sample[r];
      order.push(a[c - 1], b[c - 1], b[c], a[c - 1], b[c], a[c]);
    }
  }
  const surfacePoint = (j: number): XYZ => [order[j].center + order[j].offset, 0, order[j].z];
  for (let i = 0; i < order.length; i += 3) {
    body.triangle(surfacePoint(i), surfacePoint(i + 1), surfacePoint(i + 2), white);
  }
  // Use the same mesh to close the channel at the cut. Breakpoints in the
  // cap follow the bed profile, so the water can't hang over the front lip.
  const surfaceCount = body.vertices.length;
  const end = sections.at(-1)!;
  const cap = [-1.16, -1, -stages[1].water, 0, stages[1].water, 1, 1.16];
  for (let i = 1; i < cap.length; i++) {
    const a: XYZ = [cap[i - 1], 0, end.z], b: XYZ = [cap[i], 0, end.z];
    const c: XYZ = [a[0], -1, end.z], d: XYZ = [b[0], -1, end.z];
    body.triangle(a, b, c, white);
    body.triangle(c, b, d, white);
  }
  const river = body.mesh(root, false);
  const pos = river.geometry.attributes.position;
  const pigment = river.geometry.attributes.color;
  // Tiny broken strokes use a separate seed and stay inside the moving banks.
  const centers: number[] = [];
  const glintZ: number[] = [];
  const glintPhase: number[] = [];
  let drift = 0;
  let activeFlow = 0;
  let activeFoam = false;
  for (let i = 0; i < 94; i++) {
    const row = 1 + Math.floor(rand() * (sections.length - 2));
    const s = sections[row], next = sections[row + 1];
    const dx = (rand() - 0.43) * 1.15 * Math.min(s.left, s.right);
    const w = (0.045 + rand() * 0.18) * Math.min(s.left, s.right);
    const t = 0.14 + rand() * 0.44;
    const z = mix(s.z, next.z, t);
    const center = mix(s.center, next.center, t);
    const tip = mix(s.center, next.center, t + 0.25);
    centers.push(center, center, tip);
    glintZ.push(z);
    glintPhase.push(i * 1.17 + dx * 2.1);
    const tint = new T.Color().multiplyScalar(0.51 + rand() * 0.47);
    glints.triangle([center + dx - w, 0, z], [center + dx + w, 0, z],
      [tip + dx, 0, mix(s.z, next.z, t + 0.25)], tint);
  }
  const stonePhases: number[] = [];
  for (const stone of stones) {
    if (stone.u >= 0.91) continue;
    // Crescent on the stream-facing side. Only exposed tips catch the light.
    const { x, z, size, side } = stone;
    const point = (t: number, r: number): XYZ =>
      [x - side * Math.cos(t) * size * r, 0, z + Math.sin(t) * size * r * 0.8];
    const start = -0.82 + rand() * 0.48;
    const arc = 0.78 + rand() * 0.68;
    const radius = 1.2 + rand() * 0.18;
    stonePhases.push(z * 0.9 + x * 0.35 + start * 2);
    for (let i = 0; i < 5; i++) {
      const a = start + arc * i / 5, b = a + arc / 5;
      const inner = radius - 0.105 * Math.sin((i + 0.5) * Math.PI / 5);
      wakes.triangle(point(a, radius), point(b, radius), point(a, inner), white);
      wakes.triangle(point(b, radius), point(b, inner), point(a, inner), white);
    }
  }
  const sparkles = glints.mesh(root, false), foam = wakes.mesh(root, false);
  const shinePos = sparkles.geometry.attributes.position;
  const shineColor = sparkles.geometry.attributes.color;
  const glintBase = new Float32Array(shineColor.array);
  const foamColor = foam.geometry.attributes.color;
  const warm = new T.Color('#ffd98a'), deep = new T.Color('#385b62'), pale = new T.Color('#d6e3cf');
  const pool = new T.Color(), sky = new T.Color(), tint = new T.Color();
  return {
    paint(flow: number, level: number, stream: T.Color, stage: number, haze: T.Color) {
      activeFlow = flow;
      activeFoam = flow > 0.91;
      river.mesh.visible = sparkles.mesh.visible = flow > 0;
      drift = 0.021 * flow;
      const extent = waterExtent(flow, level);
      const dusk = clamp(stage - 5);
      pool.set('#ffffff').lerp(stream, 1).lerp(deep, 0.24 + 0.58 * dusk);
      sky.set('#ffffff').lerp(haze, 1).lerp(warm, dusk);
      for (let i = 0; i < order.length; i++) {
        const s = order[i], j = i * 3;
        pos.array[j] = s.center + extent * s.offset;
        pos.array[j + 1] = level;
        const reflection = (0.05 + 0.16 * s.far + 0.46 * dusk) * s.shine * (0.25 + 0.75 * s.ripple);
        tint.set('#ffffff').lerp(pool, 1).multiplyScalar(s.tone)
          .lerp(pale, s.shallows * (0.38 - 0.18 * dusk)).lerp(sky, reflection);
        pigment.array[j] = tint.r;
        pigment.array[j + 1] = tint.g;
        pigment.array[j + 2] = tint.b;
      }
      for (let j = surfaceCount; j < body.vertices.length; j += 3) {
        const u = clamp(body.vertices[j], -extent, extent);
        const x = end.center + u * (u < 0 ? end.left : end.right);
        const bottom = body.vertices[j + 1] < 0;
        pos.array[j] = x;
        pos.array[j + 1] = bottom ? Math.min(level, height(x, end.z)) : level;
        const tone = bottom ? 0.24 : 0.74;
        pigment.array[j] = pool.r * tone;
        pigment.array[j + 1] = pool.g * tone;
        pigment.array[j + 2] = pool.b * tone;
      }
      pos.needsUpdate = pigment.needsUpdate = true;
      for (let j = 0; j < glints.vertices.length; j += 3) {
        shinePos.array[j] = mix(centers[j / 3], glints.vertices[j], flow);
      }
      shinePos.needsUpdate = true;
      shineColor.array.set(glintBase);
      shineColor.needsUpdate = true;
      sparkles.mesh.position.y = level + 0.008;
      sparkles.material.color.set('#fff3d1').lerp(stream, 0.43).lerp(warm, dusk);
      foam.mesh.visible = activeFoam;
      foam.mesh.position.y = level + 0.012;
      foam.material.color.set('#ffffff').lerp(pool, 1).lerp(pale, 0.62 * clamp((flow - 0.91) / 0.09));
      foamColor.array.fill(1);
      foamColor.needsUpdate = true;
    },
    shimmer(t: number) {
      if (activeFlow <= 0) {
        sparkles.mesh.position.z = 0;
        return;
      }
      sparkles.mesh.position.z = drift * Math.sin(1.25 * t);
      for (let i = 0; i < glintZ.length; i++) {
        const pulse = 0.72 + 0.28 * Math.sin(1.85 * t - glintZ[i] * 1.15 + glintPhase[i]);
        const base = i * 9;
        for (let k = 0; k < 9; k++) shineColor.array[base + k] = glintBase[base + k] * pulse;
      }
      shineColor.needsUpdate = true;
      if (activeFoam) {
        for (let s = 0; s < stonePhases.length; s++) {
          const phase = stonePhases[s];
          for (let seg = 0; seg < 5; seg++) {
            // Subtle highlight rolling downstream along each wet rock's crescent.
            const roll = 0.68 + 0.32 * Math.sin(2.3 * t - seg * 0.78 + phase);
            const base = (s * 5 + seg) * 18;
            for (let k = 0; k < 18; k++) foamColor.array[base + k] = roll;
          }
        }
        foamColor.needsUpdate = true;
      }
    },
  };
}
