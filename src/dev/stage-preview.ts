// Visual state only. This module has no access to the controller or storage.
import { clamp, mix, orbitLimit } from '../scene/stages';

const stageNames = [
  'Dead Air',
  'First Water',
  'First Green',
  'Open Sky',
  'Wild Return',
  'Living World',
];
const durationMs = 10_000;
export const cameraPresets = [0, -orbitLimit, orbitLimit] as const;

export function previewStage(value: number): number {
  return Number.isFinite(value) ? Math.round(clamp(value, 1, 6) * 100) / 100 : 1;
}

export function previewLabel(value: number): string {
  const stage = previewStage(value);
  const label = Number.isInteger(stage)
    ? stageNames[stage - 1]
    : `between ${stageNames[Math.floor(stage) - 1]} and ${stageNames[Math.ceil(stage) - 1]}`;
  return `${stage.toFixed(2)} — ${label}`;
}

// Each CSS layer sits on top of the previous one. Keep the lower layers
// opaque exactly as in normal play, and blend in only the next layer.
export function cssStageWeights(value: number): number[] {
  const stage = previewStage(value);
  return stageNames.map((_, i) => clamp(stage - i));
}

export function hasPreviewFlag(search: string): boolean {
  return new URLSearchParams(search).get('preview') === '1';
}

export function createStagePreview(render: (stage: number | null) => void) {
  let value: number | null = null;
  let animation: { direction: 1 | -1; started: number } | null = null;

  function setValue(next: number) {
    const stage = previewStage(next);
    if (stage !== value) {
      value = stage;
      render(stage);
    }
  }

  return {
    get value() {
      return value;
    },
    open(realStage: number) {
      animation = null;
      setValue(realStage);
    },
    close() {
      animation = null;
      if (value !== null) {
        value = null;
        render(null);
      }
    },
    scrub(next: number) {
      animation = null;
      if (value !== null) setValue(next);
    },
    play(direction: 1 | -1, now: number) {
      if (value === null) return;
      animation = { direction, started: now };
      setValue(direction === 1 ? 1 : 6);
    },
    advance(now: number): boolean {
      if (!animation || value === null) return false;
      const progress = clamp((now - animation.started) / durationMs);
      const forward = animation.direction === 1;
      setValue(mix(forward ? 1 : 6, forward ? 6 : 1, progress));
      if (progress >= 1) animation = null;
      return animation !== null;
    },
  };
}
