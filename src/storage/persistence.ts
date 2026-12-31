import { createDefaultSave } from '../engine/castle';
import type { SaveData } from '../engine/types';

const STORAGE_KEY = 'royal-crush-save-v1';

export const isValidSaveData = (raw: unknown): raw is SaveData => {
  if (typeof raw !== 'object' || raw === null) return false;
  const s = raw as Partial<SaveData>;
  return (
    s.schemaVersion === 1 &&
    typeof s.unlockedLevel === 'number' &&
    typeof s.stars === 'number' &&
    typeof s.coins === 'number' &&
    typeof s.levelBest === 'object' &&
    s.levelBest !== null &&
    typeof s.failStreaks === 'object' &&
    s.failStreaks !== null &&
    Array.isArray(s.castleRestored) &&
    typeof s.endlessLevel === 'number' &&
    typeof s.settings === 'object' &&
    s.settings !== null &&
    typeof s.updatedAt === 'number'
  );
};

export const loadLocalSave = (): SaveData => {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSave(Date.now());
    const parsed: unknown = JSON.parse(raw);
    return isValidSaveData(parsed) ? parsed : createDefaultSave(Date.now());
  } catch {
    return createDefaultSave(Date.now());
  }
};

export const persistLocalSave = (save: SaveData): void => {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota / privacy mode errors gracefully.
  }
};

export const exportSaveJson = (save: SaveData): string => JSON.stringify(save, null, 2);

export const importSaveJson = (json: string): SaveData | null => {
  try {
    const parsed: unknown = JSON.parse(json);
    return isValidSaveData(parsed) ? parsed : null;
  } catch {
    return null;
  }
};
