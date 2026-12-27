import { Batch, randomSequence, type XYZ } from './geometry';
import { clamp, mix, stages } from './stages';
import * as T from 'three';

const { sin, cos, exp, abs } = Math;
export const bend = (z: number) => 0.37 + 0.64 * sin(z * 0.92 + 0.4) - 0.14 * z;
export const width = (z: number) => 1.13 + 0.15 * sin(z * 1.7) + 0.041 * z;
const halfLength = 5.5;
const steps = 60;
const halfColumns = 30;
const thread = stages[1].water;
const profile = [0, 0.14, thread, 0.53, 0.74, 0.89, 1, 1.16, 1.37];

export function radius(z: number, side: number) {
  // Stagger the two shores, leaving the surveyed channel center untouched.
  return width(z) * (1 + 0.085 * sin(4.1 * z + side) + 0.04 * sin(8 * z - side));
}

function elevation(x: number, z: number, u: number) {
  if (u <= thread) return mix(stages[0].depth, stages[1].depth, u / thread);
  if (u <= 1) return mix(stages[1].depth, stages[2].depth, (u - thread) / (1 - thread));
  if (u <= 1.16) return stages[2].depth + (u - 1) * 0.75;
  const hill = 1.92 * exp(-((x - 6.9) ** 2 / 11 + (z + 1.5) ** 2 / 12));
  const rough = 0.14 * sin(x * 1.8 + z) * cos(z * 1.52) + 0.08 * cos(x * 4.7 - z * 1.2);
  const shelf = 0.22 + rough + hill + 0.28 * clamp(-z / halfLength);
  // Low broken ledges, fading away before the hall, bot track and hilltop.
  const relief = 0.13 * sin(3.2 * z + x) + 0.055 * cos(6 * x - 4 * z);
  const bank = clamp((2.9 - u) / 1.5) * clamp((abs(z - 4) - 0.3) * 3);
  const ground = mix(0.05, shelf + bank * relief, clamp((u - 1.16) / 0.3));
  // Packed ground under the existing plinth and the two ends of the shell.
  const pad = clamp(Math.min(x + 9.45, -1.47 - x, z + 4.08, 1.04 - z) * 2);
  const shell = clamp(Math.min(x + 5.2, -1.8 - x, z - 0.1, 2.9 - z) * 2);
  return Math.max(ground, 0.35 * pad, 0.21 * shell);
}

// A single tessellation owns the cut edge, channel, ground and object contacts.
function buildRows() {
  const rand = randomSequence(42);
  return Array.from({ length: steps + 1 }, (_, j) => {
    const z = (j / steps * 2 - 1) * halfLength;
    const edge = 10 - 0.55 * Math.pow(z / halfLength, 6);
    return Array.from({ length: halfColumns * 2 + 1 }, (_, i): XYZ => {
      const k = abs(i - halfColumns), side = i < halfColumns ? -1 : 1;
      const r = radius(z, side), center = bend(z);
      const last = profile.length - 1;
      const u = k <= last ? profile[k] : mix(profile[last], (edge - side * center) / r,
        (k - last + (k === halfColumns ? 0 : (rand() - 0.5) * 0.48)) / (halfColumns - last));
      const x = center + side * r * u;
      return [x, elevation(x, z, u), z];
    });
  });
}

export const rows = buildRows();

// Intersect the exact two triangles used by land(), including the diagonal
// from the previous row's left point to this row's right point.
export function height(x: number, z: number) {
  const row = clamp((z + halfLength) / (halfLength * 2)) * steps;
  const j = Math.min(steps - 1, Math.floor(row)), t = row - j;
  const a = rows[j], b = rows[j + 1];
  let lo = 0, hi = a.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (mix(a[mid][0], b[mid][0], t) < x) lo = mid;
    else hi = mid;
  }
  const diagonal = mix(a[lo][0], b[hi][0], t);
  const edge = x <= diagonal ? lo : hi;
  const extent = mix(a[edge][0], b[edge][0], t) - diagonal;
  const fraction = abs(extent) < 1e-9 ? 0 : clamp((x - diagonal) / extent);
  return mix(mix(a[lo][1], b[hi][1], t), mix(a[edge][1], b[edge][1], t), fraction);
}

export const sections = rows.map(row => {
  const z = row[0][2];
  return { z, center: bend(z), left: radius(z, -1), right: radius(z, 1) };
});

export function layers([x, y, z]: XYZ): XYZ[] {
  const wave = 0.07 * sin(x * 1.35 - z) + 0.048 * sin(3 * z + 2.8 * x);
  const bottom = -1.38 + 0.035 * sin(x * 2 + z);
  // Each boundary is shared by adjacent strata. Keep a soil lip even under
  // the deepest part of the channel.
  const seam = -0.69 + wave;
  return [[x, y, z], [x, mix(y, seam, 0.23), z], [x, seam, z],
    [x * 0.993, seam - 0.075 - 0.04 * sin(x + z), z * 0.994],
    [x * 0.982, -1.08 + wave * 0.55 + 0.05 * cos(x - z), z * 0.986],
    [x * 0.974, bottom, z * 0.979]];
}

export function cutaway() {
  const cut = new Batch();
  const rim = [...rows[0], ...rows.slice(1).map(row => row.at(-1)!),
    ...rows.at(-1)!.slice(0, -1).reverse(), ...rows.slice(1, -1).reverse().map(row => row[0])];
  const edges = rim.map(layers);
  const palette = ['#786452', '#5c4c41', '#90755c', '#463b35', '#302d2c'];
  edges.forEach((left, i) => {
    const right = edges[(i + 1) % edges.length];
    const [x, , z] = left[0];
    palette.forEach((tint, k) => {
      const c = new T.Color(tint).multiplyScalar(1 + 0.14 * sin(3 * x + z + k));
      cut.triangle(left[k], right[k], right[k + 1], c);
      cut.triangle(left[k], right[k + 1], left[k + 1], c);
    });
  });
  return cut;
}

export function shoreStones() {
  const rand = randomSequence(281);
  const stones = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const anchor = -4.9 + i * 1.07 + rand() * 0.47;
      for (let k = 0; k < 5; k++) {
        const z = anchor + (rand() - 0.5) * 0.72;
        const u = k === 0 ? 0.78 + 0.12 * rand() : 0.91 + rand() * 0.62;
        const x = bend(z) + side * u * radius(z, side);
        const size = k === 0 ? 0.21 + rand() * 0.1 : 0.075 + rand() ** 2 * 0.21;
        if (abs(z - 4) < 0.32 + size || abs(z) + size > 5.45) continue;
        if ((x < -1.8 && z < 0.65) || (x < -1.45 && z > 0 && z < 3.35)) continue;
        stones.push({ x, z, y: height(x, z), size, side, turn: rand() * 1.6, u });
      }
    }
  }
  return stones;
}
