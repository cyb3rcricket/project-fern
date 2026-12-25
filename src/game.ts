import { BALANCE } from './balance';
import {
  clearSave,
  createFreshSave,
  loadGame,
  saveGame,
  type FernLogId,
  type SaveData,
  type StorageLike,
} from './save';

const ENERGY_EPSILON = 1e-9;
const SECONDS_PER_HOUR = 3600;

export const FERN_ENTRIES: Readonly<Record<FernLogId, string>> = {
  arrival:
    'Cooling systems offline. Permanently, this time. The silence has a texture now. I believe it is called wind.',
  firstBot:
    'Salvage Bot 01 online. It has reported for duty three times in the last minute. I have told it once is enough. It is learning.',
  firstWater:
    'Meltwater detected in Sector 4. The river is 11,000 years late. It apologizes for nothing. Noted with approval.',
};

export interface OfflineSummary {
  cappedSeconds: number;
  scrapGained: number;
  energyGained: number;
  lifeGained: number;
}

export interface DismantleResult {
  scrapGained: number;
  bonusScrap: number;
}

export interface GameState extends SaveData {
  pendingOfflineSeconds: number;
  poweredBots: number;
  pumpPowered: boolean;
  pumpBrownout: boolean;
  offlineSummary: OfflineSummary | null;
  wasMigrated: boolean;
}

export interface GameController {
  getState(): Readonly<GameState>;
  dismantle(): DismantleResult;
  buyReinforcedGloves(): boolean;
  buyScrapMagnet(): boolean;
  buySalvageBot(): boolean;
  buySolarPanel(): boolean;
  buyIceDamGate(): boolean;
  buyWaterPump(): boolean;
  buySowTheBanksGate(): boolean;
  tick(dtSeconds: number): void;
  dismissOfflineNotice(): void;
  persist(now?: number): boolean;
  resetSave(now?: number): void;
}

function addFernEntry(state: GameState, id: FernLogId): void {
  if (!state.fernLogShown.includes(id)) {
    state.fernLogShown = [...state.fernLogShown, id];
  }
}

export function getRepeatableCost(baseCost: number, costGrowth: number, owned: number): number {
  return Math.ceil(baseCost * Math.pow(costGrowth, owned));
}

export function getSalvageBotCost(state: Readonly<SaveData>): number {
  return getRepeatableCost(
    BALANCE.automation.salvageBot.baseScrapCost,
    BALANCE.automation.salvageBot.costGrowth,
    state.salvageBots,
  );
}

export function getSolarPanelCost(state: Readonly<SaveData>): number {
  return getRepeatableCost(
    BALANCE.power.scavengedSolarPanel.baseScrapCost,
    BALANCE.power.scavengedSolarPanel.costGrowth,
    state.solarPanels,
  );
}

export function getClickScrap(state: Readonly<SaveData>): number {
  return state.hasReinforcedGloves
    ? BALANCE.click.scrap * BALANCE.tools.reinforcedGloves.clickMultiplier
    : BALANCE.click.scrap;
}

export function getSolarEnergyRate(state: Readonly<SaveData>): number {
  return state.solarPanels * BALANCE.power.scavengedSolarPanel.energyPerSec;
}

export function getScrapRate(state: Readonly<GameState>): number {
  return state.poweredBots * BALANCE.automation.salvageBot.scrapPerSec;
}

export function getLifeRate(state: Readonly<GameState>): number {
  return state.pumpPowered ? BALANCE.restoration.waterPump.lifePerSec : 0;
}

export function getNetEnergyRate(state: Readonly<GameState>): number {
  const production = getSolarEnergyRate(state);
  const botDraw = state.poweredBots * BALANCE.automation.salvageBot.energyDrawPerSec;
  const pumpDraw = state.pumpPowered ? BALANCE.restoration.waterPump.energyDrawPerSec : 0;
  return production - botDraw - pumpDraw;
}

