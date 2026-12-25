import './styles.css';
import { createGame } from './game';
import { renderApp } from './ui';

const root = document.getElementById('app');
if (!root) {
  throw new Error('Missing #app root element.');
}

const game = createGame();
game.persist();
renderApp(root, game.getState());
