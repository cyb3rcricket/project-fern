import { describe, expect, it } from 'vitest';
import { BALANCE } from '../src/balance';
import {
  buyIceDamGate,
  buyReinforcedGloves,
  buySalvageBot,
  buyScrapMagnet,
  buySolarPanel,
  buySowTheBanksGate,
  buyWaterPump,
  calculateOfflineEarnings,
  createGame,
  createInitialState,
  dismantle,
  getClickScrap,
  getSalvageBotCost,
  getSolarPanelCost,
  tick,
} from '../src/game';
import {
  loadGame,
  migrateSave,
  SAVE_STORAGE_KEY,
  saveGame,
  saveVersion,
  type StorageLike,
} from '../src/save';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => (map.has(key) ? map.get(key)! : null),
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

describe('costs and click upgrades', () => {
  it('scales repeatable costs by 1.15 rounded up (bot #2 = 58)', () => {
    const state = createInitialState();
    expect(getSalvageBotCost(state)).toBe(50);
    state.salvageBots = 1;
    expect(getSalvageBotCost(state)).toBe(58);
    state.salvageBots = 2;
    expect(getSalvageBotCost(state)).toBe(Math.ceil(50 * 1.15 * 1.15));

    expect(getSolarPanelCost(state)).toBe(30);
    state.solarPanels = 1;
    expect(getSolarPanelCost(state)).toBe(35);
  });

  it('doubles click value with Reinforced Gloves and prevents rebuy', () => {
    const state = createInitialState();
    expect(getClickScrap(state)).toBe(1);

    const r1 = dismantle(state);
    expect(r1).toEqual({ scrapGained: 1, bonusScrap: 0 });
    expect(state.scrap).toBe(1);

    state.scrap = BALANCE.tools.reinforcedGloves.scrapCost;
    expect(buyReinforcedGloves(state)).toBe(true);
    expect(state.scrap).toBe(0);
    expect(getClickScrap(state)).toBe(2);

    // Cannot rebuy
    state.scrap = 100;
    expect(buyReinforcedGloves(state)).toBe(false);

    const r2 = dismantle(state);
    expect(r2).toEqual({ scrapGained: 2, bonusScrap: 0 });
  });

  it('drops Scrap Magnet +5 bonus on every 10th dismantle click', () => {
    const state = createInitialState();
    state.scrap = BALANCE.tools.scrapMagnet.scrapCost;
    expect(buyScrapMagnet(state)).toBe(true);
    expect(state.scrap).toBe(0);

    for (let i = 1; i <= 9; i += 1) {
      const res = dismantle(state);
      expect(res.bonusScrap).toBe(0);
    }
    const tenth = dismantle(state);
    expect(tenth.bonusScrap).toBe(BALANCE.tools.scrapMagnet.bonusScrap);
    expect(state.scrap).toBe(10 + 5);

    for (let i = 11; i <= 19; i += 1) {
      expect(dismantle(state).bonusScrap).toBe(0);
    }
    expect(dismantle(state).bonusScrap).toBe(5);
  });
});

