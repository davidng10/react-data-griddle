import { useEffect, useRef } from "react";
import { flushSync } from "react-dom";

import { sameCell } from "../core/types/ids";
import { edgeScrollDelta } from "../internal/auto-scroll";
import {
  DOUBLE_TAP_MS,
  DOUBLE_TAP_SLOP,
  TOUCH_HOLD_MS,
  TOUCH_SLOP,
} from "../internal/constants";
import { distanceFrom } from "../internal/distance";
import { listenToTouch } from "../internal/touch-listeners";
import { useIsomorphicLayoutEffect as useLayoutEffect } from "../internal/use-isomorphic-layout-effect";

import type { PointerEvent as ReactPointerEvent, RefObject } from "react";
import type { GridStore } from "../core/store/grid-store";
import type { CellCoord } from "../core/types";
import type { GridGeometryHelpers } from "./useGridGeometryHelpers";
import type { GridLayout } from "./useGridLayout";

export interface DragSelectHandlers {
  onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerUp: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onLostPointerCapture: () => void;
  /** Other input breaks a pending double-tap without changing selection. */
  resetTouchTap: () => void;
  /** Includes a claimed press before the visual gesture starts. */
  isActive: () => boolean;
}

/** A touch on a cell that hasn't yet become a tap, a hold, or a native scroll. */
interface TouchPress {
  x: number;
  y: number;
  scrollTop: number;
  scrollLeft: number;
  cell: CellCoord;
  /** This press follows a completed tap on the same cell closely enough to be a double tap. */
  secondTap: boolean;
}

/** A completed tap, kept so the next press can be recognised as a double tap. */
interface CompletedTap {
  cell: CellCoord;
  x: number;
  y: number;
  time: number;
}