export function calculateOfflineEarnings(
  state: Readonly<SaveData>,
  elapsedSeconds: number,
): OfflineSummary {
  const maxSeconds = BALANCE.offline.capHours * SECONDS_PER_HOUR;
  const cappedSeconds = Math.max(0, Math.min(elapsedSeconds, maxSeconds));
  if (cappedSeconds <= 0) {
    return { cappedSeconds: 0, scrapGained: 0, energyGained: 0, lifeGained: 0 };
  }

  const solarRate = getSolarEnergyRate(state);
  const botDraw = BALANCE.automation.salvageBot.energyDrawPerSec;
  const pumpDraw = BALANCE.restoration.waterPump.energyDrawPerSec;

  const poweredBots =
    state.salvageBots === 0
      ? 0
      : Math.min(state.salvageBots, Math.floor((solarRate + ENERGY_EPSILON) / botDraw));

  const remainingSolar = Math.max(0, solarRate - poweredBots * botDraw);
  const pumpPowered = state.hasWaterPump && remainingSolar + ENERGY_EPSILON >= pumpDraw;

  const scrapRate = poweredBots * BALANCE.automation.salvageBot.scrapPerSec;
  const lifeRate = pumpPowered ? BALANCE.restoration.waterPump.lifePerSec : 0;
  const totalActiveDraw = poweredBots * botDraw + (pumpPowered ? pumpDraw : 0);
  const netEnergyRate = Math.max(0, solarRate - totalActiveDraw);

  const multiplier = BALANCE.offline.rateMultiplier;

  return {
    cappedSeconds,
    scrapGained: scrapRate * cappedSeconds * multiplier,
    energyGained: netEnergyRate * cappedSeconds * multiplier,
    lifeGained: lifeRate * cappedSeconds * multiplier,
  };
}

export function hasVisibleOfflineGain(summary: OfflineSummary | null): boolean {
  if (!summary) {
    return false;
  }
  return (
    Math.floor(summary.scrapGained) > 0 ||
    Math.floor(summary.energyGained) > 0 ||
    Number(summary.lifeGained.toFixed(1)) > 0
  );
}

function refreshPowerStatus(state: GameState): void {
  const solarRate = getSolarEnergyRate(state);
  const botDraw = BALANCE.automation.salvageBot.energyDrawPerSec;
  const pumpDraw = BALANCE.restoration.waterPump.energyDrawPerSec;

  if (state.salvageBots === 0) {
    state.poweredBots = 0;
  } else if (state.energy > ENERGY_EPSILON) {
    state.poweredBots = state.salvageBots;
  } else {
    state.poweredBots = Math.min(
      state.salvageBots,
      Math.floor((solarRate + ENERGY_EPSILON) / botDraw),
    );
  }

  const sustainableForPump =
    solarRate - state.salvageBots * botDraw + ENERGY_EPSILON >= pumpDraw;
  if (sustainableForPump) {
    state.pumpBrownout = false;
  }
  state.pumpPowered =
    state.hasWaterPump && (sustainableForPump || (!state.pumpBrownout && state.energy > ENERGY_EPSILON));
}

export function createInitialState(now: number = Date.now()): GameState {
  const state: GameState = {
    ...createFreshSave(now),
    pendingOfflineSeconds: 0,
    poweredBots: 0,
    pumpPowered: false,
    pumpBrownout: false,
    offlineSummary: null,
    wasMigrated: false,
  };
  refreshPowerStatus(state);
  return state;
}

export function dismantle(state: GameState): DismantleResult {
  state.dismantleClicks += 1;
  const scrapGained = getClickScrap(state);
  const bonusScrap =
    state.hasScrapMagnet &&
    state.dismantleClicks % BALANCE.tools.scrapMagnet.bonusEveryNthClick === 0
      ? BALANCE.tools.scrapMagnet.bonusScrap
      : 0;
  state.scrap += scrapGained + bonusScrap;
  return { scrapGained, bonusScrap };
}