describe('automation, energy priority, and stage gates', () => {
  it('keeps Salvage Bot idle with no Solar, then produces once Solar is bought', () => {
    const state = createInitialState();
    state.scrap = 50;
    expect(buySalvageBot(state)).toBe(true);
    expect(state.fernLogShown).toEqual(['arrival', 'firstBot']);

    tick(state, 5);
    expect(state.scrap).toBe(0);
    expect(state.energy).toBe(0);
    expect(state.poweredBots).toBe(0);

    state.scrap = 30;
    expect(buySolarPanel(state)).toBe(true);
    tick(state, 5);
    expect(state.poweredBots).toBe(1);
    expect(state.scrap).toBeCloseTo(5, 6);
    expect(state.energy).toBeCloseTo(5, 6);
  });

  it('starves Water Pump before Salvage Bots and never goes negative on Energy', () => {
    const state = createInitialState();
    state.stage = 2;
    state.iceDamBroken = true;
    state.solarPanels = 1; // +2 E/s
    state.salvageBots = 2; // -2 E/s
    state.hasWaterPump = true; // -2 E/s
    state.energy = 0;

    for (let i = 0; i < 5; i += 1) {
      tick(state, 1);
    }

    expect(state.poweredBots).toBe(2);
    expect(state.pumpPowered).toBe(false);
    expect(state.scrap).toBeCloseTo(10, 6);
    expect(state.life).toBe(0);
    expect(state.energy).toBeGreaterThanOrEqual(0);
  });

  it('keeps Pump in brownout without flickering when 1 Solar + 1 Bot + 1 Pump starts at 0 Energy, then wakes on Solar #2', () => {
    const state = createInitialState();
    state.stage = 2;
    state.iceDamBroken = true;
    state.solarPanels = 1; // +2 E/s
    state.salvageBots = 1; // -1 E/s (leaves +1 E/s, not enough for 2 E/s Pump)
    state.hasWaterPump = true;
    state.energy = 0;

    for (let i = 0; i < 10; i += 1) {
      tick(state, 0.5);
      expect(state.pumpPowered).toBe(false);
    }
    expect(state.life).toBe(0);
    expect(state.scrap).toBeCloseTo(5, 6);

    // Add second Solar Panel (+4 E/s total -> covers 1 Bot + 1 Pump)
    state.scrap = 100;
    expect(buySolarPanel(state)).toBe(true);
    tick(state, 1);
    expect(state.pumpPowered).toBe(true);
    expect(state.life).toBeCloseTo(0.1, 6);
  });

  it('deducts gate costs, advances stages, updates FERN log, and prevents rebuy', () => {
    const state = createInitialState();

    // Ice Dam needs 100 Scrap + 20 Energy
    state.scrap = 100;
    state.energy = 19;
    expect(buyIceDamGate(state)).toBe(false);

    state.energy = 20;
    expect(buyIceDamGate(state)).toBe(true);
    expect(state.scrap).toBe(0);
    expect(state.energy).toBe(0);
    expect(state.stage).toBe(2);
    expect(state.iceDamBroken).toBe(true);
    expect(state.fernLogShown).toContain('firstWater');

    // Cannot rebuy Ice Dam
    state.scrap = 200;
    state.energy = 50;
    expect(buyIceDamGate(state)).toBe(false);

    // Water Pump works in Stage 2
    expect(buyWaterPump(state)).toBe(true);
    expect(state.hasWaterPump).toBe(true);
    expect(state.scrap).toBe(120);

    // Sow the Banks needs 150 Scrap
    expect(buySowTheBanksGate(state)).toBe(false);
    state.scrap = 150;
    state.elapsedSeconds = 123;
    expect(buySowTheBanksGate(state)).toBe(true);
    expect(state.scrap).toBe(0);
    expect(state.stage).toBe(3);
    expect(state.banksSown).toBe(true);
    expect(state.completedAtSeconds).toBe(123);

    // Cannot rebuy Sow the Banks
    state.scrap = 500;
    expect(buySowTheBanksGate(state)).toBe(false);
  });
});

