import './styles.css';
import { createGame } from './game';
import { mountApp } from './ui';

const AUTOSAVE_INTERVAL_MS = 5000;
const MAX_FRAME_DT_SECONDS = 1;

const root = document.getElementById('app');
if (!root) {
  throw new Error('Missing #app root element.');
}

const game = createGame();
game.persist();
const view = mountApp(root, game);

let lastFrameTime = performance.now();

function frame(now: number): void {
  const dtSeconds = Math.min(MAX_FRAME_DT_SECONDS, Math.max(0, (now - lastFrameTime) / 1000));
  lastFrameTime = now;
  if (dtSeconds > 0) {
    game.tick(dtSeconds);
    view.update(game.getState());
  }
  window.requestAnimationFrame(frame);
}

window.requestAnimationFrame(frame);

window.setInterval(() => {
  if (document.visibilityState === 'visible') {
    game.persist();
  }
}, AUTOSAVE_INTERVAL_MS);

window.addEventListener('beforeunload', () => {
  game.persist();
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    game.persist();
  }
});
