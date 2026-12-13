import { expect, test } from "vitest";

import { LAYOUT_IDS, parseLayout, serializeLayout } from "./url-state";

test("empty search gives the default", () =>
  expect(parseLayout("")).toBe("full"));

test.each(LAYOUT_IDS)("%s round-trips", (layout) =>
  expect(parseLayout(serializeLayout(layout))).toBe(layout)
);

test("unknown layout falls back", () =>
  expect(parseLayout("?layout=wide")).toBe("full"));

test("other params are ignored", () =>
  expect(parseLayout("?view=playground&layout=flex")).toBe("flex"));
