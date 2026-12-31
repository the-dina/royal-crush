import { areAdjacent, canSwap, createInitialBoard, getCell, inBounds, reshuffleBoard, swapPieces } from './board';
import { applyClearWave, areAllGoalsComplete, runCascadeToSettle } from './cascade';
import { findMatchGroups } from './matcher';
import { createRng } from './rng';
import { getSpecialTargets, resolveSpecialCombo } from './specials';
import type {
  DomainEvent,
  GameAction,
  GameMode,
  GameState,
  GemColor,
  GoalProgress,
  LevelConfig,
  Pos,
  SpecialKind,
  TransitionResult,
} from './types';
import { posKey } from './types';

export const computeStars = (score: number, thresholds: readonly [number, number, number]): 1 | 2 | 3 => {
  if (score >= thresholds[2]) return 3;
  if (score >= thresholds[1]) return 2;
  return 1;
};

export const countRemainingGoals = (goals: ReadonlyArray<GoalProgress>): number =>
  goals.reduce((sum, g) => sum + Math.max(0, g.target - g.current), 0);

export const initGame = (
  level: LevelConfig,
  mode: GameMode,
  seed: number,
  failStreak = 0
): GameState => {
  const rng0 = createRng(seed);
  const [board, rng1, nextPieceId] = createInitialBoard(level, rng0, 1);
  const goals: ReadonlyArray<GoalProgress> = level.goals.map((spec) => ({
    spec,
    current: 0,
    target: spec.count,
  }));

  return {
    level,
    mode,
    board,
    goals,
    movesLeft: mode === 'zen' ? 999 : level.moves,
    score: 0,
    status: 'playing',
    failStreak: mode === 'zen' ? 0 : Math.max(0, failStreak),
    rng: rng1,
    nextPieceId,
    cascadeCount: 0,
    reshuffleCount: 0,
  };
};

const finalizeTurn = (
  state: GameState,
  board: GameState['board'],
  goals: ReadonlyArray<GoalProgress>,
  scoreDelta: number,
  rng: GameState['rng'],
  nextPieceId: number,
  cascades: number,
  reshuffles: number,
  spentMove: boolean,
  events: DomainEvent[]
): TransitionResult => {
  const movesLeft =
    state.mode === 'zen'
      ? state.movesLeft
      : spentMove
        ? Math.max(0, state.movesLeft - 1)
        : state.movesLeft;

  let totalScore = state.score + scoreDelta;
  if (scoreDelta > 0) {
    events.push({ type: 'ScoreChanged', delta: scoreDelta, total: totalScore, cascade: Math.max(1, cascades) });
  }

  let status: GameState['status'] = 'playing';
  if (areAllGoalsComplete(goals)) {
    const moveBonus = state.mode === 'zen' ? 0 : movesLeft * 120;
    totalScore += moveBonus;
    if (moveBonus > 0) {
      events.push({ type: 'ScoreChanged', delta: moveBonus, total: totalScore, cascade: 1 });
    }
    const stars = computeStars(totalScore, state.level.starThresholds);
    status = 'won';
    events.push({ type: 'LevelWon', stars, score: totalScore, movesLeft });
  } else if (state.mode !== 'zen' && movesLeft <= 0) {
    status = 'lost';
    events.push({ type: 'LevelLost', remainingGoals: countRemainingGoals(goals) });
  }

  return {
    state: {
      ...state,
      board,
      goals,
      movesLeft,
      score: totalScore,
      status,
      rng,
      nextPieceId,
      cascadeCount: cascades,
      reshuffleCount: state.reshuffleCount + reshuffles,
    },
    events,
  };
};

