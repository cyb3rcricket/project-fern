import * as T from 'three';
import { Batch, randomSequence, type XYZ } from './geometry';
import { clamp, mix } from './stages';
import { surfaceTone } from './materials';

const { sin, cos, exp, abs } = Math;
export const bend = (z: number) => 0.37 + 0.64 * sin(z * 0.92 + 0.4) - 0.14 * z;
const width = (z: number) => 1.13 + 0.15 * sin(z * 1.7) + 0.041 * z;
export function height(x: number, z: number) {
  const bank = abs(x - bend(z)) / width(z);
  const hill = 1.92 * exp(-((x - 6.9) ** 2 / 11 + (z + 1.5) ** 2 / 12));
  const rough = 0.14 * sin(x * 1.8 + z) * cos(z * 1.52) + 0.08 * cos(x * 4.7 - z * 1.2);
  return (
    -0.45 +
    0.21 * clamp(bank) +
    clamp((bank - 0.82) / 0.56) * (0.46 + rough + hill + 0.28 * clamp(-z / 5))
  );
}

export function land(root: T.Scene) {
  const rand = randomSequence(42);
  const soil = new Batch(),
    cut = new Batch(),
    rocks = new Batch(),
    bed = new Batch();
  const coverWeights: number[] = [];
  const damp: number[] = [];
  const canopyShade: number[] = [];
  const point = (u: number, z: number): XYZ => {
    const b = bend(z),
      w = width(z);
    const x =
      abs(u) <= 1
        ? b + u * w
        : mix(
            b + Math.sign(u) * w,
            Math.sign(u) * (10 - 0.55 * Math.pow(z / 5.5, 6)),
            (abs(u) - 1) / 9,
          );
    return [x, height(x, z), z];
  };
  function face(a: XYZ, b: XYZ, c: XYZ) {
    const x = (a[0] + b[0] + c[0]) / 3,
      z = (a[2] + b[2] + c[2]) / 3;
    const bank = abs(x - bend(z)) / width(z);
    const contact = x < -2.6 && x > -9.1 && z < 1 && z > -3.7;
    const shadow =
      1 -
      0.49 * exp(-((x - 6.67) ** 2 / 2 + (z + 1.32) ** 2 / 1.1)) -
      0.32 * exp(-((x + 3.5) ** 2 / 3 + (z - 1.6) ** 2 / 1.25));
    // One random sample per face as before, so the terrain seed stays intact.
    const wash = 0.96 + 0.13 * cos(1.6 * x + z) + 0.09 * sin(3 * z - x);
    const tone = shadow * (contact ? 0.53 : 1) * (wash + (rand() - 0.5) * 0.12);
    if (bank < 1.06) {
      bed.triangle(a, b, c, new T.Color('#ac9f89').multiplyScalar(tone * (1 - 0.41 * bank)));
    } else {
      soil.triangle(a, b, c, new T.Color().multiplyScalar(tone));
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
  function cliff(a: XYZ, b: XYZ) {
    for (const [y1, y2, color] of [
      [0, -0.55, '#64584a'],
      [-0.55, -1.08, '#433d39'],
      [-1.08, -1.38, '#302f30'],
    ] as const) {
      const edge = (p: XYZ, y: number): XYZ =>
        y === 0
          ? p
          : [p[0] * (1 + 0.018 * y), y + 0.046 * sin(p[0] * 3 + p[2]), p[2] * (1 + 0.014 * y)];
      const c = new T.Color(color).multiplyScalar(0.75 + rand() * 0.35);
      cut.triangle(edge(a, y1), edge(b, y1), edge(b, y2), c);
      cut.triangle(edge(a, y1), edge(b, y2), edge(a, y2), c);
    }
  }
  const rows: XYZ[][] = [];
  for (let j = 0; j <= 36; j++) {
    const row: XYZ[] = [];
    for (let i = 0; i <= 64; i++) {
      const u = i - 32;
      const t = abs(u) <= 4 ? u / 4 : Math.sign(u) * (1 + ((abs(u) - 4) * 9) / 28);
      row.push(
        point(
          t + (abs(u) > 5 && abs(u) < 32 ? (rand() - 0.5) * 0.19 : 0),
          -5.5 + (j * 11) / 36 + (j > 0 && j < 36 ? (rand() - 0.5) * 0.16 : 0),
        ),
      );
    }
    rows.push(row);
    if (!j) continue;
    const prev = rows[j - 1];
    cliff(prev[0], row[0]);
    cliff(row[64], prev[64]);
    for (let i = 1; i < row.length; i++) {
      face(prev[i - 1], row[i - 1], row[i]);
      face(prev[i - 1], row[i], prev[i]);
      if (j === 36) cliff(row[i - 1], row[i]);
    }
  }
  // Irregular fissures hug the dry bed. The rising water covers them.
  for (let i = 0; i < 95; i++) {
    let u = (rand() - 0.5) * 1.55,
      z = rand() * 10.5 - 5.45;
    for (let n = 0; n < 3; n++) {
      const a = point(u, z),
        b = point(u + 0.037, z);
      u = clamp(u + rand() * 0.5 - 0.25, -0.9, 0.9);
      z += rand() * 0.17;
      const c = point(u, z);
      for (const p of [a, b, c]) p[1] += 0.038;
      bed.triangle(a, b, c, new T.Color('#342d27'));
    }
  }
  const grass = Array.from({ length: 9 }, () => new Batch());
  for (let i = 0; i < 1500; i++) {
    const z = rand() * 10.35 - 5.15,
      sign = rand() < 0.5 ? -1 : 1;
    const d = 1.14 + rand() ** 1.7 * 7.8,
      x = bend(z) + sign * d * width(z);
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
      const k = Math.min(8, Math.floor((d - 1.14) * 0.93 + rand() * 1.6));
      const patch = grass[k],
        r = 0.08 + rand() * 0.21;
      const tint = rand() < 0.5 ? '#cbd6a1' : '#ffffff';
      if (i % 3 === 0) patch.stone([x, y - 0.04, z], [r * 1.5, r * 0.61, r], tint, x);
      for (let f = -1; f <= 1; f++) {
        patch.triangle(
          [x - 0.035, y - 0.04, z],
          [x + 0.045, y - 0.04, z + 0.03],
          [x + f * r * 0.55, y + r * (0.5 + rand() * 0.62), z - 0.05],
          new T.Color(tint),
        );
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
  bed.mesh(root, true, 'silt');
  cut.mesh(root, true, 'layer');
  const meadow = grass.map((g) => g.mesh(root, true, 'moss'));
  const ground = soil.mesh(root).geometry.attributes.color;
  const tones = new Float32Array(soil.vertices.length / 3);
  for (let i = 0; i < tones.length; i++) {
    const j = i * 3, p = soil.vertices;
    tones[i] = surfaceTone('stone', p[j], p[j + 1], p[j + 2]) * soil.colors[j];
  }
  const water = new Batch(),
    shines = new Batch();
  for (let i = 0; i < 66; i++) {
    const z = -5.5 + i / 6;
    const edge = (side: number, z: number): XYZ => [bend(z) + side * width(z) * 1.16, 0, z];
    const a = edge(-1, z),
      b = edge(1, z),
      c = edge(-1, z + 1 / 6),
      d = edge(1, z + 1 / 6);
    const color = new T.Color().multiplyScalar(0.82 + rand() * 0.18);
    water.triangle(a, c, b, color);
    water.triangle(b, c, d, color);
    shines.stone(
      [bend(z) + (rand() - 0.5) * width(z) * 1.58, 0.018, z],
      [0.05 + rand() * 0.18, 0.006, 0.033],
      '#ffffff',
    );
  }
  const river = water.mesh(root, false),
    sparkles = shines.mesh(root, false);
  const pos = river.geometry.attributes.position;
  const original = pos.array.slice();
  const waterTint = river.geometry.attributes.color;
  const horizonTint = new T.Color();
  const pool = new T.Color();
  const reflected = new T.Color('#ffd98a');
  const deep = new T.Color('#46656b');
  const highlights = new T.Color('#fff3d1');
  const shinePos = sparkles.geometry.attributes.position;
  const originalShine = shinePos.array.slice();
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
    ) {
      const canopy = clamp(stage - 4);
      coverWeights.forEach((weight, i) => {
        const m = clamp((cover - weight) * 8);
        const shade = (1 - 0.42 * damp[i] * flow) * (1 - 0.52 * canopyShade[i] * canopy);
        for (let j = i * 9; j < i * 9 + 9; j += 3) {
          const v = tones[j / 3] * shade;
          ground.array[j] = v * mix(ash.r, green.r, m);
          ground.array[j + 1] = v * mix(ash.g, green.g, m);
          ground.array[j + 2] = v * mix(ash.b, green.b, m);
        }
      });
      ground.needsUpdate = true;
      meadow.forEach(({ mesh, material }, i) => {
        const f = clamp(cover * 9 - i);
        mesh.visible = f > 0;
        material.color
          .set('#8a857c')
          .lerp(green, f)
          .multiplyScalar(0.86 + 0.14 * (i % 3));
        material.opacity = f;
      });
      for (const [attr, source] of [
        [pos, original],
        [shinePos, originalShine],
      ] as const) {
        for (let i = 0; i < source.length; i += 3)
          attr.array[i] = mix(bend(source[i + 2]), source[i], flow);
        attr.needsUpdate = true;
      }
      river.mesh.visible = sparkles.mesh.visible = flow > 0.01;
      river.mesh.position.y = sparkles.mesh.position.y = level;
      const dusk = clamp(stage - 5);
      // Use the existing strips. The far channel catches more of the sky,
      // while the nearer water and the shaded bank stay cool.
      pool.set('#ffffff').lerp(stream, 1).lerp(deep, 0.22 + 0.64 * dusk);
      horizonTint.set('#ffffff').lerp(haze, 1).lerp(reflected, dusk);
      for (let j = 0; j < original.length; j += 3) {
        const z = original[j + 2];
        const far = clamp((5.5 - z) / 11);
        const ripple = 0.5 + 0.5 * sin(13 * z + original[j]);
        const weight = far * (0.13 + 0.13 * dusk) + ripple * (0.04 + 0.06 * dusk);
        const tone = water.colors[j] * (original[j] < bend(z) ? 0.82 : 1);
        waterTint.array[j] = tone * mix(pool.r, horizonTint.r, weight);
        waterTint.array[j + 1] = tone * mix(pool.g, horizonTint.g, weight);
        waterTint.array[j + 2] = tone * mix(pool.b, horizonTint.b, weight);
      }
      waterTint.needsUpdate = true;
      sparkles.material.color.set('#ffffff').lerp(highlights, 1).lerp(stream, 0.38).lerp(reflected, dusk);
    },
    shimmer(t: number) {
      sparkles.mesh.position.x = 0.046 * sin(t * 1.7);
      sparkles.mesh.position.z = 0.048 * cos(t * 1.25);
      sparkles.mesh.scale.y = 1 + 0.8 * sin(2 * t);
    },
  };
}
