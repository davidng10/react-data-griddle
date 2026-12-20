import type { CellRenderContext, Column, RowId } from "../core/types";

/** Build the context passed to a column's cell callbacks. Calls `accessor` once. */
export function cellRenderContext<T>(cell: {
  row: T;
  rowId: RowId;
  rowIndex: number;
  column: Column<T>;
  width: number;
  height: number;
}): CellRenderContext<T> {
  return {
    ...cell,
    columnId: cell.column.id,
    value: cell.column.accessor(cell.row),
  };
}
