import { expect, test } from "@playwright/test";

import { countColor, inkBounds } from "./pixels";

import type { Locator } from "@playwright/test";

const MAGENTA: [number, number, number] = [255, 0, 255];
const CYAN: [number, number, number] = [0, 255, 255];

test.use({ viewport: { width: 1100, height: 700 } });

/** Bounding box edges in page coordinates. */
const rectOf = (locator: Locator) =>
  locator.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  });

test("outlines sit on the cell walls without growing the scroll area", async ({
  page,
}) => {
  await page.goto("/?s=grid-polish");
  const grid = page.getByRole("grid", { name: "Polish" });
  const size = () => grid.evaluate((el) => [el.scrollWidth, el.scrollHeight]);
  const before = await size();
  const ring = grid.locator(".dgr-focus-ring");

  const inner = grid.getByRole("gridcell", { name: "City 2", exact: true });
  await inner.click();
  const c = await rectOf(inner);
  expect(await rectOf(ring)).toEqual({
    left: c.left,
    top: c.top,
    right: c.right + 1,
    bottom: c.bottom + 1,
  });
  await expect(ring).toHaveCSS("outline-width", "1px");
  await expect(ring).toHaveCSS("outline-offset", "-1px");

  const last = grid.getByRole("gridcell", { name: "Open", exact: true }).last(); // last column, last row
  await last.click();
  const l = await rectOf(last);
  expect(await rectOf(ring)).toEqual({
    left: l.left,
    top: l.top,
    right: l.right,
    bottom: l.bottom,
  });
  expect(await size()).toEqual(before);

  const from = grid.getByRole("gridcell", { name: "Name 1", exact: true });
  const to = grid.getByRole("gridcell", { name: "City 3", exact: true });
  await from.hover();
  await page.mouse.down();
  await to.hover();
  await page.mouse.up();
  const [a, b] = [await rectOf(from), await rectOf(to)];
  const outline = grid.locator(".dgr-selection-range");
  expect(await rectOf(outline)).toEqual({
    left: a.left,
    top: a.top,
    right: b.right + 1,
    bottom: b.bottom + 1,
  });
  // Spreadsheet style: one 1px outline, the active cell ("City 3") left untinted.
  await expect(outline).toHaveCSS("border-top-width", "1px");
  await expect(ring).toHaveAttribute("data-in-range", "");
  await expect(ring).toHaveCSS("outline-style", "none");
  await page.mouse.move(0, 0); // keep hover styles out of the pixels
  const WHITE: [number, number, number] = [255, 255, 255];
  const patch = (r: { left: number; bottom: number }) => ({
    x: r.left + 3,
    y: r.bottom - 6,
    width: 4,
    height: 3,
  }); // bottom-left corner: inside the cell walls, clear of the text
  const city2 = await rectOf(
    grid.getByRole("gridcell", { name: "City 2", exact: true })
  );
  expect(await countColor(page, patch(b), WHITE)).toBe(12);
  expect(await countColor(page, patch(city2), WHITE)).toBe(0);
});

test("a right-frozen column is hit where it is drawn", async ({ page }) => {
  await page.goto("/?s=grid-polish&frozen=1");
  const grid = page.getByRole("grid", { name: "Polish" });
  const ring = grid.locator('.dgr-zone[data-zone="right"] .dgr-focus-ring');
  const frame = (await grid.boundingBox())!;
  await page.mouse.click(frame.x + frame.width - 30, frame.y + 48); // blank space
  await expect(grid.locator(".dgr-focus-ring")).toHaveCount(0);
  const cell = grid
    .getByRole("gridcell", { name: "Open", exact: true })
    .first();
  await cell.click();
  await expect(ring).toHaveCount(1);
  await page.keyboard.press("Enter");
  const editor = await rectOf(page.locator(".dgr-editor-host"));
  const c = await rectOf(cell);
  expect(Math.abs(editor.left - c.left)).toBeLessThanOrEqual(2); // the editor opens over the cell
});

