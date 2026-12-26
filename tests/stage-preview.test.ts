import { describe, expect, it } from 'vitest';
import {
  cameraPresets,
  createStagePreview,
  cssStageWeights,
  hasPreviewFlag,
  previewLabel,
  previewStage,
} from '../src/dev/stage-preview';
import { createGame } from '../src/game';
import { createFreshSave, SAVE_STORAGE_KEY, type StorageLike } from '../src/save';
import { cameraPose, orbitLimit } from '../src/scene/stages';

describe('internal stage scrubber', () => {
  it('passes hundredths through to the scene, names adjacent stages and clamps invalid values', () => {
    const values: (number | null)[] = [];
    const preview = createStagePreview((stage) => values.push(stage));
    preview.open(2);
    preview.scrub(3.51);
    preview.scrub(99);
    preview.scrub(-3);
    preview.close();
    expect(values).toEqual([2, 3.51, 6, 1, null]);
    expect(previewLabel(3.5)).toBe('3.50 — between First Green and Open Sky');
    expect(previewLabel(6)).toBe('6.00 — Living World');
    expect(previewStage(NaN)).toBe(1);
    expect(previewStage(1.127)).toBe(1.13);
  });

  it('crossfades the next CSS layer over the cumulative real stage layers', () => {
    expect(cssStageWeights(1)).toEqual([1, 0, 0, 0, 0, 0]);
    expect(cssStageWeights(3.5)).toEqual([1, 1, 1, 0.5, 0, 0]);
    expect(cssStageWeights(2.25)).toEqual([1, 1, 0.25, 0, 0, 0]);
    expect(cssStageWeights(6)).toEqual([1, 1, 1, 1, 1, 1]);
  });

  it('plays both directions over ten seconds, clamps overshoot and stops on scrub or close', () => {
    const values: (number | null)[] = [];
    const preview = createStagePreview((stage) => values.push(stage));
    preview.open(4);
    preview.play(1, 100);
    expect(preview.value).toBe(1);
    expect(preview.advance(5100)).toBe(true);
    expect(preview.value).toBe(3.5);
    expect(preview.advance(10100)).toBe(false);
    expect(preview.value).toBe(6);
    preview.play(-1, 12000);
    expect(preview.value).toBe(6);
    expect(preview.advance(17000)).toBe(true);
    expect(preview.value).toBe(3.5);
    preview.scrub(5.27);
    expect(preview.advance(22001)).toBe(false);
    expect(preview.value).toBe(5.27);
    preview.play(-1, 23000);
    expect(preview.advance(38000)).toBe(false);
    expect(preview.value).toBe(1);
    preview.play(1, 40000);
    preview.close();
    expect(preview.advance(42000)).toBe(false);
    expect(preview.value).toBeNull();
    expect(values.every((stage) => stage === null || (stage >= 1 && stage <= 6))).toBe(true);
  });

  it('recognizes the explicit flag and uses the existing orbit clamps', () => {
    expect(hasPreviewFlag('')).toBe(false);
    expect(hasPreviewFlag('?preview=0')).toBe(false);
    expect(hasPreviewFlag('?other=1&preview=1')).toBe(true);
    expect(cameraPresets.map((yaw) => cameraPose(yaw, 0.31, 1).yaw)).toEqual([
      0,
      -orbitLimit,
      orbitLimit,
    ]);
  });

  it('leaves actual state and persisted save bytes identical across scrubbing and playback', () => {
    const now = 123456;
    let bytes = JSON.stringify({ ...createFreshSave(now), scrap: 83, energy: 17 });
    let writes = 0;
    const storage: StorageLike = {
      getItem: (key) => (key === SAVE_STORAGE_KEY ? bytes : null),
      setItem: (key, value) => {
        if (key === SAVE_STORAGE_KEY) {
          bytes = value;
          writes++;
        }
      },
      removeItem: () => {
        throw new Error('A scrub must never remove a save');
      },
    };
    const game = createGame(now, storage);
    game.persist(now);
    const before = JSON.stringify(game.getState());
    const savedBefore = bytes;
    const writesBefore = writes;
    let rendered = game.getState().stage;
    const preview = createStagePreview((stage) => {
      rendered = stage ?? game.getState().stage;
    });

    preview.open(game.getState().stage);
    preview.scrub(3.5);
    expect(rendered).toBe(3.5);
    preview.scrub(6);
    expect(rendered).toBe(6);
    preview.play(-1, 0);
    preview.advance(7500);
    preview.play(1, 10000);
    preview.advance(20000);
    preview.close();

    expect(rendered).toBe(1);
    expect(JSON.stringify(game.getState())).toBe(before);
    expect(bytes).toBe(savedBefore);
    expect(writes).toBe(writesBefore);
    // Even a regular save after scrubbing (at the same timestamp) is identical.
    game.persist(now);
    expect(bytes).toBe(savedBefore);
  });
});
