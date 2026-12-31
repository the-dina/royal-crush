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
    const seed = ((level.id * 9973) + (i * 7919) + (failStreak * 131)) >>> 0;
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

const pct = (n: number): string => `${Math.round(n * 100)}%`.padStart(4, ' ');

const main = (): void => {
  const RUNS_BASE = 120;
  const RUNS_MERCY = 60;
  let failures = 0;

  console.log('Royal Crush — Monte Carlo Balance Report');
  console.log('Lv | Tier     | Mv | Win@0 | Win@3 | Band     | AvgLeft | NearM | Resh | Status');
  console.log('---+----------+----+-------+-------+----------+---------+-------+------+-------');

  for (const level of ALL_LEVELS) {
    const base = runBatch(level, RUNS_BASE, 0);
    const mercy = runBatch(level, RUNS_MERCY, 3);
    const [minBand, maxBand] = TIER_BANDS[level.difficulty];
    const inBand = base.winRate >= minBand && base.winRate <= maxBand && base.softLocks === 0;
    if (!inBand) failures += 1;
    const status = base.softLocks > 0 ? 'LOCK!' : inBand ? 'OK' : 'TUNE';
    const bandLabel = `${Math.round(minBand * 100)}-${Math.round(maxBand * 100)}%`.padEnd(8, ' ');
    console.log(
      `${String(level.id).padStart(2, ' ')} | ${level.difficulty.padEnd(8, ' ')} | ${String(level.moves).padStart(2, ' ')} | ${pct(base.winRate)}  | ${pct(mercy.winRate)}  | ${bandLabel} | ${base.avgMovesLeft.toFixed(1).padStart(7, ' ')} | ${pct(base.nearMissRate)}  | ${String(base.reshuffles).padStart(4, ' ')} | ${status}`
    );
  }

  const endlessStart = CAMPAIGN_LEVEL_COUNT + 1;
  const endlessEnd = endlessStart + 11;
  console.log(`\nEndless Mode Sample (Levels ${endlessStart}-${endlessEnd}, 40 runs each):`);
  let endlessSoftLocks = 0;
  for (let lv = endlessStart; lv <= endlessEnd; lv += 1) {
    const lvl = generateEndlessLevel(lv);
    const stats = runBatch(lvl, 40, 0);
    endlessSoftLocks += stats.softLocks;
    if (stats.softLocks > 0) failures += 1;
    console.log(
      `${lv} | ${lvl.difficulty.padEnd(8, ' ')} | ${String(lvl.moves).padStart(2, ' ')} | ${pct(stats.winRate)}  | locks=${stats.softLocks}`
    );
  }

  console.log(`\nSummary: ${ALL_LEVELS.length} campaign levels, ${failures} out-of-band/error(s), ${endlessSoftLocks} endless soft-lock(s).`);
  if (failures > 0) {
    process.exitCode = 1;
  }
};

main();
