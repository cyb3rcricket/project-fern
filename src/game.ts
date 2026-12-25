import { loadGame, saveGame, type SaveData } from './save';

export interface GameState extends SaveData {
  pendingOfflineSeconds: number;
}

export interface GameController {
  getState(): Readonly<GameState>;
  persist(): boolean;
}

export function createGame(): GameController {
  const loaded = loadGame();
  const state: GameState = {
    ...loaded.save,
    pendingOfflineSeconds: loaded.pendingOfflineSeconds,
  };

  return {
    getState(): Readonly<GameState> {
      return state;
    },
    persist(): boolean {
      const data: SaveData = {
        saveVersion: state.saveVersion,
        scrap: state.scrap,
        energy: state.energy,
        life: state.life,
        stage: state.stage,
        lastSeenTimestamp: state.lastSeenTimestamp,
      };
      return saveGame(data);
    },
  };
}
