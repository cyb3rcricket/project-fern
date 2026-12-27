import * as T from 'three';
import { Batch, type XYZ } from './geometry';
import { height } from './terrain';
import { clamp, stages } from './stages';
export { hall } from './ruins';

export function tree(root: T.Scene) {
  const wood = new Batch(),
    buds = new Batch();
  const x = 6.64,
    z = -1.24,
    y = height(x, z);
  const at = (dx: number, h: number, dz: number): XYZ => [x + dx, y + h, z + dz];
  const base = at(0, -0.09, 0),
    knee = at(-0.23, 0.83, 0.04),
    fork = at(0.05, 1.58, -0.05);
  const bark = '#504235';
  wood.rod(base, knee, 0.32, bark, 0.211);
  wood.rod(knee, fork, 0.22, bark, 0.178);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4;
    let prev = at(0, 0.29, 0);
    for (let j = 1; j <= 4; j++) {
      const X = x + Math.cos(a + j * 0.095) * j * 0.34,
        Z = z + Math.sin(a + j * 0.095) * j * 0.34;
      const end: XYZ = [X, height(X, Z) + 0.025 - 0.012 * j, Z];
      wood.rod(prev, end, 0.036 * (5 - j), bark, 0.036 * (4 - j) + 0.006);
      prev = end;
    }
  }
  const left = at(-0.94, 2.21, 0.06),
    right = at(0.79, 2.62, -0.12),
    leader = at(-0.26, 2.96, -0.23);
  wood.rod(fork, left, 0.15, bark, 0.092);
  wood.rod(fork, right, 0.14, bark, 0.088);
  wood.rod(fork, leader, 0.165, bark, 0.09);
  const limbs: [XYZ, XYZ, XYZ][] = [
    [left, at(-1.62, 2.46, 0.32), at(-2.01, 3.12, 0.25)],
    [left, at(-0.95, 3.16, 0.02), at(-1.38, 3.86, -0.18)],
    [leader, at(-0.57, 3.55, -0.46), at(-0.21, 4.35, -0.54)],
    [leader, at(0.33, 3.48, 0.45), at(0.84, 4.01, 0.41)],
    [right, at(1.59, 2.96, -0.18), at(1.91, 3.63, -0.32)],
    [right, at(1.04, 3.25, -0.72), at(0.97, 3.82, -1.1)],
    [fork, at(0.46, 2.26, 0.96), at(0.25, 3.08, 1.3)],
    [left, at(-0.94, 2.67, 1), at(-0.63, 3.26, 1.28)],
  ];
  const crownPhases: number[] = [];
  const crowns = limbs.map(([start, mid, end], i) => {
    wood.rod(start, mid, 0.092, bark, 0.054);
    wood.rod(mid, end, 0.056, bark, 0.018);
    const [X, Y, Z] = end;
    for (const side of [-1, 1]) {
      const tip: XYZ = [mid[0] + side * 0.52, mid[1] + 0.43, Z + side * 0.32];
      const twig: XYZ = [tip[0] + side * 0.14, tip[1] + 0.4, tip[2] - 0.1];
      wood.rod(mid, tip, 0.037, bark, 0.019);
      wood.rod(tip, twig, 0.02, bark, 0.006);
      wood.rod(tip, [tip[0] + side * 0.36, tip[1] + 0.14, tip[2]], 0.018, bark, 0.005);
      buds.stone(twig, [0.063, 0.098, 0.06], '#d8d78b', i);
    }
    buds.stone(end, [0.074, 0.11, 0.075], '#e2e698');
    const leaves = new Batch();
    leaves.stone([0, -0.31, 0], [1.08, 0.76, 0.96], '#91ada1', i, 1);
    leaves.stone([-0.21, 0.02, 0.06], [0.95, 0.76, 0.85], '#e2e997', i, 1);
    leaves.stone([0.46, -0.09, 0.24], [0.66, 0.54, 0.68], '#c6da96', i, 1);
    const crown = leaves.mesh(root, true, 'moss');
    crown.mesh.position.set(X, Y, Z);
    crownPhases.push(X * 0.55 + Z * 0.42 + i * 0.55);
    return crown;
  });
  wood.mesh(root, true, 'bark');
  const tips = buds.mesh(root, true, 'moss');
  tips.material.transparent = true;
  const paint = (scale: number, green: T.Color) => {
    const growth = clamp((scale - stages[3].crown) / (1 - stages[3].crown));
    tips.mesh.visible = scale > 0 && growth < 0.35;
    tips.material.opacity = clamp(scale / stages[3].crown) * (1 - clamp(growth / 0.35));
    crowns.forEach(({ mesh, material }, i) => {
      const size = Math.sqrt(growth) * (1 + 0.055 * (i % 3));
      mesh.visible = size > 0;
      mesh.scale.set(size, size, size);
      material.color.set('#ffffff').lerp(green, 1).multiplyScalar(1.4);
    });
  };
  return Object.assign(paint, {
    sway(t: number) {
      // Trunk, limbs, twigs and roots stay fixed; only mature leaf clusters sway.
      for (let i = 0; i < crowns.length; i++) {
        const { mesh } = crowns[i];
        if (!mesh.visible) {
          mesh.rotation.z = 0;
          mesh.rotation.x = 0;
          continue;
        }
        const phase = crownPhases[i];
        const gust = Math.sin(0.95 * t + phase) * 0.7 + Math.sin(1.65 * t + phase * 1.45) * 0.3;
        mesh.rotation.z = -0.026 * gust;
        mesh.rotation.x = 0.014 * Math.sin(0.85 * t + phase * 1.2);
      }
    },
  });
}
