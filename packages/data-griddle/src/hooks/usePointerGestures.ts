import { useEffect, useRef } from "react";

import { composePointerGestures } from "../internal/pointer-gestures";
import { useIsomorphicLayoutEffect as useLayoutEffect } from "../internal/use-isomorphic-layout-effect";

import type { PointerEvent as ReactPointerEvent, RefObject } from "react";
import type { RowId } from "../core/types";
import type { ColumnDragHandlers } from "./useColumnDrag";
import type { ColumnResizeHandlers } from "./useColumnResize";
import type { DragSelectHandlers } from "./useDragSelect";

// A press on one of these belongs to the control, not to the grid.
const INTERACTIVE_CONTROL_SELECTOR =
  'button, input, select, textarea, a, [contenteditable="true"], [role="button"], [role="checkbox"]';

const sameItems = <T>(a: readonly T[], b: readonly T[]) =>
  a === b || (a.length === b.length && a.every((item, i) => item === b[i]));

type ScrollerPointerHandler = (e: ReactPointerEvent<HTMLDivElement>) => void;

export interface PointerGestures {
  /** Pointer handlers for the scroller element. */
  scrollerHandlers: {
    onPointerDown: ScrollerPointerHandler;
    onPointerMove: ScrollerPointerHandler;
    onPointerUp: ScrollerPointerHandler;
    onPointerCancel: () => void;
    onLostPointerCapture: () => void;
  };
  /** Abort the gesture in progress without committing it. */
  cancelGestures: () => void;
  /** A pointer is down on the grid and owned by a gesture. */
  isPointerDown: () => boolean;
}

// Routes the scroller's pointer events to the three gestures and decides when a gesture must be
// abandoned.
//
// One pointer at a time owns the grid. Gestures are offered a press in priority order: column
// resize, then column reorder, then cell selection. See "Gesture order" in INTERNALS.md.
//
// A gesture is cancelled, never committed, when a second pointer touches down, the window blurs
// or resizes, loading starts, or the rows or column geometry it started with change.
export function usePointerGestures(args: {
  scrollRef: RefObject<HTMLDivElement | null>;
  loading: boolean;
  colResize: ColumnResizeHandlers;
  colDrag: ColumnDragHandlers;
  dragSel: DragSelectHandlers;
  /** A change to any of the inputs below cancels the gesture in progress. */
  rowIds: readonly RowId[];
  columns: unknown;
  columnOrder: unknown;
  columnWidths: unknown;
  resizable: boolean;
  reorderable: boolean;
  rowHeight: number;
}): PointerGestures {
  const {
    scrollRef,
    loading,
    colResize,
    colDrag,
    dragSel,
    rowIds,
    columns,
    columnOrder,
    columnWidths,
    resizable,
    reorderable,
    rowHeight,
  } = args;

  const routed = composePointerGestures([colResize, colDrag, dragSel]);

  // The pointer that owns the current gesture.
  const capturedPointerRef = useRef<number | null>(null);

  const cancelGestures = () => {
    colResize.cancel();
    colDrag.onLostPointerCapture();
    dragSel.onLostPointerCapture();
    const pointer = capturedPointerRef.current;
    capturedPointerRef.current = null;
    if (pointer != null && scrollRef.current?.hasPointerCapture(pointer))
      scrollRef.current.releasePointerCapture(pointer);
  };

  // Effects and document listeners call through to the latest committed render.
  const cancelGesturesRef = useRef(cancelGestures);
  const resetTouchTapRef = useRef(dragSel.resetTouchTap);
  useLayoutEffect(() => {
    cancelGesturesRef.current = cancelGestures;
    resetTouchTapRef.current = dragSel.resetTouchTap;
  });

  // A gesture holds row indices and column geometry from the moment it started. Cancel it when
  // loading starts or when any of that changes underneath it.
  const inputsRef = useRef({
    rowIds,
    columns,
    columnOrder,
    columnWidths,
    resizable,
    reorderable,
    rowHeight,
  });
  useLayoutEffect(() => {
    const previous = inputsRef.current;
    inputsRef.current = {
      rowIds,
      columns,
      columnOrder,
      columnWidths,
      resizable,
      reorderable,
      rowHeight,
    };
    const unchanged =
      sameItems(previous.rowIds, rowIds) &&
      previous.columns === columns &&
      previous.columnOrder === columnOrder &&
      previous.columnWidths === columnWidths &&
      previous.resizable === resizable &&
      previous.reorderable === reorderable &&
      previous.rowHeight === rowHeight;
    if (loading || !unchanged) cancelGesturesRef.current();
  }, [
    loading,
    rowIds,
    columns,
    columnOrder,
    columnWidths,
    resizable,
    reorderable,
    rowHeight,
  ]);

  useEffect(() => {
    // A second contact anywhere aborts the gesture, including on the gutter or outside the grid.
    const onPointerDown = (event: PointerEvent) => {
      if (
        capturedPointerRef.current != null &&
        event.pointerId !== capturedPointerRef.current
      ) {
        cancelGesturesRef.current();
      } else if (
        event.target instanceof Node &&
        !scrollRef.current?.contains(event.target)
      ) {
        // A press outside the grid breaks a pending double tap.
        resetTouchTapRef.current();
      }
    };
    const cancel = () => cancelGesturesRef.current();
    document.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("blur", cancel);
    window.addEventListener("resize", cancel);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("resize", cancel);
    };
  }, [scrollRef]);

  const onPointerDown: ScrollerPointerHandler = (event) => {
    const isSecondContact =
      capturedPointerRef.current != null ||
      (event.pointerType === "touch" && event.isPrimary === false);
    if (isSecondContact) {
      cancelGestures();
      return;
    }
    const isOnControl =
      event.target instanceof Element &&
      event.target.closest(INTERACTIVE_CONTROL_SELECTOR) != null;
    if (event.button !== 0 || event.pointerType === "pen" || isOnControl) {
      dragSel.resetTouchTap();
      return;
    }
    capturedPointerRef.current = event.pointerId;
    if (event.pointerType !== "touch") {
      dragSel.resetTouchTap();
      routed.onPointerDown(event);
      return;
    }
    // Touch: a handle resizes at once, a held header reorders, and a held cell selects a range.
    // Unlike the mouse path, the previous tap is kept for cell selection, which needs it to
    // recognise a double tap.
    if (colResize.onPointerDown(event) || colDrag.onPointerDown(event))
      dragSel.resetTouchTap();
    else dragSel.onPointerDown(event);
  };

  const onPointerMove: ScrollerPointerHandler = (event) => {
    if (capturedPointerRef.current === event.pointerId)
      routed.onPointerMove(event);
  };

  const onPointerUp: ScrollerPointerHandler = (event) => {
    if (capturedPointerRef.current !== event.pointerId) return;
    capturedPointerRef.current = null;
    routed.onPointerUp(event);
  };

  const onLostPointerCapture = () => {
    if (capturedPointerRef.current != null) cancelGestures();
  };

  return {
    scrollerHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: cancelGestures,
      onLostPointerCapture,
    },
    cancelGestures,
    isPointerDown: () => capturedPointerRef.current != null,
  };
}
