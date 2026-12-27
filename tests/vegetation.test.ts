import { expect, it } from 'vitest';
import * as T from 'three';
import { tree } from '../src/scene/landmarks';
import { land, planting } from '../src/scene/land';
import { bend, radius, height } from '../src/scene/terrain';
import { stages } from '../src/scene/stages';

it('keeps buds separate from leaves through Open Sky in both directions', () => {
  const root = new T.Scene();
  const paint = tree(root);
  const leaves = root.children.slice(0, -2);
  const tips = root.children.at(-1)!;
  for (const stage of [...stages, ...stages.slice().reverse()]) {
    paint(stage.crown, new T.Color(stage.leaf));
    expect(leaves.every((m) => m.visible === stage.crown > 0.15)).toBe(true);
    expect(tips.visible).toBe(stage.crown > 0 && stage.crown <= 0.15);
  }
});

it('keeps seeded plants on surveyed ground clear of the channel, foundations and track', () => {
  const species = new Set();
  for (let i = 0; i < 3000; i++) {
    const x = (i % 60) * 0.31 - 9;
    const z = Math.floor(i / 60) * 0.21 - 5;
    const bank = Math.abs(x - bend(z)) / radius(z, Math.sign(x - bend(z)));
    const site = planting(x, z, bank, 0.18, i);
    if (!site) continue;
    expect(site.y).toBe(height(x, z));
    expect(bank).toBeGreaterThan(1);
    expect(Math.abs(z - 4)).toBeGreaterThan(0.5);
    expect(x < -1.8 && z > -3.6 && z < 0.6).toBe(false);
    expect(x > -5.6 && x < -1.5 && z > 0.6 && z < 3.4).toBe(false);
    species.add(site.species);
  }
  expect(species.size).toBe(4);
});

it('rebuilds identical geometry and keeps positions unchanged through a full rewind', () => {
  function make() {
    const scene = new T.Scene();
    const plot = land(scene);
    // The final three land meshes are the changing water surface, glints and wakes.
    const fixed = scene.children.slice(0, -3);
    const start = scene.children.length;
    const oak = tree(scene);
    const positions = () =>
      fixed
        .concat(scene.children.slice(start))
        .map((m) => (m as T.Mesh).geometry.attributes.position.array);
    return { plot, oak, positions };
  }
  const { plot, oak, positions } = make();
  const before = positions().map((a) => a.slice());
  const compare = (arrays: Float32Array[]) =>
    arrays.forEach((a, i) =>
      expect(Buffer.from(a.buffer).equals(Buffer.from(before[i].buffer))).toBe(true),
    );
  compare(make().positions());
  for (const i of [0, 1, 2, 3, 4, 5, 4, 3, 2, 1, 0]) {
    const s = stages[i],
      green = new T.Color(s.leaf);
    plot.paint(
      new T.Color(s.soil),
      green,
      s.cover,
      s.water,
      s.depth,
      new T.Color(s.stream),
      i + 1,
      new T.Color(s.haze),
    );
    oak(s.crown, green);
    compare(positions());
  }
});
