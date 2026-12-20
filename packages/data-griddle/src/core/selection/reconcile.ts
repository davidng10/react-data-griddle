// Keeps selection valid when rows or columns change.

import { sameCell } from "../types/ids";

import type { CellCoord, ColumnId, RowId } from "../types/ids";
import type { GridSelection } from "../types/selection";

const sameSet = <T>(a: ReadonlySet<T>, b: ReadonlySet<T>) =>
  a.size === b.size && [...a].every((value) => b.has(value));

/**
 * Carry a selection over to new row and column data.
 *
 * Cells are stored by row index, so each one is mapped through its row id: a row that moved keeps
 * its focus and range, and a cell whose row or column is gone is cleared. A range needs both of
 * its corners. Checked rows that no longer exist are dropped, and a controlled `selectedRowIds`
 * replaces the stored set.
 *
 * Returns `current` itself when nothing changed, so callers can skip the store update.
 */
export function reconcileSelection(
  current: GridSelection,
  data: {
    /** Row ids in the order the stored row indices refer to. */
    previousRowIds: readonly RowId[];
    rowIndexById: ReadonlyMap<RowId, number>;
    columnIds: ReadonlySet<ColumnId>;
    selectedRowIds?: ReadonlySet<RowId>;
  }
): GridSelection {
  const { previousRowIds, rowIndexById, columnIds, selectedRowIds } = data;

  const remap = (cell: CellCoord | null): CellCoord | null => {
    if (cell == null || !columnIds.has(cell.columnId)) return null;
    const rowId = previousRowIds[cell.rowIndex];
    const rowIndex = rowId == null ? undefined : rowIndexById.get(rowId);
    return rowIndex == null ? null : { rowIndex, columnId: cell.columnId };
  };

  const focusedCell = remap(current.focusedCell);
  const anchor = current.range ? remap(current.range.anchor) : null;
  const focus = current.range ? remap(current.range.focus) : null;
  const range = anchor && focus ? { anchor, focus } : null;
  const selectedRows = new Set(
    [...(selectedRowIds ?? current.selectedRows)].filter((rowId) =>
      rowIndexById.has(rowId)
    )
  );

  const unchanged =
    sameCell(focusedCell, current.focusedCell) &&
    sameCell(range?.anchor, current.range?.anchor) &&
    sameCell(range?.focus, current.range?.focus) &&
    sameSet(selectedRows, current.selectedRows);
  return unchanged ? current : { focusedCell, range, selectedRows };
}
