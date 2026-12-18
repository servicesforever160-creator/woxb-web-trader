import { useState } from "react";
import type { MarketSymbol } from "./symbols.data";

export const marketCategories = [
  "Favorites", "Most traded", "Top movers", "Majors", "Metals", "Crypto",
  "Indices", "Stocks", "Energy", "Exotic", "Minors", "All",
] as const;

export type MarketCategory = typeof marketCategories[number];

export function useMarketCategory(accountId?: string) {
  const key = "woxb.instruments.category:" + (accountId ?? "guest");
  const [category, setCategory] = useState<MarketCategory>(() => {
    try {
      const saved = localStorage.getItem(key);
      return marketCategories.find(item => item === saved) ?? "Favorites";
    } catch {
      return "Favorites";
    }
  });

  function select(next: MarketCategory) {
    setCategory(next);
    try {
      localStorage.setItem(key, next);
    } catch {
      // Keep the selection in this session if browser storage is disabled.
    }
  }

  return [category, select] as const;
}

const majorPairs = new Set(["EURUSD", "GBPUSD", "USDJPY", "USDCHF", "USDCAD", "AUDUSD", "NZDUSD"]);
const majorCurrencies = new Set(["EUR", "GBP", "USD", "JPY", "CHF", "CAD", "AUD", "NZD"]);

// Prefer the market's own groups. Some feeds group all currency pairs under Forex.
export function instrumentGroup({ category, baseSymbol }: MarketSymbol): MarketCategory | undefined {
  const group = category.toLowerCase().replace(/[^a-z]+/g, " ");
  if (/most ?traded/.test(group)) return "Most traded";
  if (/top ?movers/.test(group)) return "Top movers";
  if (/major/.test(group)) return "Majors";
  if (/minor/.test(group)) return "Minors";
  if (/exotic/.test(group)) return "Exotic";
  if (/metal|gold|silver/.test(group)) return "Metals";
  if (/crypto|digital asset/.test(group)) return "Crypto";
  if (/indices|index/.test(group)) return "Indices";
  if (/stock|share|equit/.test(group)) return "Stocks";
  if (/energ|oil|gas/.test(group)) return "Energy";

  if (/^(XAU|XAG|XPT|XPD|GOLD|SILVER)/.test(baseSymbol)) return "Metals";
  if (/^(BTC|ETH|XRP|LTC|BCH|DOGE|SOL|ADA|BNB|DOT|AVAX|LINK)/.test(baseSymbol)) return "Crypto";
  if (/^(USOIL|UKOIL|WTI|BRENT|XBR|XTI|XNG|NGAS|NATGAS)/.test(baseSymbol)) return "Energy";
  if (/^(USTEC|US500|US30|NAS100|US100|SPX500|GER40|DE40|UK100|JP225|HK50|AUS200)/.test(baseSymbol)) return "Indices";
  if (majorPairs.has(baseSymbol)) return "Majors";
  if (baseSymbol.length === 6 && majorCurrencies.has(baseSymbol.slice(0, 3)) && majorCurrencies.has(baseSymbol.slice(3))) return "Minors";
  if (/forex|\bfx\b|currenc/.test(group) && /^[A-Z]{6}$/.test(baseSymbol)) return "Exotic";
}
