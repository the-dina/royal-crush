import { chooseBotMove } from '../src/engine/bot';
import { CAMPAIGN_LEVEL_COUNT } from '../src/engine/castle';
import { generateEndlessLevel } from '../src/engine/endless';
import { countRemainingGoals, initGame, reduceGame } from '../src/engine/reducer';
import type { DifficultyTier, LevelConfig } from '../src/engine/types';
import { ALL_LEVELS } from '../src/levels/schema';

const TIER_BANDS: Record<DifficultyTier, readonly [number, number]> = {
  breather: [0.7, 1.0],
  normal: [0.5, 0.85],
  tight: [0.38, 0.74],
  hard: [0.18, 0.54],
  boss: [0.12, 0.48],
};

interface SimStats {
  readonly winRate: number;
  readonly avgMovesLeft: number;
  readonly nearMissRate: number;
  readonly reshuffles: number;
  readonly softLocks: number;
}

const runBatch = (level: LevelConfig, runs: number, failStreak: number): SimStats => {
  let wins = 0;
  let movesLeftSum = 0;
  let losses = 0;
  let nearMisses = 0;
  let reshuffles = 0;
  let softLocks = 0;

  for (let i = 0; i < runs; i += 1) {
    const seed = (level.id * 9973 + i * 7919 + failStreak * 131) >>> 0;
    let state = initGame(level, 'campaign', seed, failStreak);

    let guard = 0;
    while (state.status === 'playing' && guard < level.moves + 5) {
      guard += 1;
      const move = chooseBotMove(state);
      if (!move) {
        softLocks += 1;
        break;
      }
      state = reduceGame(state, move).state;
    }

    reshuffles += state.reshuffleCount;
    if (state.status === 'won') {
      wins += 1;
      movesLeftSum += state.movesLeft;
    } else if (state.status === 'lost') {
      losses += 1;
      if (countRemainingGoals(state.goals) <= 3) {
        nearMisses += 1;
      }
    } else {
      softLocks += 1;
    }
  }

  return {
    winRate: wins / runs,
    avgMovesLeft: wins > 0 ? movesLeftSum / wins : 0,
    nearMissRate: losses > 0 ? nearMisses / losses : 0,
    reshuffles,
    softLocks,
  };
};

const parseLevelFilter = (arg: string | undefined): Set<number> | null => {
  if (!arg) return null;
  const ids = new Set<number>();
  for (const part of arg.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const range = trimmed.split('-');
    if (range.length === 2) {
      const a = Number(range[0]);
      const b = Number(range[1]);
      if (Number.isFinite(a) && Number.isFinite(b)) {
        for (let id = Math.min(a, b); id <= Math.max(a, b); id += 1) ids.add(id);
      }
    } else {
      const n = Number(trimmed);
      if (Number.isFinite(n)) ids.add(n);
    }
  }
  return ids.size > 0 ? ids : null;
};

const pct = (n: number): string => `${Math.round(n * 100)}%`.padStart(4, ' ');

const main = (): void => {
  const RUNS_BASE = 100;
  const RUNS_MERCY = 40;
  const filter = parseLevelFilter(process.argv[2]);
  const selectedLevels = filter ? ALL_LEVELS.filter((l) => filter.has(l.id)) : ALL_LEVELS;
  let failures = 0;

  console.log('Royal Crush — Monte Carlo Balance Report');
  console.log('Lv  | Tier     | Mv | Win@0 | Win@3 | Band     | AvgLeft | NearM | Resh | Status');
  console.log('----+----------+----+-------+-------+----------+---------+-------+------+-------');

  for (const level of selectedLevels) {
    const base = runBatch(level, RUNS_BASE, 0);
    const mercy = runBatch(level, RUNS_MERCY, 3);
    const [minBand, maxBand] = TIER_BANDS[level.difficulty];
    const inBand = base.winRate >= minBand && base.winRate <= maxBand && base.softLocks === 0;
    if (!inBand) failures += 1;
    const status = base.softLocks > 0 ? 'LOCK!' : inBand ? 'OK' : 'TUNE';
    const bandLabel = `${Math.round(minBand * 100)}-${Math.round(maxBand * 100)}%`.padEnd(8, ' ');
    console.log(
      `${String(level.id).padStart(3, ' ')} | ${level.difficulty.padEnd(8, ' ')} | ${String(level.moves).padStart(2, ' ')} | ${pct(base.winRate)}  | ${pct(mercy.winRate)}  | ${bandLabel} | ${base.avgMovesLeft.toFixed(1).padStart(7, ' ')} | ${pct(base.nearMissRate)}  | ${String(base.reshuffles).padStart(4, ' ')} | ${status}`
    );
  }

  let endlessSoftLocks = 0;
  if (!filter) {
    const endlessStart = CAMPAIGN_LEVEL_COUNT + 1;
    const endlessEnd = endlessStart + 11;
    console.log(`\nEndless Mode Sample (Levels ${endlessStart}-${endlessEnd}, 30 runs each):`);
    for (let lv = endlessStart; lv <= endlessEnd; lv += 1) {
      const lvl = generateEndlessLevel(lv);
      const stats = runBatch(lvl, 30, 0);
      endlessSoftLocks += stats.softLocks;
      if (stats.softLocks > 0) failures += 1;
      console.log(
        `${lv} | ${lvl.difficulty.padEnd(8, ' ')} | ${String(lvl.moves).padStart(2, ' ')} | ${pct(stats.winRate)}  | locks=${stats.softLocks}`
      );
    }
  }

  console.log(`\nSummary: ${selectedLevels.length} campaign levels checked, ${failures} out-of-band/error(s), ${endlessSoftLocks} endless soft-lock(s).`);
  if (failures > 0) {
    process.exitCode = 1;
  }
};

main();
