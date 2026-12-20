import { useImperativeHandle, useRef } from "react";

import { resolveColumnCapabilities } from "../internal/column-capabilities";
import { useIsomorphicLayoutEffect as useLayoutEffect } from "../internal/use-isomorphic-layout-effect";

import type { ForwardedRef, RefObject } from "react";
import type { EditStore } from "../core/store/edit-store";
import type { GridStore } from "../core/store/grid-store";
import type { CellCoord, Column, DataGridHandle, RowId } from "../core/types";

// Exposes `DataGridHandle.focusCell` on the grid's ref.
//
// Call this after `useSelectionSync`. Layout effects run in call order, and the selection must be
// reconciled with new rows before a parent's layout effect can call `focusCell`. Otherwise the
// focused cell would be remapped afterwards against the old row indices.
export function useFocusCellHandle<T>(
  ref: ForwardedRef<DataGridHandle>,
  args: {
    loading: boolean;
    columns: readonly Column<T>[];
    rowIndexById: ReadonlyMap<RowId, number>;
    store: GridStore;
    editStore: EditStore;
    scrollRef: RefObject<HTMLDivElement | null>;
    scrollCellIntoView: (cell: CellCoord) => void;
    /** A pointer gesture is in progress, including a press that hasn't started dragging yet. */
    isGestureActive: () => boolean;
  }
) {
  const {
    loading,
    columns,
    rowIndexById,
    store,
    editStore,
    scrollRef,
    scrollCellIntoView,
    isGestureActive,
  } = args;

  // The command is replaced on every commit and never during render, so an interrupted render
  // can't leak into it. Every check runs before anything changes.
  const focusCellRef = useRef<DataGridHandle["focusCell"] | null>(null);
  useLayoutEffect(() => {
    focusCellRef.current = ({ rowId, columnId }) => {
      const rowIndex = rowIndexById.get(rowId);
      if (rowIndex === undefined) return { ok: false, reason: "row-not-found" };
      const column = columns.find((candidate) => candidate.id === columnId);
      if (!column) return { ok: false, reason: "column-not-found" };
      if (!resolveColumnCapabilities(column).selectable)
        return { ok: false, reason: "not-selectable" };
      if (
        loading ||
        editStore.getSnapshot().status !== "idle" ||
        isGestureActive()
      )
        return { ok: false, reason: "busy" };
      const cell = { rowIndex, columnId };
      store.focusCell(cell);
      scrollRef.current?.focus({ preventScroll: true });
      scrollCellIntoView(cell);
      return { ok: true };
    };
  });

  // The handle object itself never changes, so a callback ref can store it in state without
  // causing a render loop.
  useImperativeHandle(
    ref,
    () => ({ focusCell: (target) => focusCellRef.current!(target) }),
    []
  );
}
