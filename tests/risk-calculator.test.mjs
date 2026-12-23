import assert from "node:assert/strict";
import test from "node:test";
import { sizeByRisk } from "../src/terminal/order-panel/protectionEstimate.ts";

const gold = {
  account: { currency: "USD", contractSize: 100, equity: 1000, balance: 1200 },
  risk: { unit: "amount", value: "10.50" },
  symbol: "XAU/USD", side: "Buy", entry: 3598.126, stop: 3597.126, quotes: {},
};

test("rounds down to whole hundredths of a lot, including the minimum", () => {
  assert.equal(sizeByRisk(gold).volume, "0.10");
  const amount = value => sizeByRisk({ ...gold, risk: { unit: "amount", value } });
  assert.equal(amount("1").volume, "0.01");
  assert.equal(amount("0.99").volume, undefined);
  assert.equal(amount("0").volume, undefined);
  assert.equal(amount("-1").volume, undefined);
});

test("percent risk follows equity and stops sizing when equity is hidden", () => {
  const order = { ...gold, side: "Sell", stop: 3599.126, risk: { unit: "percent", value: "2" } };
  assert.equal(sizeByRisk(order).volume, "0.20");
  assert.equal(sizeByRisk({ ...order, entry: 3597.126 }).volume, "0.10");
  assert.equal(sizeByRisk({ ...order, account: { ...gold.account, equity: undefined } }).volume, undefined);
  assert.equal(sizeByRisk({ ...order, risk: { unit: "percent", value: "101" } }).volume, undefined);
});

test("requires a valid adverse stop, side, entry and reported contract size", () => {
  for (const patch of [
    { side: undefined }, { entry: undefined }, { stop: undefined }, { stop: gold.entry },
    { stop: gold.entry + 1 }, { side: "Sell" }, { account: { currency: "USD" } },
    { account: { currency: "USD", contractSize: NaN } },
  ]) {
    assert.equal(sizeByRisk({ ...gold, ...patch }).volume, undefined);
  }
});

test("uses the loss-side FX conversion and rejects missing cross rates", () => {
  const order = {
    ...gold, symbol: "EUR/GBP", entry: 0.865, stop: 0.864,
    risk: { unit: "amount", value: "25" }, account: { currency: "USD", contractSize: 100000 },
  };
  assert.equal(sizeByRisk(order).volume, undefined);
  const direct = { "GBP/USD": { bid: { price: 1.15 }, ask: { price: 1.25 } } };
  const inverse = { "USD/GBP": { bid: { price: 0.8 }, ask: { price: 0.89 } } };
  assert.equal(sizeByRisk({ ...order, quotes: direct }).volume, "0.20");
  assert.equal(sizeByRisk({ ...order, quotes: inverse }).volume, "0.20");
});
