"use client";

import { inertAttribute } from "./internal/inert";

import "./internal/grid.css";

import { forwardRef, useId, useMemo, useRef, useState } from "react";

import { GridAccessibility } from "./components/GridAccessibility";
import { GridStatusLayer } from "./components/GridStatusLayer";
import { GridZone } from "./components/GridZone";
import { RowGutter } from "./components/RowGutter";
import { firstSelectableCell } from "./core/selection/geometry";
import { createDragStore } from "./core/store/drag-store";
import { createEditStore } from "./core/store/edit-store";
import { createGridStore } from "./core/store/grid-store";
import { createPendingStore } from "./core/store/pending-store";
import { createResizeStore } from "./core/store/resize-store";
import { EditorPortal } from "./editors/EditorPortal";
import { useCellEditing } from "./hooks/useCellEditing";
import { useColumnDrag } from "./hooks/useColumnDrag";
import { useColumnOrder } from "./hooks/useColumnOrder";
import { useColumnResize } from "./hooks/useColumnResize";
import { useColumnWidths } from "./hooks/useColumnWidths";
import { useDragSelect } from "./hooks/useDragSelect";
import { useFocusCellHandle } from "./hooks/useFocusCellHandle";
import { useGridGeometryHelpers } from "./hooks/useGridGeometryHelpers";
import { useGridKeyboard } from "./hooks/useGridKeyboard";
import { useGridLayout } from "./hooks/useGridLayout";
import { usePointerGestures } from "./hooks/usePointerGestures";
import { useSelectionSync } from "./hooks/useSelectionSync";
import { classNames } from "./internal/class-names";
import {
  DEFAULT_OVERSCAN_COLS,
  DEFAULT_OVERSCAN_ROWS,
  DEFAULT_ROW_HEIGHT,
} from "./internal/constants";
import { placeColumns } from "./internal/placed-columns";

import type {
  FocusEvent,
  ForwardedRef,
  KeyboardEvent,
  ReactElement,
  RefAttributes,
  SyntheticEvent,
} from "react";
import type { DataGridHandle, DataGridProps } from "./core/types";

export type { DataGridProps } from "./core/types";

const EMPTY_ROWS: readonly never[] = [];

const blockEvent = (event: SyntheticEvent) => {
  event.preventDefault();
  event.stopPropagation();
};

// Spread on the frame while loading. The scroller is `inert`, but the editor portal lives in
// `document.body` and its React events still bubble here, so they are stopped in the capture
// phase. Tab is let through so focus can leave the grid.
const LOADING_GUARDS = {
  onClickCapture: blockEvent,
  onDoubleClickCapture: blockEvent,
  onPointerDownCapture: blockEvent,
  onPointerMoveCapture: blockEvent,
  onPointerUpCapture: blockEvent,
  onBlurCapture: blockEvent,
  onKeyDownCapture: (event: KeyboardEvent) => {
    if (event.key !== "Tab") blockEvent(event);
  },
};

