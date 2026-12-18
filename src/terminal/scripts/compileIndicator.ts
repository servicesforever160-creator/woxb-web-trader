import { parser } from "@lezer/python";
import type { SyntaxNode } from "@lezer/common";
import type { ChartCandle } from "../../components/trading-view/types/chart";
import type { IndicatorDefinition } from "../../components/trading-view/types/indicators";
import { sma, ema, rma, wma } from "../../components/trading-view/utils/indicatorMath";
import { relativeStrength } from "../../components/trading-view/utils/indicatorStudies";

export const starter = "# indie:lang_version = 5\nfrom indie import indicator\n\n@indicator('New indicator', overlay_main_pane=True)\ndef Main(self):\n    return self.close[0]\n";

export const examples = {
  "EMA Cross": "# indie:lang_version = 5\nfrom indie import indicator\nfrom indie.algorithms import Ema\n\n@indicator('EMA Cross', overlay_main_pane=True)\ndef Main(self):\n    fast = Ema.new(self.close, 9)\n    slow = Ema.new(self.close, 26)\n    return fast[0], slow[0]\n",
  "RSI 14": "# indie:lang_version = 5\nfrom indie import indicator\nfrom indie.algorithms import Rsi\n\n@indicator('RSI 14', overlay_main_pane=False)\ndef Main(self):\n    return Rsi.new(self.close, 14)[0]\n",
};

const algorithms = new Map(Object.entries({ Sma: sma, Ema: ema, Wma: wma, Rma: rma, Rsi: relativeStrength }));
const colors = new Map(Object.entries({
  BLUE: "#2962ff", RED: "#f23645", GREEN: "#089981", ORANGE: "#ff9800", PURPLE: "#9c27b0",
  YELLOW: "#efb800", GRAY: "#808080", WHITE: "#ffffff", BLACK: "#000000", TEAL: "#009688",
}));
const palette = ["#2962ff", "#ff9800", "#089981", "#9c27b0"];
type Series = (bars: ChartCandle[]) => number[];

function children(node: SyntaxNode) {
  const list: SyntaxNode[] = [];
  for (let child = node.firstChild; child; child = child.nextSibling) {
    if (child.name !== "Comment" && child.name !== ",") list.push(child);
  }
  return list;
}

