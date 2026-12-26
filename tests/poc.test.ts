import { describe, expect, it } from 'vitest';
import { BALANCE } from '../src/balance';
import {
  buyCoolingLoopTurbine,
  buyCrewTraining,
  buyCuttingTorch,
  buyDeconstructionRig,
  buyDepartGate,
  buyGroveTender,
  buyHaulerBot,
  buyIceDamGate,
  buyRainCatcher,
  buyRaiseTheOutpostGate,
  buyReinforcedGloves,
  buySalvageBot,
  buyScrapMagnet,
  buyScrubTheSkyGate,
  buySeedSpreader,
  buySolarPanel,
  buySowTheBanksGate,
  buyWakeTheForestGate,
  buyWaterPump,
  buyWindFrame,
  calculateOfflineEarnings,
  createGame,
  createInitialState,
  dismantle,
  getClickScrap,
  getCoolingLoopTurbineCost,
  getDeconstructionRigCost,
  getEnergyProductionRate,
  getHaulerBotCost,
  getLifeRate,
  getSalvageBotCost,
  getScrapRate,
  getSolarPanelCost,
  getWindFrameCost,
  tick,
  type GameState,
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

// ── Existing 12 PoC tests (regression suite) ────────────────────────────────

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

describe('save migration and offline earnings', () => {
  it('migrates a v1 skeleton save to current saveVersion without wiping resources or stage', () => {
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
    expect(st.lifetimeLifeEarned).toBeCloseTo(6, 6);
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
      `[Simulated PoC Pacing @ 1.5 clicks/s] First Water: ${firstWaterSeconds?.toFixed(1)}s, First Green: ${firstGreenSeconds?.toFixed(1)}s, Life: ${state.life.toFixed(2)}`,
    );

    expect(firstWaterSeconds).not.toBeNull();
    expect(firstGreenSeconds).not.toBeNull();
    expect(firstWaterSeconds!).toBeLessThanOrEqual(180);
    expect(firstGreenSeconds!).toBeLessThanOrEqual(480);
    expect(state.stage).toBe(3);
    expect(state.life).toBeGreaterThan(0);
  });
});

// ── Phase 3A tests: v1 items, Stages 4–6 gates, Depart, brownout, v2->v3 migration ──