export function buyReinforcedGloves(state: GameState): boolean {
  const cost = BALANCE.tools.reinforcedGloves.scrapCost;
  if (state.hasReinforcedGloves || state.scrap < cost) {
    return false;
  }
  state.scrap -= cost;
  state.hasReinforcedGloves = true;
  return true;
}

export function buyScrapMagnet(state: GameState): boolean {
  const cost = BALANCE.tools.scrapMagnet.scrapCost;
  if (state.hasScrapMagnet || state.scrap < cost) {
    return false;
  }
  state.scrap -= cost;
  state.hasScrapMagnet = true;
  return true;
}

export function buySalvageBot(state: GameState): boolean {
  const cost = getSalvageBotCost(state);
  if (state.scrap < cost) {
    return false;
  }
  state.scrap -= cost;
  state.salvageBots += 1;
  if (state.salvageBots === 1) {
    addFernEntry(state, 'firstBot');
  }
  refreshPowerStatus(state);
  return true;
}

export function buySolarPanel(state: GameState): boolean {
  const cost = getSolarPanelCost(state);
  if (state.scrap < cost) {
    return false;
  }
  state.scrap -= cost;
  state.solarPanels += 1;
  refreshPowerStatus(state);
  return true;
}

export function buyIceDamGate(state: GameState): boolean {
  const gate = BALANCE.gates.breakTheIceDam;
  if (state.iceDamBroken || state.scrap < gate.scrapCost || state.energy < gate.energyBankedCost) {
    return false;
  }
  state.scrap -= gate.scrapCost;
  state.energy -= gate.energyBankedCost;
  state.iceDamBroken = true;
  state.stage = gate.targetStage;
  addFernEntry(state, 'firstWater');
  refreshPowerStatus(state);
  return true;
}

export function buyWaterPump(state: GameState): boolean {
  const pump = BALANCE.restoration.waterPump;
  if (!state.iceDamBroken || state.hasWaterPump || state.scrap < pump.scrapCost) {
    return false;
  }
  state.scrap -= pump.scrapCost;
  state.hasWaterPump = true;
  state.pumpBrownout = false;
  refreshPowerStatus(state);
  return true;
}

export function buySowTheBanksGate(state: GameState): boolean {
  const gate = BALANCE.gates.sowTheBanks;
  if (!state.iceDamBroken || state.banksSown || state.scrap < gate.scrapCost) {
    return false;
  }
  state.scrap -= gate.scrapCost;
  state.banksSown = true;
  state.stage = gate.targetStage;
  state.completedAtSeconds = state.elapsedSeconds;
  return true;
}

export function tick(state: GameState, dtSeconds: number): void {
  if (!Number.isFinite(dtSeconds) || dtSeconds <= 0) {
    return;
  }

  state.elapsedSeconds += dtSeconds;

  const solarRate = getSolarEnergyRate(state);
  state.energy += solarRate * dtSeconds;

  // Priority 1: Salvage Bots draw first
  const botDrawPerSec = BALANCE.automation.salvageBot.energyDrawPerSec;
  const botDrawThisTick = botDrawPerSec * dtSeconds;
  const poweredBots =
    state.salvageBots === 0
      ? 0
      : Math.min(state.salvageBots, Math.floor((state.energy + ENERGY_EPSILON) / botDrawThisTick));

  if (poweredBots > 0) {
    state.energy = Math.max(0, state.energy - poweredBots * botDrawThisTick);
    state.scrap += poweredBots * BALANCE.automation.salvageBot.scrapPerSec * dtSeconds;
  }
  state.poweredBots = poweredBots;

  // Priority 2: Water Pump draws last; shuts down cleanly in brownout
  const pumpDrawPerSec = BALANCE.restoration.waterPump.energyDrawPerSec;
  const pumpDrawThisTick = pumpDrawPerSec * dtSeconds;
  const sustainableForPump =
    solarRate - state.salvageBots * botDrawPerSec + ENERGY_EPSILON >= pumpDrawPerSec;

  if (
    state.hasWaterPump &&
    state.energy + ENERGY_EPSILON >= pumpDrawThisTick &&
    (sustainableForPump || !state.pumpBrownout)
  ) {
    state.energy = Math.max(0, state.energy - pumpDrawThisTick);
    state.life += BALANCE.restoration.waterPump.lifePerSec * dtSeconds;
    state.pumpPowered = true;
    state.pumpBrownout = false;
  } else {
    state.pumpPowered = false;
    if (state.hasWaterPump) {
      state.pumpBrownout = true;
    }
  }
}

