import { totalCastleCost } from './castle';
import type { LevelBest, SaveData } from './types';

/**
 * Pure monotonic save merger used for offline-first <-> Cloudflare D1 cloud sync.
 * Commutative & idempotent for progression fields so offline wins on either
 * device are never lost.
 */
export const mergeSaves = (local: SaveData, remote: SaveData): SaveData => {
  const levelBest: Record<string, LevelBest> = {};
  const allKeys = new Set<string>([
    ...Object.keys(local.levelBest),
    ...Object.keys(remote.levelBest),
  ]);
  for (const key of allKeys) {
    const a = local.levelBest[key];
    const b = remote.levelBest[key];
    if (a && b) {
      levelBest[key] = {
        stars: Math.max(a.stars, b.stars),
        highScore: Math.max(a.highScore, b.highScore),
      };
    } else if (a) {
      levelBest[key] = a;
    } else if (b) {
      levelBest[key] = b;
    }
  }

  const castleRestored = Array.from(
    new Set<string>([...local.castleRestored, ...remote.castleRestored])
  ).sort();

  const totalEarnedStars = Object.values(levelBest).reduce((sum, entry) => sum + entry.stars, 0);
  const netStars = Math.max(0, totalEarnedStars - totalCastleCost(castleRestored));

  const newer = remote.updatedAt > local.updatedAt ? remote : local;
  const older = remote.updatedAt > local.updatedAt ? local : remote;

  const failStreaks: Record<string, number> = { ...older.failStreaks, ...newer.failStreaks };

  return {
    schemaVersion: 1,
    unlockedLevel: Math.max(local.unlockedLevel, remote.unlockedLevel),
    stars: netStars,
    coins: Math.max(local.coins, remote.coins),
    levelBest,
    failStreaks,
    castleRestored,
    endlessLevel: Math.max(local.endlessLevel, remote.endlessLevel),
    settings: newer.settings,
    updatedAt: Math.max(local.updatedAt, remote.updatedAt),
  };
};
