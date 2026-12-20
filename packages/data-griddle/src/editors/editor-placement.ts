// Pure placement maths for the built-in editor's Cancel / Save tab. `position-editor.ts` applies
// the result to the DOM.

import { clamp } from "../internal/clamp";

/** Gap between the editor frame and its tab, in px. */
export const EDITOR_TAB_GAP = 3;

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface EditorTabPlacement {
  /** Top of the editor frame. It differs from the requested top only when the frame moved up. */
  frameTop: number;
  tabLeft: number;
  tabTop: number;
  placement: "below" | "above";
}

/** The tallest the editor frame can be while the tab still fits beside it in the viewport. */
export function maxFrameHeight(
  tabHeight: number,
  viewportHeight: number
): number {
  return Math.max(0, viewportHeight - tabHeight - EDITOR_TAB_GAP);
}

/**
 * Decide where the tab goes. In order of preference: below the frame, above the frame, then
 * below with the frame moved up far enough for the tab to fit.
 *
 * Horizontally the tab aligns with the frame's right edge, or with its left edge when the tab is
 * wider than the frame, and stays inside the viewport.
 */
export function placeEditorTab(
  frame: Box,
  tab: { width: number; height: number },
  viewport: Box
): EditorTabPlacement {
  const viewportTop = viewport.top;
  const viewportBottom = viewport.top + viewport.height;
  const frameHeight = Math.min(
    frame.height,
    maxFrameHeight(tab.height, viewport.height)
  );

  let placement: "below" | "above";
  let frameTop = frame.top;
  if (frame.top + frameHeight + EDITOR_TAB_GAP + tab.height <= viewportBottom) {
    placement = "below";
  } else if (frame.top - EDITOR_TAB_GAP - tab.height >= viewportTop) {
    placement = "above";
  } else {
    placement = "below";
    frameTop = Math.max(
      viewportTop,
      viewportBottom - tab.height - EDITOR_TAB_GAP - frameHeight
    );
  }

  const tabTop =
    placement === "below"
      ? frameTop + frameHeight + EDITOR_TAB_GAP
      : frame.top - EDITOR_TAB_GAP - tab.height;

  const preferredLeft =
    tab.width <= frame.width
      ? frame.left + frame.width - tab.width
      : frame.left;
  const maxLeft = viewport.left + viewport.width - tab.width;
  const tabLeft = clamp(preferredLeft, viewport.left, maxLeft);

  return { frameTop, tabLeft, tabTop, placement };
}
