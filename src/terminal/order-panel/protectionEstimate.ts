import type { MarketQuote, MarketQuotes } from "@/src/types/market";
import type { TradeSide } from "@/src/services/api/trade/trade.types";

export type EstimateAccount = { currency?: string; balance?: number; equity?: number; contractSize?: number };

// Fallback sizes are for display estimates only and never part of the order request.
const currencies = new Set(["USD", "EUR", "GBP", "JPY", "CHF", "CAD", "AUD", "NZD"]);
function referenceSize(base: string, quote: string) {
  if (currencies.has(base) && currencies.has(quote)) return 100000;
  if (base === "XAU" && quote === "USD") return 100;
  if ((base === "BTC" || base === "ETH") && quote === "USD") return 1;
}

const signed = (digits: number) => new Intl.NumberFormat("en-US", {
  minimumFractionDigits: digits, maximumFractionDigits: digits, signDisplay: "exceptZero",
});
const pipFormat = signed(1);
const moneyFormat = signed(2);

type EstimateInput = {
  symbol: string;
  side: TradeSide;
  volume: string;
  entry: number;
  price: number;
  pipSize: number;
  account: EstimateAccount;
  quotes: MarketQuotes;
};

export function estimateAmount({ symbol, side, volume, entry, price, account, quotes }: Omit<EstimateInput, "pipSize">) {
  const [base, quote] = symbol.split("/");
  // Normalize the difference to terminal price precision before sizing fractional lots.
  const move = Number((price - entry).toFixed(8)) * (side === "Buy" ? 1 : -1);
  const size = account.contractSize ?? referenceSize(base, quote);
  const lots = Number(volume);
  if (!size || !Number.isFinite(lots) || lots <= 0 || price <= 0 || !Number.isFinite(move)) return;

  let amount = move * size * lots;
  let currency = quote;
  const to = account.currency;
  if (to && to !== quote) {
    // Convert at the proposed exit for base-currency accounts, or use a live cross.
    const direct = quotes[quote + "/" + to];
    const inverse = quotes[to + "/" + quote];
    const sell = (amount >= 0 ? direct?.bid : direct?.ask)?.price;
    const buy = (amount >= 0 ? inverse?.ask : inverse?.bid)?.price;
    const rate = to === base ? 1 / price : sell && sell > 0 ? sell : buy && buy > 0 ? 1 / buy : undefined;
    if (rate) {
      amount *= rate;
      currency = to;
    }
  }
  return { amount, currency, size, base };
}

export type RiskInput = { value: string; unit: "amount" | "percent" };

type RiskOrder = {
  risk: RiskInput;
  account: EstimateAccount;
  symbol: string;
  quotes: MarketQuotes;
  side?: TradeSide;
  entry?: number;
  stop?: number;
};

export function sizeByRisk({ risk, account, symbol, quotes, side, entry, stop }: RiskOrder) {
  const value = Number(risk.value);
  const { equity, currency, contractSize } = account;
  if (!currency) return { error: "Account currency unavailable." };
  if (risk.unit === "percent" && (!equity || equity <= 0 || !Number.isFinite(equity))) {
    return { error: "Equity is hidden or unavailable. Enter risk in " + currency + "." };
  }
  if (!risk.value) return {};
  if (!Number.isFinite(value) || value <= 0) return { error: "Risk must be positive." };
  if (risk.unit === "percent" && value > 100) return { error: "Risk cannot exceed 100% of equity." };
  if (!side) return {};
  if (!entry || entry <= 0 || !Number.isFinite(entry)) return { error: "Waiting for a valid entry price." };
  if (stop === undefined) return {};
  if (!contractSize || contractSize <= 0 || !Number.isFinite(contractSize)) {
    return { error: "Contract size unavailable for this instrument." };
  }
  // Never use a fallback contract size or an unconverted P/L for an order.
  const loss = estimateAmount({ account, symbol, quotes, side, entry, price: stop, volume: "1" });
  if (!loss || loss.amount >= 0 || !Number.isFinite(loss.amount)) return { error: "Check the stop loss distance." };
  if (loss.currency !== currency) return { error: "Waiting for a conversion rate to " + currency + "." };
  const budget = risk.unit === "percent" ? Number(equity) * value / 100 : value;
  // Remove floating-point noise at exact 0.01-lot boundaries before rounding down.
  const steps = Math.floor(Number((budget * 100 / -loss.amount).toPrecision(14)));
  if (!Number.isSafeInteger(steps)) return { error: "Check the risk amount and stop loss." };
  if (steps < 1) return { error: "Calculated volume is below 0.01 lots." };
  return { volume: (steps / 100).toFixed(2) };
}

// Show indicative costs only with a reported contract size and matching account currency.
export function orderCosts(account: EstimateAccount, symbol: string, volume: string, entry: number | undefined,
  quote: MarketQuote | undefined, leverage: string | undefined) {
  const [base, currency] = symbol.split("/");
  const lots = Number(volume);
  if (!account.contractSize || account.contractSize <= 0 || !currency || !account.currency || !Number.isFinite(lots) || lots <= 0) return;
  const units = account.contractSize * lots;
  const multiplier = Number(/^1:([0-9.]+)$/.exec(leverage ?? "")?.[1]);
  const format = (amount: number) => Number.isFinite(amount)
    ? "≈ " + amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " " + account.currency
    : undefined;
  const rate = currency === account.currency ? entry : base === account.currency ? 1 : undefined;
  const bid = quote?.bid?.price, ask = quote?.ask?.price;
  return {
    margin: rate && rate > 0 && multiplier > 0 ? format(units * rate / multiplier) : undefined,
    spread: currency === account.currency && bid && ask && ask >= bid && bid > 0
      ? format(units * (ask - bid)) : undefined,
  };
}

export function protectionEstimate(input: EstimateInput, useEquity = false) {
  const { side, entry, price, pipSize, account } = input;
  const pips = pipFormat.format((price - entry) * (side === "Buy" ? 1 : -1) / pipSize) + " pips";
  const estimate = estimateAmount(input);
  if (!estimate) {
    return { pips, amount: undefined, percent: undefined, hint: "A monetary estimate is unavailable." };
  }
  const { amount, currency, size, base } = estimate;
  const basis = useEquity ? account.equity : account.balance;
  const percent = currency === account.currency && basis && basis > 0
    ? moneyFormat.format(amount / basis * 100) + " %" : undefined;
  return {
    pips, amount: moneyFormat.format(amount) + " " + currency, percent,
    hint: `Estimated P/L before fees using ${size.toLocaleString("en-US")} ${base} per lot.`
      + (percent ? " Percentage of account " + (useEquity ? "equity." : "balance.") : ""),
  };
}
