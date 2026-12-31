import { nextInt, shuffle } from './rng';
import type { Board, Cell, GemColor, LevelConfig, Piece, Pos, RngState } from './types';
import { allowedColorsForLevel, posKey, samePos } from './types';

export const inBounds = (board: Board, pos: Pos): boolean =>
  pos.row >= 0 && pos.row < board.rows && pos.col >= 0 && pos.col < board.cols;

export const getCell = (board: Board, pos: Pos): Cell | null => {
  if (!inBounds(board, pos)) return null;
  return board.cells[pos.row]?.[pos.col] ?? null;
};

export const setCell = (board: Board, pos: Pos, nextCell: Cell): Board => {
  if (!inBounds(board, pos)) return board;
  const nextCells = board.cells.map((row, r) =>
    r === pos.row ? row.map((cell, c) => (c === pos.col ? nextCell : cell)) : row
  );
  return { ...board, cells: nextCells };
};

export const updateCells = (
  board: Board,
  updates: ReadonlyArray<readonly [Pos, Cell]>
): Board => {
  if (updates.length === 0) return board;
  const lookup = new Map<string, Cell>();
  for (const [pos, cell] of updates) {
    if (inBounds(board, pos)) {
      lookup.set(posKey(pos), cell);
    }
  }
  const nextCells = board.cells.map((row, r) =>
    row.map((cell, c) => lookup.get(`${r},${c}`) ?? cell)
  );
  return { ...board, cells: nextCells };
};

export const swapPieces = (board: Board, a: Pos, b: Pos): Board => {
  const cellA = getCell(board, a);
  const cellB = getCell(board, b);
  if (!cellA || !cellB) return board;
  return updateCells(board, [
    [a, { ...cellA, piece: cellB.piece }],
    [b, { ...cellB, piece: cellA.piece }],
  ]);
};

export const areAdjacent = (a: Pos, b: Pos): boolean =>
  Math.abs(a.row - b.row) + Math.abs(a.col - b.col) === 1;

export const getBottomActiveRowInCol = (board: Board, col: number): number => {
  for (let r = board.rows - 1; r >= 0; r -= 1) {
    if (board.cells[r]?.[col]?.active) return r;
  }
  return -1;
};

export const isGemColor = (piece: Piece | null | undefined, color: GemColor): boolean =>
  piece?.kind === 'gem' && piece.color === color;

export const isSwappableCell = (cell: Cell | null): boolean => {
  if (!cell || !cell.active || !cell.piece) return false;
  if (cell.chained) return false;
  return cell.piece.kind !== 'blocker';
};

export const hasAnyMatchAt = (board: Board, pos: Pos): boolean => {
  const cell = getCell(board, pos);
  if (!cell || !cell.active || cell.piece?.kind !== 'gem') return false;
  const color = cell.piece.color;

  // Horizontal run
  let horiz = 1;
  for (let c = pos.col - 1; c >= 0 && isGemColor(board.cells[pos.row]?.[c]?.piece, color); c -= 1) {
    horiz += 1;
  }
  for (
    let c = pos.col + 1;
    c < board.cols && isGemColor(board.cells[pos.row]?.[c]?.piece, color);
    c += 1
  ) {
    horiz += 1;
  }
  if (horiz >= 3) return true;

  // Vertical run
  let vert = 1;
  for (let r = pos.row - 1; r >= 0 && isGemColor(board.cells[r]?.[pos.col]?.piece, color); r -= 1) {
    vert += 1;
  }
  for (
    let r = pos.row + 1;
    r < board.rows && isGemColor(board.cells[r]?.[pos.col]?.piece, color);
    r += 1
  ) {
    vert += 1;
  }
  if (vert >= 3) return true;

  // 2x2 square
  const offsets: ReadonlyArray<readonly [number, number]> = [
    [-1, -1],
    [-1, 0],
    [0, -1],
    [0, 0],
  ];
  for (const [dr, dc] of offsets) {
    const r0 = pos.row + dr;
    const c0 = pos.col + dc;
    if (
      isGemColor(board.cells[r0]?.[c0]?.piece, color) &&
      isGemColor(board.cells[r0]?.[c0 + 1]?.piece, color) &&
      isGemColor(board.cells[r0 + 1]?.[c0]?.piece, color) &&
      isGemColor(board.cells[r0 + 1]?.[c0 + 1]?.piece, color)
    ) {
      return true;
    }
  }

  return false;
};