// Read a limited set of syntax nodes into chart calculations. Never execute script text.
export function compileIndicator(source: string): IndicatorDefinition {
  if (source.length > 16000) throw new Error("Use at most 16,000 characters per indicator.");
  const tree = parser.parse(source);
  const text = (node: SyntaxNode) => source.slice(node.from, node.to);
  function fail(node: { from: number }, message: string): never {
    throw new Error("Line " + source.slice(0, node.from).split("\n").length + " · " + message);
  }
  tree.iterate({ enter: node => { if (node.type.isError) fail(node, "Check the syntax and indentation."); } });
  const top = children(tree.topNode);
  const main = top.pop();
  for (const item of top) {
    if (item.name !== "ImportStatement" || !/^from\s+indie(?:\.algorithms)?\s+import\s+/.test(text(item))) {
      fail(item, "Only imports from indie and indie.algorithms are supported.");
    }
  }
  if (!main || main.name !== "DecoratedStatement") throw new Error("Expected @indicator and def Main(self).");
  const decorators = children(main);
  const fn = decorators.pop();
  if (!fn || fn.name !== "FunctionDefinition" || !/^def\s+Main\s*\(\s*self\s*\)\s*:/.test(text(fn))) {
    return fail(main, "Use def Main(self):");
  }

  let label = "";
  let overlay = false;
  const lineColors: string[] = [];
  for (const decorator of decorators) {
    const value = text(decorator).trim();
    const info = /^@indicator\(\s*(['"])(.{1,80}?)\1\s*(?:,\s*overlay_main_pane\s*=\s*(True|False)\s*)?\)$/.exec(value);
    if (info && !label) {
      label = info[2].trim();
      overlay = info[3] === "True";
      continue;
    }
    const line = /^@plot\.line\(\s*color\s*=\s*color\.(\w+)\s*\)$/.exec(value);
    const color = line && colors.get(line[1]);
    if (!color) fail(decorator, "Use @indicator('Name', overlay_main_pane=True) or @plot.line(color=color.BLUE).");
    lineColors.push(color);
  }
  if (!label) fail(main, "Give @indicator a name.");

  const constants = new Map<string, number>();
  const variables = new Map<string, Series>();
  let operations = 0;
  let studies = 0;
  function integer(node: SyntaxNode, min: number, max: number) {
    const n = constants.get(text(node)) ?? Number(text(node));
    if (!Number.isInteger(n) || n < min || n > max) fail(node, "Expected an integer from " + min + " to " + max + ".");
    return n;
  }
  function expression(node: SyntaxNode): Series {
    if (++operations > 96) fail(node, "Simplify this expression.");
    const value = text(node);
    if (node.name === "Number" && Number.isFinite(Number(value))) return bars => bars.map(() => Number(value));
    const variable = variables.get(value);
    if (variable) return variable;
    const parts = children(node);
    const [left, op, right] = parts;
    if (node.name === "ParenthesizedExpression") return expression(op);
    if (node.name === "UnaryExpression" && text(left) === "-") {
      const input = expression(op);
      return bars => input(bars).map(v => -v);
    }
    if (node.name === "MemberExpression") {
      if (op.name === "Subscript") {
        const subscript = children(op);
        if (subscript.length !== 3) fail(op, "Use a single candle offset, e.g. [0].");
        const offset = integer(subscript[1], 0, 10000);
        const input = expression(left);
        if (!offset) return input;
        return bars => input(bars).map((_, i, values) => values[i - offset] ?? NaN);
      }
      if (text(left) === "self") {
        const field = text(right);
        if (field === "high" || field === "low" || field === "open" || field === "close" || field === "volume") {
          return bars => bars.map(bar => bar[field]);
        }
        if (field === "hl2") return bars => bars.map(b => (b.high + b.low) / 2);
        if (field === "hlc3") return bars => bars.map(b => (b.high + b.low + b.close) / 3);
      }
    }
    if (node.name === "BinaryExpression") {
      const a = expression(left);
      const b = expression(right);
      const operator = text(op);
      if (!["+", "-", "*", "/"].includes(operator)) fail(op, "Use +, -, * or /.");
      return bars => {
        const rhs = b(bars);
        return a(bars).map((v, i) => {
          const w = rhs[i];
          if (operator === "+") return v + w;
          if (operator === "-") return v - w;
          if (operator === "*") return v * w;
          return w === 0 ? NaN : v / w;
        });
      };
    }
    if (node.name === "CallExpression") {
      const name = /^(\w+)\.new$/.exec(text(left))?.[1];
      const study = name && algorithms.get(name);
      const args = children(op).slice(1, -1);
      if (!study || args.length !== 2) fail(node, "Use Sma, Ema, Wma, Rma or Rsi, e.g. Ema.new(self.close, 9)[0].");
      if (++studies > 8) fail(node, "Use up to 8 studies per indicator.");
      const input = expression(args[0]);
      const period = integer(args[1], 1, 500);
      return bars => study(input(bars), period);
    }
    return fail(node, "Unsupported expression “" + value.slice(0, 60) + "”. Try self.close[0].");
  }

  const body = children(fn.getChild("Body")!).slice(1);
  const result = body.pop();
  if (!result || result.name !== "ReturnStatement") return fail(fn, "End Main with a return statement.");
  const assignments: Series[] = [];
  const locals: number[][] = [];
  for (const step of body) {
    const parts = children(step);
    if (step.name !== "AssignStatement" || parts.length !== 3 || parts[0].name !== "VariableName") {
      fail(step, "Only variable assignments and a final return are supported.");
    }
    const name = text(parts[0]);
    const slot = assignments.push(expression(parts[2])) - 1;
    variables.set(name, () => locals[slot]);
    constants.delete(name);
    if (parts[2].name === "Number") constants.set(name, Number(text(parts[2])));
  }
  const outputs = children(result).slice(1);
  if (!outputs.length || outputs.length > 4) fail(result, "Return one to four lines.");
  if (lineColors.length && lineColors.length !== outputs.length) fail(result, "Include one @plot.line per output.");
  const lines = outputs.map(expression);
  return {
    label, placement: overlay ? "price" : "pane",
    calculate(bars) {
      try {
        for (const read of assignments) locals.push(read(bars));
        return lines.map((read, i) => ({
          title: lines.length === 1 ? label : label + " " + (i + 1),
          // Out-of-range values must not break the chart's price scale.
          values: read(bars).map(v => Math.abs(v) < Number.MAX_SAFE_INTEGER / 100 ? v : NaN),
          color: lineColors[i] ?? palette[i],
        }));
      } finally {
        locals.length = 0;
      }
    },
  };
}
