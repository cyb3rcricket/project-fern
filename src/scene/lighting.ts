import * as T from 'three';
import { clamp, mix, type Stage } from './stages';

export function makeLighting(scene: T.Scene) {
  const fog = (scene.fog = new T.Fog('#dfd6c6', 29, 48));
  const sun = new T.DirectionalLight();
  const ambient = new T.HemisphereLight('#fff9ee', '#887c72', 2);
  const evening = new T.Color('#98c0d8');
  const endpoint = new T.Color();
  scene.add(sun, ambient);

  function paint(a: Stage, b: Stage, t: number, stage: number, haze: T.Color) {
    const daylight = clamp((stage - 1) / 4);
    const dusk = clamp(stage - 5);
    fog.color.set('#ffffff').lerp(haze, 1);
    // Let the brightest surfaces catch the low amber sun while the shade
    // takes its color from the sky. S1 keeps diffuse, nearly neutral light.
    ambient.intensity = 2.62 - 0.66 * daylight - 0.18 * dusk;
    ambient.color.set('#f6f5f2').lerp(evening, 0.46 * daylight + 0.54 * dusk);
    ambient.groundColor.set(a.shade).lerp(endpoint.set(b.shade), t);
    sun.color.set(a.sun).lerp(endpoint.set(b.sun), t);
    sun.intensity = mix(a.strength, b.strength, t);
    sun.position.set(mix(a.angle, b.angle, t), 9 - 4 * clamp((stage - 3) / 3), 4 - stage);
  }
  return { paint, sun, ambient };
}
