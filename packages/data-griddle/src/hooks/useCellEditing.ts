import { useEffect, useMemo, useRef } from "react";

import { stepCoord } from "../core/selection/geometry";
import { activeEditCell } from "../core/store/edit-store";
import { ERROR_FLASH_MS } from "../core/store/pending-store";
import { cellRenderContext } from "../internal/cell-context";
import { resolveColumnCapabilities } from "../internal/column-capabilities";
import { DEFAULT_COL_WIDTH } from "../internal/constants";
import { useIsomorphicLayoutEffect as useLayoutEffect } from "../internal/use-isomorphic-layout-effect";

import type { RefObject } from "react";
import type { Direction, GridGeometry } from "../core/selection/geometry";
import type { EditStore } from "../core/store/edit-store";
import type { GridStore } from "../core/store/grid-store";
import type { PendingStore } from "../core/store/pending-store";
import type {
  CellCommit,
  CellCommitFailure,
  CellCoord,
  CellEditContext,
  Column,
  ColumnId,
  RowId,
} from "../core/types";
import type { EditState } from "../core/types/editing";

const CORRECTIVE_VALIDATION_DELAY_MS = 200;

type OpenEdit = Exclude<EditState, { status: "idle" }>;

export interface CellEditingApi {
  /** Open the editor on a cell. `initialDraft` replaces the current value (type-to-replace). */
  beginEdit: (cell: CellCoord, initialDraft?: unknown) => boolean;
  /** Update the active draft. After a validation error, this schedules a revalidation. */
  setDraft: (next: unknown) => void;
  cancelEdit: () => void;
  /** Explicit commit: the user saved from inside the editor (`ctx.commit`, a select pick). */
  commitCell: () => void;
  /** Implicit commit: focus left the editor (blur, outside click). Discards an invalid draft. */
  commitImplicit: () => void;
  /** Explicit commit, then move focus one cell (Enter moves down, Tab moves right). */
  commitAndMove: (dir: Direction) => void;
}

