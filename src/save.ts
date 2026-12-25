import { BALANCE } from './balance';

export const saveVersion = 3;
export const SAVE_STORAGE_KEY = 'project-fern-save';

export type FernLogId = 'arrival' | 'firstBot' | 'firstWater';

const VALID_FERN_LOG_IDS: ReadonlySet<string> = new Set<FernLogId>([
  'arrival',
  'firstBot',
  'firstWater',
]);

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface SaveDataV1 {
  saveVersion: 1;
  scrap: number;
  energy: number;
  life: number;
  stage: number;
  lastSeenTimestamp: number;
}

export interface SaveDataV2 {
  saveVersion: 2;
  scrap: number;
  energy: number;
  life: number;
  stage: number;
  lastSeenTimestamp: number;
  salvageBots: number;
  solarPanels: number;
  hasReinforcedGloves: boolean;
  hasScrapMagnet: boolean;
  hasWaterPump: boolean;
  iceDamBroken: boolean;
  banksSown: boolean;
  dismantleClicks: number;
  fernLogShown: FernLogId[];
  elapsedSeconds: number;
  completedAtSeconds: number | null;
}

export interface SaveData {
  saveVersion: number;
  scrap: number;
  energy: number;
  life: number;
  stage: number;
  lastSeenTimestamp: number;
  salvageBots: number;
  haulerBots: number;
  deconstructionRigs: number;
  solarPanels: number;
  windFrames: number;
  coolingLoopTurbines: number;
  hasReinforcedGloves: boolean;
  hasScrapMagnet: boolean;
  hasCuttingTorch: boolean;
  hasCrewTraining: boolean;
  hasWaterPump: boolean;
  hasSeedSpreader: boolean;
  hasRainCatcher: boolean;
  hasGroveTender: boolean;
  iceDamBroken: boolean;
  banksSown: boolean;
  skyScrubbed: boolean;
  forestWoken: boolean;
  outpostRaised: boolean;
  lifetimeLifeEarned: number;
  planetComplete: boolean;
  planetCompletedAtSeconds: number | null;
  dismantleClicks: number;
  fernLogShown: FernLogId[];
  elapsedSeconds: number;
  completedAtSeconds: number | null;
}

export interface LoadResult {
  save: SaveData;
  pendingOfflineSeconds: number;
  wasFresh: boolean;
  wasMigrated: boolean;
}

export function createFreshSave(now: number = Date.now()): SaveData {
  return {
    saveVersion,
    scrap: 0,
    energy: 0,
    life: 0,
    stage: 1,
    lastSeenTimestamp: now,
    salvageBots: 0,
    haulerBots: 0,
    deconstructionRigs: 0,
    solarPanels: 0,
    windFrames: 0,
    coolingLoopTurbines: 0,
    hasReinforcedGloves: false,
    hasScrapMagnet: false,
    hasCuttingTorch: false,
    hasCrewTraining: false,
    hasWaterPump: false,
    hasSeedSpreader: false,
    hasRainCatcher: false,
    hasGroveTender: false,
    iceDamBroken: false,
    banksSown: false,
    skyScrubbed: false,
    forestWoken: false,
    outpostRaised: false,
    lifetimeLifeEarned: 0,
    planetComplete: false,
    planetCompletedAtSeconds: null,
    dismantleClicks: 0,
    fernLogShown: ['arrival'],
    elapsedSeconds: 0,
    completedAtSeconds: null,
  };
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNonNegativeInt(value: unknown): value is number {
  return isFiniteNumber(value) && Number.isInteger(value) && value >= 0;
}

function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean';
}

