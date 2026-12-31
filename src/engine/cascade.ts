import { findAllValidMoves, getBottomActiveRowInCol, inBounds, reshuffleBoard } from './board';
import { findMatchGroups } from './matcher';
import { computeSpawnWeights } from './mercy';
import { weightedPick } from './rng';
import { expandSpecialChain } from './specials';
import type {
  BlockerType,
  Board,
  Cell,
  DomainEvent,
  GemColor,
  GoalProgress,
  Piece,
  Pos,
  RngState,
  SpecialKind,
} from './types';
import { allowedColorsForLevel, posKey } from './types';

const ORTHO_DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

const cloneMutableGrid = (board: Board): Cell[][] =>
  board.cells.map((row) => row.map((cell) => ({ ...cell })));

const incrementGemGoal = (goals: ReadonlyArray<GoalProgress>, color: GemColor): ReadonlyArray<GoalProgress> =>
  goals.map((g) =>
    g.spec.type === 'gem' && g.spec.color === color && g.current < g.target
      ? { ...g, current: g.current + 1 }
      : g
  );

const incrementBlockerGoal = (
  goals: ReadonlyArray<GoalProgress>,
  blockerType: BlockerType
): ReadonlyArray<GoalProgress> =>
  goals.map((g) =>
    g.spec.type === 'blocker' && g.spec.blockerType === blockerType && g.current < g.target
      ? { ...g, current: g.current + 1 }
      : g
  );

const incrementCrownGoal = (goals: ReadonlyArray<GoalProgress>): ReadonlyArray<GoalProgress> =>
  goals.map((g) =>
    g.spec.type === 'crown' && g.current < g.target
      ? { ...g, current: g.current + 1 }
      : g
  );

export const areAllGoalsComplete = (goals: ReadonlyArray<GoalProgress>): boolean =>
  goals.every((g) => g.current >= g.target);

export interface ApplyClearResult {
  readonly board: Board;
  readonly goals: ReadonlyArray<GoalProgress>;
  readonly scoreDelta: number;
  readonly events: ReadonlyArray<DomainEvent>;
  readonly rng: RngState;
  readonly nextPieceId: number;
}

/**
 * Applies damage/clearing to a set of target positions (plus adjacent splash
 * onto wooden crates from normal matches), spawning any earned specials.
 */
