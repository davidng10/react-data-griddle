import { describe, expect, it } from "vitest";

import { zoneLayout } from "../../internal/layout";
import { placeColumns } from "../../internal/placed-columns";

import type { Column } from "../../core/types";
import type { GridLayout } from "../../hooks/useGridLayout";

type Row = Record<string, string>;

const column = (id: string, extra: Partial<Column<Row>> = {}): Column<Row> => ({
  id,
  name: id,
  accessor: (row) => row[id],
  ...extra,
});

// One left column, three center columns of which the virtualizer renders the last two, and one
// right column. `placeColumns` reads only these fields of the layout.
function layoutOf(zones: GridLayout<Row>["zones"]): GridLayout<Row> {
  const widthOf = () => 100;
  const all = [...zones.left, ...zones.center, ...zones.right];
  const left = zoneLayout(zones.left, widthOf);
  return {
    zones,
    left,
    right: zoneLayout(zones.right, widthOf),
    centerScrollMargin: left.total,
    vCols: [1, 2].map((index) => ({
      index,
      start: left.total + index * 100,
      size: 100,
    })),
    placementMap: new Map(
      all.map((col, visualIndex) => [col.id, { visualIndex }])
    ),
  } as unknown as GridLayout<Row>;
}

describe("placeColumns", () => {
  const placed = placeColumns(
    layoutOf({
      left: [column("L0")],
      center: [column("C0"), column("C1"), column("C2")],
      right: [column("R0", { resizable: false }), column("R1")],
    })
  );

  it("places every frozen column at its zone offset", () => {
    expect(placed.left.map((p) => [p.col.id, p.x, p.width])).toEqual([
      ["L0", 0, 100],
    ]);
    expect(placed.right.map((p) => [p.col.id, p.x, p.width])).toEqual([
      ["R0", 0, 100],
      ["R1", 100, 100],
    ]);
  });

  it("places only the virtualized center columns, in zone-local x", () => {
    expect(placed.center.map((p) => [p.col.id, p.x, p.width])).toEqual([
      ["C1", 100, 100],
      ["C2", 200, 100],
    ]);
  });

  it("numbers columns in visual order across zones", () => {
    const indices = [...placed.left, ...placed.center, ...placed.right].map(
      (p) => p.columnIndex
    );
    expect(indices).toEqual([0, 2, 3, 4, 5]);
  });

  it("continues a resize handle only after a resizable column in the same zone", () => {
    expect(placed.left[0].resizeFromLeft).toBe(false);
    expect(placed.center.every((p) => p.resizeFromLeft)).toBe(true);
    // R0 opens its zone, and R1 follows the non-resizable R0.
    expect(placed.right.map((p) => p.resizeFromLeft)).toEqual([false, false]);
  });

  it("continues the last left column's handle into the first center column", () => {
    const zones = {
      left: [column("L0")],
      center: [column("C0"), column("C1"), column("C2")],
      right: [],
    };
    const layout = layoutOf(zones);
    layout.vCols = [{ index: 0, start: 100, size: 100 }] as typeof layout.vCols;
    expect(placeColumns(layout).center[0].resizeFromLeft).toBe(true);

    const fixedLeft = layoutOf({
      ...zones,
      left: [column("L0", { resizable: false })],
    });
    fixedLeft.vCols = layout.vCols;
    expect(placeColumns(fixedLeft).center[0].resizeFromLeft).toBe(false);
  });
});
