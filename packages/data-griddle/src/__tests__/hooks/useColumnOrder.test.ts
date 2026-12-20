import { describe, expect, it } from "vitest";

import { reconcileColumnOrder } from "../../hooks/useColumnOrder";

const columns = (...ids: string[]) => ids.map((id) => ({ id }));

describe("reconcileColumnOrder", () => {
  it("keeps a complete order as it is", () => {
    expect(
      reconcileColumnOrder(["b", "a", "c"], columns("a", "b", "c"))
    ).toEqual(["b", "a", "c"]);
  });

  it("drops ids that have no column", () => {
    expect(reconcileColumnOrder(["b", "gone", "a"], columns("a", "b"))).toEqual(
      ["b", "a"]
    );
  });

  it("appends columns the order doesn't list, in source order", () => {
    expect(reconcileColumnOrder(["c"], columns("a", "b", "c", "d"))).toEqual([
      "c",
      "a",
      "b",
      "d",
    ]);
  });

  it("keeps only the first occurrence of a repeated id", () => {
    expect(reconcileColumnOrder(["a", "b", "a"], columns("a", "b"))).toEqual([
      "a",
      "b",
    ]);
  });
});
