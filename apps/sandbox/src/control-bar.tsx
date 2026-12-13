import { useState } from "react";

import { ControlSlotContext } from "./control-slot";
import { LAYOUT_IDS } from "./url-state";

import type { ReactNode } from "react";
import type { LayoutId, SandboxState } from "./url-state";

export function ControlBar({
  state,
  views,
  onChange,
  onRemount,
  children,
}: {
  state: SandboxState;
  views: { id: string; label: string }[];
  onChange(state: SandboxState): void;
  onRemount(): void;
  children: ReactNode;
}) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="sandbox">
      {/* Hidden rather than unmounted, so the slot and the controls in it survive. */}
      <div className="control-bar" hidden={collapsed}>
        <label>
          View{" "}
          <select
            value={state.view}
            onChange={(event) =>
              onChange({ ...state, view: event.target.value })
            }
          >
            {views.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Layout{" "}
          <select
            value={state.layout}
            onChange={(event) =>
              onChange({ ...state, layout: event.target.value as LayoutId })
            }
          >
            {LAYOUT_IDS.map((id) => (
              <option key={id} value={id}>
                {id}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={onRemount}>
          Remount
        </button>
        <div ref={setSlot} className="control-slot" />
        <button type="button" onClick={() => setCollapsed(true)}>
          Collapse
        </button>
      </div>
      {collapsed && (
        <button
          type="button"
          className="control-bar-open"
          aria-label="Show controls"
          onClick={() => setCollapsed(false)}
        >
          ☰
        </button>
      )}
      <ControlSlotContext.Provider value={slot}>
        {children}
      </ControlSlotContext.Provider>
    </div>
  );
}
