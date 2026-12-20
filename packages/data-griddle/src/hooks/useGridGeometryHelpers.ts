import {
  rightBandStart,
  scrollOffsetsForCell,
} from "../core/selection/geometry";
import { clamp } from "../internal/clamp";
import { resolveColumnCapabilities } from "../internal/column-capabilities";
import { RESIZE_HANDLE_WIDTH } from "../internal/constants";
import { colIndexAtX } from "../internal/layout";

import type { RefObject } from "react";
import type { Zone } from "../core/selection/geometry";
import type { CellCoord, Column, ColumnId } from "../core/types";
import type { ZoneLayout } from "../internal/layout";
import type { GridLayout } from "./useGridLayout";

export interface HeaderHit {
  columnId: ColumnId;
  zone: Zone;
  /** Index of the column within its zone. */
  sourceIndex: number;
}

export interface ResizeHandleHit {
  columnId: ColumnId;
  zone: Zone;
  /** Index of the column within its zone. */
  localIndex: number;
  /** The column's current width (the resize start width). */
  startWidth: number;
  /** Zone-local x of the column's right boundary (the initial guide-line position). */
  boundaryX: number;
}

export interface GridGeometryHelpers<T> {
  /** Map a viewport point to a selectable cell. `clampToEdges` is for active drags only. */
  hitTest: (
    clientX: number,
    clientY: number,
    clampToEdges?: boolean
  ) => CellCoord | null;
  /** Map a viewport point to the reorderable header under it. */
  headerHitTest: (clientX: number, clientY: number) => HeaderHit | null;
  /** Map a point near a header's right edge to its resize handle. */
  headerResizeHitTest: (
    clientX: number,
    clientY: number,
    handleWidth?: number
  ) => ResizeHandleHit | null;
  layoutFor: (zone: Zone) => ZoneLayout;
  zoneColsFor: (zone: Zone) => Column<T>[];
  /** Convert a viewport x to a zone-local x, clamped to the zone. */
  zoneLocalXFor: (zone: Zone, clientX: number) => number;
  scrollCellIntoView: (cell: CellCoord) => void;
}

/** A point resolved to the zone under it. */
interface ZoneHit<T> {
  zone: Zone;
  cols: Column<T>[];
  layout: ZoneLayout;
  /** The point's x in the zone's own coordinates. */
  zoneX: number;
}