export const canSwap = (board: Board, a: Pos, b: Pos): boolean => {
  if (!inBounds(board, a) || !inBounds(board, b) || !areAdjacent(a, b)) return false;
  const cellA = getCell(board, a);
  const cellB = getCell(board, b);
  if (!isSwappableCell(cellA) || !isSwappableCell(cellB)) return false;
  const pieceA = cellA?.piece;
  const pieceB = cellB?.piece;
  if (!pieceA || !pieceB) return false;
  if (pieceA.kind === 'special' || pieceB.kind === 'special') {
    return true;
  }
  if (pieceA.kind === 'gem' && pieceB.kind === 'gem' && pieceA.color === pieceB.color) {
    return false;
  }
  const swapped = swapPieces(board, a, b);
  return hasAnyMatchAt(swapped, a) || hasAnyMatchAt(swapped, b);
};

export type ValidMove =
  | { readonly kind: 'swap'; readonly from: Pos; readonly to: Pos }
  | { readonly kind: 'activate'; readonly pos: Pos };

export const findAllValidMoves = (board: Board): ReadonlyArray<ValidMove> => {
  const moves: ValidMove[] = [];
  for (let r = 0; r < board.rows; r += 1) {
    for (let c = 0; c < board.cols; c += 1) {
      const from = { row: r, col: c };
      const cell = getCell(board, from);
      if (!cell || !cell.active || !cell.piece) continue;
      if (cell.piece.kind === 'special' && !cell.chained) {
        moves.push({ kind: 'activate', pos: from });
      }
      const right = { row: r, col: c + 1 };
      if (canSwap(board, from, right)) {
        moves.push({ kind: 'swap', from, to: right });
      }
      const down = { row: r + 1, col: c };
      if (canSwap(board, from, down)) {
        moves.push({ kind: 'swap', from, to: down });
      }
    }
  }
  return moves;
};

const forceOneValidSwap = (board: Board): Board => {
  // Find a 2x2 or 3-length pattern of swappable unchained gems and make it one swap away from a 3-match.
  const patterns: Array<ReadonlyArray<Pos>> = [];
  for (let r = 0; r < board.rows; r += 1) {
    for (let c = 0; c < board.cols; c += 1) {
      // Pattern: (r,c), (r,c+1) match and (r+1,c+2) swaps up to (r,c+2)
      const candidates: ReadonlyArray<ReadonlyArray<Pos>> = [
        [
          { row: r, col: c },
          { row: r, col: c + 1 },
          { row: r + 1, col: c + 2 },
          { row: r, col: c + 2 },
        ],
        [
          { row: r, col: c },
          { row: r + 1, col: c },
          { row: r + 2, col: c + 1 },
          { row: r + 2, col: c },
        ],
        [
          { row: r, col: c },
          { row: r, col: c + 2 },
          { row: r + 1, col: c + 1 },
          { row: r, col: c + 1 },
        ],
      ];
      for (const pat of candidates) {
        const allGems = pat.every((p) => {
          const cell = getCell(board, p);
          return cell && cell.active && !cell.chained && cell.piece?.kind === 'gem';
        });
        if (allGems) patterns.push(pat);
      }
    }
  }

  const chosen = patterns[0];
  if (!chosen) return board;
  const baseCell = getCell(board, chosen[0]!);
  if (baseCell?.piece?.kind !== 'gem') return board;
  const targetColor = baseCell.piece.color;
  const updates: Array<readonly [Pos, Cell]> = [];
  for (let i = 0; i < 3; i += 1) {
    const pos = chosen[i]!;
    const cell = getCell(board, pos);
    if (cell && cell.piece?.kind === 'gem') {
      updates.push([pos, { ...cell, piece: { ...cell.piece, color: targetColor } }]);
    }
  }
  return updateCells(board, updates);
};

export const reshuffleBoard = (
  board: Board,
  rng: RngState
): readonly [Board, RngState] => {
  const positions: Pos[] = [];
  const gems: Piece[] = [];

  for (let r = 0; r < board.rows; r += 1) {
    for (let c = 0; c < board.cols; c += 1) {
      const cell = board.cells[r]?.[c];
      if (cell && cell.active && !cell.chained && cell.piece?.kind === 'gem') {
        positions.push({ row: r, col: c });
        gems.push(cell.piece);
      }
    }
  }

  if (positions.length < 3) {
    return [board, rng];
  }

  let currentRng = rng;
  let candidate = board;

  for (let attempt = 0; attempt < 20; attempt += 1) {
    const [shuffled, nextRng] = shuffle(currentRng, gems);
    currentRng = nextRng;
    const updates: Array<readonly [Pos, Cell]> = [];
    for (let i = 0; i < positions.length; i += 1) {
      const pos = positions[i]!;
      const cell = getCell(board, pos);
      const piece = shuffled[i];
      if (cell && piece) {
        updates.push([pos, { ...cell, piece }]);
      }
    }
    candidate = updateCells(board, updates);
    const hasPreMatch = positions.some((p) => hasAnyMatchAt(candidate, p));
    if (!hasPreMatch && findAllValidMoves(candidate).length > 0) {
      return [candidate, currentRng];
    }
  }

  // Guaranteed deadlock recovery
  candidate = forceOneValidSwap(candidate);
  return [candidate, currentRng];
};

