import * as T from 'three';
import { clamp } from './stages';

export type Surface = 'stone' | 'concrete' | 'metal' | 'bark' | 'moss' | 'silt' | 'layer';

// Applied once, in local space. The fine marks stay attached to a dismantling
// bay or a growing crown. A second mesh never consumes a neighbour's seed.
export function surfaceTone(surface: Surface, x: number, y: number, z: number) {
  const wash = Math.sin(1.8 * x + z * 0.8) * Math.cos(2.1 * y - 1.35 * z);
  const grain = Math.sin(18 * x - 39 * y + 31 * z);
  const pigment = 0.14 * wash + 0.045 * grain;
  switch (surface) {
    case 'metal':
      return 0.84 + 0.5 * pigment + 0.16 * clamp(y / 3);
    case 'concrete':
      return 0.72 + pigment + 0.52 * clamp(y / 2.5);
    case 'bark':
      return 0.86 + 0.65 * pigment + 0.31 * clamp((y - 1.5) / 3);
    case 'moss':
      return 0.78 + pigment + 0.65 * clamp(y + 0.25);
    case 'layer':
      return 0.7 + pigment + 0.45 * clamp(y + 1.1);
    case 'silt':
      return 0.77 + pigment + 0.3 * clamp(-y * 2);
    case 'stone':
      return 0.92 + pigment + 0.2 * clamp(y);
  }
}

export function paintSurface(colors: Float32Array, positions: number[], surface: Surface) {
  for (let i = 0; i < positions.length; i += 3) {
    // The hall batches contain light concrete and dark metal together.
    // Preserve their shared draw call, with a quieter wash on the steel.
    const steel = surface === 'concrete' && colors[i] < 0.1;
    const tone = surfaceTone(steel ? 'metal' : surface, positions[i], positions[i + 1], positions[i + 2]);
    colors[i] *= tone;
    colors[i + 1] *= tone;
    colors[i + 2] *= tone;
  }
}

// Lambert receives linear vertex colors. Windows and water carry their own
// painted light. Opacity and tint are animated separately for every batch.
export function makeMaterial(lit: boolean) {
  const options = { vertexColors: true, side: T.DoubleSide };
  return lit ? new T.MeshLambertMaterial(options) : new T.MeshBasicMaterial(options);
}