function parseFernLogShown(value: unknown): FernLogId[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const seen = new Set<FernLogId>();
  const result: FernLogId[] = [];
  for (const item of value) {
    if (typeof item !== 'string' || !VALID_FERN_LOG_IDS.has(item)) {
      return null;
    }
    const id = item as FernLogId;
    if (!seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }
  return result;
}

function clampStage(stage: number): number {
  return Math.min(BALANCE.gates.raiseTheOutpost.targetStage, Math.max(1, Math.floor(stage)));
}

function migrateV1ToV2(v1: SaveDataV1): SaveDataV2 {
  const stage = clampStage(v1.stage);
  const iceDamBroken = stage >= BALANCE.gates.breakTheIceDam.targetStage;
  const banksSown = stage >= BALANCE.gates.sowTheBanks.targetStage;
  const fernLogShown: FernLogId[] = iceDamBroken ? ['arrival', 'firstWater'] : ['arrival'];

  return {
    saveVersion: 2,
    scrap: Math.max(0, v1.scrap),
    energy: Math.max(0, v1.energy),
    life: Math.max(0, v1.life),
    stage,
    lastSeenTimestamp: v1.lastSeenTimestamp,
    salvageBots: 0,
    solarPanels: 0,
    hasReinforcedGloves: false,
    hasScrapMagnet: false,
    hasWaterPump: false,
    iceDamBroken,
    banksSown,
    dismantleClicks: 0,
    fernLogShown,
    elapsedSeconds: 0,
    completedAtSeconds: null,
  };
}

function migrateV2ToV3(v2: SaveDataV2): SaveData {
  const stage = clampStage(v2.stage);
  const life = Math.max(0, v2.life);

  return {
    saveVersion,
    scrap: Math.max(0, v2.scrap),
    energy: Math.max(0, v2.energy),
    life,
    stage,
    lastSeenTimestamp: v2.lastSeenTimestamp,
    salvageBots: v2.salvageBots,
    haulerBots: 0,
    deconstructionRigs: 0,
    solarPanels: v2.solarPanels,
    windFrames: 0,
    coolingLoopTurbines: 0,
    hasReinforcedGloves: v2.hasReinforcedGloves,
    hasScrapMagnet: v2.hasScrapMagnet,
    hasCuttingTorch: false,
    hasCrewTraining: false,
    hasWaterPump: v2.hasWaterPump,
    hasSeedSpreader: false,
    hasRainCatcher: false,
    hasGroveTender: false,
    iceDamBroken: v2.iceDamBroken,
    banksSown: v2.banksSown,
    skyScrubbed: stage >= BALANCE.gates.scrubTheSky.targetStage,
    forestWoken: stage >= BALANCE.gates.wakeTheForest.targetStage,
    outpostRaised: stage >= BALANCE.gates.raiseTheOutpost.targetStage,
    // Best approximation for migrated v2 saves (lifetime Life wasn't tracked in v2)
    lifetimeLifeEarned: life,
    planetComplete: false,
    planetCompletedAtSeconds: null,
    dismantleClicks: v2.dismantleClicks,
    fernLogShown: v2.fernLogShown.length > 0 ? [...v2.fernLogShown] : ['arrival'],
    elapsedSeconds: v2.elapsedSeconds,
    completedAtSeconds: v2.completedAtSeconds,
  };
}

function parseV2Fields(candidate: Record<string, unknown>): SaveDataV2 | null {
  const fernLogShown = parseFernLogShown(candidate.fernLogShown);
  const completedAt = candidate.completedAtSeconds;
  const validCompletedAt =
    completedAt === null || (isFiniteNumber(completedAt) && completedAt >= 0);

  if (
    !isFiniteNumber(candidate.scrap) ||
    !isFiniteNumber(candidate.energy) ||
    !isFiniteNumber(candidate.life) ||
    !isFiniteNumber(candidate.stage) ||
    !isFiniteNumber(candidate.lastSeenTimestamp) ||
    candidate.stage < 1 ||
    !isNonNegativeInt(candidate.salvageBots) ||
    !isNonNegativeInt(candidate.solarPanels) ||
    !isBoolean(candidate.hasReinforcedGloves) ||
    !isBoolean(candidate.hasScrapMagnet) ||
    !isBoolean(candidate.hasWaterPump) ||
    !isBoolean(candidate.iceDamBroken) ||
    !isBoolean(candidate.banksSown) ||
    !isNonNegativeInt(candidate.dismantleClicks) ||
    fernLogShown === null ||
    !isFiniteNumber(candidate.elapsedSeconds) ||
    candidate.elapsedSeconds < 0 ||
    !validCompletedAt
  ) {
    return null;
  }

  return {
    saveVersion: 2,
    scrap: Math.max(0, candidate.scrap),
    energy: Math.max(0, candidate.energy),
    life: Math.max(0, candidate.life),
    stage: clampStage(candidate.stage),
    lastSeenTimestamp: candidate.lastSeenTimestamp,
    salvageBots: candidate.salvageBots,
    solarPanels: candidate.solarPanels,
    hasReinforcedGloves: candidate.hasReinforcedGloves,
    hasScrapMagnet: candidate.hasScrapMagnet,
    hasWaterPump: candidate.hasWaterPump,
    iceDamBroken: candidate.iceDamBroken,
    banksSown: candidate.banksSown,
    dismantleClicks: candidate.dismantleClicks,
    fernLogShown: fernLogShown.length > 0 ? fernLogShown : ['arrival'],
    elapsedSeconds: candidate.elapsedSeconds,
    completedAtSeconds: completedAt,
  };
}

export function migrateSave(parsed: unknown): { save: SaveData; wasMigrated: boolean } | null {
  if (typeof parsed !== 'object' || parsed === null) {
    return null;
  }

  const candidate = parsed as Record<string, unknown>;

  if (candidate.saveVersion === 1) {
    if (
      !isFiniteNumber(candidate.scrap) ||
      !isFiniteNumber(candidate.energy) ||
      !isFiniteNumber(candidate.life) ||
      !isFiniteNumber(candidate.stage) ||
      !isFiniteNumber(candidate.lastSeenTimestamp) ||
      candidate.stage < 1
    ) {
      return null;
    }

    const v1: SaveDataV1 = {
      saveVersion: 1,
      scrap: candidate.scrap,
      energy: candidate.energy,
      life: candidate.life,
      stage: candidate.stage,
      lastSeenTimestamp: candidate.lastSeenTimestamp,
    };

    return {
      save: migrateV2ToV3(migrateV1ToV2(v1)),
      wasMigrated: true,
    };
  }

  if (candidate.saveVersion === 2) {
    const v2 = parseV2Fields(candidate);
    if (v2 === null) {
      return null;
    }
    return {
      save: migrateV2ToV3(v2),
      wasMigrated: true,
    };
  }

  if (candidate.saveVersion !== saveVersion) {
    return null;
  }

  const base = parseV2Fields(candidate);
  if (base === null) {
    return null;
  }

  const planetCompletedAt = candidate.planetCompletedAtSeconds;
  const validPlanetCompletedAt =
    planetCompletedAt === null ||
    planetCompletedAt === undefined ||
    (isFiniteNumber(planetCompletedAt) && planetCompletedAt >= 0);

  if (!validPlanetCompletedAt) {
    return null;
  }

  const haulerBots = isNonNegativeInt(candidate.haulerBots) ? candidate.haulerBots : 0;
  const deconstructionRigs = isNonNegativeInt(candidate.deconstructionRigs)
    ? candidate.deconstructionRigs
    : 0;
  const windFrames = isNonNegativeInt(candidate.windFrames) ? candidate.windFrames : 0;
  const coolingLoopTurbines = isNonNegativeInt(candidate.coolingLoopTurbines)
    ? candidate.coolingLoopTurbines
    : 0;
  const hasCuttingTorch = isBoolean(candidate.hasCuttingTorch) ? candidate.hasCuttingTorch : false;
  const hasCrewTraining = isBoolean(candidate.hasCrewTraining) ? candidate.hasCrewTraining : false;
  const hasSeedSpreader = isBoolean(candidate.hasSeedSpreader) ? candidate.hasSeedSpreader : false;
  const hasRainCatcher = isBoolean(candidate.hasRainCatcher) ? candidate.hasRainCatcher : false;
  const hasGroveTender = isBoolean(candidate.hasGroveTender) ? candidate.hasGroveTender : false;
  const skyScrubbed = isBoolean(candidate.skyScrubbed)
    ? candidate.skyScrubbed
    : base.stage >= BALANCE.gates.scrubTheSky.targetStage;
  const forestWoken = isBoolean(candidate.forestWoken)
    ? candidate.forestWoken
    : base.stage >= BALANCE.gates.wakeTheForest.targetStage;
  const outpostRaised = isBoolean(candidate.outpostRaised)
    ? candidate.outpostRaised
    : base.stage >= BALANCE.gates.raiseTheOutpost.targetStage;
  const lifetimeLifeEarned =
    isFiniteNumber(candidate.lifetimeLifeEarned) && candidate.lifetimeLifeEarned >= 0
      ? Math.max(base.life, candidate.lifetimeLifeEarned)
      : base.life;
  const planetComplete = isBoolean(candidate.planetComplete) ? candidate.planetComplete : false;

  return {
    save: {
      ...base,
      saveVersion,
      haulerBots,
      deconstructionRigs,
      windFrames,
      coolingLoopTurbines,
      hasCuttingTorch,
      hasCrewTraining,
      hasSeedSpreader,
      hasRainCatcher,
      hasGroveTender,
      skyScrubbed,
      forestWoken,
      outpostRaised,
      lifetimeLifeEarned,
      planetComplete,
      planetCompletedAtSeconds: planetCompletedAt ?? null,
    },
    wasMigrated: false,
  };
}

export function saveGame(data: SaveData, storage: StorageLike | null = getDefaultStorage()): boolean {
  if (!storage) {
    return false;
  }
  try {
    storage.setItem(SAVE_STORAGE_KEY, JSON.stringify({ ...data, saveVersion }));
    return true;
  } catch {
    return false;
  }
}

export function clearSave(storage: StorageLike | null = getDefaultStorage()): boolean {
  if (!storage) {
    return false;
  }
  try {
    storage.removeItem(SAVE_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function loadGame(
  now: number = Date.now(),
  storage: StorageLike | null = getDefaultStorage(),
): LoadResult {
  if (!storage) {
    return {
      save: createFreshSave(now),
      pendingOfflineSeconds: 0,
      wasFresh: true,
      wasMigrated: false,
    };
  }

  let raw: string | null = null;
  try {
    raw = storage.getItem(SAVE_STORAGE_KEY);
  } catch {
    return {
      save: createFreshSave(now),
      pendingOfflineSeconds: 0,
      wasFresh: true,
      wasMigrated: false,
    };
  }

  if (raw === null) {
    return {
      save: createFreshSave(now),
      pendingOfflineSeconds: 0,
      wasFresh: true,
      wasMigrated: false,
    };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw);
  } catch {
    return {
      save: createFreshSave(now),
      pendingOfflineSeconds: 0,
      wasFresh: true,
      wasMigrated: false,
    };
  }

  const migrated = migrateSave(parsedJson);
  if (migrated === null) {
    return {
      save: createFreshSave(now),
      pendingOfflineSeconds: 0,
      wasFresh: true,
      wasMigrated: false,
    };
  }

  const pendingOfflineSeconds = Math.max(0, (now - migrated.save.lastSeenTimestamp) / 1000);

  return {
    save: {
      ...migrated.save,
      lastSeenTimestamp: now,
    },
    pendingOfflineSeconds,
    wasFresh: false,
    wasMigrated: migrated.wasMigrated,
  };
}