test("keyboard moves keep the whole outline clear of the frozen bands and edges", async ({
  page,
}) => {
  await page.goto("/?s=grid-polish&frozen=1&gutter=1&w=420&h=200&rows=40");
  const grid = page.getByRole("grid", { name: "Polish" });
  const ring = grid.locator(".dgr-focus-ring");
  await grid.getByRole("gridcell", { name: "Name 1", exact: true }).click();
  const check = async () => {
    const r = await rectOf(ring);
    const left = await rectOf(grid.locator('.dgr-zone[data-zone="left"]'));
    const right = await rectOf(grid.locator('.dgr-zone[data-zone="right"]'));
    const header = await rectOf(
      grid.locator('.dgr-zone[data-zone="center"] .dgr-header-row')
    );
    const box = await grid.evaluate((el) => {
      const b = el.getBoundingClientRect();
      return { bottom: b.top + el.clientTop + el.clientHeight };
    });
    expect(r.left).toBeGreaterThanOrEqual(left.right + 1); // past the divider shadow
    expect(r.right).toBeLessThanOrEqual(right.left - 1);
    expect(r.top).toBeGreaterThanOrEqual(header.bottom);
    expect(r.bottom).toBeLessThanOrEqual(box.bottom);
  };
  for (const key of [
    "ArrowRight",
    "ArrowRight",
    "ArrowRight",
    "ArrowLeft",
    "ArrowLeft",
    "ArrowLeft",
  ]) {
    await page.keyboard.press(key);
    await check();
  }
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press("ArrowDown");
    await check();
  }
});

test("the last column and last row are closed without growing the scroll area", async ({
  page,
}) => {
  await page.goto("/?s=grid-polish");
  const grid = page.getByRole("grid", { name: "Polish" });
  expect(
    await grid.evaluate((el) => [
      el.scrollWidth - el.clientWidth,
      el.scrollHeight - el.clientHeight,
    ])
  ).toEqual([0, 0]);
  const last = await rectOf(
    grid.getByRole("gridcell", { name: "Open", exact: true }).last()
  );
  // One pixel right of the last column, over the middle 20px of its last row.
  expect(
    await countColor(
      page,
      { x: last.right, y: last.top + 6, width: 1, height: 20 },
      MAGENTA
    )
  ).toBe(20);
  // One pixel under the last row.
  expect(
    await countColor(
      page,
      { x: last.left + 20, y: last.bottom, width: 20, height: 1 },
      MAGENTA
    )
  ).toBe(20);
  // One pixel right of the last header cell, in the header's border colour.
  const lastHeader = await rectOf(
    grid.getByRole("columnheader", { name: "status" })
  );
  expect(
    await countColor(
      page,
      { x: lastHeader.right, y: lastHeader.top + 6, width: 1, height: 20 },
      CYAN
    )
  ).toBe(20);

  await page.goto("/?s=grid-polish&rows=0");
  const header = await rectOf(
    page
      .getByRole("grid", { name: "Polish" })
      .locator(".dgr-header-row")
      .first()
  );
  expect(
    await countColor(
      page,
      { x: header.left + 20, y: header.bottom, width: 40, height: 3 },
      MAGENTA
    )
  ).toBe(0);
});

for (const rh of [32, 44]) {
  test(`the built-in editor opens on the cell's walls without moving the text (row height ${rh})`, async ({
    page,
  }) => {
    await page.goto(`/?s=grid-polish&frozen=1&gutter=1&rh=${rh}`);
    const grid = page.getByRole("grid", { name: "Polish" });
    const host = page.locator(".dgr-editor-host");
    // An inner cell, the first centre column (beside the frozen divider), and the last row.
    for (const name of ["City 2", "Name 2", "Notes 5"]) {
      const lastRow = name === "Notes 5";
      const cell = grid.getByRole("gridcell", { name, exact: true });
      await cell.click();
      const ring = await rectOf(grid.locator(".dgr-focus-ring"));
      const text = await cell.evaluate((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const r = range.getBoundingClientRect();
        return { left: r.left, middle: (r.top + r.bottom) / 2 };
      });
      await page.keyboard.press("Enter");
      const frame = await rectOf(host);
      expect(frame.left).toBe(ring.left);
      expect(frame.top).toBe(ring.top);
      expect(frame.right).toBe(ring.right);
      // The last row's ring stops on the closing line; the frame keeps the full row height.
      expect(frame.bottom - ring.bottom).toBe(lastRow ? 1 : 0);
      await expect(host).toHaveCSS("border-top-width", "1px");
      const draft = await host.locator("textarea").evaluate((el) => {
        const s = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return {
          left: r.left + parseFloat(s.paddingLeft),
          middle:
            r.top + parseFloat(s.paddingTop) + parseFloat(s.lineHeight) / 2,
        };
      });
      // The design allows 1px; the inner cell measures 0, so a uniform 1px jump is caught there.
      for (const shift of [
        draft.left - text.left,
        draft.middle - text.middle,
      ]) {
        if (name === "City 2") expect(Math.abs(shift)).toBeLessThan(0.5);
        else expect(Math.abs(shift)).toBeLessThanOrEqual(1);
      }
      await page.keyboard.press("Escape");
    }
  });
}

