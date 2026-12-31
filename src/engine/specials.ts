import { getCell, inBounds, uniquePositions } from './board';
import { nextInt } from './rng';
import type {
  Board,
  ComboKind,
  GemColor,
  GoalProgress,
  Pos,
  RngState,
  SpecialKind,
} from './types';
import { posKey } from './types';

const ORTHO_DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

const lineTargets = (board: Board, row: number, col: number, horizontal: boolean): Pos[] => {
  const out: Pos[] = [];
  if (horizontal) {
    for (let c = 0; c < board.cols; c += 1) {
      if (board.cells[row]?.[c]?.active) out.push({ row, col: c });
    }
  } else {
    for (let r = 0; r < board.rows; r += 1) {
      if (board.cells[r]?.[col]?.active) out.push({ row: r, col });
    }
  }
  return out;
};

const areaTargets = (board: Board, center: Pos, radius: number): Pos[] => {
  const out: Pos[] = [];
  for (let r = center.row - radius; r <= center.row + radius; r += 1) {
    for (let c = center.col - radius; c <= center.col + radius; c += 1) {
      const p = { row: r, col: c };
      if (inBounds(board, p) && board.cells[r]?.[c]?.active) {
        out.push(p);
      }
    }
  }
  return out;
};

export const findDominantColor = (
  board: Board,
  fallbackRng: RngState
): readonly [GemColor | null, RngState] => {
  const counts = new Map<GemColor, number>();
  for (let r = 0; r < board.rows; r += 1) {
    for (let c = 0; c < board.cols; c += 1) {
      const piece = board.cells[r]?.[c]?.piece;
      if (piece?.kind === 'gem') {
        counts.set(piece.color, (counts.get(piece.color) ?? 0) + 1);
      }
    }
  }
  if (counts.size === 0) return [null, fallbackRng];
  let bestColor: GemColor | null = null;
  let bestCount = -1;
  const tied: GemColor[] = [];
  for (const [color, count] of counts.entries()) {
    if (count > bestCount) {
      bestCount = count;
      bestColor = color;
      tied.length = 0;
      tied.push(color);
    } else if (count === bestCount) {
      tied.push(color);
    }
  }
  if (tied.length > 1) {
    const [idx, nextRng] = nextInt(fallbackRng, tied.length);
    return [tied[idx] ?? bestColor, nextRng];
  }
  return [bestColor, fallbackRng];
};

export const cellsOfColor = (board: Board, color: GemColor): Pos[] => {
  const out: Pos[] = [];
  for (let r = 0; r < board.rows; r += 1) {
    for (let c = 0; c < board.cols; c += 1) {
      const cell = board.cells[r]?.[c];
      if (cell?.active && cell.piece?.kind === 'gem' && cell.piece.color === color) {
        out.push({ row: r, col: c });
      }
    }
  }
  return out;
};

export const pickPropellerTarget = (
  board: Board,
  goals: ReadonlyArray<GoalProgress>,
  excludeKeys: ReadonlySet<string>,
  rng: RngState
): readonly [Pos | null, RngState] => {
  const needsCrate = goals.some((g) => g.spec.type === 'blocker' && g.spec.blockerType === 'crate' && g.current < g.target);
  const needsShield = goals.some((g) => g.spec.type === 'blocker' && g.spec.blockerType === 'shield' && g.current < g.target);
  const needsFrost = goals.some((g) => g.spec.type === 'blocker' && g.spec.blockerType === 'frost' && g.current < g.target);
  const needsChain = goals.some((g) => g.spec.type === 'blocker' && g.spec.blockerType === 'chain' && g.current < g.target);
  const needsCrown = goals.some((g) => g.spec.type === 'crown' && g.current < g.target);
  const neededColors = new Set<GemColor>();
  for (const g of goals) {
    if (g.spec.type === 'gem' && g.current < g.target) {
      neededColors.add(g.spec.color);
    }
  }

  const tier1: Pos[] = []; // Blockers / frost / chains / cell under crowns
  const tier2: Pos[] = []; // Any blocker or needed gem color
  const tier3: Pos[] = []; // Any active non-excluded gem

  for (let r = 0; r < board.rows; r += 1) {
    for (let c = 0; c < board.cols; c += 1) {
      const p = { row: r, col: c };
      const key = posKey(p);
      if (excludeKeys.has(key)) continue;
      const cell = board.cells[r]?.[c];
      if (!cell || !cell.active) continue;

      if (needsCrown && r > 0 && board.cells[r - 1]?.[c]?.piece?.kind === 'crown') {
        tier1.push(p);
        continue;
      }
      if (needsChain && cell.chained) {
        tier1.push(p);
        continue;
      }
      if (needsShield && cell.piece?.kind === 'blocker' && cell.piece.blockerType === 'shield') {
        tier1.push(p);
        continue;
      }
      if (needsCrate && cell.piece?.kind === 'blocker' && cell.piece.blockerType === 'crate') {
        tier1.push(p);
        continue;
      }
      if (needsFrost && cell.frostHp > 0) {
        tier1.push(p);
        continue;
      }
      if (cell.piece?.kind === 'blocker' || cell.frostHp > 0 || cell.chained) {
        tier2.push(p);
        continue;
      }
      if (cell.piece?.kind === 'gem' && neededColors.has(cell.piece.color)) {
        tier2.push(p);
        continue;
      }
      if (cell.piece?.kind === 'gem') {
        tier3.push(p);
      }
    }
  }

  const pool = tier1.length > 0 ? tier1 : tier2.length > 0 ? tier2 : tier3;
  if (pool.length === 0) return [null, rng];
  const [idx, nextRng] = nextInt(rng, pool.length);
  return [pool[idx] ?? pool[0]!, nextRng];
};

