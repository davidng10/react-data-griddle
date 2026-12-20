import { useMemo, useRef } from "react";

import { reconcileSelection } from "../core/selection/reconcile";
import { useIsomorphicLayoutEffect as useLayoutEffect } from "../internal/use-isomorphic-layout-effect";

import type { GridStore } from "../core/store/grid-store";
import type { ColumnId, GridSelection, RowId } from "../core/types";

// Connects the selection store to the grid's props: it reports changes to the consumer, keeps the
// selection valid as rows and columns change, and applies checkbox selection.
//
// Everything here runs in layout effects and store callbacks, so selection never enters the cell
// render path.
export function useSelectionSync(args: {
  store: GridStore;
  loading: boolean;
  rowIds: readonly RowId[];
  rowIndexById: ReadonlyMap<RowId, number>;
  columns: readonly { id: ColumnId }[];
  /** Controlled row selection. */
  selectedRowIds?: ReadonlySet<RowId>;
  onSelectedRowIdsChange?: (rowIds: ReadonlySet<RowId>) => void;
  onSelectionChange?: (next: GridSelection) => void;
}): {
  /** Apply a checkbox selection the user made. */
  selectRows: (next: ReadonlySet<RowId>) => void;
  /** Row selection is controlled with no change callback. */
  rowSelectionReadOnly: boolean;
} {
  const {
    store,
    loading,
    rowIds,
    rowIndexById,
    columns,
    selectedRowIds,
    onSelectedRowIdsChange,
    onSelectionChange,
  } = args;
  const controlled = selectedRowIds !== undefined;

  const columnIds = useMemo(
    () => new Set(columns.map((column) => column.id)),
    [columns]
  );

  useLayoutEffect(() => {
    if (!onSelectionChange) return;
    return store.subscribe(() => onSelectionChange(store.getSnapshot()));
  }, [store, onSelectionChange]);

  // Stored cells hold row indices, so they are remapped through the row ids of the previous
  // render.
  const previousRowIdsRef = useRef<readonly RowId[]>(rowIds);
  useLayoutEffect(() => {
    store.setSelection(
      reconcileSelection(store.getSnapshot(), {
        previousRowIds: previousRowIdsRef.current,
        rowIndexById,
        columnIds,
        selectedRowIds,
      })
    );
    previousRowIdsRef.current = rowIds;
  }, [columnIds, rowIds, rowIndexById, selectedRowIds, store]);

  const selectRows = (next: ReadonlySet<RowId>) => {
    if (loading) return;
    const selectedRows = new Set(
      [...next].filter((rowId) => rowIndexById.has(rowId))
    );
    onSelectedRowIdsChange?.(selectedRows);
    if (controlled) {
      // The store changes only when the consumer passes the new set back, so report the
      // requested selection directly.
      onSelectionChange?.({ ...store.getSnapshot(), selectedRows });
    } else {
      store.setSelectedRows(selectedRows);
    }
  };

  return {
    selectRows,
    rowSelectionReadOnly: controlled && onSelectedRowIdsChange == null,
  };
}
