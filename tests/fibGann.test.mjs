import assert from "node:assert/strict";
import test from "node:test";
import { DRAWING_POINTS, FIB_GANN_GROUPS, LINE_SHORTCUTS } from "../src/components/trading-view/constants/chartDrawings.ts";
import { fibPrices, layoutFibGann, squareCorner } from "../src/components/trading-view/utils/fibGannDrawings.ts";

const points = [{ x: 50, y: 250 }, { x: 150, y: 150 }, { x: 250, y: 200 }];
const prices = points.map(({ y }) => ({ price: 350 - y }));
const tools = FIB_GANN_GROUPS.flatMap(group => group.tools);

function layout(tool, style = {}, anchors = points.slice(0, DRAWING_POINTS[tool])) {
  const result = { handles: anchors.slice(), pane: { width: 800, height: 400 }, color: "blue",
    segments: [], bands: [], labels: [] };
  layoutFibGann(tool, result, style, prices.slice(0, anchors.length), price => 350 - price, String);
  return result;
}

test("both drawing groups have complete previews and render finite coordinates", () => {
  assert.deepEqual(FIB_GANN_GROUPS.map(group => group.tools.length), [11, 4]);
  assert.equal(LINE_SHORTCUTS["Fib Retracement"], "F");
  for (const tool of tools) {
    const count = DRAWING_POINTS[tool];
    assert.equal(count, ["Trend-Based Fib Extension", "Fib Channel", "Trend-Based Fib Time", "Fib Wedge", "Pitchfan"].includes(tool) ? 3 : 2);
    const full = layout(tool);
    assert.ok(full.segments.length || full.paths?.length, tool);
    assert.equal(full.handles.length, count);
    for (const anchors of [points.slice(0, 1), points.slice(0, 2), points.slice(0, count), Array(count).fill(points[0])]) {
      const result = layout(tool, { fill: false, showLevels: false }, anchors);
      assert.equal(result.bands.length + result.labels.length, 0);
      const vertices = result.segments.flatMap(s => [s.a, s.b]).concat(result.paths?.flatMap(p => p.points) ?? []);
      assert.ok(vertices.every(p => Number.isFinite(p.x) && Number.isFinite(p.y)), tool);
    }
  }
});

test("price ratios follow the selected endpoints, direction and visibility", () => {
  const mid = (tool, style) => fibPrices(tool, prices, style).find(l => l.level === 0.5)?.price;
  assert.equal(mid("Fib Retracement"), 150);
  assert.equal(mid("Trend-Based Fib Extension"), 200);
  assert.equal(mid("Trend-Based Fib Extension", { reversed: true }), 100);
  assert.equal(mid("Fib Retracement", { hiddenLevels: [0.5] }), undefined);
  assert.equal(fibPrices("Trend-Based Fib Extension", prices.slice(0, 2)).length, 0);
  assert.equal(layout("Fib Retracement", { extendRight: true }).segments.at(-1).b.x, 800);
});

test("time tools use bar distances and the extension origin", () => {
  const first = tool => layout(tool).segments.filter(s => s.a.x === s.b.x).slice(0, 4).map(s => s.a.x);
  assert.deepEqual(first("Fib Time Zone"), [50, 150, 250, 350]);
  assert.deepEqual(first("Trend-Based Fib Time"), [250, 273.6, 288.2, 300]);
});

test("the fixed square constrains both drag directions and the Gann fan spans nine slopes", () => {
  assert.deepEqual(squareCorner(points[0], points[2]), { x: 175, y: 125 });
  assert.deepEqual(squareCorner(points[2], points[0]), { x: 125, y: 325 });
  assert.equal(layout("Gann Fan").segments.length, 9);
  assert.equal(layout("Gann Square", { showArcs: false }).paths, undefined);
  assert.equal(layout("Gann Square", { showFans: false }).segments.length, 10);
});

test("spiral passes through its radius anchor and grows by phi per quarter turn", () => {
  const path = layout("Fib Spiral").paths[0].points;
  const i = path.findIndex(p => Math.hypot(p.x - points[1].x, p.y - points[1].y) < 1e-6);
  assert.ok(i > 0);
  const radius = p => Math.hypot(p.x - points[0].x, p.y - points[0].y);
  assert.ok(Math.abs(radius(path[i + 24]) / radius(path[i]) - (1 + Math.sqrt(5)) / 2) < 1e-6);
});