for (const rh of [32, 44]) {
  test(`the select editor's arrow mirrors the text inset (row height ${rh})`, async ({
    page,
  }) => {
    await page.goto(`/?s=grid-polish&select=1&rh=${rh}`);
    const grid = page.getByRole("grid", { name: "Polish" });
    const host = page.locator(".dgr-editor-host");
    const cell = grid
      .getByRole("gridcell", { name: "Team", exact: true })
      .nth(1); // an inner cell
    await cell.click();
    await page.mouse.move(0, 0); // keep hover styles out of the pixels
    const ring = await rectOf(grid.locator(".dgr-focus-ring"));
    const c = await rectOf(cell);
    // Inside the walls, left of where the arrow is drawn (frame.right - 11 - 12).
    const clip = {
      x: c.left + 2,
      y: c.top + 2,
      width: ring.right - 26 - (c.left + 2),
      height: c.bottom - 2 - (c.top + 2),
    };
    const before = await inkBounds(page, clip);
    expect(before).not.toBeNull();

    await page.keyboard.press("Enter");
    const select = host.locator("select");
    await expect(select).toBeFocused();
    await expect(select).toHaveCSS("appearance", "none");
    const frame = await rectOf(host);
    expect(frame).toEqual(ring); // the frame is still the outline's rectangle

    const arrow = host.locator(".dgr-editor-chevron");
    await expect(arrow).toBeVisible();
    await expect(arrow).toHaveAttribute("aria-hidden", "true");
    const centred = async () => {
      const a = await rectOf(arrow);
      const s = await rectOf(select);
      expect(a.right - a.left).toBe(12);
      // The host's 1px border plus the cell's 10px inline padding, as the text on the left.
      expect(frame.right - a.right).toBe(11);
      expect(
        Math.abs((a.top + a.bottom) / 2 - (s.top + s.bottom) / 2)
      ).toBeLessThanOrEqual(0.5);
      return a;
    };
    const a = await centred();
    const hit = await page.evaluate(
      ({ x, y }) => document.elementFromPoint(x, y)?.tagName,
      { x: (a.left + a.right) / 2, y: (a.top + a.bottom) / 2 }
    );
    expect(hit).toBe("SELECT");

    const after = await inkBounds(page, clip);
    expect(after).not.toBeNull();
    expect(after!.left - before!.left).toBe(0);
    expect(Math.abs(after!.top - before!.top)).toBeLessThanOrEqual(1);

    // A rejected option keeps the editor open with the message under the select.
    await select.selectOption("Nobody");
    await expect(host.locator(".dgr-editor-error")).toBeVisible();
    await centred();

    await select.selectOption("Research");
    await expect(host).toHaveCount(0);
    await expect(
      grid.getByRole("gridcell", { name: "Research", exact: true })
    ).toHaveCount(1);
  });
}

