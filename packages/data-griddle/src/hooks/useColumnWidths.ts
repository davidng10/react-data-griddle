import { useState } from "react";

import type { ColumnId } from "../core/types";

type ColumnWidths = Readonly<Record<ColumnId, number>>;

// Resized column widths, controlled (`columnWidths`) or kept here (`defaultColumnWidths`). A
// controlled record with no change callback is read-only, so resizing is off. A column with no
// entry uses its own `width`.
export function useColumnWidths(args: {
  columnWidths?: ColumnWidths;
  defaultColumnWidths?: ColumnWidths;
  onColumnWidthsChange?: (widths: ColumnWidths) => void;
  /** The `resizable` prop, already false while loading. */
  enabled: boolean;
}): {
  columnWidths: ColumnWidths;
  resizable: boolean;
  commitWidth: (columnId: ColumnId, width: number) => void;
} {
  const {
    columnWidths: controlledWidths,
    defaultColumnWidths,
    onColumnWidthsChange,
    enabled,
  } = args;
  const controlled = controlledWidths !== undefined;

  const [internalWidths, setInternalWidths] = useState<ColumnWidths>(() => ({
    ...defaultColumnWidths,
  }));
  const columnWidths = controlled ? controlledWidths : internalWidths;

  const commitWidth = (columnId: ColumnId, width: number) => {
    const next = { ...columnWidths, [columnId]: width };
    if (!controlled) setInternalWidths(next);
    onColumnWidthsChange?.(next);
  };

  return {
    columnWidths,
    resizable: enabled && (!controlled || onColumnWidthsChange != null),
    commitWidth,
  };
}