export const applyClearWave = (
  board: Board,
  goals: ReadonlyArray<GoalProgress>,
  targetPositions: ReadonlyArray<Pos>,
  options: {
    readonly cascade: number;
    readonly rng: RngState;
    readonly nextPieceId: number;
    readonly splashCratesFrom?: ReadonlyArray<Pos>;
    readonly specialSpawns?: ReadonlyArray<{ readonly pos: Pos; readonly special: SpecialKind; readonly color?: GemColor }>;
    readonly skipSpecialKeys?: ReadonlySet<string>;
    readonly skipChainDamage?: boolean;
  }
): ApplyClearResult => {
  const events: DomainEvent[] = [];
  const [expanded, activations, rngAfterExpand] = expandSpecialChain(
    board,
    goals,
    targetPositions,
    options.rng,
    options.skipSpecialKeys
  );
  for (const act of activations) {
    events.push({
      type: 'SpecialActivated',
      pos: act.pos,
      special: act.special,
      targets: act.targets,
    });
  }

  const grid = cloneMutableGrid(board);
  let nextGoals = goals;
  let scoreDelta = 0;
  let nextPieceId = options.nextPieceId;
  const spawnMap = new Map<string, { readonly pos: Pos; readonly special: SpecialKind; readonly color?: GemColor }>();
  for (const sp of options.specialSpawns ?? []) {
    spawnMap.set(posKey(sp.pos), sp);
  }

  const damagedBlockersThisWave = new Set<string>();
  const multiplier = Math.min(4, 1 + (options.cascade - 1) * 0.35);

  const damageCell = (pos: Pos, fromDirectHit: boolean): void => {
    const key = posKey(pos);
    const cell = grid[pos.row]?.[pos.col];
    if (!cell || !cell.active) return;

    // Direct hit on chained cell breaks the chain first and protects the piece underneath.
    if (cell.chained && !options.skipChainDamage && fromDirectHit) {
      grid[pos.row]![pos.col] = { ...cell, chained: false };
      nextGoals = incrementBlockerGoal(nextGoals, 'chain');
      scoreDelta += Math.round(110 * multiplier);
      events.push({ type: 'ChainBroken', pos });
      return;
    }

    // Damage blocker pieces (crates take direct or adjacent splash; shields take direct hits).
    if (cell.piece?.kind === 'blocker') {
      if (damagedBlockersThisWave.has(key)) return;
      if (!fromDirectHit && cell.piece.blockerType === 'shield') return;
      damagedBlockersThisWave.add(key);
      const nextHp = cell.piece.hp - 1;
      const destroyed = nextHp <= 0;
      const blockerType = cell.piece.blockerType;
      grid[pos.row]![pos.col] = {
        ...cell,
        piece: destroyed ? null : { ...cell.piece, hp: nextHp },
      };
      if (destroyed) {
        nextGoals = incrementBlockerGoal(nextGoals, blockerType);
        scoreDelta += Math.round((blockerType === 'shield' ? 200 : 120) * multiplier);
      } else {
        scoreDelta += Math.round(45 * multiplier);
      }
      events.push({ type: 'BlockerDamaged', pos, blockerType, destroyed });
      return;
    }

    if (!fromDirectHit) return;

    // Crowns cannot be destroyed by matches or blasts; they must sink to the bottom!
    if (cell.piece?.kind === 'crown') {
      return;
    }

    // Clear frost underlay
    let nextFrost = cell.frostHp;
    if (nextFrost > 0) {
      nextFrost -= 1;
      const destroyed = nextFrost === 0;
      if (destroyed) {
        nextGoals = incrementBlockerGoal(nextGoals, 'frost');
        scoreDelta += Math.round(120 * multiplier);
      } else {
        scoreDelta += Math.round(40 * multiplier);
      }
      events.push({ type: 'FrostCleared', pos, destroyed });
    }

    // Clear gem or special piece
    let nextPiece: Piece | null = cell.piece;
    const spawnHere = spawnMap.get(key);
    if (cell.piece?.kind === 'gem') {
      nextGoals = incrementGemGoal(nextGoals, cell.piece.color);
      scoreDelta += Math.round(50 * multiplier);
      nextPiece = null;
    } else if (cell.piece?.kind === 'special' && !options.skipSpecialKeys?.has(key)) {
      scoreDelta += Math.round(90 * multiplier);
      nextPiece = null;
    }

    if (spawnHere) {
      nextPiece = {
        kind: 'special',
        id: nextPieceId++,
        special: spawnHere.special,
        ...(spawnHere.color !== undefined ? { color: spawnHere.color } : {}),
      };
      events.push({
        type: 'SpecialCreated',
        pos,
        special: spawnHere.special,
        ...(spawnHere.color !== undefined ? { color: spawnHere.color } : {}),
      });
    }

    grid[pos.row]![pos.col] = { ...cell, frostHp: nextFrost, piece: nextPiece };
  };

  for (const pos of expanded) {
    damageCell(pos, true);
  }

  // Adjacent splash damages wooden crates touching matched gems
  for (const source of options.splashCratesFrom ?? []) {
    for (const [dr, dc] of ORTHO_DIRS) {
      const adj = { row: source.row + dr, col: source.col + dc };
      if (inBounds(board, adj) && grid[adj.row]?.[adj.col]?.piece?.kind === 'blocker') {
        damageCell(adj, false);
      }
    }
  }

  return {
    board: { ...board, cells: grid },
    goals: nextGoals,
    scoreDelta,
    events,
    rng: rngAfterExpand,
    nextPieceId,
  };
};

export const collectBottomCrowns = (
  board: Board,
  goals: ReadonlyArray<GoalProgress>
): readonly [Board, ReadonlyArray<GoalProgress>, number, ReadonlyArray<DomainEvent>] => {
  const grid = cloneMutableGrid(board);
  let nextGoals = goals;
  let scoreDelta = 0;
  const events: DomainEvent[] = [];

  for (let c = 0; c < board.cols; c += 1) {
    const bottomRow = getBottomActiveRowInCol(board, c);
    if (bottomRow < 0) continue;
    const cell = grid[bottomRow]?.[c];
    if (cell?.piece?.kind === 'crown') {
      grid[bottomRow]![c] = { ...cell, piece: null };
      nextGoals = incrementCrownGoal(nextGoals);
      scoreDelta += 400;
      events.push({ type: 'CrownCollected', pos: { row: bottomRow, col: c } });
    }
  }

  return [{ ...board, cells: grid }, nextGoals, scoreDelta, events];
};

