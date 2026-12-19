import assert from "node:assert/strict";
import { devices, expect, test } from "@playwright/test";

import type { Locator } from "@playwright/test";

type TouchType = "touchStart" | "touchMove" | "touchEnd" | "touchCancel";

declare global {
  interface Window {
    cellTouchEnds: boolean[];
  }
}

// CDP dispatches browser touch input, unlike DOM-dispatched events which cannot prove native pan.
test.use({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});

test("touch range, native scrolling, edge-scroll cancellation, column resizing/reordering and double-tap editing", async ({
  browser,
  context,
  page,
  baseURL,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/?s=people");
  const grid = page.getByRole("grid", { name: "People example" });
  // Wait for hydration/virtualization, not just the server-rendered grid shell.
  await grid.getByRole("gridcell").first().waitFor();
  const box = await grid.boundingBox();
  assert(box);
  const x = box.x + 100;
  const y = box.y + 80;
  const cdp = await context.newCDPSession(page);
  const touch = (type: TouchType, x = 0, y = 0) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints:
        type === "touchEnd" || type === "touchCancel" ? [] : [{ x, y, id: 1 }],
    });
  const scrollTop = () => grid.evaluate((el) => el.scrollTop);
  const range = grid.locator(".dgr-selection-range");

  await touch("touchStart", x, y);
  // 500 ms hold timer must activate without movement; the one-cell range shows as the ring.
  await expect(grid.locator(".dgr-focus-ring")).toHaveCount(1);
  for (let step = 1; step <= 5; step++) {
    await touch("touchMove", x, y + 20 * step);
  }
  await expect
    .poll(() => grid.locator('[role="gridcell"][aria-selected="true"]').count())
    .toBeGreaterThan(1);
  assert.equal(
    await scrollTop(),
    0,
    "held drag selects without native panning"
  );
  await touch("touchEnd");
  await expect(range).toHaveCount(1);
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("held-range.png") });

  await touch("touchStart", x, y + 220);
  for (let step = 1; step <= 6; step++) {
    await touch("touchMove", x, y + 220 - 25 * step);
  }
  await touch("touchEnd");
  await expect.poll(scrollTop).toBeGreaterThan(0);
  await expect(range).toHaveCount(1); // Ordinary swipe preserves the existing selection.

  // Start a fresh page to remove native scroll momentum before testing edge auto-scroll.
  await page.reload();
  await grid.getByRole("gridcell").first().waitFor();
  await touch("touchStart", x, y);
  await expect(grid.locator(".dgr-focus-ring")).toHaveCount(1); // hold armed (one-cell range)
  await touch("touchMove", x, box.y + box.height - 3);
  await expect.poll(scrollTop).toBeGreaterThan(1200);
  await touch("touchMove", x, y + 100);
  const movedInward = await scrollTop();
  await page.waitForTimeout(100);
  assert.equal(
    await scrollTop(),
    movedInward,
    "moving inward still works after the touched row is virtualized out"
  );
  await touch("touchCancel");
  const stopped = await scrollTop();
  await page.waitForTimeout(100); // Observe multiple animation frames after cancellation.
  assert.equal(
    await scrollTop(),
    stopped,
    "cancellation stops edge auto-scroll"
  );
  // Resizing claims only the widened edge handles, never the rest of the header.
  await page.reload();
  await grid.getByRole("gridcell").first().waitFor();
  const header = grid.getByRole("columnheader", { name: "Name", exact: true });
  const handle = header.locator('[data-resize-handle="right"]');
  const width = () => header.evaluate((el) => el.getBoundingClientRect().width);
  const originalWidth = await width();
  let handleBox = await handle.boundingBox();
  assert(
    handleBox && handleBox.width >= 12,
    "coarse-pointer handles have a wider hit area"
  );
  const handleX = handleBox.x + handleBox.width / 2;
  const handleY = handleBox.y + handleBox.height / 2;
  await touch("touchStart", handleX, handleY);
  await touch("touchMove", handleX + 50, handleY);
  await expect(grid.locator(".dgr-resize-indicator")).toHaveCount(1);
  assert.equal(
    await width(),
    originalWidth,
    "touch movement only previews a guide"
  );
  assert.equal(await scrollTop(), 0, "resize does not pan the grid");
  await touch("touchEnd");
  await expect.poll(width).toBe(originalWidth + 50);
  await expect(grid.locator(".dgr-resize-indicator")).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("touch-resize.png") });

  handleBox = await handle.boundingBox();
  assert(handleBox);
  await touch("touchStart", handleBox.x + 2, handleY);
  await touch("touchMove", handleBox.x - 40, handleY);
  await touch("touchCancel");
  await expect(grid.locator(".dgr-resize-indicator")).toHaveCount(0);
  assert.equal(
    await width(),
    originalWidth + 50,
    "interrupted resize does not commit"
  );

  await touch("touchStart", box.x + 180, handleY);
  for (let step = 1; step <= 5; step++) {
    await touch("touchMove", box.x + 180 - 20 * step, handleY);
  }
  await touch("touchEnd");
  await expect
    .poll(() => grid.evaluate((el) => el.scrollLeft))
    .toBeGreaterThan(0);
  assert.equal(
    await width(),
    originalWidth + 50,
    "ordinary header swipe scrolls without resizing"
  );

  // A held header reorders on release, while cancellation discards its preview.
  await page.reload();
  await grid.getByRole("gridcell").first().waitFor();
  await page.addStyleTag({
    content:
      ".ghost-theme .dgr-header-cell { color: rgb(123, 45, 67); background-color: rgb(240, 230, 220); font-family: monospace; }",
  });
  await page
    .locator(".dgr-root")
    .evaluate((el) => el.classList.add("ghost-theme"));
  const reorderGuide = grid.locator(".dgr-reorder-indicator");
  const ghost = page.locator(".dgr-drag-ghost");
  const roleHeader = grid.getByRole("columnheader", {
    name: "Role",
    exact: true,
  });
  const headerX = async (locator: Locator) => (await locator.boundingBox())!.x;
  await touch("touchStart", x, handleY);
  await expect(reorderGuide).toHaveCount(1);
  await expect(ghost).toBeVisible();
  await expect(ghost).toHaveText("Name");
  await expect(ghost).toHaveAttribute("inert", "");
  await expect(ghost).toHaveCSS("pointer-events", "none");
  await expect(ghost).toHaveCSS("color", "rgb(123, 45, 67)");
  await expect(ghost).toHaveCSS("background-color", "rgb(240, 230, 220)");
  await expect(ghost).toHaveCSS("font-family", "monospace");
  const originalHeaderBox = (await header.boundingBox())!;
  assert.equal((await ghost.boundingBox())!.width, originalHeaderBox.width);
  await expect(ghost).toHaveCSS(
    "font-size",
    await header.evaluate((el) => getComputedStyle(el).fontSize)
  );
  await touch("touchMove", box.x + box.width - 15, handleY + 80);
  const ghostBox = (await ghost.boundingBox())!;
  assert(
    ghostBox.y + ghostBox.height < handleY + 80,
    "touch ghost stays above the finger"
  );
  assert(
    ghostBox.x >= 0 && ghostBox.x + ghostBox.width <= 390,
    "ghost stays inside the visible viewport"
  );
  assert(
    (await headerX(header)) < (await headerX(roleHeader)),
    "drag only previews order"
  );
  assert.equal(
    await scrollTop(),
    0,
    "held header drag does not pan vertically"
  );
  await page.screenshot({
    path: testInfo.outputPath("touch-reorder-preview.png"),
  });
  await touch("touchEnd");
  await expect(reorderGuide).toHaveCount(0);
  await expect(ghost).toHaveCount(0);
  await expect
    .poll(async () => (await headerX(roleHeader)) < (await headerX(header)))
    .toBe(true);
  await page.screenshot({ path: testInfo.outputPath("touch-reorder.png") });
  const reorderedNameX = (await headerX(header)) + 70;
  await touch("touchStart", reorderedNameX, handleY);
  await expect(reorderGuide).toHaveCount(1);
  await touch("touchMove", box.x + 45, handleY);
  await touch("touchCancel");
  await expect(reorderGuide).toHaveCount(0);
  await expect(ghost).toHaveCount(0);
  assert(
    (await headerX(roleHeader)) < (await headerX(header)),
    "cancel keeps the committed order"
  );

  await page.reload();
  await grid.getByRole("gridcell").first().waitFor();
  await cdp.send("Emulation.setPageScaleFactor", { pageScaleFactor: 2 });
  await touch("touchStart", x, handleY);
  await expect(ghost).toBeVisible();
  await touch("touchMove", x + 30, handleY + 100);
  const zoomedGhost = (await ghost.boundingBox())!;
  const visibleViewport = await page.evaluate(() => ({
    left: visualViewport!.offsetLeft,
    top: visualViewport!.offsetTop,
    width: visualViewport!.width,
    height: visualViewport!.height,
  }));
  assert(
    zoomedGhost.x >= visibleViewport.left &&
      zoomedGhost.y >= visibleViewport.top
  );
  assert(
    zoomedGhost.x + zoomedGhost.width <=
      visibleViewport.left + visibleViewport.width
  );
  assert(
    zoomedGhost.y + zoomedGhost.height <=
      visibleViewport.top + visibleViewport.height
  );
  await touch("touchCancel");
  await expect(ghost).toHaveCount(0);
  await cdp.send("Emulation.setPageScaleFactor", { pageScaleFactor: 1 });

  // Browser-generated taps must open/focus an editor, without a compatibility click closing it.
  await page.reload();
  await grid.getByRole("gridcell").first().waitFor();
  const editY = box.y + 48;
  const tap = async () => {
    await touch("touchStart", x, editY);
    await touch("touchEnd");
  };
  const editor = page.getByRole("textbox", { name: "Name, row 1" });
  const scale = await page.evaluate(() => window.visualViewport?.scale);
  await tap();
  await expect(editor).toHaveCount(0);
  await tap();
  await expect(editor).toBeFocused();
  await expect(editor).toHaveValue("Ada Chen");
  // Typography stays consumer-owned, including fonts smaller than 16px.
  await expect(editor).toHaveCSS("font-size", "13px");
  const frame = page.locator(".dgr-root");
  await frame.evaluate((el) => el.style.setProperty("font-size", "20px"));
  await expect(editor).toHaveCSS("font-size", "20px");
  await frame.evaluate((el) => el.style.setProperty("font-size", "12px"));
  await expect(editor).toHaveCSS("font-size", "12px");
  await frame.evaluate((el) => el.style.removeProperty("font-size"));
  assert.equal(
    await page.evaluate(() => window.visualViewport?.scale),
    scale,
    "editing does not double-tap zoom"
  );
  await editor.fill("Ada Touch");
  await page.screenshot({ path: testInfo.outputPath("touch-editor.png") });
  const saveBox = (await page
    .getByRole("button", { name: "Save" })
    .boundingBox())!;
  assert(
    saveBox.height === 40 && saveBox.width >= 40,
    "coarse-pointer editor buttons are 40px targets"
  );
  await page.getByRole("button", { name: "Save" }).tap();
  await expect(editor).toHaveCount(0);
  await expect(
    grid.getByRole("gridcell", { name: "Ada Touch", exact: true })
  ).toHaveCount(1);
  await tap();
  await expect(editor).toHaveCount(0);
  await tap();
  await expect(editor).toBeFocused();
  await editor.fill("Discard this");
  await page.getByRole("button", { name: "Cancel" }).tap();
  await expect(editor).toHaveCount(0);
  await expect(
    grid.getByRole("gridcell", { name: "Ada Touch", exact: true })
  ).toHaveCount(1);
  // Exercise real browser touch events at non-default page scales. Observing defaultPrevented
  // verifies the native guard that supplements Safari's touch-action handling.
  await page.evaluate(() => {
    window.cellTouchEnds = [];
    document.addEventListener("touchend", (event) => {
      if ((event.target as Element).closest?.(".dgr-cell"))
        window.cellTouchEnds.push(event.defaultPrevented);
    });
  });
  for (const zoom of [2, 3]) {
    await cdp.send("Emulation.setPageScaleFactor", { pageScaleFactor: zoom });
    await tap();
    await expect(editor).toHaveCount(0);
    await tap();
    await expect(editor).toBeFocused();
    assert.equal(await page.evaluate(() => window.visualViewport!.scale), zoom);
    await page.getByRole("button", { name: "Cancel" }).tap();
    await expect(editor).toHaveCount(0);
  }
  assert.deepEqual(await page.evaluate(() => window.cellTouchEnds), [
    true,
    true,
    true,
    true,
  ]);
  await cdp.send("Emulation.setPageScaleFactor", { pageScaleFactor: 1 });
  assert.deepEqual(errors, []);
  // Pages from the `browser` fixture inherit this file's mobile `test.use` options; reset them.
  const desktop = await browser.newPage({
    ...devices["Desktop Chrome"],
    baseURL,
  });
  await desktop.goto("/?s=people");
  const desktopGrid = desktop.getByRole("grid", { name: "People example" });
  await desktopGrid.getByRole("gridcell").first().waitFor();
  const desktopHeader = (await desktopGrid
    .getByRole("columnheader", { name: "Name", exact: true })
    .boundingBox())!;
  await desktop.mouse.move(desktopHeader.x + 50, desktopHeader.y + 16);
  await desktop.mouse.down();
  await expect(desktop.locator(".dgr-drag-ghost")).toHaveCount(0);
  await desktop.mouse.move(desktopHeader.x + 70, desktopHeader.y + 50);
  await expect(desktop.locator(".dgr-drag-ghost")).toBeVisible();
  await desktop.keyboard.press("Escape");
  await desktop.mouse.up();
  await expect(desktop.locator(".dgr-drag-ghost")).toHaveCount(0);
  // A wide source keeps its width while the preview uses a capped label from column data.
  const wideHeader = desktopGrid.getByRole("columnheader", {
    name: "Name",
    exact: true,
  });
  const resizeEdge = (await wideHeader
    .locator('[data-resize-handle="right"]')
    .boundingBox())!;
  await desktop.mouse.move(
    resizeEdge.x + resizeEdge.width / 2,
    resizeEdge.y + 16
  );
  await desktop.mouse.down();
  await desktop.mouse.move(
    resizeEdge.x + resizeEdge.width / 2 + 380,
    resizeEdge.y + 16
  );
  await desktop.mouse.up();
  await expect(wideHeader).toHaveCSS("width", "600px");
  const longTitle =
    "A very long column heading that should be abbreviated inside the floating preview";
  await wideHeader.evaluate((el, title) => {
    el.firstChild!.textContent = title;
  }, longTitle);
  const longHeader = desktopGrid.getByRole("columnheader", {
    name: longTitle,
    exact: true,
  });
  const longBox = (await longHeader.boundingBox())!;
  const grabX = longBox.x + 550;
  await desktop.mouse.move(grabX, longBox.y + 16);
  await desktop.mouse.down();
  await desktop.mouse.move(grabX + 10, longBox.y + 60);
  const compactGhost = desktop.locator(".dgr-drag-ghost");
  await expect(compactGhost).toHaveCSS("width", "240px");
  const compactBox = (await compactGhost.boundingBox())!;
  assert.equal(compactBox.height, longBox.height, "ghost keeps header height");
  assert(
    compactBox.x <= grabX + 10 && compactBox.x + compactBox.width >= grabX + 10,
    "capped ghost stays attached to a grab near the source's far edge"
  );
  await expect(compactGhost).toHaveText("Name");
  await expect(compactGhost).toHaveCSS("text-overflow", "clip");
  await expect(longHeader).toHaveCSS("width", "600px");
  await desktop.screenshot({
    path: testInfo.outputPath("capped-drag-ghost.png"),
  });
  await desktop.keyboard.press("Escape");
  await desktop.mouse.up();
  await expect(compactGhost).toHaveCount(0);
  // Escape clears the active cell as well as cancelling the drag; choose a cell before editing.
  await desktopGrid
    .getByRole("gridcell", { name: "Ada Chen", exact: true })
    .click();
  await desktopGrid.press("Enter");
  await expect(desktop.getByRole("textbox")).toHaveCSS("font-size", "13px");
  await desktop.close();
});