// Coordinates editing, validation, and optimistic commits. This hook writes to the stores but
// doesn't subscribe to them, so edit updates never re-render the windowed cells.
//
// The commit steps are listed under "Editing and commits" in INTERNALS.md.
export function useCellEditing<T>(args: {
  loading: boolean;
  store: GridStore;
  editStore: EditStore;
  pendingStore: PendingStore;
  columns: readonly Column<T>[];
  rows: readonly T[];
  rowIndexById: ReadonlyMap<RowId, number>;
  getRowId: (row: T, index: number) => RowId;
  rowHeight: number;
  geom: GridGeometry;
  onCellCommit?: (update: CellCommit<T>) => Promise<void> | void;
  onCellCommitError?: (failure: CellCommitFailure<T>) => void;
  scrollRef: RefObject<HTMLDivElement | null>;
  scrollCellIntoView: (cell: CellCoord) => void;
}): CellEditingApi {
  const {
    loading,
    store,
    editStore,
    pendingStore,
    columns,
    rows,
    rowIndexById,
    getRowId,
    rowHeight,
    geom,
    onCellCommit,
    onCellCommitError,
    scrollRef,
    scrollCellIntoView,
  } = args;

  // Every entry point checks this ref and not the `loading` prop. It also covers callbacks that
  // a custom editor kept from an earlier render and events dispatched during DOM changes.
  const loadingRef = useRef(loading);
  useLayoutEffect(() => {
    loadingRef.current = loading;
  });

  const returnFocus = () => scrollRef.current?.focus({ preventScroll: true });
  const findColumn = (id: ColumnId) => columns.find((c) => c.id === id);

  // The debounce timer for corrective validation (see `revalidateCorrectedDraft`).
  const correctiveTimerRef = useRef<number | null>(null);
  const clearCorrectiveTimer = () => {
    if (correctiveTimerRef.current == null) return;
    window.clearTimeout(correctiveTimerRef.current);
    correctiveTimerRef.current = null;
  };
  useEffect(
    () => () => {
      if (correctiveTimerRef.current != null)
        window.clearTimeout(correctiveTimerRef.current);
    },
    []
  );

  // The context for the cell at `cell`, or null when its row or column doesn't exist. The width
  // comes from the placement, which holds the current width after any resize.
  const contextFor = (cell: CellCoord) => {
    const column = findColumn(cell.columnId);
    const row = rows[cell.rowIndex];
    if (!column || row == null) return null;
    return cellRenderContext({
      row,
      rowId: getRowId(row, cell.rowIndex),
      rowIndex: cell.rowIndex,
      column,
      width: geom.placement(cell.columnId)?.width ?? DEFAULT_COL_WIDTH,
      height: rowHeight,
    });
  };

  const beginEdit = (cell: CellCoord, initialDraft?: unknown): boolean => {
    if (loadingRef.current || editStore.getSnapshot().status !== "idle")
      return false;
    clearCorrectiveTimer();
    const column = findColumn(cell.columnId);
    const editable = column && resolveColumnCapabilities(column).editable;
    const context = editable ? contextFor(cell) : null;
    if (!editable || !context) return false;
    if (typeof editable === "function" && !editable(context)) return false;
    // A cell whose save is still pending can't be edited until that save settles.
    if (pendingStore.has(context.rowId, cell.columnId)) return false;
    store.focusCell(cell);
    scrollCellIntoView(cell);
    editStore.begin(
      cell,
      initialDraft !== undefined ? initialDraft : context.value,
      context.rowId
    );
    return true;
  };

  // Parse the draft of an open edit against the row's current data. Commit-time validation and
  // debounced revalidation both go through here, so they always evaluate a draft the same way.
  // Returns null when the edited row or column no longer exists.
  const resolveDraft = (edit: OpenEdit) => {
    const cell = activeEditCell(edit, rowIndexById);
    const context = cell && contextFor(cell);
    if (!cell || !context) return null;
    const { column, row, rowId, value: previousValue } = context;
    // `parseValue` and `validate` receive an edit context, but may not commit or cancel.
    const editCtx: CellEditContext<T> = {
      ...context,
      draft: edit.draft,
      setDraft: editStore.setDraft,
      commit: () => {},
      cancel: () => {},
      status: "editing",
    };
    const nextValue = column.parseValue
      ? column.parseValue(edit.draft, editCtx)
      : edit.draft;
    return { cell, column, row, rowId, previousValue, editCtx, nextValue };
  };

  // Corrective validation. Once an explicit save has failed, each change to the draft is
  // revalidated after typing pauses. The existing error stays up during the delay, so the editor
  // doesn't flash valid between keystrokes or insert the alert repeatedly.
  const revalidateCorrectedDraft = () => {
    correctiveTimerRef.current = null;
    if (loadingRef.current) return;
    const edit = editStore.getSnapshot();
    if (edit.status !== "error") return;
    const resolved = resolveDraft(edit);
    if (!resolved) return;
    const { column, nextValue, previousValue, editCtx } = resolved;
    if (Object.is(nextValue, previousValue)) {
      editStore.clearError();
      return;
    }
    const error = column.validate?.(nextValue, editCtx);
    if (error) editStore.fail(error);
    else editStore.clearError();
  };
  // A pending timer calls the latest render's function, not the one it was scheduled from.
  const revalidateRef = useRef<() => void>(() => {});
  useEffect(() => {
    revalidateRef.current = revalidateCorrectedDraft;
  });

  const setDraft = (next: unknown) => {
    if (loadingRef.current) return;
    const wasError = editStore.getSnapshot().status === "error";
    editStore.setDraft(next);
    if (!wasError) return; // No validation while typing until a save has failed.
    clearCorrectiveTimer();
    correctiveTimerRef.current = window.setTimeout(
      () => revalidateRef.current(),
      CORRECTIVE_VALIDATION_DELAY_MS
    );
  };

  const cancelEdit = () => {
    if (loadingRef.current) return;
    clearCorrectiveTimer();
    editStore.cancel();
    returnFocus();
  };

  // Hand an accepted value to the consumer. The pending overlay shows it until the save settles.
  // On failure the overlay flashes and the value reverts. The draft is already gone.
  const persist = (update: CellCommit<T>, column: Column<T>) => {
    const handler = column.onCommit ?? onCellCommit;
    if (!handler) return;
    const { rowId, columnId, nextValue } = update;

    const onFailure = (error: unknown) => {
      // The built-in rollback and flash come first, so a throwing consumer callback can't
      // prevent them.
      pendingStore.setError(rowId, columnId);
      window.setTimeout(
        () => pendingStore.clear(rowId, columnId),
        ERROR_FLASH_MS
      );
      onCellCommitError?.({ update, error });
    };

    pendingStore.setPending(rowId, columnId, nextValue);
    let result: Promise<void> | void;
    try {
      result = handler(update);
    } catch (error) {
      onFailure(error);
      return;
    }
    Promise.resolve(result)
      .then(() => pendingStore.clear(rowId, columnId))
      .catch(onFailure);
  };

  // Validate the draft and close the editor. Returns whether the editor closed.
  //
  // A failed validation keeps the editor open on an explicit save, so the user can fix the value.
  // On an implicit save it discards the draft, so a click elsewhere can never trap focus.
  const startCommit = (implicit: boolean): boolean => {
    if (loadingRef.current) return false;
    // Enter, Tab, and blur validate the latest draft now. They don't wait for the debounce.
    clearCorrectiveTimer();
    const edit = editStore.getSnapshot();
    if (edit.status === "idle") return false;

    const resolved = resolveDraft(edit);
    // The row or column may come back after a fetch, so the draft stays until it is discarded.
    if (!resolved) return false;
    const { column, row, rowId, previousValue, editCtx, nextValue } = resolved;

    // An unchanged value closes the editor without validating or saving.
    if (Object.is(nextValue, previousValue)) {
      editStore.succeed();
      return true;
    }

    const error = column.validate?.(nextValue, editCtx);
    if (error) {
      if (implicit) editStore.cancel();
      else editStore.fail(error);
      return false;
    }

    editStore.succeed();
    persist(
      { rowId, row, columnId: column.id, previousValue, nextValue },
      column
    );
    return true;
  };

  // Focus returns to the grid only if the editor closed. After a failed validation the editor is
  // still open and keeps focus.
  const commitCell = () => {
    if (startCommit(false)) returnFocus();
  };

  // Focus has already moved to wherever the user clicked or tabbed, so it is left there.
  const commitImplicit = () => {
    startCommit(true);
  };

  // The move doesn't wait for the save. If the save fails later, that cell reverts and flashes.
  const commitAndMove = (dir: Direction) => {
    const fromCell = activeEditCell(editStore.getSnapshot(), rowIndexById);
    if (!startCommit(false)) return;
    returnFocus();
    if (fromCell) {
      const next = stepCoord(fromCell, dir, geom);
      store.focusCell(next);
      scrollCellIntoView(next);
    }
  };

  // A custom editor may keep the callbacks from its first render, for a delayed save for
  // example. The returned API is therefore stable and calls through to the latest committed
  // render, so a kept callback still sees current rows, values, and props.
  const latestApiRef = useRef<CellEditingApi | null>(null);
  useLayoutEffect(() => {
    latestApiRef.current = {
      beginEdit,
      setDraft,
      cancelEdit,
      commitCell,
      commitImplicit,
      commitAndMove,
    };
    return () => {
      latestApiRef.current = null;
    };
  });
  return useMemo<CellEditingApi>(
    () => ({
      beginEdit: (...args) => latestApiRef.current?.beginEdit(...args) ?? false,
      setDraft: (next) => latestApiRef.current?.setDraft(next),
      cancelEdit: () => latestApiRef.current?.cancelEdit(),
      commitCell: () => latestApiRef.current?.commitCell(),
      commitImplicit: () => latestApiRef.current?.commitImplicit(),
      commitAndMove: (dir) => latestApiRef.current?.commitAndMove(dir),
    }),
    []
  );
}