const wouldCreateImmediateMatch = (
  cells: ReadonlyArray<ReadonlyArray<Cell>>,
  row: number,
  col: number,
  color: GemColor
): boolean => {
  // Horizontal 3
  if (
    col >= 2 &&
    isGemColor(cells[row]?.[col - 1]?.piece, color) &&
    isGemColor(cells[row]?.[col - 2]?.piece, color)
  ) {
    return true;
  }
  // Vertical 3
  if (
    row >= 2 &&
    isGemColor(cells[row - 1]?.[col]?.piece, color) &&
    isGemColor(cells[row - 2]?.[col]?.piece, color)
  ) {
    return true;
  }
  // 2x2 square (top-left already filled)
  if (
    row >= 1 &&
    col >= 1 &&
    isGemColor(cells[row - 1]?.[col - 1]?.piece, color) &&
    isGemColor(cells[row - 1]?.[col]?.piece, color) &&
    isGemColor(cells[row]?.[col - 1]?.piece, color)
  ) {
    return true;
  }
  return false;
};

export const createInitialBoard = (
  level: LevelConfig,
  rng: RngState,
  startPieceId: number
): readonly [Board, RngState, number] => {
  const { rows, cols, holes } = level.grid;
  const holeSet = new Set(holes.map(posKey));
  const colors = allowedColorsForLevel(level.colors);

  let nextId = startPieceId;
  let currentRng = rng;

  // Initialize empty grid
  const mutableGrid: Cell[][] = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => ({
      active: !holeSet.has(`${r},${c}`),
      piece: null,
      frostHp: 0,
      chained: false,
    }))
  );

  // Place blockers (crates, shields, frost, chains)
  for (const b of level.blockers) {
    const cell = mutableGrid[b.row]?.[b.col];
    if (!cell || !cell.active) continue;
    if (b.type === 'frost') {
      mutableGrid[b.row]![b.col] = { ...cell, frostHp: Math.max(1, b.hp ?? 1) };
    } else if (b.type === 'chain') {
      mutableGrid[b.row]![b.col] = { ...cell, chained: true };
    } else {
      mutableGrid[b.row]![b.col] = {
        ...cell,
        piece: {
          kind: 'blocker',
          id: nextId++,
          blockerType: b.type,
          hp: Math.max(1, b.hp ?? 1),
        },
      };
    }
  }

  // Place crowns
  for (const crownPos of level.crowns ?? []) {
    const cell = mutableGrid[crownPos.row]?.[crownPos.col];
    if (!cell || !cell.active || cell.piece?.kind === 'blocker') continue;
    mutableGrid[crownPos.row]![crownPos.col] = {
      ...cell,
      piece: { kind: 'crown', id: nextId++ },
    };
  }

  // Fill active empty cells with gems avoiding initial matches
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const cell = mutableGrid[r]![c]!;
      if (!cell.active || cell.piece !== null) continue;
      const validColors = colors.filter((color) => !wouldCreateImmediateMatch(mutableGrid, r, c, color));
      const pool = validColors.length > 0 ? validColors : colors;
      const [idx, nextRng] = nextInt(currentRng, pool.length);
      currentRng = nextRng;
      const chosenColor = pool[idx] ?? colors[0]!;
      mutableGrid[r]![c] = {
        ...cell,
        piece: { kind: 'gem', id: nextId++, color: chosenColor },
      };
    }
  }

  let board: Board = { rows, cols, cells: mutableGrid };
  if (findAllValidMoves(board).length === 0) {
    const [reshuffled, nextRng] = reshuffleBoard(board, currentRng);
    board = reshuffled;
    currentRng = nextRng;
  }

  return [board, currentRng, nextId];
};

export const uniquePositions = (positions: ReadonlyArray<Pos>): ReadonlyArray<Pos> => {
  const seen = new Set<string>();
  const out: Pos[] = [];
  for (const p of positions) {
    const key = posKey(p);
    if (!seen.has(key)) {
      seen.add(key);
      out.push(p);
    }
  }
  return out;
};

export const listContainsPos = (positions: ReadonlyArray<Pos>, target: Pos): boolean =>
  positions.some((p) => samePos(p, target));
