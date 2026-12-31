import type { Board, GemColor, GoalProgress } from './types';

const ORTHO_DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

/**
 * Computes bounded, deterministic spawn weights for refill gems.
 * Base weight is 1.0 for every allowed color.
 * For failStreak >= 2, adds a bounded mercy bonus to colors that advance
 * unfinished gem goals or appear adjacent to remaining blockers/frost/chains.
 */
export const computeSpawnWeights = (
  board: Board,
  allowedColors: ReadonlyArray<GemColor>,
  goals: ReadonlyArray<GoalProgress>,
  failStreak: number,
  movesLeft: number
): ReadonlyArray<readonly [GemColor, number]> => {
  const streakBonus =
    failStreak >= 2 ? Math.min(0.45, 0.12 * (failStreak - 1)) : 0;

  if (streakBonus <= 0) {
    return allowedColors.map((color) => [color, 1.0] as const);
  }

  const neededGemColors = new Set<GemColor>();
  for (const goal of goals) {
    if (goal.spec.type === 'gem' && goal.current < goal.target) {
      neededGemColors.add(goal.spec.color);
    }
  }

  const blockerAdjacentCounts = new Map<GemColor, number>();
  const colorCounts = new Map<GemColor, number>();

  for (let r = 0; r < board.rows; r += 1) {
    const row = board.cells[r];
    if (!row) continue;
    for (let c = 0; c < board.cols; c += 1) {
      const cell = row[c];
      if (!cell || !cell.active || !cell.piece) continue;
      if (cell.piece.kind === 'gem') {
        const color = cell.piece.color;
        colorCounts.set(color, (colorCounts.get(color) ?? 0) + 1);
        const nearBlocker =
          cell.frostHp > 0 ||
          cell.chained ||
          ORTHO_DIRS.some(([dr, dc]) => {
            const nr = r + dr;
            const nc = c + dc;
            const neighbor = board.cells[nr]?.[nc];
            if (!neighbor || !neighbor.active) return false;
            return (
              neighbor.frostHp > 0 ||
              neighbor.chained ||
              neighbor.piece?.kind === 'blocker' ||
              neighbor.piece?.kind === 'crown'
            );
          });
        if (nearBlocker) {
          blockerAdjacentCounts.set(color, (blockerAdjacentCounts.get(color) ?? 0) + 1);
        }
      }
    }
  }

  let topBlockerColor: GemColor | null = null;
  let topBlockerScore = 0;
  for (const color of allowedColors) {
    const score = blockerAdjacentCounts.get(color) ?? 0;
    if (score > topBlockerScore) {
      topBlockerScore = score;
      topBlockerColor = color;
    }
  }

  // Slight extra nudge in the last 3 moves when on a high fail streak.
  const endGameFactor = failStreak >= 4 && movesLeft <= 3 ? 1.2 : 1.0;

  return allowedColors.map((color) => {
    let weight = 1.0;
    if (neededGemColors.has(color)) {
      weight += streakBonus * endGameFactor;
    }
    if (topBlockerColor === color) {
      weight += streakBonus * 0.7 * endGameFactor;
    }
    if (failStreak >= 4 && (colorCounts.get(color) ?? 0) >= 6) {
      weight += Math.min(0.18, streakBonus * 0.35);
    }
    return [color, weight] as const;
  });
};
