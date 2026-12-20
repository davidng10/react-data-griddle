import { describe, expect, it } from "vitest";

import { reconcileSelection } from "../../../core/selection/reconcile";

import type { GridSelection } from "../../../core/types";

const COLUMN_IDS = new Set(["name", "email"]);

const indexById = (rowIds: readonly string[]) =>
  new Map(rowIds.map((rowId, index) => [rowId, index]));

const selection = (partial: Partial<GridSelection>): GridSelection => ({
  focusedCell: null,
  range: null,
  selectedRows: new Set(),
  ...partial,
});

describe("reconcileSelection", () => {
  it("returns the same object when nothing changed", () => {
    const current = selection({
      focusedCell: { rowIndex: 1, columnId: "name" },
      selectedRows: new Set(["a"]),
    });
    const next = reconcileSelection(current, {
      previousRowIds: ["a", "b"],
      rowIndexById: indexById(["a", "b"]),
      columnIds: COLUMN_IDS,
    });
    expect(next).toBe(current);
  });

  it("moves focus and the range with their rows when the rows are reordered", () => {
    const current = selection({
      focusedCell: { rowIndex: 0, columnId: "name" },
      range: {
        anchor: { rowIndex: 0, columnId: "name" },
        focus: { rowIndex: 1, columnId: "email" },
      },
    });
    const next = reconcileSelection(current, {
      previousRowIds: ["a", "b", "c"],
      rowIndexById: indexById(["c", "b", "a"]),
      columnIds: COLUMN_IDS,
    });
    expect(next.focusedCell).toEqual({ rowIndex: 2, columnId: "name" });
    expect(next.range).toEqual({
      anchor: { rowIndex: 2, columnId: "name" },
      focus: { rowIndex: 1, columnId: "email" },
    });
  });

  it("clears focus when its row or its column is removed", () => {
    const current = selection({
      focusedCell: { rowIndex: 1, columnId: "email" },
    });
    const rowRemoved = reconcileSelection(current, {
      previousRowIds: ["a", "b"],
      rowIndexById: indexById(["a"]),
      columnIds: COLUMN_IDS,
    });
    expect(rowRemoved.focusedCell).toBeNull();

    const columnRemoved = reconcileSelection(current, {
      previousRowIds: ["a", "b"],
      rowIndexById: indexById(["a", "b"]),
      columnIds: new Set(["name"]),
    });
    expect(columnRemoved.focusedCell).toBeNull();
  });

  it("drops the whole range when either corner is gone", () => {
    const current = selection({
      focusedCell: { rowIndex: 1, columnId: "name" },
      range: {
        anchor: { rowIndex: 0, columnId: "name" },
        focus: { rowIndex: 1, columnId: "name" },
      },
    });
    const next = reconcileSelection(current, {
      previousRowIds: ["a", "b"],
      rowIndexById: indexById(["b"]),
      columnIds: COLUMN_IDS,
    });
    expect(next.range).toBeNull();
    expect(next.focusedCell).toEqual({ rowIndex: 0, columnId: "name" });
  });

  it("drops checked rows that no longer exist", () => {
    const current = selection({ selectedRows: new Set(["a", "b"]) });
    const next = reconcileSelection(current, {
      previousRowIds: ["a", "b"],
      rowIndexById: indexById(["b"]),
      columnIds: COLUMN_IDS,
    });
    expect([...next.selectedRows]).toEqual(["b"]);
  });

  it("replaces the checked rows with a controlled selection, limited to existing rows", () => {
    const current = selection({ selectedRows: new Set(["a"]) });
    const next = reconcileSelection(current, {
      previousRowIds: ["a", "b"],
      rowIndexById: indexById(["a", "b"]),
      columnIds: COLUMN_IDS,
      selectedRowIds: new Set(["b", "gone"]),
    });
    expect([...next.selectedRows]).toEqual(["b"]);
  });
});