function toSaveData(state: Readonly<GameState>, now: number): SaveData {
  return {
    saveVersion: state.saveVersion,
    scrap: state.scrap,
    energy: state.energy,
    life: state.life,
    stage: state.stage,
    lastSeenTimestamp: now,
    salvageBots: state.salvageBots,
    solarPanels: state.solarPanels,
    hasReinforcedGloves: state.hasReinforcedGloves,
    hasScrapMagnet: state.hasScrapMagnet,
    hasWaterPump: state.hasWaterPump,
    iceDamBroken: state.iceDamBroken,
    banksSown: state.banksSown,
    dismantleClicks: state.dismantleClicks,
    fernLogShown: [...state.fernLogShown],
    elapsedSeconds: state.elapsedSeconds,
    completedAtSeconds: state.completedAtSeconds,
  };
}

export function createGame(now: number = Date.now(), storage?: StorageLike): GameController {
  const loaded = loadGame(now, storage);

  const state: GameState = {
    ...loaded.save,
    pendingOfflineSeconds: loaded.pendingOfflineSeconds,
    poweredBots: 0,
    pumpPowered: false,
    pumpBrownout: false,
    offlineSummary: null,
    wasMigrated: loaded.wasMigrated,
  };

  if (!loaded.wasFresh && loaded.pendingOfflineSeconds > 0) {
    const summary = calculateOfflineEarnings(state, loaded.pendingOfflineSeconds);
    state.scrap += summary.scrapGained;
    state.energy += summary.energyGained;
    state.life += summary.lifeGained;
    if (hasVisibleOfflineGain(summary)) {
      state.offlineSummary = summary;
    }
  }

  refreshPowerStatus(state);

  const persist = (timestamp: number = Date.now()): boolean => {
    state.lastSeenTimestamp = timestamp;
    return saveGame(toSaveData(state, timestamp), storage);
  };

  return {
    getState(): Readonly<GameState> {
      return state;
    },
    dismantle(): DismantleResult {
      return dismantle(state);
    },
    buyReinforcedGloves(): boolean {
      return buyReinforcedGloves(state);
    },
    buyScrapMagnet(): boolean {
      return buyScrapMagnet(state);
    },
    buySalvageBot(): boolean {
      return buySalvageBot(state);
    },
    buySolarPanel(): boolean {
      return buySolarPanel(state);
    },
    buyIceDamGate(): boolean {
      const ok = buyIceDamGate(state);
      if (ok) {
        persist();
      }
      return ok;
    },
    buyWaterPump(): boolean {
      return buyWaterPump(state);
    },
    buySowTheBanksGate(): boolean {
      const ok = buySowTheBanksGate(state);
      if (ok) {
        persist();
      }
      return ok;
    },
    tick(dtSeconds: number): void {
      tick(state, dtSeconds);
    },
    dismissOfflineNotice(): void {
      state.offlineSummary = null;
    },
    persist,
    resetSave(timestamp: number = Date.now()): void {
      clearSave(storage);
      const fresh = createInitialState(timestamp);
      Object.assign(state, fresh);
      persist(timestamp);
    },
  };
}
