import { afterEach, describe, expect, it, vi } from 'vitest';
import * as T from 'three';
import { Batch } from '../src/scene/geometry';
import { makeMaterial, surfaceTone, type Surface } from '../src/scene/materials';
import { makeLighting } from '../src/scene/lighting';
import { makeSky } from '../src/scene/sky';
import { mountDiorama } from '../src/scene/diorama';
import { land } from '../src/scene/land';
import { stages } from '../src/scene/stages';

afterEach(() => vi.unstubAllGlobals());

describe('painted miniature', () => {
  it('keeps the pigment deterministic, bounded and distinct across surfaces', () => {
    const surfaces: Surface[] = ['bark', 'concrete', 'layer', 'metal', 'moss', 'silt', 'stone'];
    for (const surface of surfaces) {
      const sample = (x: number) => surfaceTone(surface, x, 0.35, -1.1);
      const forward = [-1, 0, 1].map(sample);
      expect(forward).toEqual([1, 0, -1].map(sample).reverse());
      expect(new Set(forward).size).toBe(3);
      expect(forward.every(v => v > 0 && v < 2)).toBe(true);
    }
    expect(surfaceTone('metal', 0, 2, 0)).toBeLessThan(surfaceTone('concrete', 0, 2, 0));
  });

  it('does not share mutable tint, opacity or edited vertex arrays', () => {
    for (const lit of [true, false]) {
      const a = makeMaterial(lit), b = makeMaterial(lit);
      a.color.set('#123456');
      a.opacity = 0.12;
      expect(b.color.getHexString()).toBe('ffffff');
      expect(b.opacity).toBe(1);
    }
    const scene = new T.Scene(), batch = new Batch();
    batch.box([1, 2, 3], [1, 1, 1], '#888888');
    const raw = batch.colors.slice();
    const a = batch.mesh(scene, true, 'stone'), b = batch.mesh(scene, true, 'stone');
    expect(batch.colors).toEqual(raw);
    expect(a.geometry.attributes.color.array).toEqual(b.geometry.attributes.color.array);
    a.geometry.attributes.color.array[0] = 0;
    expect(b.geometry.attributes.color.array[0]).toBeGreaterThan(0);
  });

  it('retains stage light anchors in linear space and finite light through every blend', () => {
    const scene = new T.Scene(), lighting = makeLighting(scene);
    for (let i = 0; i < stages.length; i++) {
      const a = stages[i], b = stages[Math.min(i + 1, 5)];
      for (const t of [0, 0.5, 1]) {
        const haze = new T.Color(a.haze).lerp(new T.Color(b.haze), t);
        lighting.paint(a, b, t, i + 1 + t, haze);
        const { sun, ambient } = lighting;
        expect([sun.intensity, ambient.intensity, sun.position.x, sun.position.y, sun.position.z,
          ambient.color.r, ambient.color.g, ambient.color.b,
          sun.color.r, sun.color.g, sun.color.b, ambient.groundColor.r, ambient.groundColor.g, ambient.groundColor.b].every(Number.isFinite)).toBe(true);
        expect(scene.fog.color.getHexString()).toBe(haze.getHexString());
        if (!t) {
          expect(sun.color.getHexString()).toBe(a.sun.slice(1));
          expect(ambient.groundColor.getHexString()).toBe(a.shade.slice(1));
          expect(sun.intensity).toBe(a.strength);
        }
      }
    }
  });

  it('restores the same ground and river after rewind, with no cumulative tint', () => {
    const scene = new T.Scene(), plot = land(scene);
    const sample = (index: number) => {
      const a = stages[index];
      plot.paint(new T.Color(a.soil), new T.Color(a.leaf), a.cover, a.water, a.depth,
        new T.Color(a.stream), index + 1, new T.Color(a.haze));
      return scene.children.map(child => {
        const mesh = child as T.Mesh & { material: T.MeshLambertMaterial };
        const values = mesh.geometry.attributes.color.array;
        expect(values.every(Number.isFinite)).toBe(true);
        return [mesh.visible, mesh.material.color.getHexString(), mesh.material.opacity,
          values.reduce((sum: number, value: number) => sum + value, 0)];
      });
    };
    const first = stages.map((_, i) => sample(i));
    for (let i = 5; i >= 0; i--) expect(sample(i)).toEqual(first[i]);
  });

  it('skips identical sky paints and refreshes when stage or camera changes', () => {
    const fillRect = vi.fn();
    const ctx = new Proxy({ fillRect }, {
      get(target, key) {
        return key in target ? Reflect.get(target, key) : () => ({ addColorStop() {} });
      },
    });
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
    const sky = makeSky();
    const paint = (stage: number, yaw: number) => sky.paint('#888888', '#eeeeee', stage, yaw, 360, 2);
    paint(3, 0);
    const initial = fillRect.mock.calls.length;
    expect(initial).toBeGreaterThan(0);
    paint(3, 0);
    expect(fillRect).toHaveBeenCalledTimes(initial);
    paint(3.5, 0);
    paint(3.5, 0.3);
    expect(fillRect).toHaveBeenCalledTimes(initial * 3);
  });

  it('keeps the CSS scene available if WebGL2 creation fails', () => {
    const prepend = vi.fn(), add = vi.fn();
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
    const host = { prepend, classList: { add } } as unknown as HTMLElement;
    expect(mountDiorama(host, {} as HTMLButtonElement, 1)).toBeUndefined();
    expect(prepend).not.toHaveBeenCalled();
    expect(add).not.toHaveBeenCalled();
  });
});
