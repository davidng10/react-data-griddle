import { expect, test } from "vitest";

import {
  LAYOUT_IDS,
  THEMES,
  parseLayout,
  parseTheme,
  serializeUrlState,
} from "./url-state";

test("empty search gives the defaults", () => {
  expect(parseLayout("")).toBe("full");
  expect(parseTheme("")).toBe("light");
});

test.each(LAYOUT_IDS)("layout %s round-trips", (layout) =>
  expect(parseLayout(serializeUrlState({ layout, theme: "dark" }))).toBe(layout)
);

test.each(THEMES)("theme %s round-trips", (theme) =>
  expect(parseTheme(serializeUrlState({ layout: "flex", theme }))).toBe(theme)
);

test("unknown values fall back", () => {
  expect(parseLayout("?layout=wide")).toBe("full");
  expect(parseTheme("?theme=sepia")).toBe("light");
});

test("other params are ignored", () =>
  expect(parseLayout("?view=playground&layout=flex")).toBe("flex"));
