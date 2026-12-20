import { Fragment, memo, useSyncExternalStore } from "react";

import {
  cellToZoneRect,
  rangeFillRects,
  rangeToZoneRects,
  toWallRect,
} from "../core/selection/geometry";
import { sameCell } from "../core/types/ids";

import type { GridGeometry, Zone } from "../core/selection/geometry";
import type { EditStore } from "../core/store/edit-store";
import type { GridStore } from "../core/store/grid-store";

// The selection layer for one zone. It subscribes to the store, so a focus or drag change
// re-renders only this component and never the body. It draws the part of the range and the focus
// ring that falls in its zone, in the zone-local coordinates the cells use. Its props don't
// change on scroll, so `memo` keeps it from re-rendering then.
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

  const range = selection.range;
  const spansMultipleCells =
    range != null && !sameCell(range.anchor, range.focus);
  const rangeRects = spansMultipleCells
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
  // While a cell is being edited, the editor is the focus indicator. The focus ring is hidden so
  // it doesn't show behind a custom editor's rounded corners or transparent edges.
  const editingCell = edit.status === "idle" ? null : edit.cell;
  const isEditingFocused = fc != null && sameCell(editingCell, fc);
  const focus = isEditingFocused ? null : active;

  if (rangeRects.length === 0 && !focus) return null;

  // No z-index is set. The overlay comes after the cells in the tree, so it paints above them.
  // It stays below the sticky header (z-index 1) and, in the center zone, below the frozen zones
  // (z-index 2).
  return (
    <div className="dgr-overlay">
      {rangeRects.map((r, i) => (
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
          data-in-range={spansMultipleCells ? "" : undefined}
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
