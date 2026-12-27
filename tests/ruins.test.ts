import { describe, expect, it } from 'vitest';
import * as T from 'three';
import { hall } from '../src/scene/ruins';
import { stages } from '../src/scene/stages';

function fixture() {
  const scene = new T.Scene();
  const ruin = hall(scene);
  ruin.paint(5, 0);
  const [shell, tower, ...sections] = ruin.hitMeshes;
  const cast = (x: number) => {
    scene.updateMatrixWorld();
    const ray = new T.Raycaster(new T.Vector3(x, 6, -2.2), new T.Vector3(0, -1, 0));
    return ray.intersectObjects(ruin.hitMeshes, false)[0]?.object;
  };
  return { scene, ruin, shell, tower, sections, cast };
}

describe('industrial hall', () => {
  it('keeps the service block and shell while removing one target per stage', () => {
    const { ruin, shell, tower, sections, cast } = fixture();
    expect(sections).toHaveLength(5);
    for (const [index, stage] of stages.entries()) {
      ruin.paint(stage.bays, stage.lights);
      expect(ruin.hitMeshes.includes(tower)).toBe(true);
      expect(cast(-7.55)).toBe(shell);
      expect(ruin.hitMeshes.length).toBe(2 + 5 - index + Number(index === 5));
      sections.forEach((bay, i) => {
        expect(bay.visible).toBe(i < 5 - index);
        expect(bay.position.x).toBeCloseTo(-5.92 + i * 0.92);
        expect(cast(bay.position.x)?.uuid).toBe(i < 5 - index ? bay.uuid : undefined);
      });
    }
  });

  it('reverses 3 to 4 to 3 on the same grounded mesh', () => {
    const { ruin, sections } = fixture();
    for (const fraction of [1, 0.5, 0.01, 0, 0.01, 0.5, 1]) {
      ruin.paint(2 + fraction, 0);
      expect(sections[2].scale.y).toBeCloseTo(fraction);
      expect(sections[2].position.y).toBe(0.33);
      expect(ruin.hitMeshes.includes(sections[2])).toBe(fraction > 0);
      expect(sections[1].scale.y).toBe(1);
      expect(sections[3].visible).toBe(false);
    }
  });

  it('excludes hidden ancestors and collapsed meshes from nonrecursive picking', () => {
    const { scene, ruin, shell } = fixture();
    const building = scene.children[0];
    building.visible = false;
    expect(ruin.hitMeshes).toHaveLength(0);
    building.visible = true;
    shell.scale.x = 0;
    expect(ruin.hitMeshes.includes(shell)).toBe(false);
    building.scale.y = 0;
    expect(ruin.hitMeshes).toHaveLength(0);
  });

  it('leaves the tower bore open while the concrete lip intercepts rays', () => {
    const { scene, tower } = fixture();
    scene.updateMatrixWorld();
    const direction = new T.Vector3(2.24, -0.09, -1.54).normalize();
    function through(offset: number) {
      const origin = new T.Vector3(-4.55, 1.12 + offset, 2.25).sub(direction);
      return new T.Raycaster(origin, direction).intersectObject(tower, false).length;
    }
    expect(through(0)).toBe(0);
    expect(through(0.8)).toBeGreaterThan(0);
  });
});
