import { cellKey } from "../core/types/ids";
import { PendingOverlay } from "../editors/PendingOverlay";
import { gridCellId } from "../internal/accessibility";
import { resolveColumnCapabilities } from "../internal/column-capabilities";
import { Cell } from "./Cell";
import { DragOverlay } from "./DragOverlay";
import { EmptyRowsLayer } from "./EmptyRowsLayer";
import { HeaderCell } from "./HeaderCell";
import { ResizeOverlay } from "./ResizeOverlay";
import { SelectionOverlay } from "./SelectionOverlay";

import type { VirtualItem } from "@tanstack/react-virtual";
import type { ReactNode } from "react";
import type { GridGeometry, Zone } from "../core/selection/geometry";
import type { DragStore } from "../core/store/drag-store";
import type { EditStore } from "../core/store/edit-store";
import type { GridStore } from "../core/store/grid-store";
import type { PendingStore } from "../core/store/pending-store";
import type { ResizeStore } from "../core/store/resize-store";
import type { Column, HeaderRenderContext, RowId } from "../core/types";

/** A rendered column with its resolved zone-local position. */
export type PlacedCol<T> = {
  col: Column<T>;
  x: number;
  width: number;
  columnIndex: number;
  /** The left edge continues the resize affordance for the resizable column before this one. */
  resizeFromLeft: boolean;
};

// Renders one zone's header, cells, and interaction overlays. Only overlays subscribe to stores, so
// interaction updates do not re-render this windowed body.
export function GridZone<T>(props: {
  gridId: string;
  zone: Zone;
  /** This zone draws the grid's closing right wall (the right-most rendered zone). */
  closing?: boolean;
  placedCols: PlacedCol<T>[];
  /** Zone width → flex basis. */
  total: number;
  /** Left-stick offset (so the left zone sits just right of the checkbox gutter); left zone only. */
  gutterW: number;
  rowHeight: number;
  totalHeight: number;
  vRows: VirtualItem[];
  rows: readonly T[];
  getRowId: (row: T, index: number) => RowId;
  reorderable: boolean;
  resizeEnabled: boolean;
  store: GridStore;
  editStore: EditStore;
  dragStore: DragStore;
  pendingStore: PendingStore;
  resizeStore: ResizeStore;
  geom: GridGeometry;
  rowIndexById: ReadonlyMap<RowId, number>;
}): ReactNode {
  const {
    zone,
    closing,
    placedCols,
    total,
    gutterW,
    rowHeight,
    totalHeight,
    vRows,
    rows,
    getRowId,
    reorderable,
    resizeEnabled,
    store,
    editStore,
    dragStore,
    pendingStore,
    resizeStore,
    geom,
    rowIndexById,
  } = props;

  // The `frozen` flag on header/cell is set for the frozen zones, omitted (undefined) for center.
  const frozen = zone === "center" ? undefined : zone;

  return (
    <div
      className="dgr-zone"
      data-zone={zone}
      data-closing-wall={closing ? "" : undefined}
      style={{
        flex: `0 0 ${total}px`,
        left: zone === "left" ? gutterW : undefined,
      }}
    >
      {/* header row: sticky on the vertical axis (the frozen corner is sticky on both axes) */}
      <div className="dgr-header-row" style={{ height: rowHeight }}>
        {placedCols.map((pc) => {
          const capabilities = resolveColumnCapabilities(pc.col);
          const headerContext: HeaderRenderContext<T> = {
            column: pc.col,
            columnId: pc.col.id,
            columnIndex: pc.columnIndex,
            frozen,
            width: pc.width,
            resizable: resizeEnabled && capabilities.resizable,
            reorderable: reorderable && capabilities.reorderable,
          };
          return (
            <HeaderCell
              key={pc.col.id}
              id={gridCellId(props.gridId, null, pc.col.id)}
              columnIndex={pc.columnIndex + 1 + (gutterW ? 1 : 0)}
              className={
                typeof pc.col.headerClassName === "function"
                  ? pc.col.headerClassName(headerContext)
                  : pc.col.headerClassName
              }
              content={
                pc.col.renderHeader
                  ? pc.col.renderHeader(headerContext)
                  : pc.col.name
              }
              x={pc.x}
              width={pc.width}
              height={rowHeight}
              frozen={frozen}
              draggable={headerContext.reorderable}
              resizable={headerContext.resizable}
              resizeFromLeft={resizeEnabled && pc.resizeFromLeft}
            />
          );
        })}
        <DragOverlay
          zone={zone}
          dragStore={dragStore}
          rowHeight={rowHeight}
          total={total}
        />
      </div>
      {/* body */}
      <div className="dgr-body" style={{ height: totalHeight }}>
        <EmptyRowsLayer rowHeight={rowHeight} />
        {vRows.map((vr) => {
          const row = rows[vr.index];
          const rowId = getRowId(row, vr.index);
          return placedCols.map((pc) => (
            <Cell
              key={cellKey(rowId, pc.col.id)}
              id={gridCellId(props.gridId, rowId, pc.col.id)}
              row={row}
              rowId={rowId}
              column={pc.col}
              rowIndex={vr.index}
              columnIndex={pc.columnIndex}
              ariaColumnIndex={pc.columnIndex + 1 + (gutterW ? 1 : 0)}
              x={pc.x}
              y={vr.start}
              width={pc.width}
              height={vr.size}
              frozen={frozen}
            />
          ));
        })}
        <PendingOverlay
          layer="pending"
          zone={zone}
          pendingStore={pendingStore}
          geom={geom}
          rowIndexById={rowIndexById}
        />
        <SelectionOverlay
          zone={zone}
          store={store}
          editStore={editStore}
          geom={geom}
        />
        <PendingOverlay
          layer="error"
          zone={zone}
          pendingStore={pendingStore}
          geom={geom}
          rowIndexById={rowIndexById}
        />
      </div>
      <ResizeOverlay
        zone={zone}
        resizeStore={resizeStore}
        height={rowHeight + totalHeight}
      />
    </div>
  );
}
