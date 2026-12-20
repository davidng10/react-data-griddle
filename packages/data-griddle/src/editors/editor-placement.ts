export const EDITOR_TAB_GAP = 3;

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface EditorTabPlacement {
  frameTop: number;
  tabLeft: number;
  tabTop: number;
  placement: "below" | "above";
}

export function maxFrameHeight(
  tabHeight: number,
  viewportHeight: number
): number {
  return Math.max(0, viewportHeight - tabHeight - EDITOR_TAB_GAP);
}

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
  const tabLeft = Math.max(viewport.left, Math.min(preferredLeft, maxLeft));

  return { frameTop, tabLeft, tabTop, placement };
}