// Handles cell focus, drag selection, edge auto-scroll, and click-to-edit. Updates go through the
// selection store so pointer movement does not re-render cells.
//
// Mouse: a press focuses the cell and starts a drag. Releasing on an already-focused cell without
// crossing into another opens the editor.
// Touch: a press is a candidate (`pressRef`). Releasing in place is a tap, and a second tap on the
// same cell opens the editor. Holding in place for TOUCH_HOLD_MS starts a range drag. Moving
// first leaves the touch to native scrolling.
export function useDragSelect<T>(args: {
  store: GridStore;
  scrollRef: RefObject<HTMLDivElement | null>;
  layout: GridLayout<T>;
  rowHeight: number;
  helpers: GridGeometryHelpers<T>;
  beginEdit: (cell: CellCoord, initialDraft?: unknown) => boolean;
}): DragSelectHandlers {
  const { store, scrollRef, layout, rowHeight, helpers, beginEdit } = args;
  const { leftBand, right } = layout;
  const { hitTest } = helpers;

  // Touch candidate state.
  const pressRef = useRef<TouchPress | null>(null);
  const lastTapRef = useRef<CompletedTap | null>(null);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const detachTouchRef = useRef<(() => void) | null>(null);
  // Set by a tap's pointerup so the `touchend` that follows can suppress double-tap zoom.
  const completedTapRef = useRef(false);
  // A hold activated, so touch moves extend the range instead of scrolling.
  const touchRangeRef = useRef(false);

  // Drag state, shared by mouse drags and activated touch holds.
  const draggingRef = useRef(false);
  const lastHitRef = useRef<CellCoord | null>(null);
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const autoScrollRef = useRef<number | null>(null);
  // The drag crossed into another cell, which makes it a selection and not a click.
  const movedRef = useRef(false);
  // The already-focused cell that a click may open for editing on release.
  const pendingEditRef = useRef<CellCoord | null>(null);

  const extendDrag = (cell: CellCoord | null) => {
    if (!cell || sameCell(lastHitRef.current, cell)) return;
    lastHitRef.current = cell;
    movedRef.current = true;
    store.extendTo(cell);
  };

  // Edge auto-scroll waits until the drag has crossed a cell. Otherwise a stationary click in a
  // frozen band would count as a pointer beyond the scrolling region.
  const autoScrollTick = () => {
    if (!draggingRef.current) {
      autoScrollRef.current = null;
      return;
    }
    const el = scrollRef.current;
    const pt = pointerRef.current;
    if (el && pt && movedRef.current) {
      const { dx, dy } = edgeScrollDelta(pt, el, {
        top: rowHeight,
        left: leftBand,
        right: right.total,
      });
      if (dy) el.scrollTop += dy;
      if (dx) el.scrollLeft += dx;
      if (dx || dy) extendDrag(hitTest(pt.x, pt.y, true));
    }
    autoScrollRef.current = requestAnimationFrame(autoScrollTick);
  };

  const detachTouchListeners = () => {
    detachTouchRef.current?.();
    detachTouchRef.current = null;
  };

  // Drop the touch candidate: it became a scroll, a hold, or a release.
  const clearPress = () => {
    detachTouchListeners();
    if (holdTimerRef.current != null) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    pressRef.current = null;
  };

  const resetTouchTap = () => {
    lastTapRef.current = null;
    completedTapRef.current = false;
    if (pressRef.current) pressRef.current.secondTap = false;
  };

  // End the drag and its auto-scroll loop. A clean release and a lost capture both call this, so
  // a gesture can't be left running.
  const stopDrag = () => {
    detachTouchListeners();
    draggingRef.current = false;
    touchRangeRef.current = false;
    if (autoScrollRef.current != null) {
      cancelAnimationFrame(autoScrollRef.current);
      autoScrollRef.current = null;
    }
  };

  // The finger is still where it went down and nothing scrolled under it.
  const isStationary = (
    press: TouchPress,
    at: { clientX: number; clientY: number }
  ) =>
    distanceFrom(press, at) <= TOUCH_SLOP &&
    press.scrollTop === scrollRef.current?.scrollTop &&
    press.scrollLeft === scrollRef.current?.scrollLeft;

  // The hold timer fired: turn the candidate into a one-cell range that touch moves extend.
  const activateTouchRange = () => {
    holdTimerRef.current = null;
    const press = pressRef.current;
    const el = scrollRef.current;
    if (!press || !el) return;
    if (
      el.scrollTop !== press.scrollTop ||
      el.scrollLeft !== press.scrollLeft
    ) {
      clearPress();
      return;
    }
    pressRef.current = null;
    touchRangeRef.current = true;
    draggingRef.current = true;
    movedRef.current = false;
    pendingEditRef.current = null;
    lastHitRef.current = press.cell;
    pointerRef.current = { x: press.x, y: press.y };
    store.focusCell(press.cell);
    store.extendTo(press.cell); // The one-cell range is the cue that the hold activated.
    el.focus({ preventScroll: true });
    autoScrollRef.current = requestAnimationFrame(autoScrollTick);
  };

  const beginMouseDrag = (
    e: ReactPointerEvent<HTMLDivElement>,
    cell: CellCoord
  ) => {
    // A plain click on the only focused cell opens the editor. That is decided on release, once
    // it is known the pointer didn't drag.
    const previous = store.getSnapshot();
    const alreadyFocused =
      !e.shiftKey &&
      previous.range == null &&
      previous.focusedCell != null &&
      sameCell(previous.focusedCell, cell);
    scrollRef.current?.focus({ preventScroll: true });
    pendingEditRef.current = alreadyFocused ? cell : null;
    movedRef.current = false;
    if (e.shiftKey) store.extendTo(cell);
    else store.focusCell(cell);
    draggingRef.current = true;
    lastHitRef.current = cell;
    pointerRef.current = { x: e.clientX, y: e.clientY };
    scrollRef.current?.setPointerCapture(e.pointerId);
    if (autoScrollRef.current == null) {
      autoScrollRef.current = requestAnimationFrame(autoScrollTick);
    }
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    // Each new press consumes the previous tap, even if this press becomes a swipe or a hold.
    const previousTap = lastTapRef.current;
    resetTouchTap();
    const cell = hitTest(e.clientX, e.clientY);
    // The header, the gutter, and empty space keep their native handling (checkboxes, for one).
    if (!cell) return;
    if (e.pointerType !== "touch") {
      beginMouseDrag(e, cell);
      return;
    }
    // Pointer capture keeps the release and cancel events on the scroller.
    detachTouchRef.current = listenToTouch(e.target, {
      move: (event) => latestRef.current.onTouchMove(event),
      cancel: () => latestRef.current.cancel(),
    });
    scrollRef.current?.setPointerCapture(e.pointerId);
    pressRef.current = {
      x: e.clientX,
      y: e.clientY,
      scrollTop: scrollRef.current?.scrollTop ?? 0,
      scrollLeft: scrollRef.current?.scrollLeft ?? 0,
      cell,
      secondTap:
        previousTap != null &&
        Date.now() - previousTap.time <= DOUBLE_TAP_MS &&
        sameCell(previousTap.cell, cell) &&
        distanceFrom(previousTap, e) <= DOUBLE_TAP_SLOP,
    };
    holdTimerRef.current = setTimeout(activateTouchRange, TOUCH_HOLD_MS);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (pressRef.current && distanceFrom(pressRef.current, e) > TOUCH_SLOP)
      clearPress();
    // An activated touch range is extended by the native `touchmove` listener, which can also
    // stop the browser from scrolling.
    if (e.pointerType === "touch" || !draggingRef.current) return;
    pointerRef.current = { x: e.clientX, y: e.clientY };
    extendDrag(hitTest(e.clientX, e.clientY, true));
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const press = pressRef.current;
    let touchEditCell: CellCoord | null = null;
    clearPress();
    if (press && isStationary(press, e)) {
      store.focusCell(press.cell);
      scrollRef.current?.focus({ preventScroll: true });
      completedTapRef.current = true;
      if (press.secondTap) touchEditCell = press.cell;
      else
        lastTapRef.current = {
          cell: press.cell,
          x: e.clientX,
          y: e.clientY,
          time: Date.now(),
        };
    }
    stopDrag();
    if (scrollRef.current?.hasPointerCapture(e.pointerId))
      scrollRef.current.releasePointerCapture(e.pointerId);
    if (touchEditCell) {
      // Mount and focus the editor inside the touch release. Mobile browsers only open the
      // keyboard for a focus that happens during a user gesture.
      flushSync(() => beginEdit(touchEditCell));
    }
    // A click with no drag on the already-focused cell opens the editor.
    const editCell = pendingEditRef.current;
    pendingEditRef.current = null;
    if (
      editCell &&
      !movedRef.current &&
      sameCell(hitTest(e.clientX, e.clientY), editCell)
    )
      beginEdit(editCell);
  };

  // Pointer capture ended with no `pointerup`: a touch `pointercancel`, the captured node
  // unmounting, or another gesture taking capture. Without this the drag would never end. The
  // auto-scroll loop would keep rescheduling, and plain hover would keep extending the range. An
  // interrupted gesture is an abort, so the pending click-to-edit is dropped too.
  const onLostPointerCapture = () => {
    stopDrag();
    clearPress();
    resetTouchTap();
    pendingEditRef.current = null;
  };

  const onTouchMove = (event: TouchEvent) => {
    if (event.touches.length !== 1) {
      onLostPointerCapture();
      return;
    }
    const touch = event.touches[0];
    if (!touchRangeRef.current) {
      // A swipe before the hold activates stays native, including pinch and page scrolling.
      const press = pressRef.current;
      if (press && distanceFrom(press, touch) > TOUCH_SLOP) clearPress();
      return;
    }
    if (!event.cancelable) {
      // The browser already owns the gesture, so don't fight its scroll.
      onLostPointerCapture();
      return;
    }
    event.preventDefault();
    pointerRef.current = { x: touch.clientX, y: touch.clientY };
    extendDrag(hitTest(touch.clientX, touch.clientY, true));
  };

  // Older Safari versions can zoom on a double tap despite `touch-action: manipulation`.
  // Preventing the default of a completed cell tap stops that. `pointerup` usually comes before
  // `touchend`, and this handles the reverse order too. Swipes, holds, pinches, and native
  // controls are never claimed.
  const onTouchEnd = (event: TouchEvent) => {
    const press = pressRef.current;
    const touch = event.changedTouches[0];
    const validTap =
      completedTapRef.current ||
      Boolean(press && touch && isStationary(press, touch));
    completedTapRef.current = false;
    if (validTap && event.touches.length === 0 && event.cancelable)
      event.preventDefault();
  };

  // Native listeners outlive the render that added them, so they call through to the handlers
  // of the latest committed render.
  const handlers = {
    onTouchMove,
    onTouchEnd,
    cancel: onLostPointerCapture,
    resetTouchTap,
  };
  const latestRef = useRef(handlers);
  useLayoutEffect(() => {
    latestRef.current = handlers;
  });
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const cancel = () => latestRef.current.cancel();
    const touchEnd = (event: TouchEvent) => latestRef.current.onTouchEnd(event);
    const scroll = (event: Event) => {
      latestRef.current.resetTouchTap();
      // Grid scrolling during an active range is the edge auto-scroll. Any scrolling before the
      // hold activates, or an ancestor moving under the finger, cancels the claim.
      if (pressRef.current || (touchRangeRef.current && event.target !== el))
        cancel();
    };
    const contextMenu = (event: Event) => {
      if (pressRef.current || touchRangeRef.current) event.preventDefault();
    };
    el.addEventListener("contextmenu", contextMenu);
    el.addEventListener("touchend", touchEnd, { passive: false });
    document.addEventListener("scroll", scroll, true);
    return () => {
      cancel();
      el.removeEventListener("contextmenu", contextMenu);
      el.removeEventListener("touchend", touchEnd);
      document.removeEventListener("scroll", scroll, true);
    };
  }, [scrollRef]);

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onLostPointerCapture,
    resetTouchTap,
    isActive: () => Boolean(draggingRef.current || pressRef.current),
  };
}
