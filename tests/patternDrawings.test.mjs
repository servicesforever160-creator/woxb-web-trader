import test from "node:test";
import assert from "node:assert/strict";
import { defaultDrawingColor, DRAWING_POINTS, isEditorTool, isPitchforkTool, PATTERN_GROUPS } from "../src/components/trading-view/constants/chartDrawings.ts";
import { layoutPattern, waveSequences } from "../src/components/trading-view/utils/patternDrawings.ts";

const anchors = [100, 200, 150, 225, 125, 240, 120].map(price => ({ price }));
const points = anchors.map(({ price }, i) => ({ x: 50 + i * 100, y: 300 - price }));
function render(tool, style = {}, handles = points.slice(0, DRAWING_POINTS[tool]), data = anchors) {
  const layout = { handles, pane: { width: 800, height: 400 }, color: style.color ?? defaultDrawingColor(tool), labels: [], segments: [], bands: [] };
  layoutPattern(tool, layout, style, data.slice(0, handles.length), []);
  return layout;
}

test("all 14 pattern menu entries support previews, drawing and coincident points", () => {
  assert.deepEqual(PATTERN_GROUPS.map(group => group.tools.length), [6, 5, 3]);
  const tools = PATTERN_GROUPS.flatMap(group => group.tools);
  assert.deepEqual(tools.map(tool => DRAWING_POINTS[tool]), [5, 5, 7, 4, 4, 7, 6, 4, 6, 4, 6, 2, 2, 2]);
  for (const tool of tools) {
    assert.ok(isEditorTool(tool));
    assert.equal(isPitchforkTool(tool), false);
    const drawing = render(tool);
    assert.ok(drawing.segments.length || drawing.paths?.length, tool);
    for (let n = 1; n <= DRAWING_POINTS[tool]; n++) {
      render(tool, {}, points.slice(0, n));
      const stacked = render(tool, {}, Array(n).fill(points[0]), Array(n).fill(anchors[0]));
      assert.doesNotMatch(JSON.stringify(stacked), /NaN|Infinity|null/);
    }
  }
});

test("harmonic ratios use price distances and distinguish Cypher from XABCD", () => {
  const ratios = tool => render(tool).labels.map(l => l.text).filter(text => text.includes("."));
  assert.deepEqual(ratios("XABCD Pattern"), ["0.500", "1.500", "1.333", "0.750"]);
  assert.deepEqual(ratios("Cypher Pattern"), ["0.500", "1.250", "0.800"]);
  assert.deepEqual(ratios("ABCD Pattern"), ["0.500", "1.500"]);
  const bare = render("XABCD Pattern", { showRatios: false, showPointLabels: false, showGuides: false, fill: false });
  assert.equal(bare.labels.length + bare.bands.length, 0);
  assert.equal(bare.segments.length, 4);
});

test("XABCD keeps the click order, with four ratios on dotted guides and two filled wings", () => {
  const clicks = [[351, 365], [483, 497], [537, 329], [367, 471], [638, 457]];
  const handles = clicks.map(([x, y]) => ({ x, y }));
  const prices = handles.map(({ y }) => ({ price: 50000 - y * 7 }));
  const { segments, labels, bands } = render("XABCD Pattern", {}, handles, prices);
  const [x, a, b, c, d] = handles;
  assert.deepEqual(segments.filter(s => !s.dash.length).map(s => [s.a, s.b]), [[x, a], [a, b], [b, c], [c, d]]);
  assert.deepEqual(bands.map(band => band.points), [[x, a, b], [b, c, d]]);
  assert.deepEqual(labels.slice(0, 5).map(l => l.text), [..."XABCD"]);
  assert.ok(labels.every(l => l.badge && l.color === "#2962ff"));
  const guides = [[x, b, "1.273"], [a, c, "0.845"], [b, d, "0.099"], [x, d, "0.303"]];
  assert.equal(segments.length, 8);
  for (const [from, to, ratio] of guides) {
    const guide = segments.find(s => s.a === from && s.b === to);
    assert.deepEqual(guide.dash, [1, 2]);
    assert.deepEqual(labels.find(l => l.text === ratio).at, { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 });
  }
});

test("ABCD has three green legs, two dotted ratios and no default background", () => {
  const clicks = [[351, 588], [576, 425], [673, 742], [939, 373]];
  const handles = clicks.map(([x, y]) => ({ x, y }));
  const prices = handles.map(({ y }) => ({ price: 50000 - 10 * y }));
  const [a, b, c, d] = handles;
  const { segments, labels, bands } = render("ABCD Pattern", {}, handles, prices);
  assert.equal(bands.length, 0);
  assert.deepEqual(segments.map(s => [s.a, s.b]), [[a, b], [b, c], [c, d], [a, c], [b, d]]);
  assert.deepEqual(segments.map(s => s.dash), [[], [], [], [2, 4], [2, 4]]);
  assert.ok(segments.every(s => s.color === "#089981"));
  assert.ok(labels.every(l => l.badge && l.color === "#089981"));
  assert.deepEqual(labels.map(l => l.text), ["A", "B", "C", "D", "1.945", "1.164"]);
  assert.deepEqual(labels.slice(4).map(l => l.at), [{ x: 512, y: 665 }, { x: 757.5, y: 399 }]);
  const custom = render("ABCD Pattern", { fill: true, color: "#cc4422", showGuides: false, showRatios: false });
  assert.equal(custom.bands.length, 1);
  assert.equal(custom.segments.length, 3);
  assert.equal(custom.labels.length, 4);
  assert.ok(custom.labels.every(l => l.color === "#cc4422"));
});

test("head and shoulders has three peaks and a neckline through the troughs", () => {
  const result = render("Head and Shoulders");
  assert.deepEqual(result.labels.map(l => l.text), ["Left Shoulder", "Head", "Right Shoulder"]);
  const neck = result.segments.at(-1);
  for (const p of [points[2], points[4]]) {
    const t = (p.x - neck.a.x) / (neck.b.x - neck.a.x);
    assert.equal(neck.a.y + t * (neck.b.y - neck.a.y), p.y);
  }
});

test("Elliott legs use the right sequence and configurable notation", () => {
  for (const [tool, sequence] of Object.entries(waveSequences)) {
    const result = render(tool, { waveNotation: "Brackets", showWaveOrigin: false });
    assert.equal(result.handles.length, sequence.length + 1);
    assert.deepEqual(result.labels.map(l => l.text), [...sequence].map(c => "[" + c + "]"));
    assert.equal(render(tool).labels[0].text, "(0)");
  }
});

test("cycles repeat at the selected interval and stay bounded when panned", () => {
  const cyclic = render("Cyclic Lines");
  assert.deepEqual(cyclic.segments.map(l => l.a.x), [50, 150, 250, 350, 450, 550, 650, 750]);
  const arcs = render("Time Cycles", { extendLeft: false }).paths;
  assert.equal(arcs[0].points[0].x, 50);
  assert.equal(arcs[0].points.at(-1).x, 150);
  assert.equal(arcs[1].points[0].x, 150);
  const sine = render("Sine Line", { extendLeft: false }).paths[0].points;
  assert.equal(sine[0].y, points[0].y);
  assert.ok(Math.abs(sine.find(p => p.x >= 150).y - points[1].y) < 0.3);
  const distant = points.slice(0, 2).map(p => ({ ...p, x: p.x - 1e7 }));
  assert.deepEqual(render("Cyclic Lines", {}, distant).segments.filter(s => s.a.x >= 0), cyclic.segments);
});
