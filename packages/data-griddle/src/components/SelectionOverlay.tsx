import { Fragment, memo, useSyncExternalStore } from "react";

import {
  cellToZoneRect,
  rangeFillRects,
  rangeToZoneRects,
  toWallRect,
} from "../core/selection/geometry";

import type { GridGeometry, Zone } from "../core/selection/geometry";
import type { EditStore } from "../core/store/edit-store";
import type { GridStore } from "../core/store/grid-store";

// The selection layer for ONE zone. Subscribes to the store (so only this leaf re-renders on a
// focus/drag change, never the body) and draws the slice of the range + focus that falls in its
// zone, in zone-local coords (the same coords the cells use). `memo` keeps it off the scroll hot
// path — props are stable across scroll, so it only re-renders when the selection itself changes.
export const SelectionOverlay = memo(function SelectionOverlay(props: {
  zone: Zone;
  store: GridStore;
  editStore: EditStore;
  geom: GridGeometry;
}) {
  const { zone, store, editStore, geom } = props;
  const selection = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot
  );
  const edit = useSyncExternalStore(
    editStore.subscribe,
    editStore.getSnapshot,
    editStore.getSnapshot
  );

  // A one-cell range is drawn like a single selected cell: the ring alone.
  const range = selection.range;
  const isRange =
    range != null &&
    (range.anchor.rowIndex !== range.focus.rowIndex ||
      range.anchor.columnId !== range.focus.columnId);
  const rangeRects = isRange
    ? rangeToZoneRects(range, geom)
        .filter((r) => r.zone === zone)
        .map((r) => toWallRect(r, geom))
    : [];
  const fc = selection.focusedCell;
  const activeRect = fc ? cellToZoneRect(fc, geom) : null;
  const active =
    activeRect && activeRect.zone === zone
      ? toWallRect(activeRect, geom)
      : null;
  // While a cell is being edited, the editor IS the focus indicator — suppress the focus outline so
  // it doesn't peek out behind a custom editor's rounded corners / transparent edges.
  const editingCell = edit.status === "idle" ? null : edit.cell;
  const isEditingFocused =
    fc != null &&
    editingCell != null &&
    editingCell.rowIndex === fc.rowIndex &&
    editingCell.columnId === fc.columnId;
  const focus = isEditingFocused ? null : active;

  if (rangeRects.length === 0 && !focus) return null;

  // No z-index: rendered after the cells, so it paints above them by tree order while staying
  // below the sticky header (z1) and — for the center — below the frozen zones (z2).
  return (
    <div className="dgr-overlay">
      {rangeRects.map((r, i) => (
        // Spreadsheet style: the tint skips the active cell's interior, then one outline on top.
        <Fragment key={i}>
          {rangeFillRects(r, active).map((f, j) => (
            <div
              className="dgr-selection-fill"
              key={j}
              style={{
                width: f.width,
                height: f.height,
                transform: `translate(${f.x}px, ${f.y}px)`,
              }}
            />
          ))}
          <div
            className="dgr-selection-range"
            style={{
              width: r.width,
              height: r.height,
              transform: `translate(${r.x}px, ${r.y}px)`,
            }}
          />
        </Fragment>
      ))}
      {focus && (
        <div
          className="dgr-focus-ring"
          // Inside a range the active cell is marked by the missing tint; the ring stays in the
          // DOM so forced-colours mode can still draw it.
          data-in-range={isRange ? "" : undefined}
          style={{
            width: focus.width,
            height: focus.height,
            transform: `translate(${focus.x}px, ${focus.y}px)`,
          }}
        />
      )}
    </div>
  );
});
