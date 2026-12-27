import * as T from 'three';
import { Batch, randomSequence, type XYZ } from './geometry';
import { clamp, mix, sampleStage } from './stages';
import { surfaceTone } from './materials';

import { bend, width, radius, height, rows, cutaway, shoreStones } from './terrain';
import { firstBay, bayWidth } from './ruins';
import { water } from './water';
export { bend, height } from './terrain';

const { sin, cos, exp, abs } = Math;

export function planting(x: number, z: number, bank: number, r: number, seed: number) {
  if (
    bank < 1.32 ||
    Math.abs(z - 4) < 0.56 ||
    (x < -1.6 && z > -3.8 && z < 0.86) ||
    (x > -5.8 && x < -1.25 && z >= 0.45 && z < 3.5)
  )
    return;
  const y = height(x, z);
  const slope = Math.abs(height(x + 0.15, z) - height(x - 0.15, z)) / 0.3;
  const moisture = clamp((2.8 - bank) / 1.5);
  const weight = clamp(
    0.21 +
      (bank - 1.4) * 0.089 -
      0.16 * moisture +
      0.12 * sin(2 * x + z) +
      0.09 * cos(3 * z - x) +
      slope * 0.08,
    0.02,
    0.94,
  );
  const group = Math.floor(weight * 9);
  const species =
    moisture > 0.8 && seed % 3 === 0
      ? 'reed'
      : group < 2 || seed % 4 === 0
        ? 'moss'
        : group >= 5 && seed % 7 === 0
          ? 'flower'
          : 'grass';
  return { x, y, z, r, group, species, moisture, slope };
}

