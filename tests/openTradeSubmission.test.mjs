import assert from "node:assert/strict";
import test from "node:test";
import {
  getActiveSubmission, loadOpenTrades, matchExecution, readTradeExecution, storeOpenTrades,
} from "../src/terminal/utils/openTradeSubmission.ts";

const order = (key, phase = "pending") => ({
  key, phase, orderLinkId: phase === "pending" ? "link-" + key : undefined,
  body: JSON.stringify({ account_id: "a", type: "Buy", lots: 0.1, symbol: "BTC/USD" }),
});

test("accepted orders leave the form available while sending or uncertain orders block it", () => {
  const pending = [order("one"), order("two")];
  assert.equal(getActiveSubmission(pending), undefined);
  for (const phase of ["sending", "uncertain"]) {
    const active = order("three", phase);
    assert.equal(getActiveSubmission([...pending, active]), active);
  }
});

test("out-of-order fills of identical trades match only their own submission", () => {
  const first = order("one");
  const second = order("two");
  const third = order("three", "sending");
  const orders = [first, second, third];
  assert.equal(matchExecution(orders, { orderLinkId: "link-two" }), second);
  assert.equal(matchExecution([first, third], { orderLinkId: "link-two" }), undefined);
  assert.equal(matchExecution(orders, { orderLinkId: "three" }), third);
  const unlinked = { ...first, orderLinkId: undefined, tradeId: "T1" };
  assert.equal(matchExecution([unlinked, second], { orderLinkId: "unknown", tradeId: "T1" }), unlinked);
});

test("ignore execution messages from another account and close events", () => {
  const payload = {
    action: "open", account_id: "a", order_link_id: "link-one", trade_id: "T1",
    status: "FILLED", requested_quantity: "1", filled_quantity: "1",
  };
  assert.equal(readTradeExecution(payload, "b"), undefined);
  assert.equal(readTradeExecution({ ...payload, action: "close" }, "a"), undefined);
  assert.equal(readTradeExecution(payload, "a").tradeId, "T1");
});

test("restore legacy and multiple orders, retaining the original retry key and body", () => {
  let saved = JSON.stringify(order("one"));
  globalThis.window = {};
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: {
    getItem: () => saved,
    setItem: (_, value) => { saved = value; },
    removeItem: () => { saved = null; },
  } });
  try {
    const [first] = loadOpenTrades("a");
    assert.equal(first.orderLinkId, "link-one");
    const sending = order("two", "sending");
    storeOpenTrades("a", [first, sending]);
    const restored = loadOpenTrades("a");
    assert.equal(restored.length, 2);
    assert.deepEqual(loadOpenTrades("b"), []);
    const retry = getActiveSubmission(restored);
    assert.equal(retry.phase, "uncertain");
    assert.equal(retry.key, sending.key);
    assert.equal(retry.body, sending.body);
    storeOpenTrades("a", [first]);
    assert.deepEqual(loadOpenTrades("a"), [first]);
    storeOpenTrades("a", []);
    assert.equal(saved, null);
  } finally {
    delete globalThis.sessionStorage;
    delete globalThis.window;
  }
});
