export const EDITOR_TAB_GAP = 3;

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface EditorTabPlacement {
  /** Where the frame's top should be; differs from `frame.top` only when it had to move up. */
  frameTop: number;
  tabLeft: number;
  tabTop: number;
  placement: "below" | "above";
}

/**
 * All boxes share one coordinate space (client coordinates; `viewport` is the visual viewport).
 * The caller must first cap `frame.height` at `viewport.height - tab.height - EDITOR_TAB_GAP`;
 * a taller frame can leave the tab below the viewport.
 */
export function placeEditorTab(
  frame: Box,
  tab: { width: number; height: number },
  viewport: Box
): EditorTabPlacement {
  const viewportTop = viewport.top;
  const viewportBottom = viewport.top + viewport.height;

  let placement: "below" | "above";
  let frameTop = frame.top;
  if (
    frame.top + frame.height + EDITOR_TAB_GAP + tab.height <=
    viewportBottom
  ) {
    placement = "below";
  } else if (frame.top - EDITOR_TAB_GAP - tab.height >= viewportTop) {
    placement = "above";
  } else {
    placement = "below";
    frameTop = Math.max(
      viewportTop,
      viewportBottom - tab.height - EDITOR_TAB_GAP - frame.height
    );
  }

  const tabTop =
    placement === "below"
      ? frameTop + frame.height + EDITOR_TAB_GAP
      : frame.top - EDITOR_TAB_GAP - tab.height;

  const preferredLeft =
    tab.width <= frame.width
      ? frame.left + frame.width - tab.width
      : frame.left;
  const maxLeft = viewport.left + viewport.width - tab.width;
  const tabLeft = Math.max(viewport.left, Math.min(preferredLeft, maxLeft));

  return { frameTop, tabLeft, tabTop, placement };
}