describe('v1 items: tools, bots, power, and restoration', () => {
  it('buys Cutting Torch (150, click 2 -> 4) and Crew Training (900, click 4 -> 12) with prerequisites', () => {
    const state = createInitialState();
    state.scrap = 2000;

    // Cutting Torch requires Reinforced Gloves
    expect(buyCuttingTorch(state)).toBe(false);
    expect(buyCrewTraining(state)).toBe(false);

    expect(buyReinforcedGloves(state)).toBe(true);
    expect(getClickScrap(state)).toBe(2);

    // Crew Training requires Cutting Torch
    expect(buyCrewTraining(state)).toBe(false);

    const beforeTorch = state.scrap;
    expect(buyCuttingTorch(state)).toBe(true);
    expect(beforeTorch - state.scrap).toBe(150);
    expect(getClickScrap(state)).toBe(4);
    expect(buyCuttingTorch(state)).toBe(false); // no rebuy

    const beforeCrew = state.scrap;
    expect(buyCrewTraining(state)).toBe(true);
    expect(beforeCrew - state.scrap).toBe(900);
    expect(getClickScrap(state)).toBe(12);
    expect(buyCrewTraining(state)).toBe(false); // no rebuy
  });

  it('prices and runs Hauler Bot, Deconstruction Rig, Wind Frame, and Cooling-Loop Turbine at exact NUMBERS values', () => {
    const state = createInitialState();

    // Base costs and ×1.15 round-up 2nd costs
    expect(getHaulerBotCost(state)).toBe(400);
    expect(getDeconstructionRigCost(state)).toBe(3000);
    expect(getWindFrameCost(state)).toBe(45);
    expect(getCoolingLoopTurbineCost(state)).toBe(500);

    state.scrap = 10000;
    expect(buyHaulerBot(state)).toBe(true);
    expect(getHaulerBotCost(state)).toBe(Math.ceil(400 * 1.15)); // 460

    expect(buyDeconstructionRig(state)).toBe(true);
    expect(getDeconstructionRigCost(state)).toBe(Math.ceil(3000 * 1.15)); // 3450

    expect(buyWindFrame(state)).toBe(true);
    expect(getWindFrameCost(state)).toBe(Math.ceil(45 * 1.15)); // 52

    expect(buyCoolingLoopTurbine(state)).toBe(true);
    expect(getCoolingLoopTurbineCost(state)).toBe(Math.ceil(500 * 1.15)); // 575

    // Energy production: 3 (Wind) + 15 (Turbine) = 18 E/s
    expect(getEnergyProductionRate(state)).toBe(18);

    // Tick 1s: Hauler (+8 Scrap, -2 E) + Rig (+50 Scrap, -5 E) = +58 Scrap/s, +11 net E/s
    const scrapBefore = state.scrap;
    tick(state, 1);
    expect(state.scrap - scrapBefore).toBeCloseTo(58, 6);
    expect(state.energy).toBeCloseTo(11, 6);
    expect(getScrapRate(state)).toBe(58);
  });

  it('stage-gates Seed Spreader (S3), Rain Catcher (S4), and Grove Tender (S5) and sums Life rates', () => {
    const state = createInitialState();
    state.scrap = 5000;
    state.coolingLoopTurbines = 2; // +30 E/s (plenty for all 4 Life producers = 17 E/s)

    // Locked at Stage 1
    expect(buyWaterPump(state)).toBe(false);
    expect(buySeedSpreader(state)).toBe(false);
    expect(buyRainCatcher(state)).toBe(false);
    expect(buyGroveTender(state)).toBe(false);

    // Stage 2: Pump only (+0.1/s)
    state.stage = 2;
    state.iceDamBroken = true;
    expect(buyWaterPump(state)).toBe(true);
    expect(buySeedSpreader(state)).toBe(false);
    tick(state, 1);
    expect(getLifeRate(state)).toBeCloseTo(0.1, 6);

    // Stage 3: Seed Spreader (+0.2/s -> 0.3/s total)
    state.stage = 3;
    state.banksSown = true;
    expect(buySeedSpreader(state)).toBe(true);
    expect(buyRainCatcher(state)).toBe(false);
    tick(state, 1);
    expect(getLifeRate(state)).toBeCloseTo(0.3, 6);

    // Stage 4: Rain Catcher (+0.5/s -> 0.8/s total)
    state.stage = 4;
    state.skyScrubbed = true;
    expect(buyRainCatcher(state)).toBe(true);
    expect(buyGroveTender(state)).toBe(false);
    tick(state, 1);
    expect(getLifeRate(state)).toBeCloseTo(0.8, 6);

    // Stage 5: Grove Tender (+1.5/s -> 2.3/s total)
    state.stage = 5;
    state.forestWoken = true;
    expect(buyGroveTender(state)).toBe(true);
    const lifeBefore = state.life;
    const lifetimeBefore = state.lifetimeLifeEarned;
    tick(state, 1);
    expect(getLifeRate(state)).toBeCloseTo(2.3, 6);
    expect(state.life - lifeBefore).toBeCloseTo(2.3, 6);
    expect(state.lifetimeLifeEarned - lifetimeBefore).toBeCloseTo(2.3, 6);
  });
});

