export const orderForms = ["Regular form", "One-click form", "Risk calculator form"] as const;
export const oneClickHint = "Buy and Sell skip confirmation.";
export const alignments = ["Left", "Center", "Right"] as const;
export const sources = ["Bid", "Ask"] as const;
export const impacts = ["High", "Middle", "Low", "Lowest"] as const;

export function zoneLabel(minutes: number) {
  if (!minutes) return "UTC";
  const absolute = Math.abs(minutes);
  const hours = String(Math.floor(absolute / 60)).padStart(2, "0");
  return "UTC" + (minutes > 0 ? "+" : "-") + hours + ":" + String(absolute % 60).padStart(2, "0");
}

export const timeZones = [
  ...Array.from({ length: 27 }, (_, i) => 60 * (i - 12)),
  -570, -210, -150, 210, 270, 330, 345, 390, 525, 570, 630, 765, 825,
].sort((a, b) => a - b);

export function chartDate(timestamp: number, offset: number) {
  return new Date(timestamp + offset * 60000).toISOString();
}

export const defaults = {
  signals: false, hmr: true, alerts: true, positions: true, levels: true,
  alignment: "Right" as typeof alignments[number],
  calendar: true, High: true, Middle: false, Low: false, Lowest: false,
  alertSound: false, closeSound: false, autoLevels: true,
  form: orderForms[0] as typeof orderForms[number],
  source: sources[0] as typeof sources[number],
  offset: 0,
};

export type Preferences = typeof defaults;

export function readPreferences(raw: string | null): Preferences {
  const result = { ...defaults };
  try {
    const saved = JSON.parse(raw ?? "null");
    if (!saved || typeof saved !== "object") return result;
    for (const key of Object.keys(defaults) as (keyof Preferences)[]) {
      if (typeof defaults[key] === "boolean" && typeof saved[key] === "boolean") {
        Object.assign(result, { [key]: saved[key] });
      }
    }
    if (alignments.includes(saved.alignment)) result.alignment = saved.alignment;
    // Older versions saved this choice while one-click was only a preview.
    if (orderForms.includes(saved.form) && (saved.form !== "One-click form" || saved.oneClickEnabled === true)) {
      result.form = saved.form;
    }
    if (sources.includes(saved.source)) result.source = saved.source;
    if (timeZones.includes(saved.offset)) result.offset = saved.offset;
  } catch {
    // Invalid or old browser preferences fall back to the initial view.
  }
  return result;
}

export function isProtectionClose(trade: object) {
  const reason = "close_reason" in trade ? trade.close_reason : "reason" in trade ? trade.reason : undefined;
  return typeof reason === "string" && /^(tp|sl|so|takeprofit|stoploss|stopout)$/.test(reason.toLowerCase().replace(/[ _-]/g, ""));
}
