import type { MarketQuotes } from "@/src/types/market";

export type PriceAlert = {
  id: string;
  symbol: string;
  label: string;
  side: "bid" | "ask";
  price: number;
  days: number;
  expires: number;
  note: string;
  recurring: boolean;
  // Side of the target on the last observed quote. Zero means on the line.
  last: number | null;
};

export type AlertEvent = PriceAlert & {
  time: number;
  status: "Triggered" | "Expired";
  observed?: number;
};

export type AlertBook = { active: PriceAlert[]; history: AlertEvent[] };

export function relative(price: number | undefined, target: number) {
  return price !== undefined && Number.isFinite(price) && price > 0 ? Math.sign(price - target) : null;
}

export function evaluateAlerts(book: AlertBook, quotes: MarketQuotes, now: number): AlertBook {
  const events: AlertEvent[] = [];
  const active: PriceAlert[] = [];
  let changed = false;
  for (const alert of book.active) {
    if (now >= alert.expires) {
      events.push({ ...alert, time: alert.expires, status: "Expired" });
      continue;
    }
    const observed = quotes[alert.symbol]?.[alert.side]?.price;
    const next = relative(observed, alert.price);
    if (next === null || next === alert.last) {
      active.push(alert);
      continue;
    }
    changed = true;
    // A touch and the subsequent move off the line count as one event.
    if (next === 0 || (alert.last !== null && alert.last !== 0)) {
      events.push({ ...alert, time: now, status: "Triggered", observed });
      if (!alert.recurring) continue;
    }
    active.push({ ...alert, last: next });
  }
  if (!changed && !events.length) return book;
  return { active, history: events.length ? [...events, ...book.history].slice(0, 200) : book.history };
}

function validAlert(value: PriceAlert) {
  return value && typeof value.id === "string" && typeof value.symbol === "string" && typeof value.label === "string"
    && (value.side === "bid" || value.side === "ask") && typeof value.note === "string"
    && typeof value.recurring === "boolean" && Number.isFinite(value.expires) && [1, 7, 30].includes(value.days)
    && Number.isFinite(value.price) && value.price > 0 && [null, -1, 0, 1].includes(value.last);
}

export function readAlerts(raw: string | null): AlertBook {
  if (raw) {
    try {
      const data = JSON.parse(raw);
      if (Array.isArray(data?.active) && Array.isArray(data.history)) {
        return {
          active: data.active.filter(validAlert),
          history: data.history.filter((item: AlertEvent) => validAlert(item) && Number.isFinite(item.time)
            && (item.status === "Triggered" || item.status === "Expired")).slice(0, 200),
        };
      }
    } catch {
      // Ignore damaged browser data.
    }
  }
  return { active: [], history: [] };
}

export function priceUnits(symbol: string) {
  const fx = /^[A-Z]{3}\/[A-Z]{3}$/.test(symbol) && !/^(BTC|ETH|XAU|XAG|LTC|XRP|SOL)\//.test(symbol);
  if (fx) return symbol.endsWith("/JPY") ? { pip: .01, precision: 3 } : { pip: .0001, precision: 5 };
  return { pip: .01, precision: /^XA[UG]\//.test(symbol) ? 3 : 2 };
}

export function priceText(symbol: string, price?: number) {
  return price === undefined ? "—" : price.toLocaleString("en-US", {
    minimumFractionDigits: priceUnits(symbol).precision, maximumFractionDigits: 8,
  });
}