test.describe("without a touch pointer", () => {
  test("the editor has no tab; Enter saves and Escape cancels", async ({
    page,
  }) => {
    await page.goto("/?s=grid-polish");
    expect(
      await page.evaluate(() => matchMedia("(any-pointer: coarse)").matches)
    ).toBe(false);
    const grid = page.getByRole("grid", { name: "Polish" });
    const cell = grid.getByRole("gridcell", { name: "Notes 2", exact: true });
    await cell.click();
    await page.keyboard.press("Enter");
    const textarea = page.locator(".dgr-editor-host textarea");
    await expect(textarea).toBeFocused();
    await expect(page.locator(".dgr-editor-actions")).toBeHidden();
    await textarea.fill("Saved note");
    await page.keyboard.press("Enter");
    await expect(page.locator(".dgr-editor-host")).toHaveCount(0);
    const saved = grid.getByRole("gridcell", {
      name: "Saved note",
      exact: true,
    });
    await expect(saved).toHaveCount(1);

    await saved.click();
    await page.keyboard.press("Enter");
    await textarea.fill("Discarded note");
    await page.keyboard.press("Escape");
    await expect(page.locator(".dgr-editor-host")).toHaveCount(0);
    await expect(saved).toHaveCount(1);
    await expect(
      grid.getByRole("gridcell", { name: "Discarded note", exact: true })
    ).toHaveCount(0);
  });

  test.describe("short viewport", () => {
    test.use({ viewport: { width: 1100, height: 260 } });

    test("a long draft may use the whole viewport height", async ({ page }) => {
      await page.goto("/?s=grid-polish&rows=6&h=236");
      const grid = page.getByRole("grid", { name: "Polish" });
      await grid
        .getByRole("gridcell", { name: "Notes 6", exact: true })
        .click();
      await page.keyboard.press("Enter");
      const host = page.locator(".dgr-editor-host");
      const textarea = host.locator("textarea");
      await textarea.fill(Array(40).fill("line").join("\n"));
      expect(await textarea.evaluate((el) => el.scrollHeight)).toBeGreaterThan(
        260
      );
      // No room is kept for a tab that is not shown: the frame fills the viewport.
      await expect
        .poll(async () => rectOf(host))
        .toEqual({
          left: expect.any(Number),
          right: expect.any(Number),
          top: 0,
          bottom: 260,
        });
    });
  });
});

