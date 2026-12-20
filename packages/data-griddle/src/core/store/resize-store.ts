// Stores the active resize guide position. Only `ResizeOverlay` subscribes; width calculation and
// commit behavior live in the resize gesture hook.

import type { Zone } from "../selection/geometry";
import type { ColumnId } from "../types/ids";

export type ResizeState =
  | { status: "idle" }
  | {
      status: "resizing";
      /** The column whose right edge is being dragged. */
      columnId: ColumnId;
      /** The column's zone. Only this zone's overlay draws the guide line. */
      zone: Zone;
      /** Zone-local x of the prospective right edge (the guide line). */
      indicatorX: number;
    };

const IDLE: ResizeState = { status: "idle" };

export interface ResizeStore {
  getSnapshot: () => ResizeState;
  subscribe: (listener: () => void) => () => void;

  /** Begin a resize (called on pointerdown over a column's resize handle). */
  start: (args: { columnId: ColumnId; zone: Zone; indicatorX: number }) => void;
  /**
   * Move the guide line as the pointer moves. Does nothing while idle. An unchanged indicator
   * skips the update, so the overlay doesn't re-render.
   */
  setIndicator: (indicatorX: number) => void;
  /** End the resize, on a commit or a cancel. */
  end: () => void;
}

export function createResizeStore(): ResizeStore {
  let state: ResizeState = IDLE;
  const listeners = new Set<() => void>();

  const set = (next: ResizeState) => {
    state = next;
    for (const listener of listeners) listener();
  };

  return {
    getSnapshot: () => state,

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    start({ columnId, zone, indicatorX }) {
      set({ status: "resizing", columnId, zone, indicatorX });
    },

    setIndicator(indicatorX) {
      if (state.status !== "resizing") return;
      if (state.indicatorX === indicatorX) return;
      set({ ...state, indicatorX });
    },

    end() {
      if (state.status !== "idle") set(IDLE);
    },
  };
}
