export function isAlertPrice(price: string) {
  return /^\d{1,12}(?:\.\d{1,8})?$/.test(price) && Number(price) > 0;
}

export function priceUnits(symbol: string) {
  const fx = /^[A-Z]{3}\/[A-Z]{3}$/.test(symbol) && !/^(BTC|ETH|XAU|XAG|LTC|XRP|SOL)\//.test(symbol);
  if (fx) return symbol.endsWith("/JPY") ? { pip: .01, precision: 3 } : { pip: .0001, precision: 5 };
  return { pip: .01, precision: /^XA[UG]\//.test(symbol) ? 3 : 2 };
}

export function alertPrecision(symbol: string, contractSize?: string) {
  const size = Number(contractSize);
  return Number.isFinite(size) && size >= 1
    ? Math.min(8, Math.floor(Math.log10(size)))
    : priceUnits(symbol).precision;
}

export function quoteAlertPrice(symbol: string, price?: number, contractSize?: string) {
  if (price === undefined) return;
  const rounded = price.toFixed(alertPrecision(symbol, contractSize));
  return Number(rounded) > 0 ? rounded : price.toFixed(8);
}

export function priceText(symbol: string, price?: number, contractSize?: string) {
  const precision = alertPrecision(symbol, contractSize);
  return price === undefined ? "—" : price.toLocaleString("en-US", {
    minimumFractionDigits: precision, maximumFractionDigits: precision,
  });
}