// The Cancel / Save tab only shows where `(any-pointer: coarse)` matches.
test.describe("with a touch pointer", () => {
  test.use({ hasTouch: true });

  test("the media query sees a coarse pointer, and the buttons are 40px", async ({
    page,
  }) => {
    await page.goto("/?s=grid-polish");
    expect(
      await page.evaluate(() => matchMedia("(any-pointer: coarse)").matches)
    ).toBe(true);
    const grid = page.getByRole("grid", { name: "Polish" });
    await grid.getByRole("gridcell", { name: "Notes 2", exact: true }).click();
    await page.keyboard.press("Enter");
    await expect(page.locator(".dgr-editor-actions")).toBeVisible();
    for (const name of ["Cancel", "Save"]) {
      const box = (await page.getByRole("button", { name }).boundingBox())!;
      expect(box.height).toBe(40);
      expect(box.width).toBeGreaterThanOrEqual(40);
    }
  });

  test("the action tab hangs under the editor and survives a button reset", async ({
    page,
  }) => {
    await page.goto("/?s=grid-polish");
    const grid = page.getByRole("grid", { name: "Polish" });
    await grid.getByRole("gridcell", { name: "2", exact: true }).click(); // the 60px id column
    await page.keyboard.press("Enter");
    const frame = await rectOf(page.locator(".dgr-editor-host"));
    const actions = page.locator(".dgr-editor-actions");
    const tab = await rectOf(actions);
    await expect(actions).toHaveAttribute("data-placement", "below");
    expect(tab.top).toBe(frame.bottom + 3);
    expect(tab.left).toBe(frame.left); // wider than the frame: left-aligned, grows rightwards
    const save = page.getByRole("button", { name: "Save" });
    await expect(save).toHaveCSS("background-color", "rgb(37, 99, 235)");
    await expect(save).toHaveCSS("color", "rgb(255, 255, 255)");
    await expect(save).toHaveCSS("height", "40px");
    await page.keyboard.press("Escape");

    await grid.getByRole("gridcell", { name: "Notes 2", exact: true }).click();
    await page.keyboard.press("Enter");
    const wide = await rectOf(page.locator(".dgr-editor-host"));
    expect((await rectOf(actions)).right).toBeCloseTo(wide.right, 1); // right-aligned when it fits
  });

  test("the action tab stays attached while the draft grows", async ({
    page,
  }) => {
    await page.goto("/?s=grid-polish");
    const grid = page.getByRole("grid", { name: "Polish" });
    await grid.getByRole("gridcell", { name: "Notes 2", exact: true }).click();
    await page.keyboard.press("Enter");
    await expect(page.locator(".dgr-editor-actions")).toHaveAttribute(
      "data-placement",
      "below"
    );
    // Measured in the same task as the input, before any animation frame can re-place the tab.
    const gap = await page.evaluate(async () => {
      const host = document.querySelector(".dgr-editor-host")!;
      const tab = host.querySelector(".dgr-editor-actions")!;
      const textarea = host.querySelector("textarea")!;
      Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        "value"
      )!.set!.call(textarea, "Notes 2\nline\nline");
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
      await Promise.resolve(); // let React flush the discrete update
      return (
        tab.getBoundingClientRect().top - host.getBoundingClientRect().bottom
      );
    });
    expect(gap).toBe(3);
  });

  test("a validation message wraps inside a narrow column", async ({
    page,
  }) => {
    await page.goto("/?s=grid-polish");
    const grid = page.getByRole("grid", { name: "Polish" });
    await grid.getByRole("gridcell", { name: "2", exact: true }).click(); // the 60px id column
    const ring = await rectOf(grid.locator(".dgr-focus-ring"));
    await page.keyboard.press("Enter");
    const host = page.locator(".dgr-editor-host");
    await host.locator("textarea").fill("");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(host.locator(".dgr-editor-error")).toBeVisible();
    // The message starts at the same x as the draft above it.
    const [messageInset, draftInset] = await host.evaluate((el) => {
      const inset = (selector: string) => {
        const node = el.querySelector(selector)!;
        return (
          node.getBoundingClientRect().left +
          parseFloat(getComputedStyle(node).paddingLeft)
        );
      };
      return [inset(".dgr-editor-error"), inset("textarea")];
    });
    expect(messageInset).toBe(draftInset);
    const frame = await rectOf(host);
    expect(frame.right - frame.left).toBe(ring.right - ring.left);
    const [scrollWidth, clientWidth] = await host
      .locator(".dgr-editor-scroll")
      .evaluate((el) => [el.scrollWidth, el.clientWidth]);
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
  });

  test.describe("short viewport", () => {
    test.use({ viewport: { width: 1100, height: 260 } });

    test("the tab flips above, and stays reachable under a long draft", async ({
      page,
    }) => {
      await page.goto("/?s=grid-polish&rows=6&h=236");
      const grid = page.getByRole("grid", { name: "Polish" });
      await grid
        .getByRole("gridcell", { name: "Notes 6", exact: true })
        .click();
      await page.keyboard.press("Enter");
      const actions = page.locator(".dgr-editor-actions");
      await expect(actions).toHaveAttribute("data-placement", "above");
      const frame = await rectOf(page.locator(".dgr-editor-host"));
      expect((await rectOf(actions)).bottom).toBe(frame.top - 3);

      const host = page.locator(".dgr-editor-host");
      const textarea = host.locator("textarea");
      await textarea.fill(Array(40).fill("line").join("\n"));
      // The draft really is taller than the viewport, and the frame is capped and moved on screen.
      expect(await textarea.evaluate((el) => el.scrollHeight)).toBeGreaterThan(
        260
      );
      await expect
        .poll(async () => (await rectOf(host)).bottom)
        .toBeLessThanOrEqual(260);
      const capped = await rectOf(host);
      const tab = await rectOf(actions);
      expect(tab.bottom <= capped.top - 3 || tab.top >= capped.bottom + 3).toBe(
        true
      );
      const save = page.getByRole("button", { name: "Save" });
      const box = (await save.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(260);
      await save.click();
      await expect(page.locator(".dgr-editor-host")).toHaveCount(0);
    });
  });
});
