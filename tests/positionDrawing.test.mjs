import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_POSITION, layoutPosition, STOP_COLOR, TARGET_COLOR, updatePositionExits,
} from "../src/components/trading-view/utils/positionDrawing.ts";
import { createCandleIndex } from "../src/components/trading-view/utils/projectionData.ts";

function position(long = false) {
  return {
    id: 0,
    tool: long ? "Long Position" : "Short Position",
    position: { ...DEFAULT_POSITION, precision: 2 },
    points: [
      { time: 300, price: 100, barOffset: 0 },
      { time: 900, price: long ? 120 : 80, barOffset: 0 },
      { time: 900, price: long ? 90 : 110, barOffset: 0 },
    ],
  };
}

const bar = (time, high, low, open = 100) => ({ time, high, low, open, close: 100 });
const resolve = (drawing, ...bars) => updatePositionExits([drawing], bars, 300)[0];

function layout(drawing, current, fromX = 0) {
  const result = {
    handles: drawing.points.map((point, i) => ({ x: i ? 200 : 0, y: 150 - point.price })),
    bands: [], segments: [],
  };
  layoutPosition(drawing, result, current, 150 - current, { fromX, toX: 120 });
  return result;
}

test("short SL wick fills the whole red zone even after a later TP", () => {
  const drawing = resolve(position(), bar(300, 110, 99), bar(600, 101, 75));
  const { bands, position: stats } = layout(drawing, 85);
  assert.equal(bands.length, 2);
  const stop = bands.find(band => band.color === STOP_COLOR);
  assert.deepEqual(stop.points.map(p => p.y), [50, 50, 40, 40]);
  assert.ok(stop.opacity > bands.find(band => band.color === TARGET_COLOR).opacity);
  assert.match(stats.pnl, /SL hit.*-10.00/);
});

test("long and short use the first touch, including exact equality", () => {
  for (const long of [true, false]) {
    const stop = long ? bar(300, 101, 90) : bar(300, 110, 95);
    const target = long ? bar(300, 120, 95) : bar(300, 105, 80);
    for (const [first, second, level] of [[target, stop, "TP"], [stop, target, "SL"]]) {
      const drawing = resolve(position(long), first, { ...second, time: 600 });
      assert.equal(drawing.positionExit.level, level);
    }
  }
});

test("same candle preserves an observed TP after reload, otherwise uses the open then SL", () => {
  const hit = resolve(position(), bar(300, 105, 80));
  const both = bar(300, 112, 79);
  assert.equal(resolve(JSON.parse(JSON.stringify(hit)), both).positionExit.level, "TP");
  assert.equal(resolve(position(), both).positionExit.level, "SL");
  assert.equal(resolve(position(), { ...both, open: 79 }).positionExit.level, "TP");
});

test("before a hit, partial fill follows the current price inside the drawing's time range", () => {
  const open = resolve(position(), bar(0, 112, 79), bar(300, 105, 83), bar(1200, 112, 79));
  assert.equal(open.positionExit, undefined);
  const progress = (price, color) => layout(open, price).bands.filter(band => band.color === color)[1];
  assert.equal(progress(92, TARGET_COLOR).points[2].y, 58);
  assert.equal(progress(102, STOP_COLOR).points[2].y, 48);
  assert.equal(resolve(position(), bar(600, 112, 79)).positionExit, undefined);
});

test("progress starts at the entry candle, leaving the earlier part of the box light", () => {
  for (const long of [false, true]) {
    const drawing = resolve(position(long), bar(300, 98, 96, 97), bar(600, 101, 99));
    assert.equal(drawing.positionEntryTime, 600);
    for (const [price, color] of [[long ? 105 : 95, TARGET_COLOR], [long ? 98 : 102, STOP_COLOR]]) {
      const { bands, segments } = layout(drawing, price, 64);
      const [base, fill] = bands.filter(band => band.color === color);
      assert.deepEqual(base.points.map(p => p.x), [0, 200, 200, 0]);
      assert.deepEqual(fill.points.map(p => p.x), [64, 200, 200, 64]);
      assert.deepEqual(fill.points[0], segments.at(-1).a);
      assert.equal(fill.points[2].y, 150 - price);
    }
  }
});

test("a later TP or SL fills to the hit level without darkening the pre-entry area", () => {
  for (const [hit, color, price] of [[bar(900, 101, 79), TARGET_COLOR, 80], [bar(900, 112, 99), STOP_COLOR, 110]]) {
    const drawing = resolve(position(), bar(300, 98, 96, 97), bar(600, 101, 99), hit);
    const { bands } = layout(drawing, 100, 64);
    const [base, fill] = bands.filter(band => band.color === color);
    assert.equal(base.opacity, 0.2);
    assert.deepEqual(fill.points.map(p => p.x), [64, 200, 200, 64]);
    assert.equal(fill.points[2].y, 150 - price);
  }
});

test("moving a level or shortening the drawing recalculates the result", () => {
  const bars = [bar(300, 102, 97), bar(600, 115, 95)];
  const drawing = resolve(position(), ...bars);
  assert.equal(drawing.positionExit.level, "SL");
  drawing.points[2].price = 120;
  assert.equal(resolve(drawing, ...bars).positionExit, undefined);
  drawing.points[2].price = 110;
  drawing.points[1].barOffset = -2;
  assert.equal(resolve(drawing, ...bars).positionExit, undefined);
});

test("XAU short shades up to the last close and draws the dashed diagonal to that candle", () => {
  const gold = position();
  gold.position.precision = 3;
  gold.points[0].price = 3691.434;
  gold.points[1].price = 3663.195;
  gold.points[2].price = 3696.317;
  const drawing = resolve(gold, bar(300, 3692, 3683, 3691.8), bar(600, 3684, 3670, 3683));
  const { bands, segments, position: stats } = layout(drawing, 3674.458);
  const green = bands.filter(band => band.color === TARGET_COLOR);
  assert.equal(green.length, 2);
  assert.equal(green[0].points[2].y, 150 - 3663.195);
  assert.equal(green[1].points[2].y, 150 - 3674.458);
  const guide = segments.find(segment => segment.dash.length);
  assert.deepEqual(guide.a, { x: 0, y: 150 - 3691.434 });
  assert.deepEqual(guide.b, { x: 120, y: 150 - 3674.458 });
  assert.match(stats.pnl, /Open P&L: 16\.976/);
});

test("a level touched before entry does not close or shade the drawing", () => {
  const earlier = bar(300, 115, 105, 108);
  const waiting = resolve(position(), earlier);
  assert.equal(waiting.positionExit, undefined);
  assert.equal(layout(waiting, 111).bands.length, 2);
  assert.equal(layout(waiting, 111).segments.some(segment => segment.dash.length), false);
  const hit = resolve(waiting, earlier, bar(600, 101, 79));
  assert.equal(hit.positionEntryTime, 600);
  assert.equal(hit.positionExit.level, "TP");
  assert.equal(layout(hit, 115).segments.at(-1).b.y, 150 - 80);
  hit.points[0].price = 104;
  assert.equal(resolve(hit, earlier, bar(600, 101, 79)).positionExit, undefined);
});

test("right edge stops at the last available candle and excludes later bars", () => {
  const index = createCandleIndex();
  index.set([bar(300, 101, 99), bar(600, 102, 98), bar(900, 103, 97)]);
  const edge = { time: 600, barOffset: 0 };
  assert.equal(index.positionBar(edge).time, 600);
  assert.equal(index.positionBar({ ...edge, barOffset: 8 }).time, 900);
});
