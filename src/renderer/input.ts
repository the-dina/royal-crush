import { areAdjacent } from '../engine/board';
import type { Pos } from '../engine/types';
import { samePos } from '../engine/types';

export interface InputCallbacks {
  readonly pointToCell: (clientX: number, clientY: number) => Pos | null;
  readonly onSelect: (pos: Pos | null) => void;
  readonly onSwap: (from: Pos, to: Pos) => void;
  readonly onTapCell: (pos: Pos) => void;
}

/**
 * Unified Pointer Events handler for touch + mouse/trackpad:
 * - Swipe across adjacent cell to swap immediately.
 * - Tap one cell then tap an adjacent cell to swap.
 * - Tap a selected cell or special piece directly to trigger onTapCell.
 */
export const attachBoardInput = (
  canvas: HTMLCanvasElement,
  cb: InputCallbacks
): (() => void) => {
  let dragStartPos: Pos | null = null;
  let dragStartX = 0;
  let dragStartY = 0;
  let selected: Pos | null = null;
  let swipedThisGesture = false;

  const onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    canvas.setPointerCapture(e.pointerId);
    const cell = cb.pointToCell(e.clientX, e.clientY);
    dragStartPos = cell;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    swipedThisGesture = false;
  };

  const onPointerMove = (e: PointerEvent): void => {
    if (!dragStartPos || swipedThisGesture) return;
    const dx = e.clientX - dragStartX;
    const dy = e.clientY - dragStartY;
    const threshold = 18;
    if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) return;

    swipedThisGesture = true;
    const to: Pos =
      Math.abs(dx) > Math.abs(dy)
        ? { row: dragStartPos.row, col: dragStartPos.col + (dx > 0 ? 1 : -1) }
        : { row: dragStartPos.row + (dy > 0 ? 1 : -1), col: dragStartPos.col };

    const from = dragStartPos;
    selected = null;
    cb.onSelect(null);
    cb.onSwap(from, to);
  };

  const onPointerUp = (e: PointerEvent): void => {
    if (swipedThisGesture || !dragStartPos) {
      dragStartPos = null;
      return;
    }

    const cell = cb.pointToCell(e.clientX, e.clientY) ?? dragStartPos;
    dragStartPos = null;

    if (!selected) {
      selected = cell;
      cb.onSelect(cell);
      cb.onTapCell(cell);
      return;
    }

    if (samePos(selected, cell)) {
      selected = null;
      cb.onSelect(null);
      cb.onTapCell(cell);
      return;
    }

    if (areAdjacent(selected, cell)) {
      const from = selected;
      selected = null;
      cb.onSelect(null);
      cb.onSwap(from, cell);
      return;
    }

    selected = cell;
    cb.onSelect(cell);
    cb.onTapCell(cell);
  };

  const onPointerCancel = (): void => {
    dragStartPos = null;
    swipedThisGesture = false;
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerCancel);

  return () => {
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerCancel);
  };
};