export const getSpecialTargets = (
  board: Board,
  goals: ReadonlyArray<GoalProgress>,
  pos: Pos,
  special: SpecialKind,
  rng: RngState,
  targetColor?: GemColor
): readonly [ReadonlyArray<Pos>, RngState] => {
  let currentRng = rng;
  switch (special) {
    case 'rocket_h':
      return [lineTargets(board, pos.row, pos.col, true), currentRng];
    case 'rocket_v':
      return [lineTargets(board, pos.row, pos.col, false), currentRng];
    case 'bomb':
      return [areaTargets(board, pos, 1), currentRng];
    case 'propeller': {
      const exclude = new Set<string>([posKey(pos)]);
      const out: Pos[] = [pos];
      for (const [dr, dc] of ORTHO_DIRS) {
        const adj = { row: pos.row + dr, col: pos.col + dc };
        if (inBounds(board, adj) && board.cells[adj.row]?.[adj.col]?.active) {
          out.push(adj);
        }
      }
      const [target, nextRng] = pickPropellerTarget(board, goals, exclude, currentRng);
      currentRng = nextRng;
      if (target) {
        out.push(target);
      }
      return [uniquePositions(out), currentRng];
    }
    case 'disco': {
      let chosenColor: GemColor | null = targetColor ?? null;
      if (!chosenColor) {
        const [dom, nextRng] = findDominantColor(board, currentRng);
        chosenColor = dom;
        currentRng = nextRng;
      }
      if (!chosenColor) return [[pos], currentRng];
      return [uniquePositions([pos, ...cellsOfColor(board, chosenColor)]), currentRng];
    }
  }
};

export const classifyCombo = (a: SpecialKind, b: SpecialKind): ComboKind => {
  const isRocket = (s: SpecialKind): boolean => s === 'rocket_h' || s === 'rocket_v';
  if (a === 'disco' && b === 'disco') return 'disco_disco';
  if (a === 'disco' || b === 'disco') {
    const other = a === 'disco' ? b : a;
    if (isRocket(other)) return 'disco_rocket';
    if (other === 'bomb') return 'disco_bomb';
    return 'disco_propeller';
  }
  if (a === 'bomb' && b === 'bomb') return 'bomb_bomb';
  if (isRocket(a) && isRocket(b)) return 'rocket_rocket';
  if ((isRocket(a) && b === 'bomb') || (a === 'bomb' && isRocket(b))) return 'rocket_bomb';
  if (a === 'propeller' && b === 'propeller') return 'propeller_propeller';
  if ((a === 'propeller' && isRocket(b)) || (isRocket(a) && b === 'propeller')) return 'propeller_rocket';
  return 'propeller_bomb';
};

