import { describe, expect, it, vi } from "vitest";

import "@testing-library/jest-dom/vitest";

import { act, fireEvent, render, screen } from "@testing-library/react";

import { DataGrid } from "../data-grid";

import type { Column } from "../core/types";
import type { DataGridProps } from "../data-grid";

// Overlay geometry on the cell wall rectangle (jsdom). Header is y∈[0, 32), row r is
// y∈[32 + 32r, …), columns are 100px wide, and the row gutter is 40px wide.

interface Row {
  id: number;
  v: string;
}
const ROWS: Row[] = Array.from({ length: 50 }, (_, i) => ({
  id: i,
  v: `r${i}`,
}));

const cols = (): Column<Row>[] =>
  ["c0", "c1", "c2", "c3"].map((id) => ({
    id,
    name: id.toUpperCase(),
    width: 100,
    accessor: (r: Row) => r.v,
    editable: true,
  }));

function renderGrid(props: Partial<DataGridProps<Row>> = {}) {
  const result = render(
    <DataGrid rows={ROWS} columns={cols()} getRowId={(r) => r.id} {...props} />
  );
  const scroller =
    result.container.querySelector<HTMLElement>('[tabindex="0"]');
  if (!scroller) throw new Error("scroll container not found");
  return { ...result, scroller };
}

const down = (el: HTMLElement, x: number, y: number) =>
  fireEvent.pointerDown(el, {
    clientX: x,
    clientY: y,
    button: 0,
    pointerId: 1,
  });
const move = (el: HTMLElement, x: number, y: number) =>
  fireEvent.pointerMove(el, { clientX: x, clientY: y, pointerId: 1 });
const up = (el: HTMLElement, x: number, y: number) =>
  fireEvent.pointerUp(el, { clientX: x, clientY: y, pointerId: 1 });
const click = (el: HTMLElement, x: number, y: number) => {
  down(el, x, y);
  up(el, x, y);
};

const ring = (c: HTMLElement) =>
  c.querySelector<HTMLElement>(".dgr-focus-ring")!;

describe("overlays on the cell wall rectangle", () => {
  it("stretches the outline over the far walls of an inner cell", () => {
    const { container, scroller } = renderGrid();
    click(scroller, 150, 80); // c1, row 1
    expect(ring(container)).toHaveStyle({
      width: "101px",
      height: "33px",
      transform: "translate(100px, 32px)",
    });
  });

  it("keeps the outline inside the last column and the last row", () => {
    const { container, scroller } = renderGrid({ rows: ROWS.slice(0, 3) });
    click(scroller, 350, 112); // c3, row 2
    expect(ring(container)).toHaveStyle({
      width: "100px",
      height: "32px",
      transform: "translate(300px, 64px)",
    });
  });

  it("starts one pixel in beside the row gutter", () => {
    const { container, scroller } = renderGrid({ enableRowSelection: true });
    click(scroller, 90, 48); // gutter 40 + c0
    expect(ring(container)).toHaveStyle({
      width: "100px",
      transform: "translate(1px, 0px)",
    });
  });

  it("puts the range on the same walls", () => {
    const { container, scroller } = renderGrid();
    down(scroller, 50, 48);
    move(scroller, 250, 112);
    up(scroller, 250, 112); // c0 r0 → c2 r2
    expect(container.querySelector(".dgr-selection-range")).toHaveStyle({
      width: "301px",
      height: "97px",
      transform: "translate(0px, 0px)",
    });
  });

  it("draws a pending value under the outline and a failed commit over it", async () => {
    let reject!: (error: Error) => void;
    const onCellCommit = vi.fn(() => new Promise<void>((_, r) => (reject = r)));
    const { container, scroller } = renderGrid({ onCellCommit });
    click(scroller, 150, 80);
    click(scroller, 150, 80); // second click opens the editor
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "next" },
    });
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    const pending = container.querySelector<HTMLElement>(".dgr-pending-cell")!;
    expect(pending).toHaveStyle({
      width: "100px",
      transform: "translate(100px, 32px)",
    });
    expect(
      pending.compareDocumentPosition(ring(container)) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    await act(async () => reject(new Error("no")));
    const flash = container.querySelector<HTMLElement>(".dgr-error-cell")!;
    expect(flash).toHaveStyle({ width: "101px", height: "33px" });
    expect(
      ring(container).compareDocumentPosition(flash) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });
});

describe("closing wall marker", () => {
  it("marks the zone that closes the grid's right side", () => {
    const plain = renderGrid();
    expect(
      plain.container.querySelector('[data-zone="center"]')
    ).toHaveAttribute("data-closing-wall");
    plain.unmount();
    const frozen = renderGrid({
      columns: [
        ...cols(),
        {
          id: "R0",
          name: "R0",
          width: 100,
          frozen: "right",
          accessor: (r: Row) => r.v,
        },
      ],
    });
    expect(
      frozen.container.querySelector('[data-zone="right"]')
    ).toHaveAttribute("data-closing-wall");
    expect(
      frozen.container.querySelector('[data-zone="center"]')
    ).not.toHaveAttribute("data-closing-wall");
  });
});