const canFall = (cell: Cell): boolean =>
  cell.active &&
  cell.piece !== null &&
  !cell.chained &&
  cell.piece.kind !== 'blocker';

export const applyGravityAndDiagonalSlide = (
  board: Board
): readonly [Board, ReadonlyArray<{ readonly pieceId: number; readonly from: Pos; readonly to: Pos }>] => {
  const grid = cloneMutableGrid(board);
  const moves: Array<{ readonly pieceId: number; readonly from: Pos; readonly to: Pos }> = [];

  // Iterate until no piece can fall straight or slide diagonally into an empty cell below a blocker/hole
  let moved = true;
  let guard = 0;
  while (moved && guard < board.rows * 3) {
    moved = false;
    guard += 1;
    // Vertical drops first (bottom-up per column)
    for (let c = 0; c < board.cols; c += 1) {
      for (let r = board.rows - 1; r >= 0; r -= 1) {
        const dest = grid[r]?.[c];
        if (!dest || !dest.active || dest.piece !== null) continue;
        // Find nearest movable piece directly above in same column without passing a blocker/chain
        for (let sr = r - 1; sr >= 0; sr -= 1) {
          const src = grid[sr]?.[c];
          if (!src || !src.active) break;
          if (src.piece === null) continue;
          if (!canFall(src)) break;
          const piece = src.piece!;
          grid[r]![c] = { ...dest, piece };
          grid[sr]![c] = { ...src, piece: null };
          moves.push({ pieceId: piece.id, from: { row: sr, col: c }, to: { row: r, col: c } });
          moved = true;
          break;
        }
      }
    }

    if (moved) continue;

    // Diagonal slides around blockers/holes so pockets never starve
    for (let r = board.rows - 1; r >= 1; r -= 1) {
      for (let c = 0; c < board.cols; c += 1) {
        const dest = grid[r]?.[c];
        if (!dest || !dest.active || dest.piece !== null) continue;
        const above = grid[r - 1]?.[c];
        if (above && above.active && above.piece === null) continue; // open column above
        for (const dc of [-1, 1]) {
          const sc = c + dc;
          const src = grid[r - 1]?.[sc];
          if (src && canFall(src)) {
            const piece = src.piece!;
            grid[r]![c] = { ...dest, piece };
            grid[r - 1]![sc] = { ...src, piece: null };
            moves.push({ pieceId: piece.id, from: { row: r - 1, col: sc }, to: { row: r, col: c } });
            moved = true;
            break;
          }
        }
        if (moved) break;
      }
      if (moved) break;
    }
  }

  return [{ ...board, cells: grid }, moves];
};

export const refillEmptyCells = (
  board: Board,
  allowedColors: ReadonlyArray<GemColor>,
  goals: ReadonlyArray<GoalProgress>,
  failStreak: number,
  movesLeft: number,
  rng: RngState,
  startPieceId: number
): readonly [Board, RngState, number, ReadonlyArray<{ readonly pieceId: number; readonly pos: Pos; readonly color: GemColor }>] => {
  const weights = computeSpawnWeights(board, allowedColors, goals, failStreak, movesLeft);
  const grid = cloneMutableGrid(board);
  let currentRng = rng;
  let nextPieceId = startPieceId;
  const spawned: Array<{ readonly pieceId: number; readonly pos: Pos; readonly color: GemColor }> = [];

  for (let c = 0; c < board.cols; c += 1) {
    for (let r = board.rows - 1; r >= 0; r -= 1) {
      const cell = grid[r]?.[c];
      if (!cell || !cell.active || cell.piece !== null) continue;
      const [color, nextRng] = weightedPick(currentRng, weights);
      currentRng = nextRng;
      const id = nextPieceId++;
      grid[r]![c] = {
        ...cell,
        piece: { kind: 'gem', id, color },
      };
      spawned.push({ pieceId: id, pos: { row: r, col: c }, color });
    }
  }

  return [{ ...board, cells: grid }, currentRng, nextPieceId, spawned];
};

export interface CascadeResult {
  readonly board: Board;
  readonly goals: ReadonlyArray<GoalProgress>;
  readonly scoreDelta: number;
  readonly rng: RngState;
  readonly nextPieceId: number;
  readonly cascades: number;
  readonly reshuffles: number;
  readonly events: ReadonlyArray<DomainEvent>;
}

