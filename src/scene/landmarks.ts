import * as T from 'three';
import { Batch, randomSequence, type XYZ } from './geometry';
import { height } from './land';
import { clamp } from './stages';

export function tree(root: T.Scene) {
  const trunk = new Batch(),
    rand = randomSequence(318);
  const base = height(6.64, -1.24) - 0.15;
  const center: XYZ = [6.64, base, -1.24];
  const fork: XYZ = [6.43, base + 1.58, -1.19];
  const bark = '#4a4036';
  trunk.rod(center, [6.7, base + 0.84, -1.22], 0.225, bark, 0.16);
  trunk.rod([6.7, base + 0.84, -1.22], fork, 0.169, bark, 0.13);
  const crowns: ReturnType<Batch['mesh']>[] = [];
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4,
      r = i === 0 ? 0.15 : 1 + rand() * 0.58;
    const x = 6.4 + Math.cos(a) * r,
      z = -1.2 + Math.sin(a) * r * 0.72;
    const y = base + 3.93 - r * 0.65 + rand() * 0.42;
    const elbow: XYZ = [6.39 + (x - 6.4) * 0.56, y - 0.87, z * 0.7 - 0.36];
    trunk.rod(fork, elbow, 0.099, bark, 0.057);
    trunk.rod(elbow, [x, y, z], 0.06, bark, 0.022);
    const cluster = new Batch();
    for (let j = 0; j < 5; j++) {
      const dx = rand() * 1.28 - 0.64,
        dz = rand() - 0.5,
        dy = rand() * 0.62 - 0.14;
      const twig: XYZ = [x + dx, y + dy + 0.22, z + dz];
      trunk.rod([x, y - 0.15, z], twig, 0.025, bark, 0.012);
      trunk.rod(twig, [x + dx * 1.22, y + dy + 0.41, z + dz * 1.12], 0.012, bark, 0.004);
      cluster.stone([dx, dy, dz], [0.69, 0.62, 0.72], j % 2 ? '#bfcd91' : '#ffffff', a, 1);
    }
    const crown = cluster.mesh(root, true, 'moss');
    crown.mesh.position.set(x, y, z);
    crowns.push(crown);
  }
  trunk.mesh(root, true, 'bark');
  const bud = new T.Color('#a3956e');
  return (scale: number, green: T.Color) => {
    crowns.forEach(({ mesh, material }, i) => {
      mesh.visible = scale > 0;
      mesh.scale.set(scale, scale, scale);
      material.color
        .set('#ffffff')
        .lerp(bud, 1)
        .lerp(green, clamp(scale * 2))
        .multiplyScalar(0.92 + (i % 3) * 0.18);
    });
  };
}
export { hall } from './ruins';
