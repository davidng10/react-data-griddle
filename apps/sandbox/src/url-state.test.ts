import { expect, test } from "vitest";

import { DEFAULT_STATE, parseState, serializeState } from "./url-state";

const views = ["playground", "example:features/selection"];

test("empty search gives defaults", () =>
  expect(parseState("", views)).toEqual(DEFAULT_STATE));

test("valid params round-trip", () => {
  const s = { view: "example:features/selection", layout: "unsized" } as const;
  expect(parseState(serializeState(s), views)).toEqual(s);
});

test("unknown layout falls back", () =>
  expect(parseState("?layout=wide", views).layout).toBe("full"));

test("unknown view falls back", () =>
  expect(parseState("?view=example:features/deleted", views).view).toBe(
    "playground"
  ));

test("other params are ignored", () =>
  expect(parseState("?layout=flex&x=1", views)).toEqual({
    view: "playground",
    layout: "flex",
  }));
