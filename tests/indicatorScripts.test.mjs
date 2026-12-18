import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

// Next resolves the chart's extensionless TypeScript imports automatically.
const hooks = registerHooks({
  resolve(specifier, context, next) {
    return next(/\/indicator(Math|Studies)$/.test(specifier) ? specifier + ".ts" : specifier, context);
  },
});
const { compileIndicator, starter, examples } = await import("../src/terminal/scripts/compileIndicator.ts");
hooks.deregister();

const candles = Array.from({ length: 30 }, (_, i) => ({
  time: 300 * i, low: 98 + i, high: 102 + i, open: 99 + i, close: 100 + i, volume: 10,
}));
const formula = text => starter.replace("return self.close[0]", text);

test("starter plots candle closes, updates on a new candle and supports historical references", () => {
  const initial = compileIndicator(starter);
  assert.equal(initial.placement, "price");
  assert.deepEqual(initial.calculate(candles.slice(0, 2))[0].values, [100, 101]);
  assert.equal(initial.calculate(candles)[0].values.at(-1), 129);
  const mid = compileIndicator(formula("return (self.high[1] + self.low[1]) / 2"));
  assert.deepEqual(mid.calculate(candles.slice(0, 3))[0].values, [NaN, 100, 101]);
});

test("EMA Cross and RSI examples calculate multiple price lines and a separate pane", () => {
  const ema = compileIndicator(examples["EMA Cross"]);
  const [fast, slow] = ema.calculate(candles);
  assert.equal(fast.values[1], 100.2);
  assert.ok(slow.values[1] < fast.values[1]);
  assert.notEqual(fast.color, slow.color);
  const rsi = compileIndicator(examples["RSI 14"]);
  assert.equal(rsi.placement, "pane");
  assert.equal(rsi.calculate(candles)[0].values.at(-1), 100);
});

test("assigned lengths, warmup, custom line color and invalid numeric results", () => {
  const script = formula("period = 2\n    return Sma.new(self.close, period)[0]")
    .replace("def Main", "@plot.line(color=color.RED)\ndef Main");
  const [line] = compileIndicator(script).calculate(candles);
  assert.equal(line.color, "#f23645");
  assert.deepEqual(line.values.slice(0, 3), [NaN, 100.5, 101.5]);
  for (const invalid of ["self.close[0] / 0", "1e25"]) {
    assert.ok(compileIndicator(formula("return " + invalid)).calculate(candles)[0].values.every(Number.isNaN));
  }
});

test("rejects unsupported statements, unsafe calls and invalid candle offsets before plotting", () => {
  for (const input of ["self.close[-1]", "self.unknown[0]", "open('file')", "Ema.new(self.close, 0)[0]", "self.close["]) {
    assert.throws(() => compileIndicator(formula("return " + input)), /Line/);
  }
  assert.throws(() => compileIndicator("import os\n" + starter), /Line 1/);
  assert.throws(() => compileIndicator(formula("while True:\n        pass")), /return statement/);
});
