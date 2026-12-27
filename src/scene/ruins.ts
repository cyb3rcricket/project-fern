import * as T from 'three';
import { Batch, randomSequence, type XYZ } from './geometry';
import { height } from './terrain';
import { clamp } from './stages';

export const firstBay = -5.92;
export const bayWidth = 0.92;

function pickable(object: T.Object3D) {
  const { x, y, z } = object.scale;
  return object.visible && x !== 0 && y !== 0 && z !== 0;
}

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
  // Heavy debris by the service block stays. Broken flooring travels with its bay.
  for (let i = 0; i < 19; i++) {
    const x = -8.7 + rand() * 3.2,
      z = 0.74 + rand() * 1.9;
    permanent.box(
      [x, height(x, z) + 0.05, z],
      [0.2 + rand() * 0.45, 0.12 + rand() * 0.24, 0.24],
      i % 2 ? wall : metal,
      rand() * 3,
    );
  }
  permanent.box([-7.57, 2.51, -0.54], [1.74, 0.13, 0.64], metal);
  for (let i = 0; i < 9; i++)
    permanent.box([-8.3 + 0.18 * i, 2.6, -0.54], [0.09, 0.09, 0.58], wall);
  const shell = permanent.mesh(building, true, 'concrete');
  const lamps = windows.mesh(building, false);
  const bays = Array.from({ length: 5 }, (_, i) => {
    const wing = new Batch();
    const high = [3.35, 3.72, 2.87, 2.12, 2.49][i];
    const front = [3.2, 3.42, 1.83, 1.24, 2.22][i];
    wing.box([0, 0, -1.5], [0.918, 0.28, 3.88], '#837e72');
    wing.box([0, high / 2, -3.29], [0.9, high, 0.18], wall);
    for (const side of [-1, 1]) {
      const x = side * 0.39;
      wing.box([x, front / 2, 0.29], [0.13, front, 0.21], bone);
      wing.box([x, high / 2, -1.7], [0.13, high, 0.17], metal);
      wing.box([x, high, -2.53], [0.13, 0.15, 1.81], metal);
      wing.rod([x, high, -1.7], [x, front, 0.29], 0.084, metal, 0.084, false, 4);
    }
    wing.box([0, front, 0.29], [0.92, 0.15, 0.19], bone);
    wing.box([0, high + 0.1, -2.5], [0.91, 0.16, 1.74], bone);
    const rust = '#895e45';
    wing.box([0, high - 0.08, -1.7], [0.9, 0.15, 0.17], rust);
    for (const z of [-2.88, -2.29]) {
      wing.box([0, high + 0.19, z], [0.86, 0.07, 0.08], wall);
      wing.box([0, high * 0.39, z], [0.87, high * 0.78, 0.36], '#706f63');
    }
    // Torn roof sheets and the exposed braces under the missing panels.
    const drop = (high - front) / 1.99;
    for (const side of [-1, 1]) {
      const x = 0.39 * side;
      wing.rod([x, high - 0.8, -1.7], [x, high - drop * 0.55, -1.15], 0.05, rust, 0.05);
      const end = -1.7 + [1.53, 0.71, 0.12, 0.05, 0.82][i] + side * 0.11;
      if (end > -1.7) {
        wing.primitive(
          new T.BoxGeometry(),
          [side * 0.21, high + 0.08 - (drop * (end + 1.7)) / 2, (end - 1.7) / 2],
          [0.41, 0.1, (end + 1.7) * Math.hypot(1, drop)],
          wall,
          0,
          new T.Vector3(0, 1, drop).normalize(),
        );
      }
    }
    wing.rod([0.38, high - 0.1, -1.7], [0.38, 0.22, -3.22], 0.054, bone, 0.054);
    if (i === 1 || i === 4) {
      wing.rod([-0.29, front, 0.39], [-0.19, front - 0.49, 0.43], 0.034, rust);
      wing.rod([-0.19, front - 0.49, 0.43], [0.32, front, 0.39], 0.023, rust);
    }
    // Stacked drives with recessed slots. One cabinet lies on its back.
    const tipped = i === 3;
    function rack(y: number, z: number, w: number, h: number, depth: number, color: string) {
      if (tipped) wing.box([0, 0.51 + z, 0.24 - y], [w, depth, h], color);
      else wing.box([0, 0.14 + y, z - 0.23], [w, h, depth], color);
    }
    rack(1.08, 0, 0.66, 2.16, 0.71, dark);
    for (let j = 0; j < 8; j++) {
      if (j === 5 && i % 2 === 0) continue;
      const y = 0.19 + j * 0.25;
      rack(y, 0.37, 0.56, 0.17, 0.07, '#555c59');
      rack(y, 0.41, 0.43, 0.074, 0.025, '#161d20');
      rack(y, 0.43, 0.26, 0.032, 0.024, bone);
    }
    if (!tipped) {
      for (const side of [-1, 1]) wing.box([side * 0.3, 1.22, 0.14], [0.04, 2.15, 0.06], wall);
    }
    for (let j = 0; j < 6; j++)
      wing.stone(
        [rand() * 0.58 - 0.29, 0.16, rand() * 0.24 + 0.23],
        [0.16, rand() * 0.17 + 0.05, 0.15],
        j % 2 ? bone : metal,
        rand() * 3,
      );
    const part = wing.mesh(building, true, 'concrete').mesh;
    part.position.set(firstBay + i * bayWidth, 0.33, 0);
    return part;
  });
  const fallen = coolingTower().mesh(building, true, 'concrete').mesh;
  return {
    // Raycaster does not walk up the hierarchy to check parent visibility.
    get hitMeshes() {
      return pickable(root) && pickable(building)
        ? [shell.mesh, fallen, ...bays, lamps.mesh].filter(pickable)
        : [];
    },
    paint(remaining: number, lit: number) {
      bays.forEach((mesh, i) => {
        const part = clamp(remaining - i);
        mesh.scale.y = part;
        mesh.visible = part > 0;
      });
      fallen.position.y = -0.24 * (1 - remaining / 5);
      lamps.material.color.set('#ffd98a').multiplyScalar(lit * 1.12);
      lamps.mesh.visible = lit > 0;
    },
  };
}

