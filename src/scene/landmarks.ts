import * as T from 'three';
import { Batch, randomSequence, type XYZ } from './geometry';
import { height } from './land';
import { clamp } from './stages';

export function hall(root: T.Scene) {
  const rand = randomSequence(61);
  const building = new T.Group();
  root.add(building);
  const permanent = new Batch(),
    windows = new Batch();
  const metal = '#424949',
    bone = '#bdb6a3',
    wall = '#a39e90',
    dark = '#272e30';
  // The western service block survives as the caretaker outpost.
  permanent.box([-7.55, 1.29, -1.55], [2.38, 2.14, 3.84], wall);
  permanent.box([-7.55, 2.38, -1.55], [2.56, 0.2, 4.04], metal);
  permanent.box([-7.58, 0.54, -1.5], [2.52, 0.39, 4.03], '#66635b');
  for (let i = 0; i < 4; i++) {
    const x = -8.38 + i * 0.55;
    permanent.box([x, 1.58, 0.39], [0.46, 0.84, 0.12], dark);
    windows.box([x, 1.58, 0.46], [0.34, 0.62, 0.025], '#ffd98a');
    permanent.box([x, 1.58, 0.485], [0.38, 0.055, 0.035], metal);
  }
  for (let i = 0; i < 6; i++) {
    permanent.box([-8.76, 1.53, -3 + i * 0.55], [0.13, 1.8, 0.21], bone);
    permanent.box([-8.35 + i * 0.34, 2.62, -2.5], [0.27, 0.35, 1.18], wall);
  }
  permanent.box([-7, 2.99, -2.8], [0.09, 1.5, 0.09], metal);
  permanent.box([-6.86, 3.65, -2.8], [0.36, 0.18, 0.28], metal);
  permanent.box([-7.38, 2.96, -2.8], [0.1, 1.1, 0.1], metal);
  const shell = permanent.mesh(building, true, 'concrete');
  const lamps = windows.mesh(building, false);
  const bays = Array.from({ length: 5 }, (_, i) => {
    const wing = new Batch();
    const x = -5.92 + i * 0.92;
    const high = [3.35, 3.72, 2.87, 2.12, 2.49][i];
    wing.box([0, high * 0.44, -1.5], [0.9, high * 0.87, 3.56], dark);
    for (const side of [-1, 1]) {
      wing.box([side * 0.42, high * 0.5, 0.31], [0.13, high, 0.26], bone);
      wing.box([side * 0.42, high * 0.5, -3.32], [0.13, high, 0.17], metal);
    }
    for (let j = 0; j < 3; j++) {
      wing.box([0, high * (0.12 + 0.32 * j), 0.32], [0.83, 0.11, 0.15], metal);
      if ((i + j) % 3 !== 0)
        wing.box([0.085, high * (0.25 + 0.32 * j), 0.38], [0.57, high * 0.22, 0.12], wall);
    }
    for (let j = 0; j < 4; j++)
      wing.box([0.47, high * 0.43, -2.96 + j * 0.87], [0.09, high * 0.82, 0.52], wall);
    wing.box([0, high, -1.45], [0.99, 0.14, 3.96], metal);
    if (i !== 2) {
      wing.box([0, high + 0.1, -1.9], [0.87, 0.12, 2.8], bone);
      for (let j = 0; j < 4; j++)
        wing.box([0, high + 0.22, -2.8 + j * 0.33], [0.68, 0.16, 0.2], wall);
    }
    const part = wing.mesh(building, true, 'concrete').mesh;
    part.position.set(x, 0.33, 0);
    return part;
  });
  const rubble = new Batch();
  for (let i = 0; i < 54; i++) {
    const x = -8.8 + rand() * 6,
      z = 0.95 + rand() * 2.45;
    rubble.box(
      [x, height(x, z) + 0.06, z],
      [0.12 + rand() * 0.51, 0.1 + rand() * 0.28, 0.18 + rand() * 0.28],
      i % 2 ? wall : metal,
      rand() * 1.4,
    );
  }
  rubble.box([-4.17, 0.37, -1.5], [4.36, 0.21, 3.85], '#837e72');
  const debris = rubble.mesh(building, true, 'stone').mesh;

  // Open, flared shell lying on its side. The mouth faces the camera.
  const tower = new Batch();
  const rings: XYZ[] = [
    [-4.55, 1.12, 2.25],
    [-4.3, 1.12, 2.08],
    [-3.44, 1.06, 1.49],
    [-2.45, 1.03, 0.81],
    [-2.31, 1.03, 0.71],
  ];
  const radii = [1.04, 1.01, 0.69, 0.86, 0.91];
  for (let i = 1; i < rings.length; i++) {
    tower.rod(
      rings[i - 1],
      rings[i],
      radii[i - 1],
      i === 1 || i === 4 ? metal : '#a8a18d',
      radii[i],
      true,
      14,
    );
  }
  tower.rod(rings[2], rings[3], 0.66, dark, 0.79, false, 14);
  tower.rod(rings[0], rings[1], 0.96, '#242322', 0.94, false, 14);
  const fallen = tower.mesh(building, true, 'concrete').mesh;
  return {
    hitMeshes: [shell.mesh, fallen, ...bays],
    paint(remaining: number, lit: number) {
      bays.forEach((mesh, i) => {
        const part = clamp(remaining - i);
        mesh.scale.y = Math.max(0.001, part);
        mesh.visible = part > 0;
      });
      debris.scale.y = 0.35 + (0.65 * remaining) / 5;
      fallen.position.y = -0.24 * (1 - remaining / 5);
      lamps.material.color.set('#ffd98a').multiplyScalar(lit * 1.12);
      lamps.mesh.visible = lit > 0;
    },
  };
}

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
