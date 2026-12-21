import test from "node:test";
import assert from "node:assert/strict";
import { ANNOTATION_GROUPS, DRAWING_POINTS, isEditorTool } from "../src/components/trading-view/constants/chartDrawings.ts";
import { annotationLink, chartTextStyle, validAnnotation, drawAnnotation, hasInlineContent, resizeTable, resizeTableBox, tableCellAt } from "../src/components/trading-view/utils/annotations.ts";

test("the annotation menu keeps the two groups in order and assigns anchor counts", () => {
  const [notes, content] = ANNOTATION_GROUPS;
  assert.deepEqual(notes.tools, ["Text", "Note", "Price note", "Pin", "Table", "Callout", "Comment", "Price label", "Signpost", "Flag mark"]);
  assert.deepEqual(content.tools, ["Image", "Post", "Idea"]);
  for (const name of [...notes.tools, ...content.tools]) {
    assert.ok(isEditorTool(name));
    assert.equal(DRAWING_POINTS[name], ["Note", "Price note", "Callout"].includes(name) ? 2 : 1);
  }
});

test("link cards keep the requested source and discard tracking parameters", () => {
  const post = "https://x.com/test/status/100";
  const idea = "https://www.tradingview.com/chart/BTCUSD/example-idea/";
  assert.equal(annotationLink("Post", post + "?s=20"), post);
  assert.equal(annotationLink("Idea", idea + "#share"), idea);
  assert.equal(annotationLink("Idea", post), undefined);
  for (const value of ["http://x.com/u/status/1", "https://x.com.example.com/u/status/1", "https://x.com/home", "javascript:alert(1)"]) {
    assert.equal(annotationLink("Post", value), undefined);
  }
});

test("saved tables need rectangular cells and image data stays local", () => {
  assert.ok(validAnnotation({ tool: "Table", cells: [["A", "B"], ["", "1"]] }));
  for (const cells of [[], [["A"], ["B", "C"]], [[false]], [null]]) {
    assert.equal(validAnnotation({ tool: "Table", cells }), false);
  }
  assert.equal(validAnnotation({ tool: "Image", image: "https://example.org/a.png" }), false);
  assert.ok(validAnnotation({ tool: "Image", image: "data:image/webp;base64,AAAA" }));
  assert.ok(validAnnotation({ tool: "Text", text: "Old text" }));
});

test("a price note uses the formatted anchor price and leaves an editable hit area", () => {
  const texts = [];
  const ctx = new Proxy({
    measureText: text => ({ width: text.length * 7 }),
    fillText: text => texts.push(text),
  }, { get: (target, key) => target[key] ?? (() => {}) });
  const layout = { handles: [{ x: 5, y: 150 }, { x: 100, y: 100 }], color: "#2962ff", pane: { width: 500, height: 300 } };
  drawAnnotation(ctx, "Price note", { text: "Watch" }, layout, "Poppins", "#fff", "1.23456");
  assert.deepEqual(texts, ["1.23456", "Watch"]);
  assert.ok(layout.annotation.w >= 49 && layout.annotation.y < 100);
  assert.match(ctx.font, /Poppins/);
});

test("inline text and saved text share one selection box, without canvas text behind the editor", () => {
  const calls = [];
  const ctx = new Proxy({
    measureText: s => ({ width: s.length * 10 }),
    fillText: s => calls.push(s),
    strokeRect: () => calls.push(ctx.strokeStyle),
    arc: () => assert.fail("plain text has no circular handles"),
  }, { get: (target, key) => target[key] ?? (() => {}) });
  const layout = { handles: [{ x: 100, y: 75 }], color: "#2962ff", pane: { width: 500, height: 300 } };
  const style = chartTextStyle({}, false);
  assert.deepEqual(style, { textSize: 20, textColor: "#2d2d2d" });
  const draw = (editingText, selected) => drawAnnotation(ctx, "Text", {
    text: "first\nnext", style, editingText, selected,
  }, layout, "Poppins", "#fff", "");
  draw(true, true);
  assert.deepEqual(calls, []);
  assert.deepEqual(layout.annotation, { x: 100, y: 75, w: 58, h: 56 });
  const box = layout.annotation;
  draw(false, true);
  assert.deepEqual(layout.annotation, box);
  assert.deepEqual(calls, ["first", "next", "#2962ff"]);
  assert.match(ctx.font, /20px Poppins/);
  calls.length = 0;
  draw(false, false);
  assert.deepEqual(calls, ["first", "next"]);
});

test("screen anchors are limited to inline text and note labels", () => {
  const screenAnchor = { x: 0.25, y: 0.8 };
  assert.ok(validAnnotation({ tool: "Text", screenAnchor }));
  assert.ok(validAnnotation({ tool: "Note", screenAnchor }));
  assert.equal(validAnnotation({ tool: "Price note", screenAnchor }), false);
  for (const x of [NaN, -0.2, 1.1, null, "0.5"]) {
    assert.equal(validAnnotation({ tool: "Text", screenAnchor: { x, y: 0 } }), false);
  }
});

