// Places the editor host over its cell. The host lives in a body portal, so it doesn't move with
// the grid and has to be positioned in viewport coordinates.

import {
  cellViewportRect,
  cellWallViewportRect,
  rightBandStart,
} from "../core/selection/geometry";
import { clamp } from "../internal/clamp";
import {
  EDITOR_TAB_GAP,
  maxFrameHeight,
  placeEditorTab,
} from "./editor-placement";

import type { GridGeometry, ViewportInfo } from "../core/selection/geometry";
import type { CellCoord } from "../core/types";

/** Sizes of the grid's pinned bands and content, in px. */
export interface EditorBands {
  gutterW: number;
  leftBand: number;
  rightTotal: number;
  contentWidth: number;
}

function ifDisplayed(element: HTMLElement | null): HTMLElement | null {
  return element && getComputedStyle(element).display !== "none"
    ? element
    : null;
}

/** The area of the page the user can see, which shrinks when a mobile keyboard opens. */
function visibleViewport() {
  const viewport = window.visualViewport;
  return {
    left: viewport?.offsetLeft ?? 0,
    top: viewport?.offsetTop ?? 0,
    width: viewport?.width ?? window.innerWidth,
    height: viewport?.height ?? window.innerHeight,
  };
}

/**
 * Move the editor host over `cell`, and its Cancel / Save tab beside it.
 *
 * The host stays visible while its cell scrolls: it stops at the edge of the unpinned part of the
 * grid and never slides under the sticky header or a frozen band. It is also kept inside the
 * visible viewport.
 *
 * @param actions The Cancel / Save tab of a built-in editor. The stylesheet shows it only on
 * coarse pointers. When it is hidden, no space is reserved for it.
 */
export function positionEditor(args: {
  host: HTMLElement;
  actions: HTMLElement | null;
  scroller: HTMLElement;
  cell: CellCoord;
  geom: GridGeometry;
  bands: EditorBands;
}): void {
  const { host, actions, scroller, cell, geom, bands } = args;
  const origin = scroller.getBoundingClientRect();
  const view: ViewportInfo = {
    scrollLeft: scroller.scrollLeft,
    scrollTop: scroller.scrollTop,
    clientWidth: scroller.clientWidth,
    clientHeight: scroller.clientHeight,
    ...bands,
  };
  // Built-in editors are framed on the cell's wall rectangle. Custom editors get the cell's box.
  const rect = host.hasAttribute("data-default-editor")
    ? cellWallViewportRect(cell, geom, view)
    : cellViewportRect(cell, geom, view);
  if (!rect) {
    host.style.visibility = "hidden"; // The column is unknown.
    return;
  }

  // Keep the editor inside the unpinned part of the grid. These clamps do nothing while the cell
  // is fully on screen. `rect.height` is the row height, which is also the header height, so it
  // is the top inset.
  const y = clamp(
    rect.y,
    rect.height,
    Math.max(rect.height, view.clientHeight - rect.height)
  );
  // Frozen columns are already pinned to their band, so only the center zone clamps on x.
  const rightStart = rightBandStart(
    view.clientWidth,
    view.contentWidth,
    view.rightTotal
  );
  const x =
    geom.placement(cell.columnId)?.zone === "center"
      ? clamp(
          rect.x,
          view.leftBand,
          Math.max(view.leftBand, rightStart - rect.width)
        )
      : rect.x;
  host.style.visibility = "visible";

  // Cap the host to the visible viewport before measuring it, leaving room for the tab.
  const viewport = visibleViewport();
  const tab = ifDisplayed(actions);
  const tabRect = tab?.getBoundingClientRect();
  const tabSize = {
    width: tabRect?.width ?? 0,
    height: tabRect?.height ?? 0,
  };
  const frameMaxHeight = tab
    ? maxFrameHeight(tabSize.height, viewport.height)
    : viewport.height;
  host.style.maxWidth = `${viewport.width}px`;
  host.style.maxHeight = `${frameMaxHeight}px`;
  const hostWidth = Math.min(
    host.getBoundingClientRect().width || rect.width,
    viewport.width
  );
  const hostHeight = Math.min(
    host.getBoundingClientRect().height || rect.height,
    frameMaxHeight
  );
  const left = clamp(
    origin.left + x,
    viewport.left,
    viewport.left + viewport.width - hostWidth
  );
  const top = clamp(
    origin.top + y,
    viewport.top,
    viewport.top + viewport.height - hostHeight
  );
  if (!tab) {
    host.style.transform = `translate(${left}px, ${top}px)`;
    return;
  }

  // The tab is an absolutely positioned child of the host, so its offsets are relative to the
  // host's padding box.
  const { frameTop, tabLeft, placement } = placeEditorTab(
    { left, top, width: hostWidth, height: hostHeight },
    tabSize,
    viewport
  );
  host.style.transform = `translate(${left}px, ${frameTop}px)`;
  tab.style.left = `${tabLeft - left - host.clientLeft}px`;
  const hostStyle = getComputedStyle(host);
  if (placement === "below") {
    const border = parseFloat(hostStyle.borderBottomWidth) || 0;
    tab.style.top = `calc(100% + ${EDITOR_TAB_GAP + border}px)`;
    tab.style.bottom = "auto";
  } else {
    const border = parseFloat(hostStyle.borderTopWidth) || 0;
    tab.style.bottom = `calc(100% + ${EDITOR_TAB_GAP + border}px)`;
    tab.style.top = "auto";
  }
  tab.dataset.placement = placement;
}
