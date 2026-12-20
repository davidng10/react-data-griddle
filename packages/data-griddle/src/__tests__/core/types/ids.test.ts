import { describe, expect, it } from "vitest";

import { sameCell } from "../../../core/types/ids";

describe("sameCell", () => {
  it("compares the row index and the column id", () => {
    const cell = { rowIndex: 2, columnId: "name" };
    expect(sameCell(cell, { rowIndex: 2, columnId: "name" })).toBe(true);
    expect(sameCell(cell, { rowIndex: 3, columnId: "name" })).toBe(false);
    expect(sameCell(cell, { rowIndex: 2, columnId: "email" })).toBe(false);
  });

  it("treats two missing cells as equal, and a missing cell as different from a real one", () => {
    expect(sameCell(null, null)).toBe(true);
    expect(sameCell(null, undefined)).toBe(true);
    expect(sameCell(null, { rowIndex: 0, columnId: "name" })).toBe(false);
    expect(sameCell({ rowIndex: 0, columnId: "name" }, undefined)).toBe(false);
  });
});
