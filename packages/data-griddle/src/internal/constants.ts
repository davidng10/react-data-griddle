// Shared layout, visual, and gesture defaults. Distances are CSS pixels and durations are
// milliseconds.

export const DEFAULT_ROW_HEIGHT = 32;
export const DEFAULT_COL_WIDTH = 140;
export const GUTTER_WIDTH = 40;
export const DEFAULT_OVERSCAN_COLS = 2;
export const DEFAULT_OVERSCAN_ROWS = 6;

// Auto-scroll while dragging near a viewport edge: the band that triggers it and the distance
// scrolled per frame.
export const EDGE_ZONE = 48;
export const EDGE_SPEED = 22;

// Movement that turns a header press into a column drag, so a plain click doesn't reorder.
export const DRAG_THRESHOLD = 4;

// Resize hit area on fine pointers, and the narrowest a column can get.
export const RESIZE_HANDLE_WIDTH = 5;
export const MIN_COL_WIDTH = 48;

// A touch that stays within TOUCH_SLOP for TOUCH_HOLD_MS becomes a hold (range selection on a
// cell, reorder on a header). Moving further first leaves the touch to native scrolling.
export const TOUCH_HOLD_MS = 500;
export const TOUCH_SLOP = 8;

// Two taps on the same cell count as a double tap within this time and distance.
export const DOUBLE_TAP_MS = 300;
export const DOUBLE_TAP_SLOP = 24;