/**
 * Runs gravity -> crown collection -> refill -> match resolution loop until settled.
 * Also performs deterministic deadlock reshuffling if no valid move remains.
 */
export const runCascadeToSettle = (
  initialBoard: Board,
  initialGoals: ReadonlyArray<GoalProgress>,
  colorCount: number,
  failStreak: number,
  movesLeft: number,
  initialRng: RngState,
  initialNextPieceId: number,
  startingCascade = 1,
  initialPreferred: ReadonlyArray<Pos> = []
): CascadeResult => {
  const allowedColors = allowedColorsForLevel(colorCount);
  let board = initialBoard;
  let goals = initialGoals;
  let scoreDelta = 0;
  let rng = initialRng;
  let nextPieceId = initialNextPieceId;
  let cascades = 0;
  let reshuffles = 0;
  const events: DomainEvent[] = [];
  let preferred = initialPreferred;

  const MAX_STEPS = 40;
  for (let step = 0; step < MAX_STEPS; step += 1) {
    // 1. Collect crowns sitting at bottom active cells
    const [b1, g1, s1, e1] = collectBottomCrowns(board, goals);
    board = b1;
    goals = g1;
    scoreDelta += s1;
    events.push(...e1);

    // 2. Gravity + diagonal slide
    const [b2, fallMoves] = applyGravityAndDiagonalSlide(board);
    board = b2;
    if (fallMoves.length > 0) {
      events.push({ type: 'PiecesFell', moves: fallMoves });
    }

    // 3. Collect crowns again if gravity dropped them to bottom
    const [b3, g3, s3, e3] = collectBottomCrowns(board, goals);
    board = b3;
    goals = g3;
    scoreDelta += s3;
    events.push(...e3);

    // 4. Gravity once more if crowns cleared
    if (e3.length > 0) {
      const [b4, fallMoves2] = applyGravityAndDiagonalSlide(board);
      board = b4;
      if (fallMoves2.length > 0) {
        events.push({ type: 'PiecesFell', moves: fallMoves2 });
      }
    }

    // 5. Refill any empty active cells
    const [b5, rng5, id5, spawned] = refillEmptyCells(
      board,
      allowedColors,
      goals,
      failStreak,
      movesLeft,
      rng,
      nextPieceId
    );
    board = b5;
    rng = rng5;
    nextPieceId = id5;
    if (spawned.length > 0) {
      events.push({ type: 'PiecesSpawned', pieces: spawned });
    }

    // 6. Resolve any new matches on the settled board
    if (areAllGoalsComplete(goals)) break;

    const groups = findMatchGroups(board, preferred);
    preferred = [];
    if (groups.length === 0) break;

    cascades += 1;
    const cascadeNumber = startingCascade + cascades - 1;
    const matchCells: Pos[] = [];
    const specialSpawns: Array<{ pos: Pos; special: SpecialKind; color?: GemColor }> = [];
    const skipSpecialKeys = new Set<string>();

    for (const group of groups) {
      events.push({
        type: 'Matched',
        cells: group.cells,
        color: group.color,
        cascade: cascadeNumber,
      });
      matchCells.push(...group.cells);
      if (group.spawnSpecial && group.spawnPos) {
        specialSpawns.push({
          pos: group.spawnPos,
          special: group.spawnSpecial,
          color: group.color,
        });
        skipSpecialKeys.add(posKey(group.spawnPos));
      }
    }

    const cleared = applyClearWave(board, goals, matchCells, {
      cascade: cascadeNumber,
      rng,
      nextPieceId,
      splashCratesFrom: matchCells,
      specialSpawns,
      skipSpecialKeys,
    });
    board = cleared.board;
    goals = cleared.goals;
    scoreDelta += cleared.scoreDelta;
    rng = cleared.rng;
    nextPieceId = cleared.nextPieceId;
    events.push(...cleared.events);
  }

  // Ensure at least one valid move exists if game is still unfinished
  if (!areAllGoalsComplete(goals) && findAllValidMoves(board).length === 0) {
    const [reshuffled, nextRng] = reshuffleBoard(board, rng);
    board = reshuffled;
    rng = nextRng;
    reshuffles += 1;
    events.push({ type: 'BoardReshuffled' });
  }

  return {
    board,
    goals,
    scoreDelta,
    rng,
    nextPieceId,
    cascades,
    reshuffles,
    events,
  };
};
