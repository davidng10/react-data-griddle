import { useContext, useState } from "react";
import { INITIAL_CONFIG } from "@/components/playground/config";
import { usePlaygroundGrid } from "@/components/playground/use-playground-grid";
import { DataGrid } from "data-griddle";
import { createPortal } from "react-dom";

import { ControlSlotContext } from "./control-slot";

import type {
  PlaygroundConfig,
  RowCount,
  RowsState,
} from "@/components/playground/config";

type BooleanKey = {
  [K in keyof PlaygroundConfig]: PlaygroundConfig[K] extends boolean
    ? K
    : never;
}[keyof PlaygroundConfig];

const TOGGLES: BooleanKey[] = [
  "enableRowSelection",
  "reorderable",
  "resizable",
  "frozenLeft",
  "frozenRight",
  "editableText",
  "editableSelect",
  "loading",
];

const ROWS_OPTIONS: { value: RowsState; label: string }[] = [
  { value: "rows", label: "rows" },
  { value: "empty", label: "[]" },
  { value: "null", label: "null" },
];

const ROW_COUNTS: RowCount[] = [100, 10_000, 100_000];

export function PlaygroundView() {
  const slot = useContext(ControlSlotContext);
  const [config, setConfig] = useState(INITIAL_CONFIG);
  const { gridProps, regenerateRows } = usePlaygroundGrid(config);

  const set = <K extends keyof PlaygroundConfig>(
    key: K,
    value: PlaygroundConfig[K]
  ) => setConfig((current) => ({ ...current, [key]: value }));

  const controls = (
    <>
      {TOGGLES.map((key) => (
        <label key={key}>
          <input
            type="checkbox"
            checked={config[key]}
            onChange={(event) => set(key, event.target.checked)}
          />{" "}
          {key}
        </label>
      ))}
      <label>
        Rows{" "}
        <select
          value={config.rowsState}
          onChange={(event) =>
            set("rowsState", event.target.value as RowsState)
          }
        >
          {ROWS_OPTIONS.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Row count{" "}
        <select
          value={config.rowCount}
          onChange={(event) => {
            const count = Number(event.target.value) as RowCount;
            set("rowCount", count);
            regenerateRows(count);
          }}
        >
          {ROW_COUNTS.map((count) => (
            <option key={count} value={count}>
              {count.toLocaleString("en-US")}
            </option>
          ))}
        </select>
      </label>
      <label>
        rowHeight{" "}
        <input
          type="range"
          min={24}
          max={56}
          step={4}
          value={config.rowHeight}
          onChange={(event) => set("rowHeight", Number(event.target.value))}
        />{" "}
        {config.rowHeight}px
      </label>
      <button
        type="button"
        onClick={() => {
          setConfig(INITIAL_CONFIG);
          regenerateRows(INITIAL_CONFIG.rowCount);
        }}
      >
        Reset
      </button>
    </>
  );

  return (
    <>
      <DataGrid aria-label="Employees" {...gridProps} />
      {slot && createPortal(controls, slot)}
    </>
  );
}
