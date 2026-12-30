import { parser } from "@lezer/python";
import type { SyntaxNode } from "@lezer/common";
import type { ChartCandle } from "../../components/trading-view/types/chart";
import type { IndicatorDefinition } from "../../components/trading-view/types/indicators";
import { sma, ema, rma, wma } from "../../components/trading-view/utils/indicatorMath";
import { relativeStrength } from "../../components/trading-view/utils/indicatorStudies";

export type ScriptLanguage = "pine" | "indie";

export const starter = '//@version=6\nindicator("New indicator", overlay=true)\nplot(close)\n';
export const indieStarter = "# indie:lang_version = 5\nfrom indie import indicator\n\n@indicator('New indicator', overlay_main_pane=True)\ndef Main(self):\n    return self.close[0]\n";

export function scriptLanguage(code: string, fallback: ScriptLanguage = "pine"): ScriptLanguage {
  if (/^[ \t]*(?:\/\/@version\s*=|indicator\s*\(|strategy\s*\(|plot\s*\()/m.test(code)) return "pine";
  if (/^[ \t]*(?:#\s*indie:|from\s+indie\b|@indicator\b|def\s+Main\b)/m.test(code)) return "indie";
  return fallback;
}

export const pineExamples = {
  "EMA Cross": '//@version=6\nindicator("EMA Cross", overlay=true)\nfast = ta.ema(close, 9)\nslow = ta.ema(close, 26)\nplot(fast, "Fast", color.blue)\nplot(slow, "Slow", color.orange)\n',
  "RSI 14": '//@version=6\nindicator("RSI 14")\nplot(ta.rsi(close, 14), "RSI")\n',
};

export const indieExamples = {
  "EMA Cross": "# indie:lang_version = 5\nfrom indie import indicator\nfrom indie.algorithms import Ema\n\n@indicator('EMA Cross', overlay_main_pane=True)\ndef Main(self):\n    fast = Ema.new(self.close, 9)\n    slow = Ema.new(self.close, 26)\n    return fast[0], slow[0]\n",
  "RSI 14": "# indie:lang_version = 5\nfrom indie import indicator\nfrom indie.algorithms import Rsi\n\n@indicator('RSI 14', overlay_main_pane=False)\ndef Main(self):\n    return Rsi.new(self.close, 14)[0]\n",
};

const algorithms = new Map(Object.entries({ Sma: sma, Ema: ema, Wma: wma, Rma: rma, Rsi: relativeStrength }));
const pineAlgorithms = new Map(Object.entries({ "ta.sma": sma, "ta.ema": ema, "ta.wma": wma, "ta.rma": rma, "ta.rsi": relativeStrength }));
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

type ReadText = (node: SyntaxNode) => string;
type Fail = (node: { from: number }, message: string) => never;

function indieProgram(top: SyntaxNode[], text: ReadText, fail: Fail) {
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

  const body = children(fn.getChild("Body")!).slice(1);
  const result = body.pop();
  if (!result || result.name !== "ReturnStatement") return fail(fn, "End Main with a return statement.");
  const outputs = children(result).slice(1);
  if (!outputs.length || outputs.length > 4) fail(result, "Return one to four lines.");
  if (lineColors.length && lineColors.length !== outputs.length) fail(result, "Include one @plot.line per output.");
  return { label, overlay, body, outputs, lineColors, titles: [] as string[] };
}

// Only accept declarations, assignments and plot calls understood by the series evaluator.
function pineProgram(top: SyntaxNode[], text: ReadText, fail: Fail) {
  function call(statement: SyntaxNode, name: string, keys: string[]) {
    const node = statement.firstChild;
    if (statement.name !== "ExpressionStatement" || node?.name !== "CallExpression"
      || text(node.firstChild!) !== name) fail(statement, "Expected " + name + "().");
    const args = children(node.lastChild!).slice(1, -1);
    const values = new Map<string, SyntaxNode>();
    for (let i = 0; i < args.length; i++) {
      const named = args[i + 1]?.name === "AssignOp";
      const key = named ? text(args[i]) : keys[values.size];
      if (!keys.includes(key) || values.has(key)) fail(args[i], "Unsupported or repeated " + name + " argument.");
      if (named) i += 2;
      values.set(key, args[i]);
    }
    return values;
  }
  function title(node: SyntaxNode) {
    const match = /^(['"])(.{1,80})\1$/.exec(text(node));
    if (node.name !== "String" || !match?.[2].trim()) return fail(node, "Use a quoted title of up to 80 characters.");
    return match[2].trim();
  }
  const header = top.shift();
  if (!header) return fail({ from: 0 }, "Start with indicator().");
  const options = call(header, "indicator", ["title", "shorttitle", "overlay"]);
  const name = options.get("title");
  if (!name) return fail(header, "Give indicator() a title.");
  const shortTitle = options.get("shorttitle");
  const label = title(name);
  const overlay = options.get("overlay");
  if (overlay && !["true", "false"].includes(text(overlay))) fail(overlay, "Use overlay=true or overlay=false.");
  const body: SyntaxNode[] = [];
  const outputs: SyntaxNode[] = [];
  const lineColors: string[] = [];
  const titles: string[] = [];
  for (const item of top) {
    if (item.name === "AssignStatement" && !outputs.length) {
      body.push(item);
      continue;
    }
    const plot = call(item, "plot", ["series", "title", "color"]);
    const value = plot.get("series");
    if (!value) fail(item, "Give plot() a series.");
    const color = plot.get("color");
    const shade = color ? colors.get(/^color\.(\w+)$/.exec(text(color))?.[1].toUpperCase() ?? "") : palette[outputs.length];
    if (color && !shade) fail(color, "Use a supported color such as color.blue.");
    lineColors.push(shade ?? palette[outputs.length]);
    const caption = plot.get("title");
    titles.push(caption ? title(caption) : "");
    outputs.push(value);
  }
  if (!outputs.length || outputs.length > 4) fail(header, "Use one to four plot() calls.");
  return { label: shortTitle ? title(shortTitle) : label, overlay: !!overlay && text(overlay) === "true", body, outputs, lineColors, titles };
}

// Parse only the shared expression grammar. Script text is never executed.
export function compileIndicator(source: string, language = scriptLanguage(source)): IndicatorDefinition {
  if (source.length > 16000) throw new Error("Use at most 16,000 characters per indicator.");
  const pine = language === "pine";
  if (pine) {
    // Keep quoted URLs and line numbers intact when removing Pine comments.
    source = source.replace(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\/\/[^\n]*/g,
      token => token.startsWith("//") ? "" : token);
  }
  const tree = parser.parse(source);
  const text = (node: SyntaxNode) => source.slice(node.from, node.to);
  function fail(node: { from: number }, message: string): never {
    throw new Error("Line " + source.slice(0, node.from).split("\n").length + " · " + message);
  }
  tree.iterate({ enter: node => { if (node.type.isError) fail(node, "Check the syntax and indentation."); } });
  const program = pine ? pineProgram : indieProgram;
  const { label, overlay, body, outputs, lineColors, titles } = program(children(tree.topNode), text, fail);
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
    if (node.name === "MemberExpression" && op.name === "Subscript") {
      const subscript = children(op);
      if (subscript.length !== 3) fail(op, "Use a single candle offset, e.g. [0].");
      const offset = integer(subscript[1], 0, 10000);
      const input = expression(left);
      if (!offset) return input;
      return bars => input(bars).map((_, i, values) => values[i - offset] ?? NaN);
    }
    const field = pine ? value : node.name === "MemberExpression" && text(left) === "self" ? text(right) : "";
    if (field === "high" || field === "low" || field === "open" || field === "close" || field === "volume") {
      return bars => bars.map(bar => bar[field]);
    }
    if (field === "hl2") return bars => bars.map(b => (b.high + b.low) / 2);
    if (field === "hlc3") return bars => bars.map(b => (b.high + b.low + b.close) / 3);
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
      const study = pine ? pineAlgorithms.get(text(left)) : algorithms.get(/^(\w+)\.new$/.exec(text(left))?.[1] ?? "");
      const args = children(op).slice(1, -1);
      if (!study || args.length !== 2) fail(node, pine
        ? "Use ta.sma, ta.ema, ta.wma, ta.rma or ta.rsi, e.g. ta.ema(close, 9)."
        : "Use Sma, Ema, Wma, Rma or Rsi, e.g. Ema.new(self.close, 9)[0].");
      if (++studies > 8) fail(node, "Use up to 8 studies per indicator.");
      const input = expression(args[0]);
      const period = integer(args[1], 1, 500);
      return bars => study(input(bars), period);
    }
    return fail(node, "Unsupported expression “" + value.slice(0, 60) + "”. Try " + (pine ? "close." : "self.close[0]."));
  }

  const assignments: Series[] = [];
  const locals: number[][] = [];
  for (const step of body) {
    const parts = children(step);
    if (step.name !== "AssignStatement" || parts.length !== 3 || parts[0].name !== "VariableName" || text(parts[1]) !== "=") {
      fail(step, "Use a simple variable assignment.");
    }
    const name = text(parts[0]);
    const slot = assignments.push(expression(parts[2])) - 1;
    variables.set(name, () => locals[slot]);
    constants.delete(name);
    if (parts[2].name === "Number") constants.set(name, Number(text(parts[2])));
  }
  const lines = outputs.map(expression);
  return {
    label, placement: overlay ? "price" : "pane",
    calculate(bars) {
      try {
        for (const read of assignments) locals.push(read(bars));
        return lines.map((read, i) => ({
          title: titles[i] || (lines.length === 1 ? label : label + " " + (i + 1)),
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