describe('save v1 -> v2 migration and offline earnings', () => {
  it('migrates a v1 skeleton save to v2 without wiping resources or stage', () => {
    const storage = createMemoryStorage();
    const t0 = 1_700_000_000_000;
    const v1Save = {
      saveVersion: 1,
      scrap: 42,
      energy: 11,
      life: 0,
      stage: 1,
      lastSeenTimestamp: t0,
    };
    storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(v1Save));

    const loaded = loadGame(t0 + 60_000, storage);
    expect(loaded.wasFresh).toBe(false);
    expect(loaded.wasMigrated).toBe(true);
    expect(loaded.pendingOfflineSeconds).toBe(60);
    expect(loaded.save.saveVersion).toBe(saveVersion);
    expect(loaded.save.scrap).toBe(42);
    expect(loaded.save.energy).toBe(11);
    expect(loaded.save.life).toBe(0);
    expect(loaded.save.stage).toBe(1);
    expect(loaded.save.salvageBots).toBe(0);
    expect(loaded.save.solarPanels).toBe(0);
    expect(loaded.save.hasReinforcedGloves).toBe(false);
    expect(loaded.save.fernLogShown).toEqual(['arrival']);
  });

  it('rejects corrupt or unknown version saves safely', () => {
    const storage = createMemoryStorage();
    storage.setItem(SAVE_STORAGE_KEY, '{broken');
    expect(loadGame(1000, storage).wasFresh).toBe(true);

    expect(migrateSave({ saveVersion: 99, scrap: 999 })).toBeNull();
  });

  it('calculates offline earnings at 50% rate, capped at 8 hours, ignoring unpowered machines', () => {
    const state = createInitialState();
    state.salvageBots = 2; // 2 Scrap/s, 2 E/s
    state.solarPanels = 2; // 4 E/s
    state.hasWaterPump = true; // 0.1 Life/s, 2 E/s (exact 4/4 match -> 0 net E/s)

    // 1 hour = 3600s -> 50% rate = 1800 effective seconds
    const oneHour = calculateOfflineEarnings(state, 3600);
    expect(oneHour.scrapGained).toBeCloseTo(2 * 3600 * 0.5, 6);
    expect(oneHour.lifeGained).toBeCloseTo(0.1 * 3600 * 0.5, 6);
    expect(oneHour.energyGained).toBeCloseTo(0, 6);

    // 20 hours should cap at 8 hours (28800s)
    const twentyHours = calculateOfflineEarnings(state, 20 * 3600);
    const eightHours = calculateOfflineEarnings(state, 8 * 3600);
    expect(twentyHours.cappedSeconds).toBe(8 * 3600);
    expect(twentyHours.scrapGained).toBeCloseTo(eightHours.scrapGained, 6);
    expect(twentyHours.lifeGained).toBeCloseTo(eightHours.lifeGained, 6);

    // Unpowered machines earn nothing: 1 Solar (+2 E/s), 2 Bots (-2 E/s), 1 Pump (-2 E/s)
    state.solarPanels = 1;
    const brownoutOffline = calculateOfflineEarnings(state, 600);
    expect(brownoutOffline.scrapGained).toBeCloseTo(2 * 600 * 0.5, 6);
    expect(brownoutOffline.lifeGained).toBe(0);
    expect(brownoutOffline.energyGained).toBe(0);

    // 0 Solar: bot earns 0 Scrap, never drains energy
    state.solarPanels = 0;
    state.energy = 15;
    const noSolarOffline = calculateOfflineEarnings(state, 600);
    expect(noSolarOffline.scrapGained).toBe(0);
    expect(noSolarOffline.lifeGained).toBe(0);
    expect(noSolarOffline.energyGained).toBe(0);
  });

  it('applies offline earnings on createGame load and exposes offlineSummary only when gain > 0', () => {
    const storage = createMemoryStorage();
    const t0 = 1_700_000_000_000;
    const saved = createInitialState(t0);
    saved.solarPanels = 2; // +4 E/s
    saved.salvageBots = 1; // -1 E/s, +1 Scrap/s
    saved.hasWaterPump = true; // -2 E/s, +0.1 Life/s -> net +1 E/s
    saved.iceDamBroken = true;
    saved.stage = 2;
    saveGame(saved, storage);

    const game = createGame(t0 + 120_000, storage); // 2 minutes away
    const st = game.getState();
    expect(st.scrap).toBeCloseTo(60, 6); // 1 * 120 * 0.5
    expect(st.energy).toBeCloseTo(60, 6); // 1 * 120 * 0.5
    expect(st.life).toBeCloseTo(6, 6); // 0.1 * 120 * 0.5
    expect(st.offlineSummary).not.toBeNull();
    expect(st.fernLogShown).toEqual(['arrival']); // offline notice is NOT a FERN log entry
  });
});

describe('simulated session-1 pacing test', () => {
  it('reaches First Water <= 3:00 and First Green <= 8:00 at ~1.5 clicks/sec in timeline order', () => {
    const state = createInitialState();
    const dt = 1 / 3; // 3 ticks per second -> 1 click every 2 ticks = exact 1.5 clicks/sec
    const maxSeconds = 8 * 60;

    let firstWaterSeconds: number | null = null;
    let firstGreenSeconds: number | null = null;

    // Timeline purchase order per NUMBERS.md PoC subset
    const steps: Array<() => boolean> = [
      () => buyReinforcedGloves(state),
      () => buyScrapMagnet(state),
      () => buySalvageBot(state),
      () => buySolarPanel(state),
      () => {
        const bought = buyIceDamGate(state);
        if (bought) {
          firstWaterSeconds = state.elapsedSeconds;
        }
        return bought;
      },
      () => buyWaterPump(state),
      () => buySolarPanel(state), // PoC power for the Water Pump
      () => buySalvageBot(state), // Second Salvage Bot (58 Scrap)
      () => {
        const bought = buySowTheBanksGate(state);
        if (bought) {
          firstGreenSeconds = state.elapsedSeconds;
        }
        return bought;
      },
    ];

    let stepIndex = 0;
    let tickCount = 0;

    while (stepIndex < steps.length && state.elapsedSeconds < maxSeconds) {
      tick(state, dt);
      tickCount += 1;
      if (tickCount % 2 === 1) {
        dismantle(state);
      }
      while (stepIndex < steps.length && steps[stepIndex]()) {
        stepIndex += 1;
      }
    }

    console.log(
      `[Simulated Pacing @ 1.5 clicks/s] First Water: ${firstWaterSeconds?.toFixed(1)}s, First Green: ${firstGreenSeconds?.toFixed(1)}s, Life: ${state.life.toFixed(2)}`,
    );

    expect(firstWaterSeconds).not.toBeNull();
    expect(firstGreenSeconds).not.toBeNull();
    expect(firstWaterSeconds!).toBeLessThanOrEqual(180);
    expect(firstGreenSeconds!).toBeLessThanOrEqual(480);
    expect(state.stage).toBe(3);
    expect(state.life).toBeGreaterThan(0);
  });
});
