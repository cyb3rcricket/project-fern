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
  poweredHaulerBots: number;
  poweredDeconstructionRigs: number;
  pumpPowered: boolean;
  pumpBrownout: boolean;
  seedSpreaderPowered: boolean;
  seedSpreaderBrownout: boolean;
  rainCatcherPowered: boolean;
  rainCatcherBrownout: boolean;
  groveTenderPowered: boolean;
  groveTenderBrownout: boolean;
  offlineSummary: OfflineSummary | null;
  wasMigrated: boolean;
}

export interface GameController {
  getState(): Readonly<GameState>;
  dismantle(): DismantleResult;
  buyReinforcedGloves(): boolean;
  buyScrapMagnet(): boolean;
  buyCuttingTorch(): boolean;
  buyCrewTraining(): boolean;
  buySalvageBot(): boolean;
  buyHaulerBot(): boolean;
  buyDeconstructionRig(): boolean;
  buySolarPanel(): boolean;
  buyWindFrame(): boolean;
  buyCoolingLoopTurbine(): boolean;
  buyIceDamGate(): boolean;
  buyWaterPump(): boolean;
  buySowTheBanksGate(): boolean;
  buySeedSpreader(): boolean;
  buyScrubTheSkyGate(): boolean;
  buyRainCatcher(): boolean;
  buyWakeTheForestGate(): boolean;
  buyGroveTender(): boolean;
  buyRaiseTheOutpostGate(): boolean;
  buyDepartGate(): boolean;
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

export function getHaulerBotCost(state: Readonly<SaveData>): number {
  return getRepeatableCost(
    BALANCE.automation.haulerBot.baseScrapCost,
    BALANCE.automation.haulerBot.costGrowth,
    state.haulerBots,
  );
}

export function getDeconstructionRigCost(state: Readonly<SaveData>): number {
  return getRepeatableCost(
    BALANCE.automation.deconstructionRig.baseScrapCost,
    BALANCE.automation.deconstructionRig.costGrowth,
    state.deconstructionRigs,
  );
}

export function getSolarPanelCost(state: Readonly<SaveData>): number {
  return getRepeatableCost(
    BALANCE.power.scavengedSolarPanel.baseScrapCost,
    BALANCE.power.scavengedSolarPanel.costGrowth,
    state.solarPanels,
  );
}

export function getWindFrameCost(state: Readonly<SaveData>): number {
  return getRepeatableCost(
    BALANCE.power.windFrame.baseScrapCost,
    BALANCE.power.windFrame.costGrowth,
    state.windFrames,
  );
}

export function getCoolingLoopTurbineCost(state: Readonly<SaveData>): number {
  return getRepeatableCost(
    BALANCE.power.coolingLoopTurbine.baseScrapCost,
    BALANCE.power.coolingLoopTurbine.costGrowth,
    state.coolingLoopTurbines,
  );
}

export function getClickScrap(state: Readonly<SaveData>): number {
  let value = BALANCE.click.scrap;
  if (state.hasReinforcedGloves) {
    value *= BALANCE.tools.reinforcedGloves.clickMultiplier;
  }
  if (state.hasCuttingTorch) {
    value *= BALANCE.tools.cuttingTorch.clickMultiplier;
  }
  if (state.hasCrewTraining) {
    value *= BALANCE.tools.crewTraining.clickMultiplier;
  }
  return value;
}

export function getSolarEnergyRate(state: Readonly<SaveData>): number {
  return state.solarPanels * BALANCE.power.scavengedSolarPanel.energyPerSec;
}

export function getEnergyProductionRate(state: Readonly<SaveData>): number {
  return (
    state.solarPanels * BALANCE.power.scavengedSolarPanel.energyPerSec +
    state.windFrames * BALANCE.power.windFrame.energyPerSec +
    state.coolingLoopTurbines * BALANCE.power.coolingLoopTurbine.energyPerSec
  );
}

function getTotalBotEnergyDemand(state: Readonly<SaveData>): number {
  return (
    state.salvageBots * BALANCE.automation.salvageBot.energyDrawPerSec +
    state.haulerBots * BALANCE.automation.haulerBot.energyDrawPerSec +
    state.deconstructionRigs * BALANCE.automation.deconstructionRig.energyDrawPerSec
  );
}

export function getScrapRate(state: Readonly<GameState>): number {
  return (
    state.poweredBots * BALANCE.automation.salvageBot.scrapPerSec +
    state.poweredHaulerBots * BALANCE.automation.haulerBot.scrapPerSec +
    state.poweredDeconstructionRigs * BALANCE.automation.deconstructionRig.scrapPerSec
  );
}

export function getLifeRate(state: Readonly<GameState>): number {
  let rate = 0;
  if (state.pumpPowered) {
    rate += BALANCE.restoration.waterPump.lifePerSec;
  }
  if (state.seedSpreaderPowered) {
    rate += BALANCE.restoration.seedSpreader.lifePerSec;
  }
  if (state.rainCatcherPowered) {
    rate += BALANCE.restoration.rainCatcher.lifePerSec;
  }
  if (state.groveTenderPowered) {
    rate += BALANCE.restoration.groveTender.lifePerSec;
  }
  return rate;
}

export function getNetEnergyRate(state: Readonly<GameState>): number {
  const production = getEnergyProductionRate(state);
  const botDraw =
    state.poweredBots * BALANCE.automation.salvageBot.energyDrawPerSec +
    state.poweredHaulerBots * BALANCE.automation.haulerBot.energyDrawPerSec +
    state.poweredDeconstructionRigs * BALANCE.automation.deconstructionRig.energyDrawPerSec;
  let lifeDraw = 0;
  if (state.pumpPowered) {
    lifeDraw += BALANCE.restoration.waterPump.energyDrawPerSec;
  }
  if (state.seedSpreaderPowered) {
    lifeDraw += BALANCE.restoration.seedSpreader.energyDrawPerSec;
  }
  if (state.rainCatcherPowered) {
    lifeDraw += BALANCE.restoration.rainCatcher.energyDrawPerSec;
  }
  if (state.groveTenderPowered) {
    lifeDraw += BALANCE.restoration.groveTender.energyDrawPerSec;
  }
  return production - botDraw - lifeDraw;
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

  const production = getEnergyProductionRate(state);
  let remainingPower = production;

  const botDraw = BALANCE.automation.salvageBot.energyDrawPerSec;
  const poweredSalvage =
    state.salvageBots === 0
      ? 0
      : Math.min(state.salvageBots, Math.floor((remainingPower + ENERGY_EPSILON) / botDraw));
  remainingPower = Math.max(0, remainingPower - poweredSalvage * botDraw);

  const haulerDraw = BALANCE.automation.haulerBot.energyDrawPerSec;
  const poweredHaulers =
    state.haulerBots === 0
      ? 0
      : Math.min(state.haulerBots, Math.floor((remainingPower + ENERGY_EPSILON) / haulerDraw));
  remainingPower = Math.max(0, remainingPower - poweredHaulers * haulerDraw);

  const rigDraw = BALANCE.automation.deconstructionRig.energyDrawPerSec;
  const poweredRigs =
    state.deconstructionRigs === 0
      ? 0
      : Math.min(state.deconstructionRigs, Math.floor((remainingPower + ENERGY_EPSILON) / rigDraw));
  remainingPower = Math.max(0, remainingPower - poweredRigs * rigDraw);

  const allBotsPowered =
    poweredSalvage === state.salvageBots &&
    poweredHaulers === state.haulerBots &&
    poweredRigs === state.deconstructionRigs;

  let lifeRate = 0;
  let activeLifeDraw = 0;

  if (allBotsPowered) {
    const lifeProducers = [
      { owned: state.hasWaterPump, spec: BALANCE.restoration.waterPump },
      { owned: state.hasSeedSpreader, spec: BALANCE.restoration.seedSpreader },
      { owned: state.hasRainCatcher, spec: BALANCE.restoration.rainCatcher },
      { owned: state.hasGroveTender, spec: BALANCE.restoration.groveTender },
    ];
    for (const producer of lifeProducers) {
      if (producer.owned && remainingPower + ENERGY_EPSILON >= producer.spec.energyDrawPerSec) {
        remainingPower = Math.max(0, remainingPower - producer.spec.energyDrawPerSec);
        activeLifeDraw += producer.spec.energyDrawPerSec;
        lifeRate += producer.spec.lifePerSec;
      }
    }
  }

  const scrapRate =
    poweredSalvage * BALANCE.automation.salvageBot.scrapPerSec +
    poweredHaulers * BALANCE.automation.haulerBot.scrapPerSec +
    poweredRigs * BALANCE.automation.deconstructionRig.scrapPerSec;

  const activeBotDraw =
    poweredSalvage * botDraw + poweredHaulers * haulerDraw + poweredRigs * rigDraw;
  const netEnergyRate = Math.max(0, production - activeBotDraw - activeLifeDraw);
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
  const production = getEnergyProductionRate(state);
  const hasStock = state.energy > ENERGY_EPSILON;
  let remainingSteady = production;

  const allocateBots = (owned: number, drawPerSec: number): number => {
    if (owned === 0) {
      return 0;
    }
    if (hasStock) {
      remainingSteady -= owned * drawPerSec;
      return owned;
    }
    const powered = Math.min(owned, Math.floor((Math.max(0, remainingSteady) + ENERGY_EPSILON) / drawPerSec));
    remainingSteady -= powered * drawPerSec;
    return powered;
  };

  state.poweredBots = allocateBots(
    state.salvageBots,
    BALANCE.automation.salvageBot.energyDrawPerSec,
  );
  state.poweredHaulerBots = allocateBots(
    state.haulerBots,
    BALANCE.automation.haulerBot.energyDrawPerSec,
  );
  state.poweredDeconstructionRigs = allocateBots(
    state.deconstructionRigs,
    BALANCE.automation.deconstructionRig.energyDrawPerSec,
  );

  const allBotsPowered =
    state.poweredBots === state.salvageBots &&
    state.poweredHaulerBots === state.haulerBots &&
    state.poweredDeconstructionRigs === state.deconstructionRigs;

  let steadyHeadroom = production - getTotalBotEnergyDemand(state);

  const updateLifeProducer = (
    owned: boolean,
    drawPerSec: number,
    brownout: boolean,
  ): { powered: boolean; brownout: boolean } => {
    if (!owned || !allBotsPowered) {
      return { powered: false, brownout: owned };
    }
    const sustainable = steadyHeadroom + ENERGY_EPSILON >= drawPerSec;
    if (sustainable) {
      steadyHeadroom -= drawPerSec;
      return { powered: true, brownout: false };
    }
    if (!brownout && hasStock) {
      steadyHeadroom -= drawPerSec;
      return { powered: true, brownout: false };
    }
    return { powered: false, brownout: true };
  };

  const pump = updateLifeProducer(
    state.hasWaterPump,
    BALANCE.restoration.waterPump.energyDrawPerSec,
    state.pumpBrownout,
  );
  state.pumpPowered = pump.powered;
  state.pumpBrownout = pump.brownout;

  const spreader = updateLifeProducer(
    state.hasSeedSpreader,
    BALANCE.restoration.seedSpreader.energyDrawPerSec,
    state.seedSpreaderBrownout,
  );
  state.seedSpreaderPowered = spreader.powered;
  state.seedSpreaderBrownout = spreader.brownout;

  const catcher = updateLifeProducer(
    state.hasRainCatcher,
    BALANCE.restoration.rainCatcher.energyDrawPerSec,
    state.rainCatcherBrownout,
  );
  state.rainCatcherPowered = catcher.powered;
  state.rainCatcherBrownout = catcher.brownout;

  const tender = updateLifeProducer(
    state.hasGroveTender,
    BALANCE.restoration.groveTender.energyDrawPerSec,
    state.groveTenderBrownout,
  );
  state.groveTenderPowered = tender.powered;
  state.groveTenderBrownout = tender.brownout;
}

export function createInitialState(now: number = Date.now()): GameState {
  const state: GameState = {
    ...createFreshSave(now),
    pendingOfflineSeconds: 0,
    poweredBots: 0,
    poweredHaulerBots: 0,
    poweredDeconstructionRigs: 0,
    pumpPowered: false,
    pumpBrownout: false,
    seedSpreaderPowered: false,
    seedSpreaderBrownout: false,
    rainCatcherPowered: false,
    rainCatcherBrownout: false,
    groveTenderPowered: false,
    groveTenderBrownout: false,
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

export function buyCuttingTorch(state: GameState): boolean {
  const cost = BALANCE.tools.cuttingTorch.scrapCost;
  if (!state.hasReinforcedGloves || state.hasCuttingTorch || state.scrap < cost) {
    return false;
  }
  state.scrap -= cost;
  state.hasCuttingTorch = true;
  return true;
}

export function buyCrewTraining(state: GameState): boolean {
  const cost = BALANCE.tools.crewTraining.scrapCost;
  if (!state.hasCuttingTorch || state.hasCrewTraining || state.scrap < cost) {
    return false;
  }
  state.scrap -= cost;
  state.hasCrewTraining = true;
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

export function buyHaulerBot(state: GameState): boolean {
  const cost = getHaulerBotCost(state);
  if (state.scrap < cost) {
    return false;
  }
  state.scrap -= cost;
  state.haulerBots += 1;
  refreshPowerStatus(state);
  return true;
}

export function buyDeconstructionRig(state: GameState): boolean {
  const cost = getDeconstructionRigCost(state);
  if (state.scrap < cost) {
    return false;
  }
  state.scrap -= cost;
  state.deconstructionRigs += 1;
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

export function buyWindFrame(state: GameState): boolean {
  const cost = getWindFrameCost(state);
  if (state.scrap < cost) {
    return false;
  }
  state.scrap -= cost;
  state.windFrames += 1;
  refreshPowerStatus(state);
  return true;
}

export function buyCoolingLoopTurbine(state: GameState): boolean {
  const cost = getCoolingLoopTurbineCost(state);
  if (state.scrap < cost) {
    return false;
  }
  state.scrap -= cost;
  state.coolingLoopTurbines += 1;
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
  if (
    state.stage < pump.requiredStage ||
    state.hasWaterPump ||
    state.scrap < pump.scrapCost
  ) {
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

export function buySeedSpreader(state: GameState): boolean {
  const spreader = BALANCE.restoration.seedSpreader;
  if (
    state.stage < spreader.requiredStage ||
    state.hasSeedSpreader ||
    state.scrap < spreader.scrapCost
  ) {
    return false;
  }
  state.scrap -= spreader.scrapCost;
  state.hasSeedSpreader = true;
  state.seedSpreaderBrownout = false;
  refreshPowerStatus(state);
  return true;
}

export function buyScrubTheSkyGate(state: GameState): boolean {
  const gate = BALANCE.gates.scrubTheSky;
  if (
    !state.banksSown ||
    state.skyScrubbed ||
    state.scrap < gate.scrapCost ||
    state.life < gate.lifeCost
  ) {
    return false;
  }
  state.scrap -= gate.scrapCost;
  state.life -= gate.lifeCost;
  state.skyScrubbed = true;
  state.stage = gate.targetStage;
  return true;
}

export function buyRainCatcher(state: GameState): boolean {
  const catcher = BALANCE.restoration.rainCatcher;
  if (
    state.stage < catcher.requiredStage ||
    state.hasRainCatcher ||
    state.scrap < catcher.scrapCost
  ) {
    return false;
  }
  state.scrap -= catcher.scrapCost;
  state.hasRainCatcher = true;
  state.rainCatcherBrownout = false;
  refreshPowerStatus(state);
  return true;
}

export function buyWakeTheForestGate(state: GameState): boolean {
  const gate = BALANCE.gates.wakeTheForest;
  if (
    !state.skyScrubbed ||
    state.forestWoken ||
    state.scrap < gate.scrapCost ||
    state.life < gate.lifeCost
  ) {
    return false;
  }
  state.scrap -= gate.scrapCost;
  state.life -= gate.lifeCost;
  state.forestWoken = true;
  state.stage = gate.targetStage;
  return true;
}

export function buyGroveTender(state: GameState): boolean {
  const tender = BALANCE.restoration.groveTender;
  if (
    state.stage < tender.requiredStage ||
    state.hasGroveTender ||
    state.scrap < tender.scrapCost
  ) {
    return false;
  }
  state.scrap -= tender.scrapCost;
  state.hasGroveTender = true;
  state.groveTenderBrownout = false;
  refreshPowerStatus(state);
  return true;
}

export function buyRaiseTheOutpostGate(state: GameState): boolean {
  const gate = BALANCE.gates.raiseTheOutpost;
  if (
    !state.forestWoken ||
    state.outpostRaised ||
    state.scrap < gate.scrapCost ||
    state.life < gate.lifeCost
  ) {
    return false;
  }
  state.scrap -= gate.scrapCost;
  state.life -= gate.lifeCost;
  state.outpostRaised = true;
  state.stage = gate.targetStage;
  return true;
}

export function buyDepartGate(state: GameState): boolean {
  const gate = BALANCE.gates.depart;
  if (
    !state.outpostRaised ||
    state.stage < gate.requiredStage ||
    state.planetComplete ||
    state.lifetimeLifeEarned + ENERGY_EPSILON < gate.lifetimeLifeRequired
  ) {
    return false;
  }
  state.planetComplete = true;
  state.planetCompletedAtSeconds = state.elapsedSeconds;
  return true;
}

export function tick(state: GameState, dtSeconds: number): void {
  if (!Number.isFinite(dtSeconds) || dtSeconds <= 0) {
    return;
  }

  state.elapsedSeconds += dtSeconds;

  const production = getEnergyProductionRate(state);
  state.energy += production * dtSeconds;

  // Priority 1: Bots group draws first (Salvage Bot, Hauler Bot, Deconstruction Rig)
  const runBotTier = (owned: number, drawPerSec: number, scrapPerSec: number): number => {
    if (owned === 0) {
      return 0;
    }
    const drawThisTick = drawPerSec * dtSeconds;
    const powered = Math.min(owned, Math.floor((state.energy + ENERGY_EPSILON) / drawThisTick));
    if (powered > 0) {
      state.energy = Math.max(0, state.energy - powered * drawThisTick);
      state.scrap += powered * scrapPerSec * dtSeconds;
    }
    return powered;
  };

  state.poweredBots = runBotTier(
    state.salvageBots,
    BALANCE.automation.salvageBot.energyDrawPerSec,
    BALANCE.automation.salvageBot.scrapPerSec,
  );
  state.poweredHaulerBots = runBotTier(
    state.haulerBots,
    BALANCE.automation.haulerBot.energyDrawPerSec,
    BALANCE.automation.haulerBot.scrapPerSec,
  );
  state.poweredDeconstructionRigs = runBotTier(
    state.deconstructionRigs,
    BALANCE.automation.deconstructionRig.energyDrawPerSec,
    BALANCE.automation.deconstructionRig.scrapPerSec,
  );

  const allBotsPowered =
    state.poweredBots === state.salvageBots &&
    state.poweredHaulerBots === state.haulerBots &&
    state.poweredDeconstructionRigs === state.deconstructionRigs;

  // Priority 2: Life producers draw last; shut down before any bot slows
  let steadyHeadroom = production - getTotalBotEnergyDemand(state);

  const runLifeProducer = (
    owned: boolean,
    drawPerSec: number,
    lifePerSec: number,
    brownout: boolean,
  ): { powered: boolean; brownout: boolean } => {
    if (!owned) {
      return { powered: false, brownout: false };
    }
    if (!allBotsPowered) {
      return { powered: false, brownout: true };
    }
    const drawThisTick = drawPerSec * dtSeconds;
    const sustainable = steadyHeadroom + ENERGY_EPSILON >= drawPerSec;
    if (state.energy + ENERGY_EPSILON >= drawThisTick && (sustainable || !brownout)) {
      state.energy = Math.max(0, state.energy - drawThisTick);
      const lifeDelta = lifePerSec * dtSeconds;
      state.life += lifeDelta;
      state.lifetimeLifeEarned += lifeDelta;
      steadyHeadroom -= drawPerSec;
      return { powered: true, brownout: false };
    }
    return { powered: false, brownout: true };
  };

  const pump = runLifeProducer(
    state.hasWaterPump,
    BALANCE.restoration.waterPump.energyDrawPerSec,
    BALANCE.restoration.waterPump.lifePerSec,
    state.pumpBrownout,
  );
  state.pumpPowered = pump.powered;
  state.pumpBrownout = pump.brownout;

  const spreader = runLifeProducer(
    state.hasSeedSpreader,
    BALANCE.restoration.seedSpreader.energyDrawPerSec,
    BALANCE.restoration.seedSpreader.lifePerSec,
    state.seedSpreaderBrownout,
  );
  state.seedSpreaderPowered = spreader.powered;
  state.seedSpreaderBrownout = spreader.brownout;

  const catcher = runLifeProducer(
    state.hasRainCatcher,
    BALANCE.restoration.rainCatcher.energyDrawPerSec,
    BALANCE.restoration.rainCatcher.lifePerSec,
    state.rainCatcherBrownout,
  );
  state.rainCatcherPowered = catcher.powered;
  state.rainCatcherBrownout = catcher.brownout;

  const tender = runLifeProducer(
    state.hasGroveTender,
    BALANCE.restoration.groveTender.energyDrawPerSec,
    BALANCE.restoration.groveTender.lifePerSec,
    state.groveTenderBrownout,
  );
  state.groveTenderPowered = tender.powered;
  state.groveTenderBrownout = tender.brownout;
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
    haulerBots: state.haulerBots,
    deconstructionRigs: state.deconstructionRigs,
    solarPanels: state.solarPanels,
    windFrames: state.windFrames,
    coolingLoopTurbines: state.coolingLoopTurbines,
    hasReinforcedGloves: state.hasReinforcedGloves,
    hasScrapMagnet: state.hasScrapMagnet,
    hasCuttingTorch: state.hasCuttingTorch,
    hasCrewTraining: state.hasCrewTraining,
    hasWaterPump: state.hasWaterPump,
    hasSeedSpreader: state.hasSeedSpreader,
    hasRainCatcher: state.hasRainCatcher,
    hasGroveTender: state.hasGroveTender,
    iceDamBroken: state.iceDamBroken,
    banksSown: state.banksSown,
    skyScrubbed: state.skyScrubbed,
    forestWoken: state.forestWoken,
    outpostRaised: state.outpostRaised,
    lifetimeLifeEarned: state.lifetimeLifeEarned,
    planetComplete: state.planetComplete,
    planetCompletedAtSeconds: state.planetCompletedAtSeconds,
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
    poweredHaulerBots: 0,
    poweredDeconstructionRigs: 0,
    pumpPowered: false,
    pumpBrownout: false,
    seedSpreaderPowered: false,
    seedSpreaderBrownout: false,
    rainCatcherPowered: false,
    rainCatcherBrownout: false,
    groveTenderPowered: false,
    groveTenderBrownout: false,
    offlineSummary: null,
    wasMigrated: loaded.wasMigrated,
  };

  if (!loaded.wasFresh && loaded.pendingOfflineSeconds > 0) {
    const summary = calculateOfflineEarnings(state, loaded.pendingOfflineSeconds);
    state.scrap += summary.scrapGained;
    state.energy += summary.energyGained;
    state.life += summary.lifeGained;
    state.lifetimeLifeEarned += summary.lifeGained;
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
    buyCuttingTorch(): boolean {
      return buyCuttingTorch(state);
    },
    buyCrewTraining(): boolean {
      return buyCrewTraining(state);
    },
    buySalvageBot(): boolean {
      return buySalvageBot(state);
    },
    buyHaulerBot(): boolean {
      return buyHaulerBot(state);
    },
    buyDeconstructionRig(): boolean {
      return buyDeconstructionRig(state);
    },
    buySolarPanel(): boolean {
      return buySolarPanel(state);
    },
    buyWindFrame(): boolean {
      return buyWindFrame(state);
    },
    buyCoolingLoopTurbine(): boolean {
      return buyCoolingLoopTurbine(state);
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
    buySeedSpreader(): boolean {
      return buySeedSpreader(state);
    },
    buyScrubTheSkyGate(): boolean {
      const ok = buyScrubTheSkyGate(state);
      if (ok) {
        persist();
      }
      return ok;
    },
    buyRainCatcher(): boolean {
      return buyRainCatcher(state);
    },
    buyWakeTheForestGate(): boolean {
      const ok = buyWakeTheForestGate(state);
      if (ok) {
        persist();
      }
      return ok;
    },
    buyGroveTender(): boolean {
      return buyGroveTender(state);
    },
    buyRaiseTheOutpostGate(): boolean {
      const ok = buyRaiseTheOutpostGate(state);
      if (ok) {
        persist();
      }
      return ok;
    },
    buyDepartGate(): boolean {
      const ok = buyDepartGate(state);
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
