import { resolveColumnCapabilities } from "./column-capabilities";

import type { Column } from "../core/types";
import type { GridLayout } from "../hooks/useGridLayout";

/** A rendered column with its resolved zone-local position. */
export interface PlacedCol<T> {
  col: Column<T>;
  x: number;
  width: number;
  /** Index in the visual column order across all zones. */
  columnIndex: number;
  /** The left edge continues the resize affordance for the resizable column before this one. */
  resizeFromLeft: boolean;
}

/**
 * The columns each zone renders. Frozen zones render every column. The center zone renders only
 * the virtualized window, with the scroll margin folded into `x` so `GridZone` doesn't need to
 * know about virtualization.
 */
export function placeColumns<T>(layout: GridLayout<T>): {
  left: PlacedCol<T>[];
  center: PlacedCol<T>[];
  right: PlacedCol<T>[];
} {
  const { zones, left, right, vCols, centerScrollMargin, placementMap } =
    layout;

  const place = (
    col: Column<T>,
    x: number,
    width: number,
    zoneIndex: number,
    previous: Column<T> | undefined
  ): PlacedCol<T> => ({
    col,
    x,
    width,
    columnIndex: placementMap.get(col.id)?.visualIndex ?? zoneIndex,
    resizeFromLeft:
      previous != null && resolveColumnCapabilities(previous).resizable,
  });

  return {
    left: zones.left.map((col, i) =>
      place(col, left.offsets[i], left.widths[i], i, zones.left[i - 1])
    ),
    // The first center column continues the resize handle of the last left column.
    center: vCols.map((item) =>
      place(
        zones.center[item.index],
        item.start - centerScrollMargin,
        item.size,
        item.index,
        item.index > 0 ? zones.center[item.index - 1] : zones.left.at(-1)
      )
    ),
    right: zones.right.map((col, i) =>
      place(col, right.offsets[i], right.widths[i], i, zones.right[i - 1])
    ),
  };
}
