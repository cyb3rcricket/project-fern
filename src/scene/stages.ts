// Visual states only. Unlocks, costs and earned progress stay in the game.
export const stages = [
  {
    sky: '#a39c90',
    haze: '#ded6c7',
    soil: '#8a857c',
    shade: '#6e6a63',
    sun: '#fff9ec',
    strength: 0.48,
    angle: -6,
    water: 0,
    depth: -0.4,
    stream: '#4e6e6b',
    cover: 0,
    leaf: '#6c7a4a',
    crown: 0,
    bays: 5,
    lights: 0,
    dust: 1,
    petals: 0,
    birds: 0,
  },
  {
    sky: '#959c9b',
    haze: '#e7dac5',
    soil: '#8a857c',
    shade: '#59605c',
    sun: '#fff2db',
    strength: 0.78,
    angle: -4,
    water: 0.32,
    depth: -0.3,
    stream: '#9fb8b2',
    cover: 0,
    leaf: '#6c7a4a',
    crown: 0,
    bays: 4,
    lights: 0,
    dust: 0.65,
    petals: 0,
    birds: 0,
  },
  {
    sky: '#90969a',
    haze: '#ffdfab',
    soil: '#938878',
    shade: '#625e50',
    sun: '#ffe0b2',
    strength: 1.35,
    angle: 3,
    water: 1,
    depth: -0.07,
    stream: '#82b6b5',
    cover: 0.18,
    leaf: '#8a9a5b',
    crown: 0.085,
    bays: 3,
    lights: 0,
    dust: 0,
    petals: 0,
    birds: 0,
  },
  {
    sky: '#7fa8c9',
    haze: '#a8c6de',
    soil: '#9f946f',
    shade: '#606546',
    sun: '#fff3d9',
    strength: 1.65,
    angle: 5,
    water: 1,
    depth: -0.05,
    stream: '#69a9b2',
    cover: 0.52,
    leaf: '#91a756',
    crown: 0.15,
    bays: 2,
    lights: 0,
    dust: 0,
    petals: 0,
    birds: 1,
  },
  {
    sky: '#759cb4',
    haze: '#ffe2ab',
    soil: '#849651',
    shade: '#4f7038',
    sun: '#ffcf83',
    strength: 2.05,
    angle: 7,
    water: 1,
    depth: -0.04,
    stream: '#78afb2',
    cover: 0.91,
    leaf: '#74975a',
    crown: 0.78,
    bays: 1,
    lights: 0,
    dust: 0,
    petals: 0.7,
    birds: 1,
  },
  {
    sky: '#365566',
    haze: '#ffc579',
    soil: '#819052',
    shade: '#2e4a44',
    sun: '#ffb558',
    strength: 2.5,
    angle: 8,
    water: 1,
    depth: -0.04,
    stream: '#76aaa5',
    cover: 1,
    leaf: '#7a9951',
    crown: 1,
    bays: 0,
    lights: 1,
    dust: 0,
    petals: 1,
    birds: 0.85,
  },
];
export type Stage = (typeof stages)[number];
export const clamp = (n: number, min = 0, max = 1) => Math.max(min, Math.min(max, n));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function transition(start: number, target: number, elapsedMs: number) {
  const t = clamp(elapsedMs / 1500);
  return mix(start, target, t * t * (3 - 2 * t));
}

export const orbitLimit = (25 * Math.PI) / 180;
export function cameraPose(yaw: number, pitch: number, zoom: number) {
  return {
    yaw: clamp(yaw, -orbitLimit, orbitLimit),
    pitch: clamp(pitch, 0.22, 0.48),
    zoom: clamp(zoom, 0.9, 1.32),
  };
}

// One visual coordinate for earned play and scrubbing. No clock or prior frame.
export function sampleStage(input: number) {
  const stage = Number.isNaN(input) ? 1 : clamp(input, 1, stages.length);
  const lower = Math.floor(stage);
  const a = stages[lower - 1], b = stages[Math.ceil(stage) - 1];
  const t = stage - lower;
  // Let sky and light lead by at most 0.08 of a stage, with exact endpoints.
  const atmosphere = t + 0.32 * t * (1 - t);
  return {
    stage, a, b, t, atmosphere,
    water: mix(a.water, b.water, t),
    depth: mix(a.depth, b.depth, t),
    cover: mix(a.cover, b.cover, t),
    crown: mix(a.crown, b.crown, t),
    bays: mix(a.bays, b.bays, t),
    lights: mix(a.lights, b.lights, t),
    dust: mix(a.dust, b.dust, t),
    petals: mix(a.petals, b.petals, t),
    birds: mix(a.birds, b.birds, t),
  };
}
