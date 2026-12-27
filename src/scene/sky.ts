import { randomSequence } from './geometry';
import { clamp } from './stages';

// Cut a broken upper edge and a softer, tapered base for each brush mark.
// Generate the same silhouettes once, independently of weather and camera.
function clouds() {
  const rand = randomSequence(75);
  return Array.from({ length: 22 }, () => {
    const x = rand() * 1760 - 160, altitude = rand() ** 1.3 * 0.75;
    const span = 90 + 230 * rand(), depth = (1 - altitude) * (26 + 64 * rand());
    return Array.from({ length: 10 }, (_, i) => {
      const dx = span * (rand() - 0.5) * 1.5;
      const edge = i > 6;
      const thickness = depth * (edge ? 0.22 : 0.68);
      const offsets = Array.from({ length: 13 }, (_, j) =>
        (1 - Math.abs(j / 6 - 1)) * (0.3 + rand() * 0.7) * thickness,
      );
      return {
        x: x + dx, altitude, dy: depth * (rand() - 0.45) - dx * 0.06,
        radius: span * (0.15 + 0.55 * rand()), edge, offsets,
      };
    });
  }).flat();
}

export function makeSky() {
  const canvas = document.createElement('canvas');
  canvas.width = 1440;
  canvas.height = 720;
  const ctx = canvas.getContext('2d')!;
  const strokes = clouds();
  const rand = randomSequence(121);
  const ridges = Array.from({ length: 5 }, (_, n) =>
    Array.from({ length: 201 }, (_, i) => {
      const x = (i - 28) * 10;
      return Math.sin(x * 0.013 + n) * 22 + Math.cos(x * 0.031 + n) * 9
        + Math.sin(x * 0.066 + n * 2) * 4 + rand() * 6;
    }),
  );
  let previous = '';
  return {
    canvas,
    paint(top: string, haze: string, stage: number, yaw: number, horizon: number, aspect: number) {
      const key = [top, haze, stage, yaw, horizon, aspect].join('/');
      if (key === previous) return;
      const dusk = clamp(stage - 5);
      const clear = clamp(1 - Math.abs(stage - 4));
      const sky = ctx.createLinearGradient(0, 0, 0, horizon);
      sky.addColorStop(0, top);
      sky.addColorStop(0.96, haze);
      sky.addColorStop(1, haze);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, 1440, 720);

      // Warmth starts at the horizon. Keep the sun round on tall phones.
      const x = 915 - yaw * 590, y = horizon - 90;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(2 / aspect, 1);
      ctx.translate(-x, -y);
      const glow = ctx.createRadialGradient(x, y, 8, x, y, 435);
      glow.addColorStop(0, '#ffeda1');
      glow.addColorStop(0.4, '#ffbc5da8');
      glow.addColorStop(1, '#e0a45800');
      ctx.globalAlpha = clamp((stage - 2) / 4) * (1 - clear * 0.85);
      ctx.fillStyle = glow;
      ctx.fillRect(x - 440, y - 440, 880, 880);
      ctx.globalAlpha = clamp(stage - 4.5);
      ctx.fillStyle = '#fff4d0';
      ctx.beginPath();
      ctx.arc(x, y, 21, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      for (const mark of strokes) {
        const px = mark.x - yaw * 135;
        const py = mark.altitude * horizon + mark.dy;
        ctx.fillStyle = mark.edge ? '#fff9e9' : '#393d49';
        ctx.globalAlpha = mark.edge ? 0.09 + clear * 0.29 + dusk * 0.05
          : (0.066 + dusk * 0.06) * (1 - clear * 0.86);
        ctx.beginPath();
        ctx.moveTo(px - mark.radius, py + mark.radius * 0.06);
        for (let i = 1; i < mark.offsets.length; i++) {
          const dx = mark.radius * (i / 6 - 1);
          ctx.lineTo(px + dx, py - dx * 0.06 - mark.offsets[i]);
        }
        ctx.lineTo(px, py + 3);
        ctx.fill();
      }

      // Extra samples outside the frame keep the edges covered at ±25°.
      ridges.forEach((ridge, n) => {
        ctx.globalAlpha = 0.13 + n * 0.059;
        ctx.fillStyle = '#494959';
        ctx.beginPath();
        ctx.moveTo(0, 720);
        for (let i = 0; i < ridge.length; i++)
          ctx.lineTo((i - 28) * 10 - yaw * (n + 1) * 78, horizon - 60 + n * 31 + ridge[i]);
        ctx.lineTo(1440, 720);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
      const mist = ctx.createLinearGradient(0, horizon - 48, 0, 720);
      mist.addColorStop(0, '#24223300');
      mist.addColorStop(1, '#171f29f7');
      ctx.fillStyle = mist;
      ctx.fillRect(0, horizon - 48, 1440, 768 - horizon);
      previous = key;
    },
  };
}
