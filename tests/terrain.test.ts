import { describe, expect, it } from 'vitest';
import * as T from 'three';
import type { XYZ } from '../src/scene/geometry';
import { bend, cutaway, height, layers, rows, sections, shoreStones } from '../src/scene/terrain';
import { water, waterExtent } from '../src/scene/water';
import { mix, stages } from '../src/scene/stages';

const samples = [1, 1.01, 1.5, 2, 2.5, 2.87, 3, 4, 5, 6];
function profile(stage: number) {
  const a = stages[Math.floor(stage) - 1], b = stages[Math.ceil(stage) - 1];
  const flow = mix(a.water, b.water, stage % 1);
  const level = mix(a.depth, b.depth, stage % 1);
  return { flow, level, extent: waterExtent(flow, level) };
}

describe('terrain contacts', () => {
  it('samples both triangles of every ground cell, including the sloping banks', () => {
    let error = 0;
    function check(a: XYZ, b: XYZ, c: XYZ) {
      const [x, y, z] = a.map((v, k) => (v + b[k] + c[k]) / 3);
      error = Math.max(error, Math.abs(height(x, z) - y));
    }
    for (let j = 1; j < rows.length; j++) {
      const a = rows[j - 1], b = rows[j];
      for (let i = 1; i < a.length; i++) {
        check(a[i - 1], b[i - 1], b[i]);
        check(a[i - 1], b[i], a[i]);
      }
    }
    expect(error).toBeLessThan(1e-9);
  });

  it('supports the hall, shell ends, tree and the full bot route', () => {
    expect(height(-7.55, -1.55)).toBeGreaterThan(0.22);
    expect(height(-4.17, -1.5)).toBeGreaterThan(0.265);
    expect(height(-4.55, 2.25)).toBeGreaterThan(1.12 - 1.04);
    expect(height(-2.31, 0.71)).toBeGreaterThan(1.03 - 0.91);
    expect(height(6.64, -1.24)).toBeGreaterThan(1.8);
    for (let i = -90; i <= 90; i++) expect(Number.isFinite(height(i / 10, 4))).toBe(true);
  });

  it('seeds stable stone groups clear of the center and the bot path', () => {
    const stones = shoreStones();
    expect(stones.length).toBeGreaterThan(40);
    expect(stones).toEqual(shoreStones());
    for (const { x, y, z, size } of stones) {
      expect(y).toBeCloseTo(height(x, z), 9);
      expect(Math.abs(x - bend(z))).toBeGreaterThan(size * 1.22);
      expect(Math.abs(z - 4)).toBeGreaterThan(size + 0.32);
    }
  });

  it('joins every top edge of the cut to the ground and closes the last corner', () => {
    const vertices = cutaway().vertices;
    const rim = rows.flatMap((row, j) => j === 0 || j === rows.length - 1
      ? row : [row[0], row.at(-1)!]);
    const remaining = new Set(rim.map(p => p.join()));
    const stride = (layers(rim[0]).length - 1) * 18;
    for (let i = 0; i < vertices.length; i += stride) {
      const p = vertices.slice(i, i + 3) as XYZ;
      const next = (i + stride) % vertices.length;
      expect(remaining.delete(p.join())).toBe(true);
      expect(vertices.slice(i + 3, i + 6)).toEqual(vertices.slice(next, next + 3));
      const stack = layers(p);
      expect(stack.slice(1).every((v, j) => v[1] < stack[j][1])).toBe(true);
    }
    expect(remaining.size).toBe(0);
  });
});

describe('rising and receding water', () => {
  it('widens monotonically and meets both banks at the waterline', () => {
    let last = 0, error = 0;
    for (let n = 100; n <= 600; n++) {
      const { extent, level } = profile(n / 100);
      expect(extent).toBeGreaterThanOrEqual(last);
      last = extent;
      for (const { center, z, left, right } of sections) {
        for (const r of [-left, right]) {
          error = Math.max(error, Math.abs(height(center + extent * r, z) - level));
        }
      }
    }
    expect(error).toBeLessThan(1e-8);
  });

  it('keeps the front cap and glints on the river and restores buffers on rewind', () => {
    const root = new T.Scene();
    const river = water(root, shoreStones());
    const [surface, glints, foam] = root.children as T.Mesh[];
    const positions = surface.geometry.attributes.position.array;
    function frame(stage: number) {
      const { flow, level } = profile(stage);
      river.paint(flow, level, new T.Color('#82b6b5'), stage, new T.Color('#ffdfab'));
      expect(surface.geometry.attributes.position.array).toBe(positions);
      expect(surface.visible).toBe(stage > 1);
      expect(glints.visible).toBe(stage > 1);
      if (stage === 1) expect(foam.visible).toBe(false);
      if (foam.visible) {
        const p = foam.geometry.attributes.position.array;
        let excess = 0;
        for (let i = 0; i < p.length; i += 3) {
          excess = Math.max(excess, height(p[i], p[i + 2]) - level);
        }
        expect(excess).toBeLessThan(1e-6);
      }
      let cap = 0;
      for (let i = 0; i < positions.length; i += 3) {
        if (positions[i + 1] >= level - 1e-6) continue;
        expect(positions[i + 2]).toBe(5.5);
        expect(positions[i + 1]).toBeCloseTo(height(positions[i], 5.5), 5);
        cap++;
      }
      if (stage > 1) expect(cap).toBeGreaterThan(0);
      for (const t of [-1.25, 1.25]) {
        river.shimmer(t);
        const p = glints.geometry.attributes.position.array;
        let excess = 0;
        for (let i = 0; i < p.length; i += 3) {
          excess = Math.max(excess, height(p[i], p[i + 2] + glints.position.z) - level);
        }
        expect(excess).toBeLessThan(1e-6);
      }
      return [positions, surface.geometry.attributes.color.array,
        glints.geometry.attributes.position.array].map(a => a.slice());
    }
    const forward = samples.map(frame);
    for (let i = samples.length - 1; i >= 0; i--) {
      frame(samples[i]).forEach((data, k) => {
        expect(data.every((v, j) => Number.isFinite(v) && v === forward[i][k][j])).toBe(true);
      });
    }
  });
});
