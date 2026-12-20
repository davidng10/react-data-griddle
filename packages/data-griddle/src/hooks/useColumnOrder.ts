import { useMemo, useState } from "react";

import type { Column, ColumnId } from "../core/types";

/** Keep the ids of `order` that still exist, then append the columns it doesn't list. */
export function reconcileColumnOrder(
  order: readonly ColumnId[],
  columns: readonly { id: ColumnId }[]
): ColumnId[] {
  const unplaced = new Set(columns.map((column) => column.id));
  // `delete` returns whether the id was still unplaced, which also drops duplicates.
  const next = order.filter((id) => unplaced.delete(id));
  for (const column of columns) {
    if (unplaced.delete(column.id)) next.push(column.id);
  }
  return next;
}

// Column order, controlled (`columnOrder`) or kept here (`defaultColumnOrder`). A controlled order
// with no change callback is read-only, so reordering is off.
export function useColumnOrder<T>(args: {
  columns: readonly Column<T>[];
  columnOrder?: readonly ColumnId[];
  defaultColumnOrder?: readonly ColumnId[];
  onColumnOrderChange?: (order: readonly ColumnId[]) => void;
  /** The `reorderable` prop, already false while loading. */
  enabled: boolean;
}): {
  columnOrder: readonly ColumnId[];
  reorderable: boolean;
  commitOrder: (next: readonly ColumnId[]) => void;
} {
  const {
    columns,
    columnOrder: controlledOrder,
    defaultColumnOrder,
    onColumnOrderChange,
    enabled,
  } = args;
  const controlled = controlledOrder !== undefined;

  const [internalOrder, setInternalOrder] = useState<ColumnId[]>(() =>
    reconcileColumnOrder(
      defaultColumnOrder ?? columns.map((column) => column.id),
      columns
    )
  );
  const columnOrder = useMemo(
    () =>
      controlled
        ? controlledOrder
        : reconcileColumnOrder(internalOrder, columns),
    [controlled, controlledOrder, internalOrder, columns]
  );

  const commitOrder = (next: readonly ColumnId[]) => {
    if (!controlled) setInternalOrder([...next]);
    onColumnOrderChange?.(next);
  };

  return {
    columnOrder,
    reorderable: enabled && (!controlled || onColumnOrderChange != null),
    commitOrder,
  };
}
