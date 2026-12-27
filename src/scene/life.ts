import * as T from 'three';
import { randomSequence } from './geometry';
import { bend, height } from './land';
import { mix } from './stages';

function makeTexture(paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 64;
  paint(canvas.getContext('2d')!);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

// Smoothstep ease for the bot's turnaround legs along the foreground track.
function easeTrack(u: number) {
  const edge = 0.08;
  if (u < edge) {
    const k = u / edge;
    return edge * 0.5 * k * k;
  }
  if (u > 1 - edge) {
    const k = (1 - u) / edge;
    return 1 - edge * 0.5 * k * k;
  }
  return u;
}

export function life(scene: T.Scene) {
  const rand = randomSequence(615);
  // Preallocated particle seeds shared between dry dust (1–2) and petals (5–6).
  const particles = Array.from({ length: 65 }, () => [
    rand() * 20,
    rand() * 4,
    rand() * 9.2 - 4.6,
    rand() * Math.PI * 2,
    rand(),
  ]);
  const geometry = new T.BufferGeometry();
  const coords = new T.Float32BufferAttribute(
    particles.flatMap(([x, y, z]) => [x - 10, y + 0.5, z]),
    3,
  );
  geometry.setAttribute('position', coords);
  const flakes = new T.PointsMaterial({ size: 1.9, transparent: true, depthWrite: false });
  const field = new T.Points(geometry, flakes);
  field.frustumCulled = false;
  scene.add(field);

  // Share one texture and material across the distant bird flock (max 1 ambient species).
  const birdTexture = makeTexture((c) => {
    c.strokeStyle = '#2d383b';
    c.lineWidth = 5.5;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(6, 22);
    c.quadraticCurveTo(33, 12, 48, 39);
    c.quadraticCurveTo(64, 12, 90, 22);
    c.stroke();
  });
  const birdMaterial = new T.SpriteMaterial({
    map: birdTexture,
    depthWrite: false,
    transparent: true,
  });
  const birdSpecs = [
    { offset: 0, y: 4.42, z: -4.6, width: 0.5, rate: 3.1, phase: 0 },
    { offset: -1.45, y: 4.72, z: -4.15, width: 0.42, rate: 3.45, phase: 1.9 },
    { offset: -2.7, y: 4.22, z: -3.75, width: 0.46, rate: 2.85, phase: 3.7 },
  ];
  const flock = birdSpecs.map((spec) => {
    const mesh = new T.Sprite(birdMaterial);
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, spec };
  });

  const botTexture = makeTexture((c) => {
    // Subtle ground-contact shadow beneath the treads.
    c.fillStyle = 'rgba(22, 24, 22, 0.34)';
    c.beginPath();
    c.ellipse(48, 60, 40, 3.5, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#2f3432';
    c.fillRect(8, 43, 80, 17);
    c.fillStyle = '#b58c51';
    c.fillRect(15, 23, 66, 23);
    c.fillStyle = '#474846';
    c.fillRect(32, 10, 34, 18);
    c.fillStyle = '#f6dfaa';
    c.fillRect(58, 14, 8, 7);
    for (let i = 0; i < 5; i++) c.fillRect(15 + 14 * i, 49, 8, 5);
  });
  const botMaterial = new T.SpriteMaterial({
    map: botTexture,
    depthWrite: false,
    side: T.DoubleSide,
  });
  const bot = new T.Sprite(botMaterial);
  bot.scale.set(0.82, 0.55, 1);
  scene.add(bot);

  let mode: 'none' | 'dust' | 'petals' = 'none';
  let birdsActive = false;
  let activeFlow = 0;
  let activeWaterLevel = -0.4;
  const channelCenter = bend(4);

  return {
    paint(dust: number, petals: number, birds: number, flow = 0, waterLevel = -0.4) {
      activeFlow = flow;
      activeWaterLevel = waterLevel;
      field.visible = dust + petals > 0;
      if (petals > 0) {
        mode = 'petals';
        flakes.color.set('#f3cc73');
        flakes.opacity = 0.68 * petals;
        flakes.size = 2.3;
      } else if (dust > 0) {
        mode = 'dust';
        flakes.color.set('#e6dcc9');
        flakes.opacity = 0.52 * dust;
        flakes.size = 1.9;
      } else {
        mode = 'none';
      }
      birdsActive = birds > 0;
      birdMaterial.opacity = birds * 0.88;
      for (const { mesh } of flock) mesh.visible = birdsActive;
    },
    move(t: number) {
      if (field.visible && mode !== 'none') {
        for (let i = 0; i < particles.length; i++) {
          const [x0, y0, z0, phase, speed] = particles[i];
          let x: number, y: number, z: number;
          if (mode === 'dust') {
            x = ((x0 + t * (0.34 + 0.12 * speed)) % 20) - 10;
            z = z0 + 0.18 * Math.sin(0.55 * t + phase);
            const floor = height(x, z) + 0.22;
            y = Math.max(floor, 0.45 + ((y0 + 0.2 * Math.sin(0.42 * t + phase)) % 3.5));
          } else {
            x = ((x0 + t * (0.26 + 0.09 * speed) + 0.2 * Math.sin(1.1 * t + phase)) % 20) - 10;
            z = z0 + 0.26 * Math.cos(1.05 * t + phase);
            const floor = height(x, z) + 0.14;
            y = Math.max(floor, 4.65 - ((y0 + t * (0.22 + 0.08 * speed)) % 4.1));
          }
          coords.array[i * 3] = x;
          coords.array[i * 3 + 1] = y;
          coords.array[i * 3 + 2] = z;
        }
        coords.needsUpdate = true;
      }

      if (birdsActive) {
        for (let i = 0; i < flock.length; i++) {
          const { mesh, spec } = flock[i];
          const x = (((t * 0.78 + 9.5 + spec.offset) % 29) + 29) % 29 - 14.5;
          const y = spec.y + Math.sin(t * 0.65 + spec.phase) * 0.18;
          const glide = 0.55 + 0.45 * Math.sin(t * 0.45 + spec.phase);
          const wing = 0.2 + 0.13 * Math.sin(t * spec.rate + spec.phase) * glide;
          mesh.position.set(x, y, spec.z);
          mesh.scale.set(spec.width, wing, 1);
        }
      }

      // Grounded ping-pong patrol along z = 4 (clear of ruin, tower and tree).
      // Starts on the left foreground track (x ≈ -5.6) at t = 0 with brief calm pauses at ends.
      const left = -8.35, right = 8.15;
      const leg = 19.5, pause = 2.5, half = leg + pause, cycle = half * 2;
      const elapsed = (((t + 3.25) % cycle) + cycle) % cycle;
      let x: number;
      let facing = 1;
      let moving = false;
      if (elapsed < leg) {
        x = mix(left, right, easeTrack(elapsed / leg));
        facing = 1;
        moving = true;
      } else if (elapsed < half) {
        x = right;
        facing = 1;
      } else if (elapsed < half + leg) {
        x = mix(right, left, easeTrack((elapsed - half) / leg));
        facing = -1;
        moving = true;
      } else {
        x = left;
        facing = -1;
      }
      const groundY = height(x, 4) + (Math.abs(x - channelCenter) >= 1.7 ? 0.035 : 0);
      // Follow the dry bed in Stage 1; ford gently at the waterline when the river flows.
      const surfaceY = activeFlow > 0 ? Math.max(groundY, activeWaterLevel - 0.03) : groundY;
      const bob = moving ? 0.008 * Math.abs(Math.sin(x * 7.5)) : 0;
      bot.visible = true;
      bot.position.set(x, surfaceY + 0.255 + bob, 4);
      bot.scale.set(facing * 0.82, 0.55, 1);
    },
    dispose() {
      geometry.dispose();
      flakes.dispose();
      birdMaterial.dispose();
      birdTexture.dispose();
      botMaterial.dispose();
      botTexture.dispose();
    },
  };
}