describe('Stages 4–6 gates, lifetime Life tracking, and Depart', () => {
  it('deducts Scrap and Life for Stages 4–6 gates, refuses early/rebuy, and checks lifetime Life on Depart', () => {
    const state = createInitialState();
    state.scrap = 10000;
    state.energy = 100;
    state.life = 6000;
    state.lifetimeLifeEarned = 6000;

    // Cannot buy Stage 4–6 or Depart before earlier stages
    expect(buyScrubTheSkyGate(state)).toBe(false);
    expect(buyWakeTheForestGate(state)).toBe(false);
    expect(buyRaiseTheOutpostGate(state)).toBe(false);
    expect(buyDepartGate(state)).toBe(false);

    expect(buyIceDamGate(state)).toBe(true);
    expect(buySowTheBanksGate(state)).toBe(true);

    // Stage 4: Scrub the Sky (200 Scrap + 150 Life)
    const scrapBefore4 = state.scrap;
    const lifeBefore4 = state.life;
    expect(buyScrubTheSkyGate(state)).toBe(true);
    expect(scrapBefore4 - state.scrap).toBe(200);
    expect(lifeBefore4 - state.life).toBe(150);
    expect(state.lifetimeLifeEarned).toBe(6000); // lifetime never decreases
    expect(state.stage).toBe(4);
    expect(buyScrubTheSkyGate(state)).toBe(false);

    // Stage 5: Wake the Forest (1,200 Scrap + 1,200 Life)
    const scrapBefore5 = state.scrap;
    const lifeBefore5 = state.life;
    expect(buyWakeTheForestGate(state)).toBe(true);
    expect(scrapBefore5 - state.scrap).toBe(1200);
    expect(lifeBefore5 - state.life).toBe(1200);
    expect(state.stage).toBe(5);
    expect(buyWakeTheForestGate(state)).toBe(false);

    // Stage 6: Raise the Outpost (5,000 Scrap + 4,000 Life)
    const scrapBefore6 = state.scrap;
    const lifeBefore6 = state.life;
    expect(buyRaiseTheOutpostGate(state)).toBe(true);
    expect(scrapBefore6 - state.scrap).toBe(5000);
    expect(lifeBefore6 - state.life).toBe(4000);
    expect(state.stage).toBe(6);
    expect(buyRaiseTheOutpostGate(state)).toBe(false);

    // Depart refuses while lifetimeLifeEarned < 10,000
    expect(state.lifetimeLifeEarned).toBe(6000);
    expect(buyDepartGate(state)).toBe(false);

    // Depart succeeds when Outpost raised AND lifetimeLifeEarned >= 10,000,
    // even if current Life balance is < 10,000 due to gate spending (5,350 spent -> 4,650 current)
    state.life = 4650;
    state.lifetimeLifeEarned = 10000;
    state.elapsedSeconds = 9999;
    expect(buyDepartGate(state)).toBe(true);
    expect(state.planetComplete).toBe(true);
    expect(state.planetCompletedAtSeconds).toBe(9999);
    expect(state.life).toBe(4650); // Depart does not deduct Life
    expect(buyDepartGate(state)).toBe(false);

    // Sandbox continues after Depart
    state.coolingLoopTurbines = 1;
    state.salvageBots = 1;
    const scrapAfterDepart = state.scrap;
    tick(state, 2);
    expect(state.scrap).toBeCloseTo(scrapAfterDepart + 2, 6);
  });
});

describe('extended brownout priority (all 4 Life producers stop before any bot slows)', () => {
  it('stops all four Life producers before any Salvage Bot, Hauler Bot, or Deconstruction Rig slows', () => {
    const state = createInitialState();
    state.stage = 5;
    state.iceDamBroken = true;
    state.banksSown = true;
    state.skyScrubbed = true;
    state.forestWoken = true;

    // Power = 4 Solar = +8 E/s
    // Bots = 1 Salvage (1) + 1 Hauler (2) + 1 Rig (5) = 8 E/s total -> exact match for bots
    // Life = Pump (2) + Seed Spreader (3) + Rain Catcher (4) + Grove Tender (8) = 17 E/s total
    state.solarPanels = 4;
    state.salvageBots = 1;
    state.haulerBots = 1;
    state.deconstructionRigs = 1;
    state.hasWaterPump = true;
    state.hasSeedSpreader = true;
    state.hasRainCatcher = true;
    state.hasGroveTender = true;
    state.energy = 0;

    for (let i = 0; i < 5; i += 1) {
      tick(state, 1);
      expect(state.poweredBots).toBe(1);
      expect(state.poweredHaulerBots).toBe(1);
      expect(state.poweredDeconstructionRigs).toBe(1);
      expect(state.pumpPowered).toBe(false);
      expect(state.seedSpreaderPowered).toBe(false);
      expect(state.rainCatcherPowered).toBe(false);
      expect(state.groveTenderPowered).toBe(false);
    }

    // Bots produced full 59 Scrap/s × 5s = 295 Scrap; Life stayed 0
    expect(state.scrap).toBeCloseTo(295, 6);
    expect(state.life).toBe(0);
    expect(state.energy).toBeGreaterThanOrEqual(0);
  });

  it('prevents Life producers from stealing leftover energy when a bot is starved', () => {
    const state = createInitialState();
    state.stage = 2;
    state.iceDamBroken = true;
    state.solarPanels = 3; // +6 E/s
    state.haulerBots = 1; // -2 E/s
    state.deconstructionRigs = 1; // -5 E/s (needs 5, only 4 left -> starved)
    state.hasWaterPump = true; // -2 E/s
    state.energy = 0;

    tick(state, 1);
    expect(state.poweredHaulerBots).toBe(1);
    expect(state.poweredDeconstructionRigs).toBe(0);
    expect(state.pumpPowered).toBe(false);
    expect(state.life).toBe(0);
  });
});

