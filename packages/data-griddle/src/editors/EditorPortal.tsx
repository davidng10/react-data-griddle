// Renders the active editor in a body portal, so virtualization can't unmount it and the scroll
// container can't clip it. The portal doesn't move with the grid, so the host is repositioned
// directly in the DOM on scroll and resize. This is the only subscriber to the edit store.

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";

import { cellToZoneRect, toWallRect } from "../core/selection/geometry";
import { activeEditCell } from "../core/store/edit-store";
import { useEditorTheme } from "../hooks/useEditorTheme";
import { cellRenderContext } from "../internal/cell-context";
import { DEFAULT_COL_WIDTH } from "../internal/constants";
import { inertAttribute } from "../internal/inert";
import { useIsomorphicLayoutEffect as useLayoutEffect } from "../internal/use-isomorphic-layout-effect";
import { FloatingTextEditor } from "./FloatingTextEditor";
import { NativeSelectEditor } from "./NativeSelectEditor";
import { positionEditor } from "./position-editor";

import type { CSSProperties, ReactNode, RefObject } from "react";
import type { Direction, GridGeometry } from "../core/selection/geometry";
import type { EditStore } from "../core/store/edit-store";
import type { CellEditContext, Column, RowId } from "../core/types";

export interface EditorPortalProps<T> {
  frameRef: RefObject<HTMLDivElement | null>;
  loading: boolean;
  editStore: EditStore;
  scrollRef: { current: HTMLDivElement | null };
  columns: readonly Column<T>[];
  rows: readonly T[];
  rowIndexById: ReadonlyMap<RowId, number>;
  getRowId: (row: T, index: number) => RowId;
  geom: GridGeometry;
  // Band sizes in px, needed to convert the active cell to viewport coordinates.
  gutterW: number;
  leftBand: number;
  rightTotal: number;
  contentWidth: number;
  rowHeight: number;
  // The editing API from `useCellEditing`. These callbacks are stable across renders.
  setDraft: (next: unknown) => void;
  /** Explicit save from inside the editor. Editors receive it as `ctx.commit`. */
  commit: () => void;
  /** Focus left the editor (blur or outside click). Discards an invalid draft. */
  commitImplicit: () => void;
  cancel: () => void;
  commitAndMove: (dir: Direction) => void;
  saveLabel: string;
  cancelLabel: string;
}

