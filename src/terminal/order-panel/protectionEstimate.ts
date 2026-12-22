import type { MarketQuote, MarketQuotes } from "@/src/types/market";
import type { TradeSide } from "@/src/services/api/trade/trade.types";

export type EstimateAccount = { currency?: string; balance?: number; contractSize?: number };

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
  const move = (price - entry) * (side === "Buy" ? 1 : -1);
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

// Show indicative costs only with a reported contract size and matching account currency.
export function pendingCosts(account: EstimateAccount, symbol: string, volume: string, entry: number | undefined,
  quote: MarketQuote | undefined, leverage: string | undefined) {
  const [base, currency] = symbol.split("/");
  const lots = Number(volume);
  if (!account.contractSize || !currency || !account.currency || !Number.isFinite(lots) || lots <= 0) return;
  const units = account.contractSize * lots;
  const multiplier = Number(/^1:([0-9.]+)$/.exec(leverage ?? "")?.[1]);
  const format = (amount: number) => Number.isFinite(amount)
    ? "≈ " + amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " " + account.currency
    : undefined;
  const rate = currency === account.currency ? entry : base === account.currency ? 1 : undefined;
  const bid = quote?.bid?.price, ask = quote?.ask?.price;
  return {
    margin: rate && multiplier > 0 ? format(units * rate / multiplier) : undefined,
    spread: currency === account.currency && bid && ask && ask >= bid && bid > 0
      ? format(units * (ask - bid)) : undefined,
  };
}

export function protectionEstimate(input: EstimateInput) {
  const { side, entry, price, pipSize, account } = input;
  const pips = pipFormat.format((price - entry) * (side === "Buy" ? 1 : -1) / pipSize) + " pips";
  const estimate = estimateAmount(input);
  if (!estimate) {
    return { pips, amount: undefined, percent: undefined, hint: "A monetary estimate is unavailable." };
  }
  const { amount, currency, size, base } = estimate;
  const percent = currency === account.currency && account.balance && account.balance > 0
    ? moneyFormat.format(amount / account.balance * 100) + " %" : undefined;
  return {
    pips, amount: moneyFormat.format(amount) + " " + currency, percent,
    hint: `Estimated P/L before fees using ${size.toLocaleString("en-US")} ${base} per lot.`
      + (percent ? " Percentage of account balance." : ""),
  };
}
