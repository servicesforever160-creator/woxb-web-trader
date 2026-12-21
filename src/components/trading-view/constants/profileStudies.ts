import { volumeProfile } from "../utils/projectionData";
import { BLUE, ORANGE, line, study } from "../utils/indicatorPlots";

function profile(label: string, mode: "fixed" | "session" | "time") {
  return study(label, "price", (bars, period) => {
    const day = Math.floor((bars.at(-1)?.time ?? 0) / 86400);
    const start = mode === "session" ? bars.findIndex(b => b.time >= day * 86400) : Math.max(0, bars.length - period);
    const window = bars.slice(start);
    // Time at price counts one visit per bar per occupied price bin.
    const data = volumeProfile(window, 30, 1e-8, mode === "time");
    const levels = data ? [data.bins[data.poc].low + data.size / 2, data.bins[data.hi].low + data.size, data.bins[data.lo].low] : [];
    return ["POC", "Value area high", "Value area low"].map((title, i) => ({
      ...line(title, bars.map((_, j) => j >= start ? levels[i] ?? NaN : NaN), i === 0 ? ORANGE : BLUE),
      ...(i === 0 ? { profile: data } : {}),
    }));
  }, mode === "session" ? undefined : 150);
}

export const profileStudies = {
  fixedProfile: profile("Fixed Lookback Volume Profile", "fixed"),
  sessionProfile: profile("Session Volume Profile · Current UTC Day", "session"),
  timeProfile: profile("Time Price Opportunity Profile (TPO)", "time"),
};
