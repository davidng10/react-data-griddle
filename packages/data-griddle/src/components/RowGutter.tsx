import { useCallback, useMemo, useRef, useSyncExternalStore } from "react";

import { gridCellId } from "../internal/accessibility";
import { GUTTER_WIDTH } from "../internal/constants";
import { useIsomorphicLayoutEffect as useLayoutEffect } from "../internal/use-isomorphic-layout-effect";

import type { VirtualItem } from "@tanstack/react-virtual";
import type { GridStore } from "../core/store/grid-store";
import type {
  DataGridProps,
  RowId,
  SelectionCheckboxProps,
} from "../core/types";

// The row-selection gutter, pinned at the far left. It subscribes to the store for the set of
// selected rows, so a click re-renders only this component and never the body. It also re-renders
// on scroll, because its windowed rows change, but that is a few dozen checkboxes.
export function RowGutter(props: {
  gridId: string;
  store: GridStore;
  vRows: VirtualItem[];
  /** Every row id, in row order. */
  rowIds: readonly RowId[];
  bodyHeight: number;
  rowHeight: number;
  onSelectedRowIdsChange: (rowIds: ReadonlySet<RowId>) => void;
  disabled: boolean;
  readOnly: boolean;
  renderSelectionCheckbox?: DataGridProps<unknown>["renderSelectionCheckbox"];
  strongDivider: boolean;
}) {
  const {
    store,
    vRows,
    rowIds,
    bodyHeight,
    rowHeight,
    onSelectedRowIdsChange,
    disabled,
    readOnly,
    renderSelectionCheckbox,
    strongDivider,
  } = props;
  const getSelectedRows = useCallback(
    () => store.getSnapshot().selectedRows,
    [store]
  );
  const selectedRows = useSyncExternalStore(
    store.subscribe,
    getSelectedRows,
    getSelectedRows
  );
  // Memoized so that scroll, focus, and range updates don't rescan every row.
  const selectedCount = useMemo(
    () => rowIds.filter((id) => selectedRows.has(id)).length,
    [rowIds, selectedRows]
  );
  const rowCount = rowIds.length;
  const allChecked = rowCount > 0 && selectedCount === rowCount;
  const someChecked = selectedCount > 0 && !allChecked;

  // A custom control may keep an old `onChange`. Every toggle therefore goes through this ref,
  // which acts on the latest committed props and store snapshot. That covers loading and
  // read-only transitions and rows that have been removed. With no row id it toggles every row.
  const toggleRef = useRef<(rowId?: RowId) => void>(() => {});
  useLayoutEffect(() => {
    toggleRef.current = (rowId) => {
      if (disabled || readOnly || rowIds.length === 0) return;
      const next = new Set(store.getSnapshot().selectedRows);
      if (rowId !== undefined) {
        if (!rowIds.includes(rowId)) return;
        if (next.has(rowId)) next.delete(rowId);
        else next.add(rowId);
      } else if (rowIds.some((id) => next.has(id))) {
        for (const id of rowIds) next.delete(id);
      } else {
        for (const id of rowIds) next.add(id);
      }
      onSelectedRowIdsChange(next);
    };
    return () => {
      toggleRef.current = () => {};
    };
  }, [disabled, readOnly, rowIds, store, onSelectedRowIdsChange]);
  const toggle = useMemo(() => (rowId?: RowId) => toggleRef.current(rowId), []);

  return (
    <div
      className="dgr-row-gutter"
      onKeyDown={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
      data-divider={strongDivider || undefined}
      style={{ flex: `0 0 ${GUTTER_WIDTH}px` }}
    >
      <div
        className="dgr-gutter-header"
        role="columnheader"
        aria-colindex={1}
        id={gridCellId(props.gridId, null, null)}
        style={{ height: rowHeight }}
      >
        <SelectionCheckbox
          render={renderSelectionCheckbox}
          controlProps={{
            kind: "all",
            "aria-label": "Select all rows",
            disabled: disabled || rowCount === 0,
            readOnly,
            checked: allChecked,
            indeterminate: someChecked,
            onChange: () => toggle(),
          }}
        />
      </div>
      <div className="dgr-body" style={{ height: bodyHeight }}>
        {vRows.map((vr) => {
          const rowId = rowIds[vr.index];
          return (
            <div
              className="dgr-gutter-cell"
              role="gridcell"
              aria-colindex={1}
              aria-rowindex={vr.index + 2}
              id={gridCellId(props.gridId, rowId, null)}
              key={vr.key}
              style={{
                width: GUTTER_WIDTH,
                height: vr.size,
                transform: `translateY(${vr.start}px)`,
              }}
            >
              <SelectionCheckbox
                render={renderSelectionCheckbox}
                controlProps={{
                  kind: "row",
                  rowId,
                  rowIndex: vr.index,
                  "aria-label": `Select row ${vr.index + 1}`,
                  disabled,
                  readOnly,
                  checked: selectedRows.has(rowId),
                  indeterminate: false,
                  onChange: () => toggle(rowId),
                }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

function defaultCheckbox(props: SelectionCheckboxProps) {
  return (
    <label className="dgr-checkbox-target">
      <input
        className="dgr-checkbox"
        type="checkbox"
        aria-label={props["aria-label"]}
        aria-readonly={props.readOnly}
        disabled={props.disabled}
        checked={props.checked}
        ref={(element) => {
          if (element) element.indeterminate = props.indeterminate;
        }}
        onChange={props.onChange}
      />
    </label>
  );
}

// Calls the consumer's render callback from a leaf component. `onChange` is for events only: the
// grid never calls it while rendering.
function SelectionCheckbox({
  render,
  controlProps,
}: {
  render: DataGridProps<unknown>["renderSelectionCheckbox"];
  controlProps: SelectionCheckboxProps;
}) {
  return (render ?? defaultCheckbox)(controlProps);
}