describe('save v2 -> v3 migration', () => {
  it('migrates a PoC-era v2 save mid-game preserving progress and initialising lifetimeLifeEarned to current Life', () => {
    const storage = createMemoryStorage();
    const t0 = 1_700_000_000_000;
    const v2Fixture = {
      saveVersion: 2,
      scrap: 64,
      energy: 18,
      life: 4.2,
      stage: 2,
      lastSeenTimestamp: t0,
      salvageBots: 2,
      solarPanels: 2,
      hasReinforcedGloves: true,
      hasScrapMagnet: true,
      hasWaterPump: true,
      iceDamBroken: true,
      banksSown: false,
      dismantleClicks: 85,
      fernLogShown: ['arrival', 'firstBot', 'firstWater'],
      elapsedSeconds: 145,
      completedAtSeconds: null,
    };
    storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(v2Fixture));

    const loaded = loadGame(t0 + 10_000, storage);
    expect(loaded.wasFresh).toBe(false);
    expect(loaded.wasMigrated).toBe(true);
    expect(loaded.pendingOfflineSeconds).toBe(10);

    const s = loaded.save;
    expect(s.saveVersion).toBe(3);
    expect(s.scrap).toBe(64);
    expect(s.energy).toBe(18);
    expect(s.life).toBeCloseTo(4.2, 6);
    // Documented v2 -> v3 approximation: lifetimeLifeEarned starts at saved v2 Life balance
    expect(s.lifetimeLifeEarned).toBeCloseTo(4.2, 6);
    expect(s.stage).toBe(2);
    expect(s.salvageBots).toBe(2);
    expect(s.solarPanels).toBe(2);
    expect(s.hasReinforcedGloves).toBe(true);
    expect(s.hasScrapMagnet).toBe(true);
    expect(s.hasWaterPump).toBe(true);
    expect(s.iceDamBroken).toBe(true);
    expect(s.banksSown).toBe(false);
    expect(s.dismantleClicks).toBe(85);
    expect(s.fernLogShown).toEqual(['arrival', 'firstBot', 'firstWater']);
    expect(s.elapsedSeconds).toBe(145);

    // New v3 fields default cleanly
    expect(s.haulerBots).toBe(0);
    expect(s.deconstructionRigs).toBe(0);
    expect(s.windFrames).toBe(0);
    expect(s.coolingLoopTurbines).toBe(0);
    expect(s.hasCuttingTorch).toBe(false);
    expect(s.hasCrewTraining).toBe(false);
    expect(s.hasSeedSpreader).toBe(false);
    expect(s.hasRainCatcher).toBe(false);
    expect(s.hasGroveTender).toBe(false);
    expect(s.skyScrubbed).toBe(false);
    expect(s.forestWoken).toBe(false);
    expect(s.outpostRaised).toBe(false);
    expect(s.planetComplete).toBe(false);
    expect(s.planetCompletedAtSeconds).toBeNull();
  });
});

// ── Full-game pacing simulation (report, do not tune) ──────────────────────

interface PacingReport {
  stage2Seconds: number | null;
  stage3Seconds: number | null;
  stage4Seconds: number | null;
  stage5Seconds: number | null;
  stage6Seconds: number | null;
  departSeconds: number | null;
  offlineScrapGained: number;
  offlineLifeGained: number;
}

