import assert from "node:assert/strict";
import test from "node:test";
import { evaluateAlerts, readAlerts } from "../src/terminal/alerts/priceAlerts.ts";

const alert = {
  id: "a", symbol: "AAPL", label: "AAPL", price: 330.24, side: "bid",
  expires: 1000, days: 7, note: "test", recurring: false, last: -1,
};
const start = (fields = {}) => ({ active: [{ ...alert, ...fields }], history: [] });
const update = (book, bid, ask, now = 100) =>
  evaluateAlerts(book, { AAPL: { bid: { price: bid }, ask: { price: ask } } }, now);

test("Bid and Ask are independent and a crossing can skip the exact level", () => {
  const book = start();
  assert.equal(update(book, 330, 331), book);
  const result = update(book, 332, 333);
  assert.equal(result.active.length, 0);
  assert.equal(result.history[0].observed, 332);
  assert.equal(update(result, 320, 321), result);
  const ask = start({ side: "ask", last: 1 });
  assert.equal(update(ask, 330, 331), ask);
  assert.equal(update(ask, 329, 330.24).history[0].status, "Triggered");
});

test("Recurring alerts fire once per touch, then rearm after departure", () => {
  const hit = update(start({ recurring: true }), 330.24);
  assert.equal(hit.active.length, 1);
  assert.equal(update(hit, 330.24), hit);
  const away = update(hit, 331);
  assert.equal(away.history.length, 1);
  const back = update(readAlerts(JSON.stringify(away)), 329);
  assert.equal(back.history.length, 2);
  assert.equal(back.active[0].last, -1);
});

test("An alert created at market waits for a return to the price", () => {
  const book = start({ last: 0 });
  assert.equal(update(book, 330.24), book);
  const away = update(book, 329);
  assert.equal(away.history.length, 0);
  assert.equal(update(away, 330.24).history.length, 1);
});

test("Missing quotes do not trigger and expiry takes priority", () => {
  const book = start({ last: null });
  assert.equal(evaluateAlerts(book, {}, 1), book);
  const armed = update(book, 328);
  assert.equal(armed.history.length, 0);
  const expired = update(armed, 332, 333, 1000);
  assert.equal(expired.active.length, 0);
  assert.equal(expired.history[0].status, "Expired");
  assert.equal(evaluateAlerts(book, {}, 1100).history[0].time, 1000);
  assert.deepEqual(readAlerts("{"), { active: [], history: [] });
});