// Geometry readers that need the live DOM, shared by the interaction hooks. They map viewport
// points to cells and headers, convert to zone-local coordinates, and scroll a cell clear of the
// pinned chrome. They are recreated on every render on purpose (no memo), so each gesture reads
// the current scroll position and column placement.
export function useGridGeometryHelpers<T>(args: {
  scrollRef: RefObject<HTMLDivElement | null>;
  layout: GridLayout<T>;
  rows: readonly T[];
  rowHeight: number;
}): GridGeometryHelpers<T> {
  const { scrollRef, layout, rows, rowHeight } = args;
  const {
    zones,
    left,
    center,
    right,
    gutterW,
    leftBand,
    columnOrder,
    totalWidth,
  } = layout;

  const layoutFor = (zone: Zone): ZoneLayout => ({ left, center, right })[zone];

  const zoneColsFor = (zone: Zone): Column<T>[] => zones[zone];

  // A viewport point relative to the scroller's top-left corner, or null before mount or when the
  // grid has no columns.
  const toScrollerPoint = (clientX: number, clientY: number) => {
    const el = scrollRef.current;
    if (!el || columnOrder.length === 0) return null;
    const rect = el.getBoundingClientRect();
    return { el, x: clientX - rect.left, y: clientY - rect.top };
  };

  // The sticky header covers the first `rowHeight` pixels of the scroller.
  const isInHeader = (y: number) => y >= 0 && y < rowHeight;

  // Convert a scroller-local x to a zone-local x. Only the center zone scrolls horizontally, so
  // only it adds `scrollLeft`.
  const toZoneX = (zone: Zone, x: number, el: HTMLElement): number => {
    if (zone === "left") return x - gutterW;
    if (zone === "right")
      return x - rightBandStart(el.clientWidth, totalWidth, right.total);
    return x - leftBand + el.scrollLeft;
  };

  // The zone a scroller-local x falls in. This is the one place that decides the gutter, left,
  // center, and right bands for every hit test. Returns null over the checkbox gutter and for an
  // empty zone.
  const zoneAt = (x: number, el: HTMLElement): ZoneHit<T> | null => {
    if (gutterW > 0 && x < gutterW) return null;
    let zone: Zone = "center";
    if (left.total > 0 && x < leftBand) zone = "left";
    else if (
      right.total > 0 &&
      x >= rightBandStart(el.clientWidth, totalWidth, right.total)
    )
      zone = "right";
    const cols = zoneColsFor(zone);
    if (cols.length === 0) return null;
    return { zone, cols, layout: layoutFor(zone), zoneX: toZoneX(zone, x, el) };
  };

  // The header strip and the gutter aren't cells, so they return null. Only an active drag clamps
  // to the grid's edges. A click in empty space must not resolve to the last cell.
  const hitTest = (
    clientX: number,
    clientY: number,
    clampToEdges = false
  ): CellCoord | null => {
    const point = toScrollerPoint(clientX, clientY);
    if (!point || rows.length === 0) return null;
    const { el, x, y } = point;
    if (y < rowHeight) return null; // over or above the sticky header

    const row = Math.floor((y - rowHeight + el.scrollTop) / rowHeight);
    const outsideBody =
      x < 0 ||
      x >= el.clientWidth ||
      y >= el.clientHeight ||
      row < 0 ||
      row >= rows.length;
    if (!clampToEdges && outsideBody) return null;

    const hit = zoneAt(x, el);
    if (!hit) return null;
    const pastZoneEdge = hit.zoneX < 0 || hit.zoneX >= hit.layout.total;
    if (!clampToEdges && pastZoneEdge) return null;
    const col = hit.cols[colIndexAtX(hit.layout.offsets, hit.zoneX)];
    // A non-selectable column is never a cell hit, so its content handles its own clicks.
    if (!col || !resolveColumnCapabilities(col).selectable) return null;
    return { rowIndex: clamp(row, 0, rows.length - 1), columnId: col.id };
  };

  // Starting a reorder needs a real, reorderable header. The empty strip after the last column
  // doesn't count.
  const headerHitTest = (
    clientX: number,
    clientY: number
  ): HeaderHit | null => {
    const point = toScrollerPoint(clientX, clientY);
    if (!point || !isInHeader(point.y)) return null;
    const { el, x } = point;
    if (x < 0 || x >= el.clientWidth) return null;
    const hit = zoneAt(x, el);
    if (!hit || hit.zoneX < 0 || hit.zoneX >= hit.layout.total) return null;
    const sourceIndex = colIndexAtX(hit.layout.offsets, hit.zoneX);
    const col = hit.cols[sourceIndex];
    if (!col || !resolveColumnCapabilities(col).reorderable) return null;
    return { columnId: col.id, zone: hit.zone, sourceIndex };
  };

  // A resize boundary belongs to the column on its left. Action and non-resizable columns have no
  // handle.
  const headerResizeHitTest = (
    clientX: number,
    clientY: number,
    handleWidth = RESIZE_HANDLE_WIDTH
  ): ResizeHandleHit | null => {
    const point = toScrollerPoint(clientX, clientY);
    if (!point || !isInHeader(point.y)) return null;
    const { el, x } = point;

    const handleInZone = (
      zone: Zone,
      zoneX: number
    ): ResizeHandleHit | null => {
      const cols = zoneColsFor(zone);
      const { offsets, widths } = layoutFor(zone);
      // The pointer can be just inside the column whose right edge it is near, or just past that
      // edge in the next column. Test the column under the pointer, then its left neighbour.
      const under = colIndexAtX(offsets, zoneX);
      for (const index of [under, under - 1]) {
        if (index < 0 || index >= cols.length) continue;
        const boundaryX = offsets[index] + widths[index];
        if (Math.abs(zoneX - boundaryX) > handleWidth) continue;
        const col = cols[index];
        if (!col || !resolveColumnCapabilities(col).resizable) return null;
        return {
          columnId: col.id,
          zone,
          localIndex: index,
          startWidth: widths[index],
          boundaryX,
        };
      }
      return null;
    };

    // Frozen zones render above the scrolling center. Exactly at a seam, `zoneAt` picks the zone
    // on the far side, so the boundary the user can see gets first refusal.
    if (left.total > 0 && Math.abs(x - leftBand) <= handleWidth) {
      const hit = handleInZone("left", toZoneX("left", x, el));
      if (hit) return hit;
    }
    const rightStart = rightBandStart(el.clientWidth, totalWidth, right.total);
    if (
      right.total > 0 &&
      zones.center.length > 0 &&
      Math.abs(x - rightStart) <= handleWidth
    ) {
      const hit = handleInZone("center", toZoneX("center", x, el));
      if (hit) return hit;
    }

    const hit = zoneAt(x, el);
    return hit ? handleInZone(hit.zone, hit.zoneX) : null;
  };

  // Clamping keeps a reorder inside its source zone: a pointer that wanders into another band
  // pins to the source zone's nearest edge.
  const zoneLocalXFor = (zone: Zone, clientX: number): number => {
    const el = scrollRef.current;
    if (!el) return 0;
    const x = clientX - el.getBoundingClientRect().left;
    return clamp(toZoneX(zone, x, el), 0, layoutFor(zone).total);
  };

  // The virtualizer can't see the pinned chrome (sticky header, gutter, frozen bands), so
  // `scrollOffsetsForCell` accounts for it. Writing the scroll offsets drives the virtualizer.
  const scrollCellIntoView = (cell: CellCoord) => {
    const el = scrollRef.current;
    if (!el) return;
    const next = scrollOffsetsForCell(cell, layout.geom, {
      scrollLeft: el.scrollLeft,
      scrollTop: el.scrollTop,
      clientWidth: el.clientWidth,
      clientHeight: el.clientHeight,
      gutterW,
      leftBand,
      rightTotal: right.total,
      contentWidth: totalWidth,
    });
    if (next.scrollTop !== el.scrollTop) el.scrollTop = next.scrollTop;
    if (next.scrollLeft !== el.scrollLeft) el.scrollLeft = next.scrollLeft;
  };

  return {
    hitTest,
    headerHitTest,
    headerResizeHitTest,
    layoutFor,
    zoneColsFor,
    zoneLocalXFor,
    scrollCellIntoView,
  };
}
