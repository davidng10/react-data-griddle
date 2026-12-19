import { describe, expect, it } from "vitest";

import { placeEditorTab } from "../../editors/editor-placement";

import type { Box } from "../../editors/editor-placement";

const tab = { width: 110, height: 30 };
const vp = { left: 0, top: 0, width: 800, height: 600 };
const frame = (over: Partial<Box> = {}): Box => ({
  left: 100,
  top: 100,
  width: 121,
  height: 33,
  ...over,
});

describe("placeEditorTab", () => {
  it("sits below the frame, right-aligned", () => {
    expect(placeEditorTab(frame(), tab, vp)).toEqual({
      frameTop: 100,
      tabLeft: 111,
      tabTop: 136,
      placement: "below",
    });
  });
  it("still fits below when it ends exactly at the viewport's bottom", () => {
    expect(placeEditorTab(frame({ top: 534 }), tab, vp).placement).toBe(
      "below"
    );
  });
  it("flips above when there is no room below", () => {
    expect(placeEditorTab(frame({ top: 560 }), tab, vp)).toEqual({
      frameTop: 560,
      tabLeft: 111,
      tabTop: 527,
      placement: "above",
    });
  });
  it("moves the frame up when neither side has room", () => {
    expect(
      placeEditorTab(frame({ top: 30 }), tab, { ...vp, height: 80 })
    ).toEqual({
      frameTop: 14,
      tabLeft: 111,
      tabTop: 50,
      placement: "below",
    });
  });
  it("never moves the frame above the viewport", () => {
    const r = placeEditorTab(frame({ top: 10, height: 300 }), tab, {
      ...vp,
      height: 200,
    });
    expect(r.frameTop).toBe(0);
  });
  it("keeps the tab on screen under a frame taller than the viewport", () => {
    const r = placeEditorTab(frame({ top: 10, height: 300 }), tab, {
      ...vp,
      height: 200,
    });
    expect(r.tabTop + tab.height).toBe(200);
  });
  it("left-aligns a tab wider than the frame", () => {
    expect(placeEditorTab(frame({ width: 61 }), tab, vp).tabLeft).toBe(100);
  });
  it("keeps the tab inside the viewport's right edge", () => {
    expect(
      placeEditorTab(frame({ left: 750, width: 61 }), tab, vp).tabLeft
    ).toBe(690);
  });
  it("keeps the tab inside an offset visual viewport", () => {
    const zoomed = { left: 50, top: 200, width: 300, height: 400 };
    expect(
      placeEditorTab(frame({ left: 20, top: 220 }), tab, zoomed)
    ).toMatchObject({
      tabLeft: 50,
      tabTop: 256,
      placement: "below",
    });
  });
});
