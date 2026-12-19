import { describe, expect, it } from "vitest";

import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen, within } from "@testing-library/react";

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

  it("keeps a short draft one row tall inside the 1px frame", () => {
    const { scroller } = renderGrid();
    const input = open(scroller); // jsdom measures scrollHeight as 0
    // The frame is rowHeight + 1 tall; its two 1px borders leave rowHeight - 1.
    expect(input.style.height).toBe("31px");
  });

  it("draws a hidden arrow for a select column and none for a text column", () => {
    const text = renderGrid();
    const host = open(text.scroller).closest<HTMLElement>(".dgr-editor-host")!;
    expect(host.querySelector(".dgr-editor-chevron")).toBeNull();
    text.unmount();

    const columns = cols().map((c) => ({
      ...c,
      type: "select" as const,
      options: [{ label: "r1", value: "r1" }],
    }));
    const { scroller } = renderGrid({ columns });
    click(scroller, 150, 80);
    click(scroller, 150, 80);
    const select = screen.getByRole("combobox");
    const arrow = select
      .closest(".dgr-editor-host")!
      .querySelector(".dgr-editor-chevron");
    expect(arrow).not.toBeNull();
    expect(arrow).toHaveAttribute("aria-hidden", "true");
    expect(select).toHaveAccessibleName("C1, row 2");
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

describe("built-in editor action tab", () => {
  it("offers Cancel then Save, named by their text, outside the scrolling area", () => {
    const { scroller } = renderGrid();
    const host = open(scroller).closest<HTMLElement>(".dgr-editor-host")!;
    const actions = host.querySelector<HTMLElement>(".dgr-editor-actions")!;
    const buttons = within(actions).getAllByRole("button");
    expect(buttons.map((b) => b.textContent)).toEqual(["Cancel", "Save"]);
    expect(buttons[0]).toHaveClass("dgr-editor-cancel");
    expect(buttons[1]).toHaveClass("dgr-editor-save");
    expect(host.querySelector(".dgr-editor-scroll")!.contains(actions)).toBe(
      false
    );
  });

  it("takes the button text from the label props", () => {
    const { scroller } = renderGrid({
      editorSaveLabel: "Speichern",
      editorCancelLabel: "Abbrechen",
    });
    open(scroller);
    expect(screen.getByRole("button", { name: "Speichern" })).toHaveClass(
      "dgr-editor-save"
    );
    expect(screen.getByRole("button", { name: "Abbrechen" })).toHaveClass(
      "dgr-editor-cancel"
    );
  });

  // The setup file gives every element the same mocked box, so a hidden tab still "measures";
  // only `display` tells the two cases apart.
  it("reserves room for the tab only while it is displayed", () => {
    const { scroller, unmount } = renderGrid();
    const host = open(scroller).closest<HTMLElement>(".dgr-editor-host")!;
    const tab = host.querySelector<HTMLElement>(".dgr-editor-actions")!;
    const tabHeight = tab.getBoundingClientRect().height;
    expect(tabHeight).toBeGreaterThan(0);
    expect(host.style.maxHeight).toBe(
      `${window.innerHeight - tabHeight - 3}px`
    );
    unmount();

    const style = document.createElement("style");
    style.textContent = ".dgr-editor-actions { display: none; }";
    document.head.append(style);
    try {
      const hidden = renderGrid();
      const frame = open(hidden.scroller).closest<HTMLElement>(
        ".dgr-editor-host"
      )!;
      expect(frame.style.maxHeight).toBe(`${window.innerHeight}px`);
    } finally {
      style.remove();
    }
  });
});
