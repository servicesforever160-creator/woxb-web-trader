import {
  AU,
  CA,
  CH,
  CN,
  EU,
  GB,
  HK,
  JP,
  MX,
  NO,
  NZ,
  SE,
  SG,
  US,
  ZA,
} from "country-flag-icons/react/1x1";
import { Bitcoin, Droplet } from "lucide-react";

const flags: Partial<Record<string, typeof US>> = {
  AUD: AU,
  CAD: CA,
  CHF: CH,
  CNH: CN,
  CNY: CN,
  EUR: EU,
  GBP: GB,
  HKD: HK,
  JPY: JP,
  MXN: MX,
  NOK: NO,
  NZD: NZ,
  SEK: SE,
  SGD: SG,
  USD: US,
  ZAR: ZA,
};

export function InstrumentIcon({ symbol, tab = false }: { symbol: string; tab?: boolean }) {
  const code = symbol.split(".")[0].replaceAll("/", "").toUpperCase();
  const base = code.slice(0, 3);
  const First = flags[base];
  const Second = flags[code.slice(3)];
  if (base === "XAU" || base === "XAG") {
    const bars = (
      <svg
        className="instrument-icon"
        viewBox="0 0 24 20"
        fill={base === "XAU" ? "var(--terminal-primary)" : "#aab4bf"}
        aria-hidden="true"
      >
        <path d="M8.5 2h7l2.3 7H6.2zM2.5 10.5h7l2 7H.3zm12 0h7l2.2 7H12.5z" />
      </svg>
    );
    if (tab && Second)
      return (
        <span className="instrument-icon metal-pair" data-metal={base} aria-hidden="true">
          {bars}
          <Second />
        </span>
      );
    return bars;
  }
  if (tab && /OIL|WTI|BRENT/.test(code)) {
    return (
      <span className="instrument-icon asset-icon" data-asset="oil" aria-hidden="true">
        <Droplet />
      </span>
    );
  }
  if (tab && ["USTEC", "NAS100", "US100"].includes(code)) {
    return (
      <span className="instrument-icon asset-icon" data-asset="index" aria-hidden="true">
        NDX
      </span>
    );
  }
  if (First)
    return (
      <span className="instrument-icon instrument-flags" aria-hidden="true">
        <First />
        {Second && <Second />}
      </span>
    );
  return (
    <span className="instrument-icon asset-icon" data-asset={base} aria-hidden="true">
      {base === "BTC" ? (
        <Bitcoin />
      ) : base === "ETH" ? (
        "♦"
      ) : /OIL|WTI|BRENT/.test(code) ? (
        <Droplet />
      ) : (
        base.slice(0, 2)
      )}
    </span>
  );
}
