export function isAlertPrice(price: string) {
  return /^\d{1,12}(?:\.\d{1,8})?$/.test(price) && Number(price) > 0;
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
