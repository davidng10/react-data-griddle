import { useMemo, useState } from "react";
import { createEmployees } from "@/examples/data";

import { INITIAL_CONFIG, buildColumns, isEditable } from "./config";

import type { Employee } from "@/examples/data";
import type { CellCommit, DataGridProps } from "data-griddle";
import type { PlaygroundConfig, RowCount } from "./config";

export type PlaygroundGridProps = Pick<
  DataGridProps<Employee>,
  | "rows"
  | "columns"
  | "getRowId"
  | "loading"
  | "rowHeight"
  | "enableRowSelection"
  | "reorderable"
  | "resizable"
  | "onCellCommit"
>;

/** Grid wiring shared by the docs Playground and the dev sandbox. Keep it free of UI imports. */
export function usePlaygroundGrid(config: PlaygroundConfig): {
  gridProps: PlaygroundGridProps;
  regenerateRows(count: RowCount): void;
} {
  // Rows are regenerated only by the row count control and reset; edits commit here.
  const [rows, setRows] = useState(() =>
    createEmployees(INITIAL_CONFIG.rowCount)
  );

  const commit = ({ rowId, columnId, nextValue }: CellCommit<Employee>) =>
    setRows((current) =>
      current.map((row) =>
        row.id === rowId ? { ...row, [columnId]: nextValue } : row
      )
    );

  const { frozenLeft, frozenRight, editableText, editableSelect } = config;
  const columns = useMemo(
    () =>
      buildColumns({
        ...INITIAL_CONFIG,
        frozenLeft,
        frozenRight,
        editableText,
        editableSelect,
      }).map(({ column }) => column),
    [frozenLeft, frozenRight, editableText, editableSelect]
  );

  return {
    gridProps: {
      rows:
        config.rowsState === "rows"
          ? rows
          : config.rowsState === "empty"
            ? []
            : null,
      columns,
      getRowId: (row) => row.id,
      loading: config.loading,
      rowHeight: config.rowHeight,
      enableRowSelection: config.enableRowSelection,
      reorderable: config.reorderable,
      resizable: config.resizable,
      onCellCommit: isEditable(config) ? commit : undefined,
    },
    regenerateRows: (count) => setRows(createEmployees(count)),
  };
}
