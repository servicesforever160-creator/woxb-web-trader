import assert from "node:assert/strict";
import test from "node:test";
import { candleCountdown } from "../src/components/trading-view/utils/candleCountdown.ts";

test("countdown follows the candle time, including after a delayed timer tick", () => {
  const start = Date.parse("2026-12-19T12:00:00Z");
  assert.equal(candleCountdown(start, 300, start), "05:00");
  assert.equal(candleCountdown(start, 300, start + 127500), "02:53");
  assert.equal(candleCountdown(start, 300, start + 299999), "00:01");
  assert.equal(candleCountdown(start, 3600, start), "60:00");
});

test("countdown waits for the next candle and ignores invalid dates", () => {
  assert.equal(candleCountdown(0, 60, 60000), null);
  assert.equal(candleCountdown(0, 60, 90000), null);
  assert.equal(candleCountdown(60000, 60, 59999), null);
  assert.equal(candleCountdown(NaN, 60, 0), null);
  assert.equal(candleCountdown(60000, 60, 90000), "00:30");
});
