import assert from "node:assert/strict";
import test from "node:test";
import { presetLayout, readLayouts } from "../src/terminal/layout/workspaceLayouts.ts";

test("default layout restores the sidebar without opening mobile drawers", () => {
  const desktop = presetLayout("Default", 1440);
  assert.equal(desktop.sidebarWidth, 260);
  assert.equal(desktop.order, true);
  assert.equal(desktop.positions, 31);
  assert.deepEqual(desktop.chartDisplay, { grid: true, toolbar: true, countdown: false });
  assert.equal(presetLayout("Default", 940).order, false);
  assert.equal(presetLayout("Default", 700).sidebarWidth, 0);
});

test("chart and review presets give space to the intended panel", () => {
  const chart = presetLayout("Chart", 1440);
  assert.equal(chart.focus, true);
  assert.equal(chart.order, false);
  const review = presetLayout("Review", 1440);
  assert.equal(review.focus, false);
  assert.equal(review.order, false);
  assert.equal(review.sidebarWidth, 0);
  assert.equal(review.positions, 50);
});

test("invalid saved data cannot change panel sizes or block valid layouts", () => {
  const good = { name: "Analysis", layout: { ...presetLayout("Default", 1440), sidebarWidth: 392, positions: 36.4 } };
  const legacy = { name: "Older layout", layout: { ...good.layout } };
  delete legacy.layout.chartDisplay;
  const custom = { name: "Clean chart", layout: {
    ...good.layout, chartDisplay: { grid: false, toolbar: false, countdown: true },
  } };
  const previousDisplay = { name: "Old display", layout: {
    ...good.layout, chartDisplay: { grid: false, toolbar: true, largeLabels: true },
  } };
  const items = [null, {}, good, legacy, custom, previousDisplay, ...[
    { sidebar: "other" }, { positions: -2 }, { sidebarWidth: 900 }, { focus: "false" },
    { chartDisplay: { grid: true, toolbar: true, countdown: "yes" } },
    { chartDisplay: null }, { chartDisplay: { grid: "no", toolbar: false, countdown: true } },
  ]
    .map(changes => ({ name: "Broken", layout: { ...good.layout, ...changes } }))];
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem(key) {
      return key === "saved" ? JSON.stringify(items) : "invalid JSON";
    } },
  });
  try {
    assert.deepEqual(readLayouts("saved"), [good, legacy, custom, {
      name: previousDisplay.name,
      layout: { ...good.layout, chartDisplay: { grid: false, toolbar: true, countdown: false } },
    }]);
    assert.deepEqual(readLayouts("broken"), []);
  } finally {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete globalThis.localStorage;
  }
});
