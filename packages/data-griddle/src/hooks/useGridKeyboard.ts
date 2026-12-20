import { firstSelectableCell, stepCoord } from "../core/selection/geometry";
import { clamp } from "../internal/clamp";

import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import type { Direction } from "../core/selection/geometry";
import type { EditStore } from "../core/store/edit-store";
import type { GridStore } from "../core/store/grid-store";
import type { CellCoord } from "../core/types";
import type { GridLayout } from "./useGridLayout";

const ARROW_DIRECTION: Record<string, Direction> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
};

const PAGING_KEYS = ["Home", "End", "PageUp", "PageDown"];

// Handles keyboard navigation and edit triggers without subscribing the cell body to either store.
export function useGridKeyboard<T>(args: {
  store: GridStore;
  editStore: EditStore;
  layout: GridLayout<T>;
  beginEdit: (cell: CellCoord, initialDraft?: unknown) => boolean;
  scrollCellIntoView: (cell: CellCoord) => void;
}): { onKeyDown: (e: ReactKeyboardEvent<HTMLDivElement>) => void } {
  const { store, editStore, layout, beginEdit, scrollCellIntoView } = args;
  const { columnOrder, geom } = layout;

  // Shift extends the range to the target; otherwise the target becomes the only focused cell.
  const moveTo = (next: CellCoord, extend: boolean) => {
    if (extend) store.extendTo(next);
    else store.focusCell(next);
    scrollCellIntoView(next);
  };

  // Home and End move along the row, and with Ctrl or Cmd also jump to the first or last row.
  // PageUp and PageDown move by one viewport of rows, less one row of overlap.
  const pagingTarget = (
    focused: CellCoord,
    e: ReactKeyboardEvent<HTMLDivElement>
  ): CellCoord => {
    if (e.key === "Home" || e.key === "End") {
      const toStart = e.key === "Home";
      const next = stepCoord(focused, toStart ? "left" : "right", geom, true);
      return e.ctrlKey || e.metaKey
        ? { ...next, rowIndex: toStart ? 0 : geom.rowCount - 1 }
        : next;
    }
    const page = Math.max(
      1,
      Math.floor(e.currentTarget.clientHeight / geom.rowHeight) - 1
    );
    return {
      ...focused,
      rowIndex: clamp(
        focused.rowIndex + (e.key === "PageDown" ? page : -page),
        0,
        geom.rowCount - 1
      ),
    };
  };

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.target !== e.currentTarget) return;
    if (geom.rowCount === 0) return;
    // An open editor is focused inside the body portal, so its keydowns shouldn't reach this
    // handler. This guard covers the case where one does.
    if (editStore.getSnapshot().status !== "idle") return;

    if (e.key === "Escape") {
      store.clearRange();
      return;
    }

    const focused = store.getSnapshot().focusedCell;
    if (focused) {
      if (e.key === "Enter" || e.key === "F2") {
        e.preventDefault();
        beginEdit(focused);
        return;
      }

      // A printable key opens the editor and replaces the value with that character.
      const isPrintableChar = e.key.length === 1;
      if (isPrintableChar && !e.metaKey && !e.ctrlKey && !e.altKey) {
        // Swallow the key only if it opened an editor. On a non-editable cell `beginEdit` does
        // nothing, and the key keeps its native behavior, such as Space scrolling.
        if (beginEdit(focused, e.key)) e.preventDefault();
        return;
      }

      if (PAGING_KEYS.includes(e.key)) {
        e.preventDefault();
        moveTo(pagingTarget(focused, e), e.shiftKey);
        return;
      }
    }

    const direction = ARROW_DIRECTION[e.key];
    if (!direction || columnOrder.length === 0) return;
    e.preventDefault();

    if (!focused) {
      // With nothing focused, the first arrow key lands on the first selectable cell.
      const origin = firstSelectableCell(geom);
      if (origin) moveTo(origin, false);
      return;
    }
    moveTo(
      stepCoord(focused, direction, geom, e.metaKey || e.ctrlKey),
      e.shiftKey
    );
  };

  return { onKeyDown };
}
