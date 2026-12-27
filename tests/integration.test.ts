import * as T from 'three';
import { land } from '../src/scene/land';
import { hall, tree } from '../src/scene/landmarks';
import { expect, it } from 'vitest';
import { sampleStage, stages, transition } from '../src/scene/stages';

const channels = [
  'water',
  'depth',
  'cover',
  'crown',
  'bays',
  'lights',
  'dust',
  'petals',
  'birds',
] as const;

it.each(stages.map((_, i) => i + 1))('samples exact stage %i and its boundaries', (stage) => {
  const frame = sampleStage(stage);
  expect(frame.t).toBe(0);
  expect(frame.a).toBe(stages[stage - 1]);
  expect(frame.b).toBe(frame.a);
  for (const key of channels) {
    expect(frame[key]).toBe(frame.a[key]);
    for (const delta of [-1e-8, 1e-8])
      expect(sampleStage(stage + delta)[key]).toBeCloseTo(frame[key], 6);
  }
});

it.each([1.5, 2.5, 3.5, 4.5, 5.5])('matches earned and reversed midpoint %f', (stage) => {
  const frame = sampleStage(stage);
  for (const direction of [-1, 1])
    expect(sampleStage(transition(stage - direction / 2, stage + direction / 2, 750))).toEqual(
      frame,
    );
  for (const key of channels) expect(frame[key]).toBeCloseTo((frame.a[key] + frame.b[key]) / 2);
  expect(frame.atmosphere).toBeGreaterThan(frame.t);
});

it('bounds all channels during a full round trip and handles invalid input', () => {
  for (const n of [NaN, -Infinity, 0, 7, Infinity])
    expect(sampleStage(n).stage).toBe(n > 6 ? 6 : 1);
  const frames = Array.from({ length: 501 }, (_, i) => sampleStage(1 + i / 100));
  for (const f of frames.reverse()) {
    expect(sampleStage(f.stage)).toEqual(f);
    expect(f.atmosphere).toBeGreaterThanOrEqual(0);
    expect(f.atmosphere).toBeLessThanOrEqual(1);
    for (const key of channels) {
      expect(f[key]).toBeGreaterThanOrEqual(Math.min(f.a[key], f.b[key]));
      expect(f[key]).toBeLessThanOrEqual(Math.max(f.a[key], f.b[key]));
    }
  }
});

it('reverses an earned change from its displayed position without jumping', () => {
  const middle = transition(4, 5, 600);
  expect(transition(middle, 4, 0)).toBe(middle);
  expect(transition(middle, 4, 750)).toBeLessThan(middle);
  expect(transition(middle, 4, 1500)).toBe(4);
});

it('restores visible surfaces and transforms at fixed ambient time', () => {
  const scene = new T.Scene();
  const ground = land(scene),
    ruin = hall(scene),
    oak = tree(scene);
  function render(stage: number) {
    const f = sampleStage(stage);
    const color = (a: string, b: string, t = f.t) => new T.Color(a).lerp(new T.Color(b), t);
    const leaf = color(f.a.leaf, f.b.leaf);
    ground.paint(
      color(f.a.soil, f.b.soil),
      leaf,
      f.cover,
      f.water,
      f.depth,
      color(f.a.stream, f.b.stream),
      stage,
      color(f.a.haze, f.b.haze, f.atmosphere),
      f.bays,
    );
    ground.shimmer(2);
    ruin.paint(f.bays, f.lights);
    oak(f.crown, leaf);
    const result: number[] = [];
    scene.traverse((obj) => {
      if (!(obj instanceof T.Mesh) || !obj.visible) return;
      result.push(
        obj.id,
        ...obj.position.toArray(),
        ...obj.scale.toArray(),
        obj.material.opacity,
        ...obj.material.color.toArray(),
      );
      for (const attr of ['position', 'color']) {
        const array = obj.geometry.attributes[attr].array;
        result.push(
          array.reduce((sum: number, n: number, i: number) => sum + n * (1 + (i % 31)), 0),
        );
      }
    });
    return result;
  }
  const forward = Array.from({ length: 11 }, (_, i) => render(1 + i / 2));
  for (let i = 10; i >= 0; i--) expect(render(1 + i / 2)).toEqual(forward[i]);
});
