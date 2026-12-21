import assert from "node:assert/strict";
import test from "node:test";
import {
  lockedRange, previousDayClose, priceBarRatio, readScaleOptions, scaleDefaults, visiblePrices,
} from "../src/components/trading-view/utils/priceScale.ts";

test("saved scale settings recover from corrupt or out-of-range values", () => {
  assert.deepEqual(readScaleOptions("{"), scaleDefaults);
  assert.deepEqual(readScaleOptions('{"mode":4,"top":70,"bottom":-2,"plus":"no","left":true,"extra":1}'),
    { ...scaleDefaults, left: true });
  const options = { ...scaleDefaults, mode: 3, top: 0, bottom: 45, plus: false, bidAskLabels: true };
  assert.deepEqual(readScaleOptions(JSON.stringify(options)), options);
});

const candles = [
  { time: 86399, high: 18, low: 3, close: 14 },
  { time: 259200, high: 11, low: 9, close: 10 },
  { time: 259500, high: 15, low: 8, close: 12 },
];

test("high, low and average use the candles within the visible range", () => {
  assert.deepEqual(visiblePrices(candles, 0.5, 5), { high: 15, low: 8, average: 11 });
  assert.deepEqual(visiblePrices(candles, -3, 1.8), { high: 18, low: 3, average: 12 });
  assert.equal(visiblePrices(candles, 3, 10), undefined);
  assert.equal(visiblePrices([], -3, 5), undefined);
});

test("previous close skips days with no loaded candles and excludes the latest UTC day", () => {
  assert.equal(previousDayClose(candles), 14);
  assert.equal(previousDayClose(candles.slice(1)), undefined);
  assert.equal(previousDayClose([]), undefined);
});

test("locked scale preserves the price per bar while zooming and resizing", () => {
  const ratio = priceBarRatio(100, 400, 8);
  assert.equal(ratio, 2);
  const range = lockedRange(70, ratio, 600, 16);
  assert.deepEqual(range, { from: 32.5, to: 107.5 });
  assert.equal(priceBarRatio(range.to - range.from, 600, 16), ratio);
  assert.equal(priceBarRatio(100, 0, 8), null);
  assert.equal(lockedRange(70, ratio, 600, 0), undefined);
});
