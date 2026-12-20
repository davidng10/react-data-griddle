import { useState } from "react";

import { DataGrid } from "../../packages/data-griddle/src/index";

import type { Column } from "../../packages/data-griddle/src/index";

type Row = {
  id: number;
  name: string;
  city: string;
  team: string;
  notes: string;
  status: string;
};

const params = new URLSearchParams(location.search);
const num = (key: string, fallback: number) => {
  const value = Number(params.get(key));
  return params.has(key) && Number.isFinite(value) ? value : fallback;
};

// One font (Liberation Sans has Arial's metrics) with its 13px text box forced to 15px or 16px.
const TEXT_BOX_FONTS = [15, 16]
  .map(
    (height) => `@font-face {
      font-family: "Box ${height}";
      src: local("Arial"), local("Liberation Sans");
      ascent-override: ${(12 / 13) * 100}%;
      descent-override: ${((height - 12) / 13) * 100}%;
      line-gap-override: 0%;
    }`
  )
  .join("\n");

export default function GridPolish() {
  const rowCount = num("rows", 5);
  const w = num("w", 900);
  const h = num("h", 400);
  const rowHeight = num("rh", 32);
  const frozen = params.get("frozen") === "1";
  const gutter = params.get("gutter") === "1";
  const select = params.get("select") === "1";
  const textBox = params.get("textbox");

  const [rows, setRows] = useState<Row[]>(() =>
    Array.from({ length: rowCount }, (_, i) => ({
      id: i + 1,
      name: `Name ${i + 1}`,
      city: `City ${i + 1}`,
      team: "Team",
      notes: `Notes ${i + 1}`,
      status: "Open",
    }))
  );
  const field = (id: keyof Row, name: string, width: number): Column<Row> => ({
    id,
    name,
    width,
    editable: true,
    accessor: (r) => r[id],
  });
  const columns: Column<Row>[] = [
    {
      ...field("id", "id", 60),
      frozen: frozen ? "left" : undefined,
      validate: (value) => (String(value ?? "") === "" ? "Required" : null),
    },
    field("name", "name", 160),
    field("city", "city", 120),
    select
      ? {
          ...field("team", "team", num("tw", 140)),
          type: "select",
          options: ["Design", "Team", "Research", "Nobody"].map((value) => ({
            label: value,
            value,
          })),
          validate: (value) => (value === "Nobody" ? "Pick a team" : null),
        }
      : field("team", "team", num("tw", 140)),
    field("notes", "notes", 160),
    { ...field("status", "status", 100), frozen: frozen ? "right" : undefined },
  ];

  return (
    <div style={{ padding: "24px" }}>
      <style>{"button{background:transparent;border:0;padding:0}"}</style>
      <style>{TEXT_BOX_FONTS}</style>
      <DataGrid
        aria-label="Polish"
        rows={rows}
        columns={columns}
        getRowId={(r) => r.id}
        rowHeight={rowHeight}
        enableRowSelection={gutter}
        onCellCommit={async ({ rowId, columnId, nextValue }) => {
          setRows((prev) =>
            prev.map((r) =>
              r.id === rowId ? { ...r, [columnId]: nextValue } : r
            )
          );
        }}
        style={
          {
            width: w,
            height: h,
            "--dgr-cell-border-color": "#ff00ff",
            "--dgr-header-border-color": "#00ffff",
            ...(textBox && { "--dgr-font-family": `"Box ${textBox}"` }),
          } as React.CSSProperties
        }
      />
    </div>
  );
}
