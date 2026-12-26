import * as T from 'three';
import { randomSequence } from './geometry';
import { height } from './land';

function sprite(scene: T.Scene, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 64;
  paint(canvas.getContext('2d')!);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  const material = new T.SpriteMaterial({ map: texture, depthWrite: false });
  const mesh = new T.Sprite(material);
  scene.add(mesh);
  return { mesh, material };
}

export function life(scene: T.Scene) {
  const rand = randomSequence(615);
  const particles = Array.from({ length: 65 }, () => [rand() * 20, rand() * 4, rand() * 10 - 5]);
  const geometry = new T.BufferGeometry();
  const coords = new T.Float32BufferAttribute(particles.flat(), 3);
  geometry.setAttribute('position', coords);
  const flakes = new T.PointsMaterial({ size: 2, transparent: true, depthWrite: false });
  const field = new T.Points(geometry, flakes);
  field.frustumCulled = false;
  scene.add(field);
  const flock = Array.from({ length: 3 }, () =>
    sprite(scene, (c) => {
      c.strokeStyle = '#313b3c';
      c.lineWidth = 6;
      c.beginPath();
      c.moveTo(3, 17);
      c.quadraticCurveTo(33, 10, 48, 40);
      c.quadraticCurveTo(74, 14, 94, 20);
      c.stroke();
    }),
  );
  const bot = sprite(scene, (c) => {
    c.fillStyle = '#2f3432';
    c.fillRect(8, 43, 80, 18);
    c.fillStyle = '#b58c51';
    c.fillRect(15, 23, 66, 23);
    c.fillStyle = '#474846';
    c.fillRect(32, 10, 34, 18);
    c.fillStyle = '#f6dfaa';
    c.fillRect(58, 14, 8, 7);
    for (let i = 0; i < 5; i++) c.fillRect(15 + 14 * i, 49, 8, 5);
  });
  bot.mesh.scale.set(0.82, 0.55, 1);
  return {
    paint(dust: number, petals: number, birds: number) {
      field.visible = dust + petals > 0;
      flakes.color.set(petals ? '#efbb56' : '#fff1da');
      flakes.opacity = 0.78 * (dust + petals);
      for (const bird of flock) bird.material.opacity = birds;
    },
    move(t: number) {
      if (field.visible) {
        particles.forEach(([x, y, z], i) => {
          coords.array[i * 3] = ((x + t * 0.37) % 20) - 10;
          coords.array[i * 3 + 1] = 4.5 - ((y + t * 0.18) % 4);
          coords.array[i * 3 + 2] = z + 0.2 * Math.sin(t + i);
        });
        coords.needsUpdate = true;
      }
      flock.forEach(({ mesh }, i) => {
        mesh.position.set(
          ((t * 0.99 + 10 + i * 0.77) % 30) - 15,
          4.04 + Math.sin(i * 2 + t * 0.8) * 0.32,
          -4.4,
        );
        mesh.scale.set(0.57, 0.25 + 0.17 * Math.sin(5 * t + i), 1);
      });
      const x = ((t * 0.95 + 3) % 36) - 9;
      bot.mesh.visible = x < 9 && x > -9;
      bot.mesh.position.set(x, Math.max(0.39, height(x, 4) + 0.31), 4);
    },
  };
}