test("a note keeps its connector and label position while editing inline", () => {
  const calls = [];
  const ctx = new Proxy({
    measureText: s => ({ width: s.length * 10 }),
    moveTo: (x, y) => calls.push([x, y]),
    lineTo: (x, y) => calls.push([x, y]),
    fillText: s => calls.push(s),
    strokeRect: () => calls.push(ctx.strokeStyle),
  }, { get: (target, key) => target[key] ?? (() => {}) });
  const layout = { handles: [{ x: 40, y: 200 }, { x: 160, y: 100 }], color: "#2962ff", pane: { width: 500, height: 300 } };
  const draw = editingText => drawAnnotation(ctx, "Note", {
    text: "Note\nhere", selected: true, editingText,
  }, layout, "Poppins", "#fff", "");
  draw(true);
  assert.deepEqual(calls, [[40, 200], [160, 100]]);
  assert.deepEqual(layout.annotation, { x: 136, y: 44, w: 48, h: 56 });
  const box = layout.annotation;
  calls.length = 0;
  draw(false);
  assert.deepEqual(layout.annotation, box);
  assert.deepEqual(calls, [[40, 200], [160, 100], "Note", "here", "#2962ff"]);
  assert.match(ctx.font, /20px Poppins/);
});

test("table resizing preserves existing cells without changing the original draft", () => {
  const original = [["Name", "Price"], ["Pair", "101"]];
  const cells = resizeTable(original, 3, 3);
  assert.deepEqual(cells, [["Name", "Price", ""], ["Pair", "101", ""], ["", "", ""]]);
  cells[1][0] = "Updated";
  assert.equal(original[1][0], "Pair");
  assert.deepEqual(resizeTable(cells, 2, 1), [["Name"], ["Updated"]]);
  assert.ok(hasInlineContent({ tool: "Table", cells: resizeTable([], 3, 3) }));
  assert.ok(hasInlineContent({ tool: "Table", cells }));
  assert.ok(validAnnotation({ tool: "Table", cells, screenAnchor: { x: 0.25, y: 0.75 } }));
});

test("a table at the chart edge uses the same visible cells while editing and after save", () => {
  const values = [];
  const ctx = new Proxy({
    measureText: s => ({ width: s.length * 8 }),
    fillText: s => values.push(s),
  }, { get: (target, key) => target[key] ?? (() => {}) });
  const layout = { handles: [{ x: 288, y: 193 }], color: "#2962ff", pane: { width: 300, height: 200 } };
  const cells = [["Name", "Price"], ["Pair", "101"]];
  const draw = editingText => drawAnnotation(ctx, "Table", { cells, editingText }, layout, "Poppins", "#fff", "");
  draw(true);
  assert.deepEqual(values, []);
  const box = layout.annotation;
  assert.ok(box.x >= 0 && box.x + box.w <= layout.pane.width);
  assert.ok(box.y >= 0 && box.y + box.h <= layout.pane.height);
  assert.equal(tableCellAt(cells, box, box.x + 1, box.y + 1), 0);
  assert.equal(tableCellAt(cells, box, box.x + box.w - 1, box.y + box.h - 1), 3);
  draw(false);
  assert.deepEqual(layout.annotation, box);
  assert.deepEqual(values, cells.flat());
});

test("blank chart tables start with 120 by 31 pixel cells and resize around the opposite corner", () => {
  const cells = resizeTable([], 3, 3);
  const pane = { width: 980, height: 600 };
  const layout = { handles: [{ x: 200, y: 100 }], pane, color: "#dbdbdb" };
  const ctx = new Proxy({}, { get: () => () => {} });
  drawAnnotation(ctx, "Table", { cells, editingText: true }, layout, "Poppins", "#fff", "");
  const box = layout.annotation;
  assert.deepEqual(box, { x: 200, y: 100, w: 360, h: 93 });
  for (const corner of ["nw", "ne", "sw", "se"]) {
    const next = resizeTableBox(box, corner, 30, 15, pane, 3, 3);
    assert.equal(next.x, corner.endsWith("w") ? 230 : 200);
    assert.equal(next.y, corner.startsWith("n") ? 115 : 100);
    assert.equal(next.w, corner.endsWith("w") ? 330 : 390);
    assert.equal(next.h, corner.startsWith("n") ? 78 : 108);
  }
  assert.deepEqual(resizeTableBox(box, "se", -500, -500, pane, 3, 3), { x: 200, y: 100, w: 126, h: 60 });
  assert.equal(validAnnotation({ tool: "Table", cells, tableCellSize: { width: -5, height: 31 } }), false);
});