export function land(root: T.Scene) {
  const rand = randomSequence(42);
  const soil = new Batch(),
    cut = cutaway(),
    rocks = new Batch(),
    bed = new Batch();
  const coverWeights: number[] = [];
  const damp: number[] = [];
  const contactBay: number[] = [];
  const canopyShade: number[] = [];
  function face(a: XYZ, b: XYZ, c: XYZ) {
    const x = (a[0] + b[0] + c[0]) / 3,
      z = (a[2] + b[2] + c[2]) / 3;
    const dx = x - bend(z);
    const bank = abs(dx) / radius(z, Math.sign(dx));
    const contact = x < -2.6 && x > -9.1 && z < 1 && z > -3.7;
    const shadow =
      1 -
      0.49 * exp(-((x - 6.67) ** 2 / 2 + (z + 1.32) ** 2 / 1.1)) -
      0.32 * exp(-((x + 3.5) ** 2 / 3 + (z - 1.6) ** 2 / 1.25));
    const wash = 0.96 + 0.13 * cos(1.6 * x + z) + 0.09 * sin(3 * z - x);
    const tone = shadow * (wash + (rand() - 0.5) * 0.12);
    if (bank < 1.06) {
      bed.triangle(a, b, c, new T.Color('#ac9f89').multiplyScalar(tone * (1 - 0.41 * bank)));
    } else {
      const bay = Math.round((x - firstBay) / bayWidth);
      contactBay.push(contact && bay >= 0 ? bay : -1);
      soil.triangle(a, b, c, new T.Color().multiplyScalar(contact && bay < 0 ? tone * 0.53 : tone));
      canopyShade.push(exp(-((x - 5.45) ** 2 / 5.5 + (z + 1.2) ** 2 / 2.1)));
      damp.push(clamp((1.7 - bank) / 0.64));
      coverWeights.push(
        clamp(
          (bank - 1.03) * 0.104 + rand() * 0.28 - 0.055 + 0.06 * sin(x * 2 + z * 3),
          0.02,
          0.96,
        ),
      );
    }
  }
  for (let j = 1; j < rows.length; j++) {
    const a = rows[j - 1],
      b = rows[j];
    for (let i = 1; i < a.length; i++) {
      face(a[i - 1], b[i - 1], b[i]);
      face(a[i - 1], b[i], a[i]);
    }
  }
  // Broken, branching seams in the silt sit just above the sampled mesh.
  const cracks = randomSequence(51);
  const crack = (x: number, z: number): XYZ => [x, height(x, z) + 0.006, z];
  const seam = new T.Color('#51463b');
  for (let i = 0; i < 88; i++) {
    let z = cracks() * 10.25 - 5.38;
    let x = bend(z) + (cracks() - 0.5) * width(z) * 1.5;
    for (let n = 0; n < 4; n++) {
      const a = crack(x, z);
      const next = z + 0.07 + cracks() * 0.085;
      x = mix(x, bend(next), 0.13) + 0.22 * (cracks() - 0.5);
      bed.triangle(a, crack(a[0] + 0.022, z), crack(x, next), seam);
      if (n === 1)
        bed.triangle(
          crack(x, next),
          crack(x + 0.01, next + 0.02),
          crack(x + 0.16, next + 0.06),
          seam,
        );
      z = next;
    }
  }
  const stones = shoreStones();
  stones.forEach(({ x, y, z, size, turn }, i) => {
    rocks.stone(
      [x, y, z],
      [size * 1.22, size * 0.68, size],
      ['#8b8172', '#776d63', '#ada18b', '#625f56'][i % 4],
      turn,
    );
  });
  const grass = Array.from({ length: 9 }, () => new Batch());
  const swayGroups: { start: number; end: number; phase: number; amp: number }[][] = Array.from(
    { length: 9 },
    () => [],
  );
  for (let i = 0; i < 1500; i++) {
    const z = rand() * 10.35 - 5.15,
      sign = rand() < 0.5 ? -1 : 1;
    const d = 1.14 + rand() ** 1.7 * 7.8,
      x = bend(z) + sign * d * radius(z, sign);
    if (abs(x) > 9.37 || (z > 3.66 && z < 4.4)) continue;
    const y = height(x, z);
    if (i % 5 === 0) {
      const s = 0.045 + rand() ** 3 * 0.36;
      rocks.stone(
        [x, y - 0.03, z],
        [s * 1.45, s * 0.78, s],
        ['#6e6a63', '#aaa18d', '#837e73'][i % 3],
        x,
      );
    } else {
      // Preserve the original sample stream, including discarded sites, so rocks stay fixed.
      const seed = rand(),
        r = 0.08 + rand() * 0.21;
      const tint = rand() < 0.5 ? '#cbd6a1' : '#ffffff';
      const blades = [rand(), rand(), rand()];
      const site = planting(x, z, d, r, i);
      if (!site) continue;
      const patch = grass[site.group];
      if (site.species === 'moss') {
        patch.stone([x, y - 0.035, z], [r * 1.25, r * 0.52, r], tint, seed * 6);
        continue;
      }
      // Stable per-cluster phase offset shared with the valley breeze.
      const phase = x * 0.55 + z * 0.42 + seed * 0.9;
      for (let f = -1; f <= 1; f++) {
        const h = r * (0.5 + blades[f + 1] * 0.62) * (site.species === 'reed' ? 1.85 : 1);
        const tip: XYZ = [x + f * r * 0.55, y + h, z - 0.05];
        const tipStart = patch.vertices.length + 6;
        patch.triangle(
          [x - 0.035, y - 0.04, z],
          [x + 0.045, y - 0.04, z + 0.03],
          tip,
          new T.Color(tint),
        );
        if (site.species === 'flower' && f === 0)
          patch.stone(tip, [0.065, 0.043, 0.068], '#ffe490');
        swayGroups[site.group].push({
          start: tipStart,
          end: patch.vertices.length,
          phase,
          amp: h * (site.species === 'reed' ? 0.17 : 0.13),
        });
      }
    }
  }
  const strip = new Batch();
  for (let i = 0; i < 45; i++) {
    const x = -9.5 + i * 0.43;
    if (abs(x - bend(4)) < 1.7) continue;
    strip.box([x, height(x, 4) + 0.01, 4], [0.41, 0.05, 0.47], '#a6967c', 0.06 * sin(i));
  }
  strip.mesh(root, true, 'stone');
  rocks.mesh(root, true, 'stone');
  const silt = bed.mesh(root, true, 'silt').geometry.attributes.color;
  const dry = silt.array.slice();
  cut.mesh(root, true, 'layer');
  const meadow = grass.map((g) => {
    const patch = g.mesh(root, true, 'moss');
    patch.material.transparent = true;
    return patch;
  });
  const meadowBase = meadow.map((p) => new Float32Array(p.geometry.attributes.position.array));
  const ground = soil.mesh(root).geometry.attributes.color;
  const tones = new Float32Array(soil.vertices.length / 3);
  for (let i = 0; i < tones.length; i++) {
    const j = i * 3,
      p = soil.vertices;
    tones[i] = surfaceTone('stone', p[j], p[j + 1], p[j + 2]) * soil.colors[j];
  }
  const channel = water(root, stones);
  for (const { material } of meadow) material.transparent = true;
  return {
    paint(
      ash: T.Color,
      green: T.Color,
      cover: number,
      flow: number,
      level: number,
      stream: T.Color,
      stage: number,
      haze: T.Color,
      remaining = sampleStage(stage).bays,
    ) {
      const canopy = clamp(stage - 4);
      coverWeights.forEach((weight, i) => {
        const m = clamp((cover - weight) * 8);
        const contact = contactBay[i] < 0 ? 1 : 1 - 0.47 * clamp(remaining - contactBay[i]);
        const shade = contact * (1 - 0.42 * damp[i] * flow) * (1 - 0.52 * canopyShade[i] * canopy);
        for (let j = i * 9; j < i * 9 + 9; j += 3) {
          const v = tones[j / 3] * shade;
          ground.array[j] = v * mix(ash.r, green.r, m);
          ground.array[j + 1] = v * mix(ash.g, green.g, m);
          ground.array[j + 2] = v * mix(ash.b, green.b, m);
        }
      });
      ground.needsUpdate = true;
      // Darken the narrow strip just above the rising waterline.
      for (let i = 0; i < dry.length; i += 3) {
        const wet = clamp(1 - (bed.vertices[i + 1] - level) / 0.13) * clamp(flow * 4);
        for (let j = i; j < i + 3; j++) silt.array[j] = dry[j] * (1 - 0.44 * wet);
      }
      silt.needsUpdate = true;
      meadow.forEach(({ mesh, material }, i) => {
        const f = clamp(cover * 9 - i);
        mesh.visible = f > 0;
        material.color
          .set('#8a857c')
          .lerp(green, f)
          .multiplyScalar(0.86 + 0.14 * (i % 3));
        material.opacity = f;
      });
      channel.paint(flow, level, stream, stage, haze);
    },
    shimmer: channel.shimmer,
    sway(t: number) {
      // Only blade tips and attached flower heads move; roots and moss stay fixed.
      for (let g = 0; g < meadow.length; g++) {
        const patch = meadow[g];
        if (!patch.mesh.visible) continue;
        const pos = patch.geometry.attributes.position;
        const base = meadowBase[g];
        const items = swayGroups[g];
        for (let i = 0; i < items.length; i++) {
          const { start, end, phase, amp } = items[i];
          const gust = sin(0.95 * t + phase) * 0.7 + sin(1.65 * t + phase * 1.45) * 0.3;
          const dx = amp * gust;
          const dz = amp * 0.35 * gust;
          for (let j = start; j < end; j += 3) {
            pos.array[j] = base[j] + dx;
            pos.array[j + 2] = base[j + 2] + dz;
          }
        }
        pos.needsUpdate = true;
      }
    },
  };
}
