import { describe, expect, it } from "vitest";

import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen } from "@testing-library/react";

import { DataGrid } from "../data-grid";

import type { Column } from "../core/types";
import type { DataGridProps } from "../data-grid";

// The built-in editor's frame (jsdom). Header is y∈[0, 32), row r is y∈[32 + 32r, …) and
// columns are 100px wide.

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

const click = (el: HTMLElement, x: number, y: number) => {
  fireEvent.pointerDown(el, {
    clientX: x,
    clientY: y,
    button: 0,
    pointerId: 1,
  });
  fireEvent.pointerUp(el, { clientX: x, clientY: y, pointerId: 1 });
};

const open = (scroller: HTMLElement) => {
  click(scroller, 150, 80);
  click(scroller, 150, 80);
  return screen.getByRole("textbox") as HTMLTextAreaElement;
};

describe("built-in editor frame", () => {
  it("sizes the built-in editor to the cell's walls", () => {
    const { scroller } = renderGrid();
    const input = open(scroller); // c1, row 1
    const host = input.closest<HTMLElement>(".dgr-editor-host")!;
    expect(host.style.width).toBe("101px");
    expect(host.style.getPropertyValue("--dgr-editor-row-height")).toBe("32px");
    expect(input.parentElement).toHaveClass("dgr-editor-scroll");
    expect(input.style.minWidth).toBe("");
    expect(input.style.maxWidth).toBe("");
  });

  it("leaves a custom editor's host as it was", () => {
    const columns = cols().map((c) => ({
      ...c,
      renderEditor: () => <input aria-label="custom" />,
    }));
    const { scroller } = renderGrid({ columns });
    const host = open(scroller).closest<HTMLElement>(".dgr-editor-host")!;
    expect(host).not.toHaveAttribute("data-default-editor");
    expect(host.style.width).toBe("");
    expect(host.querySelector(".dgr-editor-scroll")).toBeNull();
  });
});
