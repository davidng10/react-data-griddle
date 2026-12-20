import { useState } from "react";

import { ControlSlotContext } from "./control-slot";
import { LAYOUT_IDS } from "./url-state";

import type { ReactNode } from "react";
import type { LayoutId, Theme } from "./url-state";

export function ControlBar({
  layout,
  onLayoutChange,
  theme,
  onThemeChange,
  onRemount,
  children,
}: {
  layout: LayoutId;
  onLayoutChange(layout: LayoutId): void;
  theme: Theme;
  onThemeChange(theme: Theme): void;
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
          Layout{" "}
          <select
            value={layout}
            onChange={(event) => onLayoutChange(event.target.value as LayoutId)}
          >
            {LAYOUT_IDS.map((id) => (
              <option key={id} value={id}>
                {id}
              </option>
            ))}
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={theme === "dark"}
            onChange={(event) =>
              onThemeChange(event.target.checked ? "dark" : "light")
            }
          />{" "}
          Dark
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
