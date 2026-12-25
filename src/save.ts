export const saveVersion = 1;
export const SAVE_STORAGE_KEY = 'project-fern-save';

export interface SaveData {
  saveVersion: number;
  scrap: number;
  energy: number;
  life: number;
  stage: number;
  lastSeenTimestamp: number;
}

export interface LoadResult {
  save: SaveData;
  pendingOfflineSeconds: number;
  wasFresh: boolean;
}

export function createFreshSave(now: number = Date.now()): SaveData {
  return {
    saveVersion,
    scrap: 0,
    energy: 0,
    life: 0,
    stage: 1,
    lastSeenTimestamp: now,
  };
}

function isValidNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function parseSave(raw: string): SaveData | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return null;
  }

  const candidate = parsed as Record<string, unknown>;
  if (candidate.saveVersion !== saveVersion) {
    return null;
  }

  if (
    !isValidNumber(candidate.scrap) ||
    !isValidNumber(candidate.energy) ||
    !isValidNumber(candidate.life) ||
    !isValidNumber(candidate.stage) ||
    !isValidNumber(candidate.lastSeenTimestamp) ||
    candidate.stage < 1
  ) {
    return null;
  }

  return {
    saveVersion: candidate.saveVersion,
    scrap: candidate.scrap,
    energy: candidate.energy,
    life: candidate.life,
    stage: candidate.stage,
    lastSeenTimestamp: candidate.lastSeenTimestamp,
  };
}

export function saveGame(data: SaveData): boolean {
  try {
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function loadGame(now: number = Date.now()): LoadResult {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
  } catch {
    return {
      save: createFreshSave(now),
      pendingOfflineSeconds: 0,
      wasFresh: true,
    };
  }

  if (raw === null) {
    return {
      save: createFreshSave(now),
      pendingOfflineSeconds: 0,
      wasFresh: true,
    };
  }

  const parsed = parseSave(raw);
  if (parsed === null) {
    return {
      save: createFreshSave(now),
      pendingOfflineSeconds: 0,
      wasFresh: true,
    };
  }

  const pendingOfflineSeconds = Math.max(0, (now - parsed.lastSeenTimestamp) / 1000);

  return {
    save: {
      ...parsed,
      lastSeenTimestamp: now,
    },
    pendingOfflineSeconds,
    wasFresh: false,
  };
}