function runFullGameSim(insertEightHourOfflineAtStage3To4: boolean): PacingReport {
  const state: GameState = createInitialState();
  const dt = 1 / 3; // 3 ticks/s -> 1 click every 2 ticks = 1.5 clicks/s
  const maxActiveSeconds = 10 * 3600; // safety ceiling

  const report: PacingReport = {
    stage2Seconds: null,
    stage3Seconds: null,
    stage4Seconds: null,
    stage5Seconds: null,
    stage6Seconds: null,
    departSeconds: null,
    offlineScrapGained: 0,
    offlineLifeGained: 0,
  };

  let offlineApplied = false;
  let tickCount = 0;

  const getActiveDrawIfAllOwnedPowered = (): number => {
    let draw =
      state.salvageBots * BALANCE.automation.salvageBot.energyDrawPerSec +
      state.haulerBots * BALANCE.automation.haulerBot.energyDrawPerSec +
      state.deconstructionRigs * BALANCE.automation.deconstructionRig.energyDrawPerSec;
    if (state.hasWaterPump) draw += BALANCE.restoration.waterPump.energyDrawPerSec;
    if (state.hasSeedSpreader) draw += BALANCE.restoration.seedSpreader.energyDrawPerSec;
    if (state.hasRainCatcher) draw += BALANCE.restoration.rainCatcher.energyDrawPerSec;
    if (state.hasGroveTender) draw += BALANCE.restoration.groveTender.energyDrawPerSec;
    return draw;
  };

  const buyCheapestPower = (): boolean => {
    const candidates: Array<{ cost: number; buy: () => boolean }> = [
      { cost: getSolarPanelCost(state), buy: () => buySolarPanel(state) },
      { cost: getWindFrameCost(state), buy: () => buyWindFrame(state) },
      { cost: getCoolingLoopTurbineCost(state), buy: () => buyCoolingLoopTurbine(state) },
    ].sort((a, b) => a.cost - b.cost);
    for (const c of candidates) {
      if (state.scrap >= c.cost) {
        return c.buy();
      }
    }
    return false;
  };

  const tryPurchaseStep = (): boolean => {
    // 1. Gates as soon as affordable
    if (!state.iceDamBroken && buyIceDamGate(state)) {
      report.stage2Seconds = state.elapsedSeconds;
      return true;
    }
    if (state.iceDamBroken && !state.banksSown && buySowTheBanksGate(state)) {
      report.stage3Seconds = state.elapsedSeconds;
      return true;
    }
    if (state.banksSown && !state.skyScrubbed && buyScrubTheSkyGate(state)) {
      report.stage4Seconds = state.elapsedSeconds;
      if (insertEightHourOfflineAtStage3To4 && !offlineApplied) {
        offlineApplied = true;
        const summary = calculateOfflineEarnings(state, BALANCE.offline.capHours * 3600);
        state.scrap += summary.scrapGained;
        state.energy += summary.energyGained;
        state.life += summary.lifeGained;
        state.lifetimeLifeEarned += summary.lifeGained;
        report.offlineScrapGained = summary.scrapGained;
        report.offlineLifeGained = summary.lifeGained;
      }
      return true;
    }
    if (state.skyScrubbed && !state.forestWoken && buyWakeTheForestGate(state)) {
      report.stage5Seconds = state.elapsedSeconds;
      return true;
    }
    if (state.forestWoken && !state.outpostRaised && buyRaiseTheOutpostGate(state)) {
      report.stage6Seconds = state.elapsedSeconds;
      return true;
    }
    if (state.outpostRaised && !state.planetComplete && buyDepartGate(state)) {
      report.departSeconds = state.elapsedSeconds;
      return true;
    }

    // 2. If power is short for owned machines (or we need energy banked for Ice Dam), buy cheapest power
    const prod = getEnergyProductionRate(state);
    const draw = getActiveDrawIfAllOwnedPowered();
    const needsEnergyForIceDam = !state.iceDamBroken && state.salvageBots >= 1 && prod <= draw;
    if (prod < draw || needsEnergyForIceDam) {
      return buyCheapestPower();
    }

    // 3. Life producers immediately when stage-unlocked (and reserve power if needed)
    if (state.stage >= 2 && !state.hasWaterPump && buyWaterPump(state)) return true;
    if (state.stage >= 3 && !state.hasSeedSpreader && buySeedSpreader(state)) return true;
    if (state.stage >= 4 && !state.hasRainCatcher && buyRainCatcher(state)) return true;
    if (state.stage >= 5 && !state.hasGroveTender && buyGroveTender(state)) return true;

    // 4. Cheapest productive purchase available (tools + automation + power for headroom)
    // Skip buying more scrap producers once Outpost is raised (only waiting on lifetime Life)
    if (state.outpostRaised) {
      return false;
    }

    const candidates: Array<{ cost: number; buy: () => boolean }> = [];
    if (!state.hasReinforcedGloves) {
      candidates.push({
        cost: BALANCE.tools.reinforcedGloves.scrapCost,
        buy: () => buyReinforcedGloves(state),
      });
    }
    if (!state.hasScrapMagnet) {
      candidates.push({
        cost: BALANCE.tools.scrapMagnet.scrapCost,
        buy: () => buyScrapMagnet(state),
      });
    }
    if (state.hasReinforcedGloves && !state.hasCuttingTorch) {
      candidates.push({
        cost: BALANCE.tools.cuttingTorch.scrapCost,
        buy: () => buyCuttingTorch(state),
      });
    }
    if (state.hasCuttingTorch && !state.hasCrewTraining) {
      candidates.push({
        cost: BALANCE.tools.crewTraining.scrapCost,
        buy: () => buyCrewTraining(state),
      });
    }

    // Don't starve gate Scrap once Life is already ready for next gate
    const savingForIceDam =
      !state.iceDamBroken &&
      state.hasReinforcedGloves &&
      state.hasScrapMagnet &&
      state.salvageBots >= 1 &&
      prod > draw;
    const savingForStage3 = state.iceDamBroken && !state.banksSown && state.hasWaterPump && prod >= draw;
    const savingForStage4 =
      state.banksSown && !state.skyScrubbed && state.life >= BALANCE.gates.scrubTheSky.lifeCost;
    const savingForStage5 =
      state.skyScrubbed && !state.forestWoken && state.life >= BALANCE.gates.wakeTheForest.lifeCost;
    const savingForStage6 =
      state.forestWoken &&
      !state.outpostRaised &&
      state.life >= BALANCE.gates.raiseTheOutpost.lifeCost;

    if (
      !savingForIceDam &&
      !savingForStage3 &&
      !savingForStage4 &&
      !savingForStage5 &&
      !savingForStage6
    ) {
      candidates.push({ cost: getSalvageBotCost(state), buy: () => buySalvageBot(state) });
      candidates.push({ cost: getHaulerBotCost(state), buy: () => buyHaulerBot(state) });
      candidates.push({
        cost: getDeconstructionRigCost(state),
        buy: () => buyDeconstructionRig(state),
      });
    }

    candidates.sort((a, b) => a.cost - b.cost);
    for (const c of candidates) {
      if (state.scrap >= c.cost) {
        return c.buy();
      }
    }
    return false;
  };

  while (!state.planetComplete && state.elapsedSeconds < maxActiveSeconds) {
    tick(state, dt);
    tickCount += 1;
    if (tickCount % 2 === 1) {
      dismantle(state);
    }
    while (tryPurchaseStep()) {
      // keep buying while affordable
    }
  }

  return report;
}

