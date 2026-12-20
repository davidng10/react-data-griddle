import { useEffect, useRef } from "react";

import {
  dragBounds,
  dropIndexAtX,
  reorderWithinZone,
} from "../core/selection/geometry";
import { gridCellId } from "../internal/accessibility";
import { edgeScrollDelta } from "../internal/auto-scroll";
import { resolveColumnCapabilities } from "../internal/column-capabilities";
import { createColumnDragGhost } from "../internal/column-drag-ghost";
import {
  DRAG_THRESHOLD,
  TOUCH_HOLD_MS,
  TOUCH_SLOP,
} from "../internal/constants";
import { distanceFrom } from "../internal/distance";
import { listenToTouch } from "../internal/touch-listeners";
import { useIsomorphicLayoutEffect as useLayoutEffect } from "../internal/use-isomorphic-layout-effect";

import type { PointerEvent as ReactPointerEvent, RefObject } from "react";
import type { Zone } from "../core/selection/geometry";
import type { DragStore } from "../core/store/drag-store";
import type { ColumnId } from "../core/types";
import type { ColumnDragGhost } from "../internal/column-drag-ghost";
import type { GridGeometryHelpers } from "./useGridGeometryHelpers";
import type { GridLayout } from "./useGridLayout";

export interface ColumnDragHandlers {
  /** Returns true when the gesture consumed the event (a header-drag is in progress). */
  onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => boolean;
  onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => boolean;
  onPointerUp: (e: ReactPointerEvent<HTMLDivElement>) => boolean;
  onLostPointerCapture: () => void;
  /** Includes a claimed press before the visual gesture starts. */
  isActive: () => boolean;
}

/** The header captured on pointerdown. The source and its zone are fixed for the whole drag. */
interface DragSource {
  columnId: ColumnId;
  zone: Zone;
  sourceIndex: number;
  /** Drop indices the column may move between without crossing a reorder barrier. */
  bounds: [number, number];
}

/** What the floating column label is built from, recorded at pointerdown. */
interface GhostSource {
  element: HTMLElement;
  label: string;
  x: number;
  y: number;
  touch: boolean;
}

/** A touch on a header. It becomes a drag after a hold, or is left to native scrolling. */
interface TouchPress {
  x: number;
  y: number;
  scrollLeft: number;
  scrollTop: number;
  /** The hold timer fired, so the guide and the ghost are showing. */
  active: boolean;
  /** The finger moved past DRAG_THRESHOLD after the hold activated. */
  moved: boolean;
}