export const reduceGame = (state: GameState, action: GameAction): TransitionResult => {
  if (action.type === 'ADD_MOVES') {
    if (state.status !== 'lost' || action.count <= 0) {
      return { state, events: [] };
    }
    return {
      state: {
        ...state,
        movesLeft: state.movesLeft + action.count,
        status: 'playing',
      },
      events: [],
    };
  }

  if (state.status !== 'playing') {
    return { state, events: [] };
  }

  if (action.type === 'USE_SHUFFLE') {
    const [board, nextRng] = reshuffleBoard(state.board, state.rng);
    return {
      state: {
        ...state,
        board,
        rng: nextRng,
        reshuffleCount: state.reshuffleCount + 1,
      },
      events: [{ type: 'BoardReshuffled' }],
    };
  }

  if (action.type === 'USE_HAMMER') {
    if (!inBounds(state.board, action.pos)) return { state, events: [] };
    const cell = getCell(state.board, action.pos);
    if (!cell || !cell.active || (!cell.piece && cell.frostHp <= 0 && !cell.chained)) {
      return { state, events: [] };
    }
    const events: DomainEvent[] = [];
    const hit = applyClearWave(state.board, state.goals, [action.pos], {
      cascade: 1,
      rng: state.rng,
      nextPieceId: state.nextPieceId,
    });
    events.push(...hit.events);

    const settled = runCascadeToSettle(
      hit.board,
      hit.goals,
      state.level.colors,
      state.failStreak,
      state.movesLeft,
      hit.rng,
      hit.nextPieceId,
      2
    );
    events.push(...settled.events);

    return finalizeTurn(
      state,
      settled.board,
      settled.goals,
      hit.scoreDelta + settled.scoreDelta,
      settled.rng,
      settled.nextPieceId,
      settled.cascades + 1,
      settled.reshuffles,
      false,
      events
    );
  }

  if (action.type === 'ACTIVATE_SPECIAL') {
    const cell = getCell(state.board, action.pos);
    if (!cell || !cell.active || cell.chained || cell.piece?.kind !== 'special') {
      return { state, events: [] };
    }
    const events: DomainEvent[] = [];
    const [targets, rng1] = getSpecialTargets(
      state.board,
      state.goals,
      action.pos,
      cell.piece.special,
      state.rng,
      cell.piece.color
    );
    events.push({
      type: 'SpecialActivated',
      pos: action.pos,
      special: cell.piece.special,
      targets,
    });
    const cleared = applyClearWave(state.board, state.goals, targets, {
      cascade: 1,
      rng: rng1,
      nextPieceId: state.nextPieceId,
      skipSpecialKeys: new Set([posKey(action.pos)]),
    });
    // Explicitly remove the activated special piece itself
    const afterSelf = removeSpecialAt(cleared.board, action.pos);
    events.push(...cleared.events);

    const nextMoves = state.mode === 'zen' ? state.movesLeft : Math.max(0, state.movesLeft - 1);
    const settled = runCascadeToSettle(
      afterSelf,
      cleared.goals,
      state.level.colors,
      state.failStreak,
      nextMoves,
      cleared.rng,
      cleared.nextPieceId,
      2
    );
    events.push(...settled.events);

    return finalizeTurn(
      state,
      settled.board,
      settled.goals,
      cleared.scoreDelta + settled.scoreDelta,
      settled.rng,
      settled.nextPieceId,
      settled.cascades + 1,
      settled.reshuffles,
      true,
      events
    );
  }

  // action.type === 'SWAP'
  const { from, to } = action;
  if (!inBounds(state.board, from) || !inBounds(state.board, to) || !areAdjacent(from, to)) {
    return { state, events: [{ type: 'InvalidSwap', from, to }] };
  }
  if (!canSwap(state.board, from, to)) {
    return { state, events: [{ type: 'InvalidSwap', from, to }] };
  }

  const events: DomainEvent[] = [{ type: 'Swapped', from, to }];
  const swappedBoard = swapPieces(state.board, from, to);
  const pieceAtFrom = getCell(swappedBoard, from)?.piece ?? null;
  const pieceAtTo = getCell(swappedBoard, to)?.piece ?? null;
  const nextMoves = state.mode === 'zen' ? state.movesLeft : Math.max(0, state.movesLeft - 1);

  // Case 1: Special + Special Combo
  if (pieceAtFrom?.kind === 'special' && pieceAtTo?.kind === 'special') {
    const [combo, targets, rng1] = resolveSpecialCombo(
      swappedBoard,
      state.goals,
      from,
      to,
      pieceAtFrom.special,
      pieceAtTo.special,
      state.rng
    );
    events.push({ type: 'ComboActivated', from, to, combo, targets });
    const skipKeys = new Set<string>([posKey(from), posKey(to)]);
    const cleared = applyClearWave(swappedBoard, state.goals, targets, {
      cascade: 1,
      rng: rng1,
      nextPieceId: state.nextPieceId,
      skipSpecialKeys: skipKeys,
    });
    const cleaned = removeSpecialAt(removeSpecialAt(cleared.board, from), to);
    events.push(...cleared.events);

    const settled = runCascadeToSettle(
      cleaned,
      cleared.goals,
      state.level.colors,
      state.failStreak,
      nextMoves,
      cleared.rng,
      cleared.nextPieceId,
      2
    );
    events.push(...settled.events);

    return finalizeTurn(
      state,
      settled.board,
      settled.goals,
      cleared.scoreDelta + settled.scoreDelta + 200,
      settled.rng,
      settled.nextPieceId,
      settled.cascades + 1,
      settled.reshuffles,
      true,
      events
    );
  }

  // Case 2: Special + Gem or Crown
  if (pieceAtFrom?.kind === 'special' || pieceAtTo?.kind === 'special') {
    const specialPos = pieceAtFrom?.kind === 'special' ? from : to;
    const otherPiece = pieceAtFrom?.kind === 'special' ? pieceAtTo : pieceAtFrom;
    const specialPiece = pieceAtFrom?.kind === 'special' ? pieceAtFrom : pieceAtTo!;
    const targetColor: GemColor | undefined =
      otherPiece?.kind === 'gem' ? otherPiece.color : specialPiece.kind === 'special' ? specialPiece.color : undefined;

    if (specialPiece.kind === 'special') {
      const [targets, rng1] = getSpecialTargets(
        swappedBoard,
        state.goals,
        specialPos,
        specialPiece.special,
        state.rng,
        targetColor
      );
      events.push({
        type: 'SpecialActivated',
        pos: specialPos,
        special: specialPiece.special,
        targets,
      });
      const cleared = applyClearWave(swappedBoard, state.goals, targets, {
        cascade: 1,
        rng: rng1,
        nextPieceId: state.nextPieceId,
        skipSpecialKeys: new Set([posKey(specialPos)]),
      });
      const cleaned = removeSpecialAt(cleared.board, specialPos);
      events.push(...cleared.events);

      const settled = runCascadeToSettle(
        cleaned,
        cleared.goals,
        state.level.colors,
        state.failStreak,
        nextMoves,
        cleared.rng,
        cleared.nextPieceId,
        2,
        [from, to]
      );
      events.push(...settled.events);

      return finalizeTurn(
        state,
        settled.board,
        settled.goals,
        cleared.scoreDelta + settled.scoreDelta,
        settled.rng,
        settled.nextPieceId,
        settled.cascades + 1,
        settled.reshuffles,
        true,
        events
      );
    }
  }

  // Case 3: Normal match swap
  const groups = findMatchGroups(swappedBoard, [to, from]);
  const matchCells: Pos[] = [];
  const specialSpawns: Array<{ pos: Pos; special: SpecialKind; color?: GemColor }> = [];
  const skipSpecialKeys = new Set<string>();

  for (const group of groups) {
    events.push({ type: 'Matched', cells: group.cells, color: group.color, cascade: 1 });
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

  const cleared = applyClearWave(swappedBoard, state.goals, matchCells, {
    cascade: 1,
    rng: state.rng,
    nextPieceId: state.nextPieceId,
    splashCratesFrom: matchCells,
    specialSpawns,
    skipSpecialKeys,
  });
  events.push(...cleared.events);

  const settled = runCascadeToSettle(
    cleared.board,
    cleared.goals,
    state.level.colors,
    state.failStreak,
    nextMoves,
    cleared.rng,
    cleared.nextPieceId,
    2
  );
  events.push(...settled.events);

  return finalizeTurn(
    state,
    settled.board,
    settled.goals,
    cleared.scoreDelta + settled.scoreDelta,
    settled.rng,
    settled.nextPieceId,
    settled.cascades + 1,
    settled.reshuffles,
    true,
    events
  );
};

const removeSpecialAt = (board: GameState['board'], pos: Pos): GameState['board'] => {
  const cell = getCell(board, pos);
  if (!cell || cell.piece?.kind !== 'special') return board;
  const cells = board.cells.map((row, r) =>
    r === pos.row
      ? row.map((c, col) => (col === pos.col ? { ...c, piece: null } : c))
      : row
  );
  return { ...board, cells };
};
