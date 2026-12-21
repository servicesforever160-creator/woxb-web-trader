import test from "node:test";
import assert from "node:assert/strict";
import { defaultDrawingColor, DRAWING_POINTS, isEditorTool, isShapeTool, LINE_SHORTCUTS, SHAPE_GROUPS } from "../src/components/trading-view/constants/chartDrawings.ts";
import { layoutShape } from "../src/components/trading-view/utils/shapeDrawings.ts";

const points = [{ x: 10, y: 40 }, { x: 110, y: 40 }, { x: 50, y: 90 }, { x: 85, y: 12 }];
function render(tool, input = points.slice(0, DRAWING_POINTS[tool]), style = {}, closed = false) {
  const layout = { handles: [...input], paths: [], bands: [], color: defaultDrawingColor(tool) };
  layoutShape(tool, layout, style, [], closed);
  return layout;
}
const near = (a, b) => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 0.001);

test("brush menu registers 16 editable tools with finite previews", () => {
  assert.deepEqual(SHAPE_GROUPS.map(g => [g.title, g.tools.length]), [["Brushes", 2], ["Arrows", 4], ["Shapes", 10]]);
  assert.equal(LINE_SHORTCUTS.Rectangle, "Shift+R");
  for (const tool of SHAPE_GROUPS.flatMap(g => g.tools)) {
    assert.ok(isShapeTool(tool) && isEditorTool(tool));
    assert.ok(render(tool).paths.length, tool);
    for (let i = 1; i <= DRAWING_POINTS[tool]; i++) {
      for (const input of [points.slice(0, i), Array(i).fill(points[0])]) {
        const layout = render(tool, input);
        assert.doesNotMatch(JSON.stringify(layout), /NaN|Infinity|null/);
      }
    }
  }
});

test("highlighter is translucent and wide, strokes move as a unit", () => {
  const brush = render("Brush", points);
  const marker = render("Highlighter", points);
  assert.equal(brush.paths[0].opacity, 1);
  assert.ok(marker.paths[0].opacity < 1);
  assert.ok(marker.paths[0].width > brush.paths[0].width);
  assert.deepEqual(marker.paths[0].points, points);
  assert.equal(marker.handles.length, 0);
});

test("arrows, open paths and closed polylines keep their distinct endpoints", () => {
  assert.equal(render("Arrow mark up").color, "#089981");
  assert.equal(render("Arrow mark down").color, "#f23645");
  assert.equal(render("Arrow marker").bands[0].opacity, 1);
  assert.deepEqual(render("Path", points).paths[1].points[1], points.at(-1));
  assert.deepEqual(render("Polyline", points).paths[0].points, points);
  const polygon = render("Polyline", points, {}, true);
  assert.deepEqual(polygon.paths[0].points.at(-1), points[0]);
  assert.equal(polygon.bands.length, 1);
});

test("rectangles have edge grips and rotated sides remain perpendicular", () => {
  const rect = render("Rectangle", [points[0], points[2]], { fill: false });
  assert.equal(rect.handles.length, 8);
  assert.equal(rect.bands.length, 0);
  const [a, b, c, d] = render("Rotated rectangle", [points[0], points[2], points[1]]).bands[0].points;
  assert.ok(Math.abs((a.x - b.x) * (c.x - b.x) + (a.y - b.y) * (c.y - b.y)) < 1e-6);
  near({ x: c.x + a.x - b.x, y: c.y + a.y - b.y }, d);
});

test("round shapes, arcs and curves follow control points", () => {
  const circle = render("Circle").paths[0].points;
  for (const p of circle) assert.ok(Math.abs(Math.hypot(p.x - 10, p.y - 40) - 100) < 1e-6);
  const ellipse = render("Ellipse");
  near(ellipse.handles[2], { x: 60, y: 90 });
  for (const tool of ["Arc", "Curve", "Double curve"]) {
    const { handles, paths } = render(tool);
    near(paths[0].points[0], handles[0]);
    near(paths[0].points.at(-1), handles[1]);
    for (const anchor of handles.slice(2)) {
      assert.ok(paths[0].points.some(p => Math.hypot(p.x - anchor.x, p.y - anchor.y) < 5), tool);
    }
  }
});