// Handles column dragging within a zone. Store updates redraw only the indicator, and each handler
// reports whether it consumed the pointer event so gestures can be composed safely.
//
// Mouse: a press on a header claims the gesture, and the drag starts once the pointer has moved
// DRAG_THRESHOLD horizontally.
// Touch: a press that stays within TOUCH_SLOP for TOUCH_HOLD_MS shows the guide. Moving first
// leaves the touch to native scrolling.
export function useColumnDrag<T>(args: {
  gridId: string;
  reorderable: boolean;
  dragStore: DragStore;
  scrollRef: RefObject<HTMLDivElement | null>;
  layout: GridLayout<T>;
  helpers: GridGeometryHelpers<T>;
  onColumnOrderChange: (order: readonly ColumnId[]) => void;
}): ColumnDragHandlers {
  const {
    gridId,
    reorderable,
    dragStore,
    scrollRef,
    layout,
    helpers,
    onColumnOrderChange,
  } = args;
  const { leftBand, right, columnOrder, placementMap } = layout;
  const { headerHitTest, zoneColsFor, layoutFor, zoneLocalXFor } = helpers;

  const dragSourceRef = useRef<DragSource | null>(null);
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const autoScrollRef = useRef<number | null>(null);
  const ghostRef = useRef<ColumnDragGhost | null>(null);
  const ghostSourceRef = useRef<GhostSource | null>(null);
  const touchPressRef = useRef<TouchPress | null>(null);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const detachTouchRef = useRef<(() => void) | null>(null);

  const isDragging = () => dragStore.getSnapshot().status === "dragging";

  const showGhost = () => {
    const source = ghostSourceRef.current;
    if (source && !ghostRef.current)
      ghostRef.current = createColumnDragGhost(
        source.element,
        source.label,
        source,
        source.touch
      );
  };

  const clearGhost = () => {
    ghostRef.current?.remove();
    ghostRef.current = null;
    ghostSourceRef.current = null;
  };

  const clearTouch = () => {
    if (holdTimerRef.current != null) clearTimeout(holdTimerRef.current);
    holdTimerRef.current = null;
    touchPressRef.current = null;
    detachTouchRef.current?.();
    detachTouchRef.current = null;
  };

  const stopAutoScroll = () => {
    if (autoScrollRef.current == null) return;
    cancelAnimationFrame(autoScrollRef.current);
    autoScrollRef.current = null;
  };

  // Everything a gesture set up outside the drag store. Safe to call when nothing is active.
  const releaseGesture = () => {
    clearTouch();
    clearGhost();
    stopAutoScroll();
    // Pointer capture makes the cursor follow the scroller, so the gesture set it there.
    if (scrollRef.current) scrollRef.current.style.cursor = "";
  };

  const dropTargetAt = (source: DragSource, clientX: number) => {
    const { offsets, widths } = layoutFor(source.zone);
    return dropIndexAtX(
      offsets,
      widths,
      zoneLocalXFor(source.zone, clientX),
      source.bounds
    );
  };

  // Column drag has its own horizontal auto-scroll loop. Only the center zone needs it, because
  // frozen zones are fully rendered. After each scroll the pointer is over a different column, so
  // the target is recomputed.
  const autoScrollTick = () => {
    const source = dragSourceRef.current;
    const el = scrollRef.current;
    const pt = pointerRef.current;
    if (!source || source.zone !== "center" || !el || !pt || !isDragging()) {
      autoScrollRef.current = null;
      return;
    }
    const { dx } = edgeScrollDelta(pt, el, {
      left: leftBand,
      right: right.total,
    });
    if (dx) {
      el.scrollLeft += dx;
      const { index, indicatorX } = dropTargetAt(source, pt.x);
      dragStore.updateTarget(index, indicatorX);
    }
    autoScrollRef.current = requestAnimationFrame(autoScrollTick);
  };

  // Move the ghost and the drop indicator to the pointer, starting the drag if it hasn't begun.
  const updateTarget = (x: number, y: number) => {
    const source = dragSourceRef.current;
    if (!source) return;
    const dragging = isDragging();
    // The auto-scroll loop reads this to find the edge the pointer is at.
    pointerRef.current = { x, y };
    showGhost();
    ghostRef.current?.move(x, y);
    const { index, indicatorX } = dropTargetAt(source, x);
    if (dragging) dragStore.updateTarget(index, indicatorX);
    else {
      dragStore.start({
        sourceColumnId: source.columnId,
        sourceZone: source.zone,
        sourceIndex: source.sourceIndex,
        targetIndex: index,
        indicatorX,
      });
    }
    // Auto-scroll starts with the first move. A still touch hold never scrolls.
    if (source.zone === "center" && autoScrollRef.current == null)
      autoScrollRef.current = requestAnimationFrame(autoScrollTick);
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>): boolean => {
    const header = reorderable ? headerHitTest(e.clientX, e.clientY) : null;
    if (!header) return false;
    const zoneColumns = zoneColsFor(header.zone);
    const isBarrier = zoneColumns.map(
      (column) => resolveColumnCapabilities(column).reorderBarrier
    );
    dragSourceRef.current = {
      ...header,
      bounds: dragBounds(isBarrier, header.sourceIndex),
    };
    pointerRef.current = { x: e.clientX, y: e.clientY };
    const element = scrollRef.current?.ownerDocument.getElementById(
      gridCellId(gridId, null, header.columnId)
    );
    if (element)
      ghostSourceRef.current = {
        element,
        label: zoneColumns[header.sourceIndex].name,
        x: e.clientX,
        y: e.clientY,
        touch: e.pointerType === "touch",
      };

    if (e.pointerType === "touch") {
      const el = scrollRef.current;
      if (!el) return false;
      touchPressRef.current = {
        x: e.clientX,
        y: e.clientY,
        scrollLeft: el.scrollLeft,
        scrollTop: el.scrollTop,
        active: false,
        moved: false,
      };
      detachTouchRef.current = listenToTouch(e.target, {
        move: (event) => latestRef.current.onTouchMove(event),
        cancel: () => latestRef.current.cancel(),
      });
      el.setPointerCapture(e.pointerId);
      holdTimerRef.current = setTimeout(() => {
        holdTimerRef.current = null;
        latestRef.current.activateTouch();
      }, TOUCH_HOLD_MS);
      return true;
    }

    // While the pointer is captured, the cursor follows the capture target (the scroller) and
    // not the header under the pointer, so the header's `grab` cursor would disappear. Setting
    // `grabbing` on the scroller once covers the whole gesture.
    if (scrollRef.current) scrollRef.current.style.cursor = "grabbing";
    scrollRef.current?.setPointerCapture(e.pointerId);
    return true;
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>): boolean => {
    if (!dragSourceRef.current) return false;
    const press = touchPressRef.current;
    if (press) {
      if (!press.active && distanceFrom(press, e) > TOUCH_SLOP)
        onLostPointerCapture();
      // After a hold, the native `touchmove` listener tracks the finger.
      return true;
    }
    const originX = pointerRef.current?.x ?? e.clientX;
    if (!isDragging() && Math.abs(e.clientX - originX) < DRAG_THRESHOLD)
      return true;
    updateTarget(e.clientX, e.clientY);
    return true;
  };

  // A drop emits the new order within the source zone. A short press never started a drag, and a
  // stationary touch hold previews the column's own position, so neither reorders.
  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>): boolean => {
    if (!dragSourceRef.current) return false;
    const press = touchPressRef.current;
    if (
      press?.active &&
      (press.moved || distanceFrom(press, e) >= DRAG_THRESHOLD)
    )
      updateTarget(e.clientX, e.clientY);
    releaseGesture();
    dragSourceRef.current = null;
    scrollRef.current?.releasePointerCapture(e.pointerId);
    const drag = dragStore.getSnapshot();
    if (drag.status === "dragging") {
      const next = reorderWithinZone(
        columnOrder,
        drag.sourceColumnId,
        drag.targetIndex,
        (id) => placementMap.get(id)?.zone
      );
      dragStore.end();
      // `reorderWithinZone` returns the same array for a drop onto the source position.
      if (next !== columnOrder) onColumnOrderChange(next);
    }
    return true;
  };

  // Pointer capture ended with no `pointerup`, for example a `pointercancel` or the OS taking the
  // pointer. This clears the `grabbing` cursor and the drag state so neither gets stuck. It does
  // nothing after a normal release.
  const onLostPointerCapture = () => {
    releaseGesture();
    if (dragSourceRef.current) {
      dragSourceRef.current = null;
      dragStore.end();
    }
  };

  // The hold timer fired: show the guide at the column's own position.
  const activateTouch = () => {
    const press = touchPressRef.current;
    const source = dragSourceRef.current;
    const el = scrollRef.current;
    if (!press || !source || !el) return;
    if (
      el.scrollLeft !== press.scrollLeft ||
      el.scrollTop !== press.scrollTop
    ) {
      onLostPointerCapture();
      return;
    }
    press.active = true;
    showGhost();
    el.style.cursor = "grabbing";
    dragStore.start({
      sourceColumnId: source.columnId,
      sourceZone: source.zone,
      sourceIndex: source.sourceIndex,
      targetIndex: source.sourceIndex,
      indicatorX: layoutFor(source.zone).offsets[source.sourceIndex],
    });
  };

  const onTouchMove = (event: TouchEvent) => {
    const press = touchPressRef.current;
    if (!press) return;
    if (event.touches.length !== 1) {
      onLostPointerCapture();
      return;
    }
    const touch = event.touches[0];
    const distance = distanceFrom(press, touch);
    if (!press.active) {
      // A swipe before the hold activates stays native, including panning and pinching.
      if (distance > TOUCH_SLOP) onLostPointerCapture();
      return;
    }
    if (!event.cancelable) {
      onLostPointerCapture();
      return;
    }
    event.preventDefault();
    ghostRef.current?.move(touch.clientX, touch.clientY);
    if (distance >= DRAG_THRESHOLD) press.moved = true;
    if (press.moved) updateTarget(touch.clientX, touch.clientY);
  };

  // Native listeners and the hold timer outlive the render that created them, so they call
  // through to the handlers of the latest committed render.
  const handlers = { onTouchMove, activateTouch, cancel: onLostPointerCapture };
  const latestRef = useRef(handlers);
  useLayoutEffect(() => {
    latestRef.current = handlers;
  });
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const cancel = () => latestRef.current.cancel();
    // Once a hold is active, the only scrolling allowed is this hook's own horizontal
    // auto-scroll of the grid.
    const scroll = (event: Event) => {
      const press = touchPressRef.current;
      if (
        press &&
        (!press.active ||
          event.target !== el ||
          el.scrollTop !== press.scrollTop)
      )
        cancel();
    };
    const contextMenu = (event: Event) => {
      if (touchPressRef.current) event.preventDefault();
    };
    document.addEventListener("scroll", scroll, true);
    el.addEventListener("contextmenu", contextMenu);
    return () => {
      cancel();
      document.removeEventListener("scroll", scroll, true);
      el.removeEventListener("contextmenu", contextMenu);
    };
  }, [scrollRef]);

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onLostPointerCapture,
    isActive: () => Boolean(dragSourceRef.current),
  };
}