function fmtTime(sec: number | null): string {
  if (sec === null) return 'n/a';
  const total = Math.round(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')} (${sec.toFixed(1)}s)`;
}

describe('full-game pacing simulation (report only, no balance retuning)', () => {
  it('simulates fresh save -> Depart active-only and with one 8-hour offline block at Stage 3->4', () => {
    const activeOnly = runFullGameSim(false);
    const withOffline = runFullGameSim(true);

    const postOfflineActive =
      withOffline.departSeconds !== null && withOffline.stage4Seconds !== null
        ? withOffline.departSeconds - withOffline.stage4Seconds
        : null;

    console.log('\n=== FULL-GAME PACING SIMULATION (@ 1.5 clicks/sec, cheapest productive policy) ===');
    console.log(
      `Active-only | S2 First Water: ${fmtTime(activeOnly.stage2Seconds)} | S3 First Green: ${fmtTime(activeOnly.stage3Seconds)} | S4 Open Sky: ${fmtTime(activeOnly.stage4Seconds)} | S5 Wild Return: ${fmtTime(activeOnly.stage5Seconds)} | S6 Living World: ${fmtTime(activeOnly.stage6Seconds)} | Depart: ${fmtTime(activeOnly.departSeconds)}`,
    );
    console.log(
      `With 8h offline @ S3->S4 | S2: ${fmtTime(withOffline.stage2Seconds)} | S3: ${fmtTime(withOffline.stage3Seconds)} | S4: ${fmtTime(withOffline.stage4Seconds)} | (+${withOffline.offlineScrapGained.toFixed(0)} Scrap, +${withOffline.offlineLifeGained.toFixed(1)} Life offline) | S5: ${fmtTime(withOffline.stage5Seconds)} | S6: ${fmtTime(withOffline.stage6Seconds)} | Depart active: ${fmtTime(withOffline.departSeconds)} | Post-offline active: ${fmtTime(postOfflineActive)}`,
    );

    expect(activeOnly.stage2Seconds).not.toBeNull();
    expect(activeOnly.stage3Seconds).not.toBeNull();
    expect(activeOnly.stage4Seconds).not.toBeNull();
    expect(activeOnly.stage5Seconds).not.toBeNull();
    expect(activeOnly.stage6Seconds).not.toBeNull();
    expect(activeOnly.departSeconds).not.toBeNull();

    expect(withOffline.departSeconds).not.toBeNull();
    expect(withOffline.departSeconds!).toBeLessThanOrEqual(activeOnly.departSeconds!);
  });
});