// The grid shell. It owns the DOM frame and the stores, and wires the hooks together. The
// behaviour lives in the hooks and components it calls.
//
// The shell writes to the stores but never subscribes to them. Only overlays and controls
// subscribe, so pointer moves, drafts, and selection changes don't re-render the windowed cells.
//
// Hook order matters where noted: layout effects run in call order. See "Shell composition" in
// INTERNALS.md before reordering.
function DataGridInner<T>(
  props: DataGridProps<T>,
  ref: ForwardedRef<DataGridHandle>
) {
  const {
    rows: suppliedRows,
    loading = false,
    loadingIndicator,
    loadingLabel = "Loading data",
    editorSaveLabel = "Save",
    editorCancelLabel = "Cancel",
    emptyContent = "No rows",
    columns,
    getRowId,
    rowHeight = DEFAULT_ROW_HEIGHT,
    overscanRows = DEFAULT_OVERSCAN_ROWS,
    overscanColumns = DEFAULT_OVERSCAN_COLS,
    enableRowSelection = false,
    renderSelectionCheckbox,
    selectedRowIds,
    defaultSelectedRowIds,
    onSelectedRowIdsChange,
    onSelectionChange,
    reorderable: reorderableProp = true,
    columnOrder: columnOrderProp,
    defaultColumnOrder,
    onColumnOrderChange,
    resizable: resizableProp = true,
    columnWidths: columnWidthsProp,
    defaultColumnWidths,
    onColumnWidthsChange,
    onCellCommit,
    onCellCommitError,
    id,
    className,
    style,
    "aria-label": ariaLabel,
    "aria-labelledby": ariaLabelledBy,
  } = props;

  // `rows` is null or undefined until the first result arrives. Everything below works on an
  // array, and `hasResult` tells the status layer whether to show skeletons or the empty content.
  const hasResult = suppliedRows != null;
  const rows = suppliedRows ?? EMPTY_ROWS;

  const gridId = useId();
  const frameRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [store] = useState(() =>
    createGridStore({ selectedRows: new Set(defaultSelectedRowIds) })
  );
  const [editStore] = useState(() => createEditStore());
  const [pendingStore] = useState(() => createPendingStore());
  const [dragStore] = useState(() => createDragStore());
  const [resizeStore] = useState(() => createResizeStore());

  const { columnOrder, reorderable, commitOrder } = useColumnOrder({
    columns,
    columnOrder: columnOrderProp,
    defaultColumnOrder,
    onColumnOrderChange,
    enabled: !loading && reorderableProp,
  });
  const { columnWidths, resizable, commitWidth } = useColumnWidths({
    columnWidths: columnWidthsProp,
    defaultColumnWidths,
    onColumnWidthsChange,
    enabled: !loading && resizableProp,
  });

  const rowIds = useMemo(
    () => rows.map((row, index) => getRowId(row, index)),
    [rows, getRowId]
  );
  const rowIndexById = useMemo(
    () => new Map(rowIds.map((rowId, index) => [rowId, index])),
    [rowIds]
  );

  // Pure geometry and both virtualizers.
  const layout = useGridLayout({
    columns,
    columnOrder,
    widthOverrides: columnWidths,
    rows,
    rowHeight,
    overscanRows,
    overscanCols: overscanColumns,
    enableRowSelection,
    scrollRef,
  });
  const {
    left,
    center,
    right,
    gutterW,
    leftBand,
    totalWidth,
    geom,
    vRows,
    totalHeight,
  } = layout;

  const { selectRows, rowSelectionReadOnly } = useSelectionSync({
    store,
    loading,
    rowIds,
    rowIndexById,
    columns,
    selectedRowIds,
    onSelectedRowIdsChange,
    onSelectionChange,
  });

  // Hit testing, zone coordinates, and scroll-into-view, read from the live DOM.
  const helpers = useGridGeometryHelpers({
    scrollRef,
    layout,
    rows,
    rowHeight,
  });
  const { scrollCellIntoView } = helpers;

  const editing = useCellEditing({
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
  });

  // The three pointer gestures. `usePointerGestures` offers each press to them in this order.
  const colResize = useColumnResize({
    enabled: resizable,
    resizeStore,
    scrollRef,
    helpers,
    onCommit: commitWidth,
  });
  const colDrag = useColumnDrag({
    gridId,
    reorderable,
    dragStore,
    scrollRef,
    layout,
    helpers,
    onColumnOrderChange: commitOrder,
  });
  const dragSel = useDragSelect({
    store,
    scrollRef,
    layout,
    rowHeight,
    helpers,
    beginEdit: editing.beginEdit,
  });

  // Must come after `useSelectionSync`, so the selection is reconciled before the handle can be
  // called from a parent's layout effect.
  useFocusCellHandle(ref, {
    loading,
    columns,
    rowIndexById,
    store,
    editStore,
    scrollRef,
    scrollCellIntoView,
    isGestureActive: () =>
      colResize.isActive() || colDrag.isActive() || dragSel.isActive(),
  });

  const { scrollerHandlers, cancelGestures, isPointerDown } =
    usePointerGestures({
      scrollRef,
      loading,
      colResize,
      colDrag,
      dragSel,
      rowIds,
      columns,
      columnOrder,
      columnWidths,
      resizable,
      reorderable,
      rowHeight,
    });

  const keyboard = useGridKeyboard({
    store,
    editStore,
    layout,
    beginEdit: editing.beginEdit,
    scrollCellIntoView,
  });

  // When focus enters the scroller itself (Tab or a programmatic focus, not a pointer press),
  // bring the focused cell into view, or focus the first selectable cell if there isn't one.
  const onScrollerFocus = (event: FocusEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    if (loading || rows.length === 0 || isPointerDown()) return;
    const focused = store.getSnapshot().focusedCell;
    if (focused) {
      scrollCellIntoView(focused);
      return;
    }
    const first = firstSelectableCell(geom);
    if (first) {
      store.focusCell(first);
      scrollCellIntoView(first);
    }
  };

  const onScrollerKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    dragSel.resetTouchTap();
    if (event.key === "Escape") cancelGestures();
    keyboard.onKeyDown(event);
  };

  const placed = placeColumns(layout);

  const zoneProps = {
    gridId,
    gutterW,
    rowHeight,
    totalHeight,
    vRows,
    rows,
    getRowId,
    reorderable,
    resizeEnabled: resizable,
    store,
    editStore,
    dragStore,
    pendingStore,
    resizeStore,
    geom,
    rowIndexById,
  };

  // Flex puts the right zone at the content edge, which `position: sticky; right: 0` needs.
  // Sticky zones and headers then follow the native scroll with no JavaScript synchronization.
  return (
    <div
      ref={frameRef}
      id={id}
      className={classNames("dgr-root", className)}
      data-grid-frame=""
      {...(loading ? LOADING_GUARDS : undefined)}
      // These three come after the consumer's styles because the layout breaks without them.
      style={{
        ...style,
        position: "relative",
        isolation: "isolate",
        boxSizing: "border-box",
      }}
    >
      <div
        ref={scrollRef}
        className="dgr-scroller"
        data-grid-scroller=""
        role="grid"
        aria-rowcount={rows.length + 1}
        aria-colcount={layout.columnOrder.length + (enableRowSelection ? 1 : 0)}
        aria-multiselectable="true"
        aria-describedby={`${gridId}-instructions`}
        aria-label={ariaLabel ?? (ariaLabelledBy ? undefined : "Data grid")}
        aria-labelledby={ariaLabelledBy}
        aria-busy={loading}
        inert={loading ? inertAttribute : undefined}
        tabIndex={0}
        {...scrollerHandlers}
        onFocus={onScrollerFocus}
        onKeyDown={onScrollerKeyDown}
      >
        <GridAccessibility
          gridId={gridId}
          scrollRef={scrollRef}
          store={store}
          rowIds={rowIds}
          vRows={vRows}
          renderedColumns={[
            ...placed.left,
            ...placed.center,
            ...placed.right,
          ].map((placedCol) => placedCol.col.id)}
          geom={geom}
          gutter={enableRowSelection}
        />
        <div
          className="dgr-content"
          style={{
            width: totalWidth,
            height: rowHeight + totalHeight,
          }}
        >
          {enableRowSelection && (
            <RowGutter
              gridId={gridId}
              store={store}
              vRows={vRows}
              rowIds={rowIds}
              bodyHeight={totalHeight}
              rowHeight={rowHeight}
              onSelectedRowIdsChange={selectRows}
              disabled={loading || rowSelectionReadOnly}
              readOnly={rowSelectionReadOnly}
              renderSelectionCheckbox={renderSelectionCheckbox}
              strongDivider={left.total === 0}
            />
          )}

          {/* A frozen zone renders only when it has columns. The center zone always renders,
              even at zero width. */}
          {placed.left.length > 0 && (
            <GridZone
              zone="left"
              placedCols={placed.left}
              total={left.total}
              {...zoneProps}
            />
          )}

          <GridZone
            zone="center"
            drawsClosingRightWall={placed.right.length === 0}
            placedCols={placed.center}
            total={center.total}
            {...zoneProps}
          />

          {placed.right.length > 0 && (
            <GridZone
              zone="right"
              drawsClosingRightWall
              placedCols={placed.right}
              total={right.total}
              {...zoneProps}
            />
          )}
        </div>
      </div>

      <GridStatusLayer
        hasResult={hasResult}
        rowCount={rows.length}
        loading={loading}
        rowHeight={rowHeight}
        totalWidth={totalWidth}
        loadingIndicator={loadingIndicator}
        loadingLabel={loadingLabel}
        emptyContent={emptyContent}
      />

      {/* The editor renders in a body portal to escape the scroll clip. It is the only subscriber
          to the edit store, so the windowed body never re-renders on an edit. */}
      <EditorPortal
        frameRef={frameRef}
        loading={loading}
        editStore={editStore}
        scrollRef={scrollRef}
        columns={columns}
        rows={rows}
        rowIndexById={rowIndexById}
        getRowId={getRowId}
        geom={geom}
        gutterW={gutterW}
        leftBand={leftBand}
        rightTotal={right.total}
        contentWidth={totalWidth}
        rowHeight={rowHeight}
        setDraft={editing.setDraft}
        commit={editing.commitCell}
        commitImplicit={editing.commitImplicit}
        cancel={editing.cancelEdit}
        commitAndMove={editing.commitAndMove}
        saveLabel={editorSaveLabel}
        cancelLabel={editorCancelLabel}
      />
    </div>
  );
}

// `forwardRef` works in React 18 and 19, but its type erases the row type to `unknown`. The cast
// restores inference of `T` at JSX call sites. The runtime handle doesn't depend on `T`.
export const DataGrid = forwardRef(DataGridInner) as <T>(
  props: DataGridProps<T> & RefAttributes<DataGridHandle>
) => ReactElement;
