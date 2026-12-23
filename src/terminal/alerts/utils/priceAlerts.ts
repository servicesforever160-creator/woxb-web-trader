import type { AlertDraft } from "../types/priceAlerts";

export function isAlertPrice(price: string) {
  return /^\d{1,12}(?:\.\d{1,8})?$/.test(price) && Number(price) > 0;
}

export function priceUnits(symbol: string) {
  const isCurrencyPair = /^[A-Z]{3}\/[A-Z]{3}$/.test(symbol);
  const isCryptoOrMetal = /^(BTC|ETH|XAU|XAG|LTC|XRP|SOL)\//.test(symbol);

  if (isCurrencyPair && !isCryptoOrMetal) {
    return symbol.endsWith("/JPY")
      ? { pip: 0.01, precision: 3 }
      : { pip: 0.0001, precision: 5 };
  }

  return { pip: 0.01, precision: /^XA[UG]\//.test(symbol) ? 3 : 2 };
}

export function alertPrecision(symbol: string, contractSize?: number) {
  const size = Number(contractSize);
  return Number.isFinite(size) && size >= 1
    ? Math.min(8, Math.floor(Math.log10(size)))
    : priceUnits(symbol).precision;
}

export function quoteAlertPrice(symbol: string, price?: number, contractSize?: number) {
  if (price === undefined) return;

  const rounded = price.toFixed(alertPrecision(symbol, contractSize));
  return Number(rounded) > 0 ? rounded : price.toFixed(8);
}

export function priceText(symbol: string, price?: number, contractSize?: number) {
  if (price === undefined) return "—";

  const precision = alertPrecision(symbol, contractSize);
  return price.toLocaleString("en-US", {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  });
}

export function localTime(time: string) {
  return new Date(time).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function expirationLabel(expiry: AlertDraft["expiry"]) {
  if (expiry === "unchanged") return "Keep current expiration";
  if (expiry === "never") return "No expiration";

  const unit = expiry === "1" ? "day" : "days";
  return `Expire in ${expiry} ${unit}`;
}
