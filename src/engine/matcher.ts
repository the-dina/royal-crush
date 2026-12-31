import { getCell } from './board';
import type { Board, GemColor, Pos, SpecialKind } from './types';
import { posKey } from './types';

export interface MatchGroup {
  readonly color: GemColor;
  readonly cells: ReadonlyArray<Pos>;
  readonly spawnSpecial: SpecialKind | null;
  readonly spawnPos: Pos | null;
}

interface Shape {
  readonly kind: 'h' | 'v' | 'sq';
  readonly color: GemColor;
  readonly cells: ReadonlyArray<Pos>;
}

const chooseAnchor = (
  cells: ReadonlyArray<Pos>,
  preferred: ReadonlyArray<Pos>
): Pos => {
  for (const pref of preferred) {
    if (cells.some((c) => c.row === pref.row && c.col === pref.col)) {
      return pref;
    }
  }
  return cells[Math.floor(cells.length / 2)] ?? cells[0]!;
};

/**
 * Detects all horizontal/vertical runs >= 3 and 2x2 squares of same-color gems.
 * Merges overlapping same-color shapes and selects the appropriate special piece spawn.
 */
export const findMatchGroups = (
  board: Board,
  preferredCells: ReadonlyArray<Pos> = []
): ReadonlyArray<MatchGroup> => {
  const shapes: Shape[] = [];

  // Horizontal runs
  for (let r = 0; r < board.rows; r += 1) {
    let c = 0;
    while (c < board.cols) {
      const cell = board.cells[r]?.[c];
      if (!cell || !cell.active || cell.piece?.kind !== 'gem') {
        c += 1;
        continue;
      }
      const color = cell.piece.color;
      let end = c + 1;
      while (end < board.cols) {
        const next = board.cells[r]?.[end];
        if (!next || !next.active || next.piece?.kind !== 'gem' || next.piece.color !== color) {
          break;
        }
        end += 1;
      }
      if (end - c >= 3) {
        const cells: Pos[] = [];
        for (let k = c; k < end; k += 1) cells.push({ row: r, col: k });
        shapes.push({ kind: 'h', color, cells });
      }
      c = end;
    }
  }

  // Vertical runs
  for (let c = 0; c < board.cols; c += 1) {
    let r = 0;
    while (r < board.rows) {
      const cell = board.cells[r]?.[c];
      if (!cell || !cell.active || cell.piece?.kind !== 'gem') {
        r += 1;
        continue;
      }
      const color = cell.piece.color;
      let end = r + 1;
      while (end < board.rows) {
        const next = board.cells[end]?.[c];
        if (!next || !next.active || next.piece?.kind !== 'gem' || next.piece.color !== color) {
          break;
        }
        end += 1;
      }
      if (end - r >= 3) {
        const cells: Pos[] = [];
        for (let k = r; k < end; k += 1) cells.push({ row: k, col: c });
        shapes.push({ kind: 'v', color, cells });
      }
      r = end;
    }
  }

  // 2x2 squares
  for (let r = 0; r < board.rows - 1; r += 1) {
    for (let c = 0; c < board.cols - 1; c += 1) {
      const c00 = board.cells[r]?.[c];
      if (!c00 || !c00.active || c00.piece?.kind !== 'gem') continue;
      const color = c00.piece.color;
      const c01 = board.cells[r]?.[c + 1];
      const c10 = board.cells[r + 1]?.[c];
      const c11 = board.cells[r + 1]?.[c + 1];
      if (
        c01?.active &&
        c01.piece?.kind === 'gem' &&
        c01.piece.color === color &&
        c10?.active &&
        c10.piece?.kind === 'gem' &&
        c10.piece.color === color &&
        c11?.active &&
        c11.piece?.kind === 'gem' &&
        c11.piece.color === color
      ) {
        shapes.push({
          kind: 'sq',
          color,
          cells: [
            { row: r, col: c },
            { row: r, col: c + 1 },
            { row: r + 1, col: c },
            { row: r + 1, col: c + 1 },
          ],
        });
      }
    }
  }

  if (shapes.length === 0) return [];

  // Union-find merge for overlapping same-color shapes
  const parent = shapes.map((_, i) => i);
  const find = (x: number): number => {
    let curr = x;
    while (parent[curr] !== curr) {
      curr = parent[curr]!;
    }
    return curr;
  };
  const union = (a: number, b: number): void => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };

  const cellOwners = new Map<string, number>();
  for (let i = 0; i < shapes.length; i += 1) {
    const shape = shapes[i]!;
    for (const pos of shape.cells) {
      const key = `${shape.color}:${posKey(pos)}`;
      const owner = cellOwners.get(key);
      if (owner !== undefined) {
        union(i, owner);
      } else {
        cellOwners.set(key, i);
      }
    }
  }

  const buckets = new Map<number, Shape[]>();
  for (let i = 0; i < shapes.length; i += 1) {
    const root = find(i);
    const list = buckets.get(root) ?? [];
    list.push(shapes[i]!);
    buckets.set(root, list);
  }

  const groups: MatchGroup[] = [];
  for (const bucket of buckets.values()) {
    const color = bucket[0]!.color;
    const cellMap = new Map<string, Pos>();
    let maxH = 0;
    let maxV = 0;
    let hasH = false;
    let hasV = false;
    let hasSq = false;

    for (const shape of bucket) {
      if (shape.kind === 'h') {
        hasH = true;
        maxH = Math.max(maxH, shape.cells.length);
      } else if (shape.kind === 'v') {
        hasV = true;
        maxV = Math.max(maxV, shape.cells.length);
      } else {
        hasSq = true;
      }
      for (const pos of shape.cells) {
        cellMap.set(posKey(pos), pos);
      }
    }

    const cells = Array.from(cellMap.values());
    let spawnSpecial: SpecialKind | null = null;
    if (maxH >= 5 || maxV >= 5) {
      spawnSpecial = 'disco';
    } else if (hasH && hasV) {
      spawnSpecial = 'bomb';
    } else if (maxH === 4) {
      spawnSpecial = 'rocket_v';
    } else if (maxV === 4) {
      spawnSpecial = 'rocket_h';
    } else if (hasSq) {
      spawnSpecial = 'propeller';
    }

    // Only spawn special if anchor cell is not chained
    const spawnCandidate = spawnSpecial ? chooseAnchor(cells, preferredCells) : null;
    const spawnCell = spawnCandidate ? getCell(board, spawnCandidate) : null;
    const validSpawnPos =
      spawnSpecial && spawnCandidate && spawnCell && !spawnCell.chained
        ? spawnCandidate
        : spawnSpecial
          ? cells.find((p) => !getCell(board, p)?.chained) ?? null
          : null;

    groups.push({
      color,
      cells,
      spawnSpecial: validSpawnPos ? spawnSpecial : null,
      spawnPos: validSpawnPos,
    });
  }

  return groups;
};
