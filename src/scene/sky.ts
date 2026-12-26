import { randomSequence } from './geometry';
import { clamp } from './stages';

// Painted backdrop beyond the playable plot. Repaint only during a change
// in the weather or camera, never for the ambient particle loop.
export function makeSky() {
  const canvas = document.createElement('canvas');
  canvas.width = 1440;
  canvas.height = 720;
  const ctx = canvas.getContext('2d')!;
  return {
    canvas,
    paint(top: string, haze: string, stage: number, yaw: number, horizon: number, aspect: number) {
      const rng = randomSequence(75);
      const sky = ctx.createLinearGradient(0, 0, 0, horizon);
      sky.addColorStop(0, top);
      sky.addColorStop(0.96, haze);
      sky.addColorStop(1, haze);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, 1440, 720);
      const x = 915 - yaw * 590,
        y = horizon - 62;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(2 / aspect, 1);
      ctx.translate(-x, -y);
      const glow = ctx.createRadialGradient(x, y, 8, x, y, 370);
      glow.addColorStop(0, '#ffeda1');
      glow.addColorStop(0.38, '#ffbc5d8c');
      glow.addColorStop(1, '#e0a45800');
      ctx.globalAlpha = clamp((stage - 3) * 0.5);
      ctx.fillStyle = glow;
      ctx.fillRect(x - 380, y - 380, 760, 760);
      ctx.globalAlpha = clamp(stage - 4.5);
      ctx.fillStyle = '#fff4bb';
      ctx.beginPath();
      ctx.arc(x, y, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      for (let i = 0; i < 42; i++) {
        const px = rng() * 1750 - 175 - yaw * 135,
          py = rng() * horizon * 0.79;
        const r = 30 + rng() * 141;
        ctx.fillStyle = i % 3 === 0 ? '#665f59' : '#fff9e9';
        ctx.globalAlpha = (0.04 + rng() * 0.09) * (1 + clamp(1 - Math.abs(stage - 4)));
        ctx.beginPath();
        ctx.moveTo(px - r, py);
        for (let j = -4; j <= 4; j++)
          ctx.lineTo(px + (r * j) / 5, py - (1 - Math.abs(j / 6)) * r * (0.05 + rng() * 0.12));
        ctx.lineTo(px + r, py);
        ctx.fill();
      }
      for (let n = 0; n < 4; n++) {
        ctx.globalAlpha = 0.16 + n * 0.063;
        ctx.fillStyle = top;
        ctx.beginPath();
        ctx.moveTo(0, 720);
        for (let i = 0; i <= 72; i++) {
          const u = i * 20 + yaw * (n + 1) * 90;
          ctx.lineTo(
            i * 20,
            horizon -
              44 +
              n * 35 +
              Math.sin(u * 0.012 + n) * 24 +
              Math.cos(u * 0.021) * 13 +
              rng() * 8,
          );
        }
        ctx.lineTo(1440, 720);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      const mist = ctx.createLinearGradient(0, horizon, 0, 720);
      mist.addColorStop(0, '#24223300');
      mist.addColorStop(1, '#17212beb');
      ctx.fillStyle = mist;
      ctx.fillRect(0, horizon, 1440, 720 - horizon);
    },
  };
}