export function EditorPortal<T>(props: EditorPortalProps<T>) {
  const {
    loading,
    editStore,
    scrollRef,
    columns,
    rows,
    rowIndexById,
    getRowId,
    geom,
    gutterW,
    leftBand,
    rightTotal,
    contentWidth,
    rowHeight,
    setDraft,
    commit,
    commitImplicit,
    cancel,
    commitAndMove,
    saveLabel,
    cancelLabel,
  } = props;

  const edit = useSyncExternalStore(
    editStore.subscribe,
    editStore.getSnapshot,
    editStore.getSnapshot
  );
  const cell = activeEditCell(edit, rowIndexById);
  // Effects depend on these primitives and not on the `cell` object, so a keystroke, which
  // changes the draft but not the cell, never re-runs them.
  const rowIndex = cell?.rowIndex;
  const columnId = cell?.columnId;

  const hostRef = useRef<HTMLDivElement | null>(null);
  const actionsRef = useRef<HTMLDivElement | null>(null);
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const attachHost = useCallback((element: HTMLDivElement | null) => {
    hostRef.current = element;
    setHost(element);
  }, []);

  // A host hidden by loading has no measurable text, so the theme watcher stops. It copies the
  // theme and remeasures when the host shows again.
  useEditorTheme(props.frameRef, loading ? null : host);

  // Loading hides the host with `display: none`, which drops focus. Remember the focused editor
  // element and restore it afterwards, unless the user has moved focus somewhere else.
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const onFocus = (event: FocusEvent) => {
      if (
        event.target instanceof Node &&
        event.target !== document.body &&
        event.target !== restoreFocusRef.current &&
        !hostRef.current?.contains(event.target)
      ) {
        restoreFocusRef.current = null;
      }
    };
    document.addEventListener("focusin", onFocus);
    return () => document.removeEventListener("focusin", onFocus);
  }, []);
  useLayoutEffect(() => {
    const target = restoreFocusRef.current;
    if (
      !loading &&
      target &&
      hostRef.current?.contains(target) &&
      document.activeElement === document.body
    ) {
      target.focus({ preventScroll: true });
    }
  }, [loading, rowIndex]);

  // Position the host before paint, so it never flashes at the top-left corner, and again
  // whenever anything that affects its position changes.
  useLayoutEffect(() => {
    if (loading || rowIndex == null || columnId == null) return;
    const scroller = scrollRef.current;
    if (!scroller) return;

    const place = () => {
      if (!hostRef.current) return;
      positionEditor({
        host: hostRef.current,
        actions: actionsRef.current,
        scroller,
        cell: { rowIndex, columnId },
        geom,
        bands: { gutterW, leftBand, rightTotal, contentWidth },
      });
    };
    place();

    // At most one reposition per frame.
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        place();
      });
    };
    scroller.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, true);
    window.visualViewport?.addEventListener("resize", schedule);
    window.visualViewport?.addEventListener("scroll", schedule);
    const observer = new ResizeObserver(schedule);
    if (hostRef.current) observer.observe(hostRef.current);
    if (actionsRef.current) observer.observe(actionsRef.current);
    observer.observe(scroller);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      scroller.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, true);
      window.visualViewport?.removeEventListener("resize", schedule);
      window.visualViewport?.removeEventListener("scroll", schedule);
      observer.disconnect();
    };
  }, [
    loading,
    rowIndex,
    columnId,
    geom,
    gutterW,
    leftBand,
    rightTotal,
    contentWidth,
    scrollRef,
  ]);

  // A press outside the host saves the edit, as an implicit commit. The listener runs in the
  // capture phase, before grid selection sees the press. A custom editor's popup must render
  // inside the host, or a press on it counts as an outside click.
  const commitImplicitRef = useRef(commitImplicit);
  useEffect(() => {
    commitImplicitRef.current = commitImplicit;
  });
  useEffect(() => {
    if (loading || rowIndex == null || columnId == null) return;
    const onPointerDown = (event: PointerEvent) => {
      const host = hostRef.current;
      if (host && event.target instanceof Node && !host.contains(event.target))
        commitImplicitRef.current();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () =>
      document.removeEventListener("pointerdown", onPointerDown, true);
  }, [loading, rowIndex, columnId]);

  if (edit.status === "idle") return null;
  if (typeof document === "undefined") return null;

  const column = columns.find((c) => c.id === edit.cell.columnId);
  const row = cell == null ? undefined : rows[cell.rowIndex];
  if (!column || row == null || !cell) {
    // The edited row or column is gone. The draft is kept in case it comes back.
    if (loading) return null;
    return (
      <div className="dgr-draft-notice" role="status">
        <span>
          The edited cell is unavailable. Your draft is preserved until it
          returns.
        </span>
        <button className="dgr-draft-discard" type="button" onClick={cancel}>
          Discard draft
        </button>
      </div>
    );
  }

  const isCustom = column.renderEditor != null;
  const width = geom.placement(cell.columnId)?.width ?? DEFAULT_COL_WIDTH;
  const ctx: CellEditContext<T> = {
    ...cellRenderContext({
      row,
      rowId: getRowId(row, cell.rowIndex),
      rowIndex: cell.rowIndex,
      column,
      width,
      height: rowHeight,
    }),
    draft: edit.draft,
    setDraft,
    commit,
    cancel,
    status: edit.status,
    error: edit.status === "error" ? edit.error : undefined,
  };

  const label = `${column.name}, row ${cell.rowIndex + 1}`;
  let content: ReactNode;
  if (column.renderEditor) {
    content = column.renderEditor(ctx);
  } else if (column.type === "select") {
    content = (
      <NativeSelectEditor
        label={label}
        api={ctx}
        options={column.options ?? []}
        onEscape={cancel}
      />
    );
  } else {
    content = (
      <FloatingTextEditor
        label={label}
        api={ctx}
        width={width}
        rowHeight={rowHeight}
        onEnter={() => commitAndMove("down")}
        onTab={(backward) => commitAndMove(backward ? "left" : "right")}
        onEscape={cancel}
      />
    );
  }

  // Built-in editors are framed on the cell's wall rectangle. A custom editor sizes itself.
  const zoneRect = isCustom ? null : cellToZoneRect(cell, geom);
  const frame = zoneRect && toWallRect(zoneRect, geom);
  const hostStyle = {
    display: loading ? "none" : undefined,
    ...(!isCustom && {
      width: frame?.width,
      "--dgr-editor-row-height": `${rowHeight}px`,
    }),
  } as CSSProperties;

  return createPortal(
    <div
      className="dgr-editor-host"
      ref={attachHost}
      onBlur={(event) => {
        // A built-in editor saves when focus leaves the host. A custom editor is saved only by
        // a press outside it.
        if (isCustom || loading) return;
        if (
          event.relatedTarget instanceof Node &&
          event.currentTarget.contains(event.relatedTarget)
        )
          return;
        commitImplicit();
      }}
      onFocusCapture={(event) => {
        restoreFocusRef.current = event.target as HTMLElement;
      }}
      style={hostStyle}
      inert={loading ? inertAttribute : undefined}
      aria-hidden={loading || undefined}
      data-default-editor={!isCustom || undefined}
      data-editing=""
      data-invalid={edit.status === "error" ? "" : undefined}
    >
      {isCustom ? content : <div className="dgr-editor-scroll">{content}</div>}
      {!isCustom && (
        // Preventing the default on pointerdown keeps focus in the editor's input while a
        // button is pressed.
        <div
          className="dgr-editor-actions"
          ref={actionsRef}
          onPointerDown={(event) => event.preventDefault()}
        >
          <button type="button" className="dgr-editor-cancel" onClick={cancel}>
            {cancelLabel}
          </button>
          <button type="button" className="dgr-editor-save" onClick={commit}>
            {saveLabel}
          </button>
        </div>
      )}
    </div>,
    document.body
  );
}
