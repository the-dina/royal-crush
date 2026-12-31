import { findAllValidMoves, getCell, swapPieces } from './board';
import { findMatchGroups } from './matcher';
import type { Board, GameAction, GameState, GoalProgress, Pos } from './types';

const ORTHO_DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

const scoreGoalHit = (board: Board, pos: Pos, goals: ReadonlyArray<GoalProgress>): number => {
  const cell = getCell(board, pos);
  if (!cell || !cell.active) return 0;
  let score = 0;

  if (cell.chained) score += 28;
  if (cell.frostHp > 0) score += 24;
  if (cell.piece?.kind === 'gem') {
    const color = cell.piece.color;
    if (goals.some((g) => g.spec.type === 'gem' && g.spec.color === color && g.current < g.target)) {
      score += 12;
    }
  }
  if (cell.piece?.kind === 'special') {
    score += 32;
  }

  for (const [dr, dc] of ORTHO_DIRS) {
    const adj = getCell(board, { row: pos.row + dr, col: pos.col + dc });
    if (!adj || !adj.active) continue;
    if (adj.piece?.kind === 'blocker') {
      score += adj.piece.blockerType === 'shield' ? 30 : 26;
    }
    if (adj.piece?.kind === 'crown') {
      score += 20;
    }
  }

  return score;
};

/**
 * Pure heuristic player bot. Used both by the Monte Carlo balance simulator
 * and the optional in-game Hint button.
 */
export const chooseBotMove = (state: GameState): GameAction | null => {
  const moves = findAllValidMoves(state.board);
  if (moves.length === 0) return null;

  let bestMove: GameAction | null = null;
  let bestScore = -1;

  for (const move of moves) {
    let score = 0;
    if (move.kind === 'activate') {
      const cell = getCell(state.board, move.pos);
      if (cell?.piece?.kind === 'special') {
        score = cell.piece.special === 'disco' ? 95 : cell.piece.special === 'bomb' ? 75 : cell.piece.special === 'propeller' ? 72 : 68;
      }
      // Prefer lower row activations slightly
      score += move.pos.row * 0.6;
      if (score > bestScore) {
        bestScore = score;
        bestMove = { type: 'ACTIVATE_SPECIAL', pos: move.pos };
      }
      continue;
    }

    const { from, to } = move;
    const pA = getCell(state.board, from)?.piece;
    const pB = getCell(state.board, to)?.piece;

    if (pA?.kind === 'special' && pB?.kind === 'special') {
      score = 220;
    } else if (pA?.kind === 'special' || pB?.kind === 'special') {
      const sp = pA?.kind === 'special' ? pA : pB!;
      score = sp.kind === 'special' && sp.special === 'disco' ? 140 : 88;
    } else {
      const swapped = swapPieces(state.board, from, to);
      const groups = findMatchGroups(swapped, [from, to]);
      for (const group of groups) {
        score += group.cells.length * 10;
        if (group.spawnSpecial === 'disco') score += 90;
        else if (group.spawnSpecial === 'bomb') score += 65;
        else if (group.spawnSpecial === 'propeller') score += 55;
        else if (group.spawnSpecial === 'rocket_h' || group.spawnSpecial === 'rocket_v') score += 45;
        for (const c of group.cells) {
          score += scoreGoalHit(swapped, c, state.goals);
          // Bias lower moves slightly to trigger more cascades
          score += c.row * 1.1;
        }
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestMove = { type: 'SWAP', from, to };
    }
  }

  return bestMove;
};
