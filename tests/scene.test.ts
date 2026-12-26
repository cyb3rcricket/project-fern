import { describe, expect, it } from 'vitest';
import { cameraPose, orbitLimit, stages, transition } from '../src/scene/stages';
import { bend, height } from '../src/scene/land';

describe('one restoration plot', () => {
  it('keeps the dry bed below both banks throughout the plot', () => {
    for (let z = -5.5; z <= 5.5; z += 0.25) {
      const x = bend(z);
      expect(height(x, z)).toBeLessThan(stages[1].depth);
      for (const side of [-1, 1])
        expect(height(x + 2.4 * side, z)).toBeGreaterThan(stages[5].depth);
    }
  });
  it('removes one wing at a time and lights only the last stage', () => {
    expect(stages.map((s) => s.bays)).toEqual([5, 4, 3, 2, 1, 0]);
    expect(stages.map((s) => s.lights)).toEqual([0, 0, 0, 0, 0, 1]);
    expect(stages.map((s) => s.water)).toEqual([0, 0.32, 1, 1, 1, 1]);
  });
  it('eases forward and back without overshoot, including a reset mid-blend', () => {
    expect(transition(1, 2, -1)).toBe(1);
    expect(transition(1, 2, 750)).toBeCloseTo(1.5);
    expect(transition(2.5, 1, 750)).toBeCloseTo(1.75);
    expect(transition(5, 6, 1700)).toBe(6);
  });
  it('bounds horizontal drag, vertical drag and zoom', () => {
    expect((orbitLimit * 180) / Math.PI).toBeCloseTo(25);
    expect(cameraPose(100, 100, 100)).toEqual({ yaw: orbitLimit, pitch: 0.48, zoom: 1.32 });
    expect(cameraPose(-100, -100, -100)).toEqual({ yaw: -orbitLimit, pitch: 0.22, zoom: 0.9 });
  });
});