// Paired skins meet only at the two lips. The worn mouth leans back a little.
function coolingTower() {
  const tower = new Batch();
  const profile = [
    [0, 1.04],
    [0.06, 1.04],
    [0.09, 0.96],
    [0.26, 0.7],
    [0.49, 0.56],
    [0.68, 0.61],
    [0.94, 0.85],
    [0.95, 0.91],
    [1, 0.91],
  ];
  const facets = 20;
  function point(i: number, j: number, inner: boolean): XYZ {
    const [t, radius] = profile[i];
    const angle = (j * 2 * Math.PI) / facets;
    const chipped = i < 2 && (j === 4 || j === 12);
    const r = radius - (inner ? 0.14 : 0) - (chipped ? 0.09 : 0);
    const u = Math.cos(angle) * r,
      v = Math.sin(angle) * r;
    return [
      -4.55 + 2.24 * t + (0.77 - 0.2 * t) * u,
      1.12 - 0.09 * t + v,
      2.25 - 1.54 * t + 0.71 * u - 0.22 * v,
    ];
  }
  function quad(a: XYZ, b: XYZ, c: XYZ, d: XYZ, tint: string) {
    const color = new T.Color(tint);
    tower.triangle(a, b, c, color);
    tower.triangle(c, d, a, color);
  }
  for (let j = 0; j < facets; j++) {
    if (j % 4 === 0) {
      for (let i = 3; i <= 6; i++)
        tower.rod(point(i - 1, j, false), point(i, j, false), 0.026, '#928974', 0.026, true, 4);
    }
    for (let i = 0; i < profile.length; i++) {
      const p = (k: number, inner = false) => point(k, j, inner);
      const q = (k: number, inner = false) => point(k, j + 1, inner);
      if (i === 0 || i === profile.length - 1) quad(p(i), q(i), q(i, true), p(i, true), '#ded0af');
      if (i === 0) continue;
      quad(p(i - 1), q(i - 1), q(i), p(i), i === 2 || i === 7 ? '#686153' : '#bdb39d');
      quad(p(i - 1, true), p(i, true), q(i, true), q(i - 1, true), i < 3 ? '#534e46' : '#28292a');
    }
  }
  return tower;
}