export const resolveSpecialCombo = (
  board: Board,
  goals: ReadonlyArray<GoalProgress>,
  from: Pos,
  to: Pos,
  specA: SpecialKind,
  specB: SpecialKind,
  rng: RngState
): readonly [ComboKind, ReadonlyArray<Pos>, RngState] => {
  const combo = classifyCombo(specA, specB);
  const center = to;
  let currentRng = rng;
  const targets: Pos[] = [from, to];
  const exclude = new Set<string>([posKey(from), posKey(to)]);

  switch (combo) {
    case 'rocket_rocket': {
      targets.push(...lineTargets(board, center.row, center.col, true));
      targets.push(...lineTargets(board, center.row, center.col, false));
      break;
    }
    case 'rocket_bomb': {
      for (let d = -1; d <= 1; d += 1) {
        if (center.row + d >= 0 && center.row + d < board.rows) {
          targets.push(...lineTargets(board, center.row + d, center.col, true));
        }
        if (center.col + d >= 0 && center.col + d < board.cols) {
          targets.push(...lineTargets(board, center.row, center.col + d, false));
        }
      }
      break;
    }
    case 'bomb_bomb': {
      targets.push(...areaTargets(board, center, 2));
      break;
    }
    case 'propeller_rocket': {
      const [t, nextRng] = pickPropellerTarget(board, goals, exclude, currentRng);
      currentRng = nextRng;
      if (t) {
        const [dirRoll, nextRng2] = nextInt(currentRng, 2);
        currentRng = nextRng2;
        targets.push(t, ...lineTargets(board, t.row, t.col, dirRoll === 0));
      }
      break;
    }
    case 'propeller_bomb': {
      const [t, nextRng] = pickPropellerTarget(board, goals, exclude, currentRng);
      currentRng = nextRng;
      if (t) {
        targets.push(...areaTargets(board, t, 1));
      }
      break;
    }
    case 'propeller_propeller': {
      for (let i = 0; i < 3; i += 1) {
        const [t, nextRng] = pickPropellerTarget(board, goals, exclude, currentRng);
        currentRng = nextRng;
        if (t) {
          targets.push(t);
          exclude.add(posKey(t));
        }
      }
      break;
    }
    case 'disco_gem':
    case 'disco_rocket':
    case 'disco_bomb':
    case 'disco_propeller': {
      const [color, nextRng] = findDominantColor(board, currentRng);
      currentRng = nextRng;
      if (color) {
        const colorCells = cellsOfColor(board, color);
        targets.push(...colorCells);
        if (combo === 'disco_rocket') {
          for (const cp of colorCells) {
            const [dirRoll, nextRng2] = nextInt(currentRng, 2);
            currentRng = nextRng2;
            targets.push(...lineTargets(board, cp.row, cp.col, dirRoll === 0));
          }
        } else if (combo === 'disco_bomb') {
          for (const cp of colorCells) {
            targets.push(...areaTargets(board, cp, 1));
          }
        } else if (combo === 'disco_propeller') {
          for (let i = 0; i < Math.min(colorCells.length, 4); i += 1) {
            const [t, nextRng2] = pickPropellerTarget(board, goals, exclude, currentRng);
            currentRng = nextRng2;
            if (t) {
              targets.push(t);
              exclude.add(posKey(t));
            }
          }
        }
      }
      break;
    }
    case 'disco_disco': {
      for (let r = 0; r < board.rows; r += 1) {
        for (let c = 0; c < board.cols; c += 1) {
          if (board.cells[r]?.[c]?.active) {
            targets.push({ row: r, col: c });
          }
        }
      }
      break;
    }
  }

  return [combo, uniquePositions(targets), currentRng];
};

/**
 * Expands a seed list of cleared positions by iteratively triggering any
 * unchained special pieces located in those positions.
 */
export const expandSpecialChain = (
  board: Board,
  goals: ReadonlyArray<GoalProgress>,
  initialTargets: ReadonlyArray<Pos>,
  rng: RngState,
  skipPositions: ReadonlySet<string> = new Set()
): readonly [ReadonlyArray<Pos>, ReadonlyArray<{ pos: Pos; special: SpecialKind; targets: ReadonlyArray<Pos> }>, RngState] => {
  const allTargets = new Set<string>();
  const queue: Pos[] = [];
  const activated = new Set<string>();
  const activations: Array<{ pos: Pos; special: SpecialKind; targets: ReadonlyArray<Pos> }> = [];
  let currentRng = rng;

  for (const p of initialTargets) {
    const key = posKey(p);
    if (!allTargets.has(key) && inBounds(board, p) && board.cells[p.row]?.[p.col]?.active) {
      allTargets.add(key);
      queue.push(p);
    }
  }

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const key = posKey(curr);
    if (skipPositions.has(key) || activated.has(key)) continue;
    const cell = getCell(board, curr);
    if (!cell || !cell.active || cell.chained || cell.piece?.kind !== 'special') continue;

    activated.add(key);
    const [subTargets, nextRng] = getSpecialTargets(board, goals, curr, cell.piece.special, currentRng);
    currentRng = nextRng;
    activations.push({ pos: curr, special: cell.piece.special, targets: subTargets });

    for (const st of subTargets) {
      const sk = posKey(st);
      if (!allTargets.has(sk) && inBounds(board, st) && board.cells[st.row]?.[st.col]?.active) {
        allTargets.add(sk);
        queue.push(st);
      }
    }
  }

  const finalPositions: Pos[] = [];
  for (const key of allTargets) {
    const parts = key.split(',');
    finalPositions.push({ row: Number(parts[0] ?? 0), col: Number(parts[1] ?? 0) });
  }
  return [finalPositions, activations, currentRng];
};
