import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { MarketQuotes } from "@/src/types/market";
import { evaluateAlerts, readAlerts, relative, type AlertBook, type PriceAlert } from "./priceAlerts";

export type AlertDraft = Pick<PriceAlert, "symbol" | "label" | "side" | "note" | "days" | "recurring"> & {
  id?: string;
  price?: string;
};

export function usePriceAlerts(accountId: string | undefined, quotes: MarketQuotes, symbol: string, label: string) {
  const key = "woxb.priceAlerts.v1:" + (accountId ?? "guest");
  const [book, setBook] = useState<AlertBook>(() => {
    try {
      return readAlerts(localStorage.getItem(key));
    } catch {
      return readAlerts(null);
    }
  });
  const current = useRef(book);
  const [unsaved, setUnsaved] = useState(false);
  const [draft, setDraft] = useState<AlertDraft | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [notice, setNotice] = useState<AlertBook["history"]>([]);

  function commit(next: AlertBook) {
    current.current = next;
    setBook(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setUnsaved(false);
    } catch {
      setUnsaved(true);
    }
  }

  const check = useEffectEvent(() => {
    const before = current.current;
    if (!before.active.length) return;
    const next = evaluateAlerts(before, quotes, Date.now());
    if (next === before) return;
    commit(next);
    if (next.history !== before.history) {
      const previous = next.history.indexOf(before.history[0]);
      const fired = next.history.slice(0, previous < 0 ? undefined : previous).filter(item => item.status === "Triggered");
      if (fired.length) setNotice(fired);
    }
  });

  useEffect(() => { check(); }, [quotes]);

  const expires = book.active.reduce((time, item) => Math.min(time, item.expires), Infinity);
  useEffect(() => {
    if (!Number.isFinite(expires)) return;
    // A 30-day expiry exceeds the maximum browser timeout.
    let timer: number;
    function schedule() {
      const remaining = expires - Date.now();
      if (remaining <= 0) check();
      else timer = window.setTimeout(schedule, Math.min(86_400_000, remaining));
    }
    schedule();
    return () => window.clearTimeout(timer);
  }, [expires]);

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key !== key || event.storageArea !== localStorage) return;
      const next = readAlerts(event.newValue);
      current.current = next;
      setBook(next);
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [key]);

  useEffect(() => {
    if (!notice.length) return;
    const timer = window.setTimeout(() => setNotice([]), 9000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function begin(price = quotes[symbol]?.bid?.price) {
    setHistoryOpen(false);
    setDraft(symbol ? {
      symbol, label, side: "bid", price: price?.toString(), days: 7, note: "", recurring: false,
    } : null);
  }

  // Capture the first quote once. A cleared field must stay empty until the user edits it.
  const live = draft && quotes[draft.symbol]?.[draft.side]?.price;
  if (draft && draft.symbol !== symbol) {
    if (draft.id) setDraft(null);
    else begin();
  } else if (draft && draft.price === undefined && live) {
    setDraft({ ...draft, price: String(live) });
  }

  function edit(alert: PriceAlert) {
    setHistoryOpen(false);
    setDraft({ ...alert, price: String(alert.price) });
  }

  function save() {
    if (!draft) return;
    const price = Number(draft.price);
    if (!Number.isFinite(price) || price <= 0) return;
    const previous = current.current.active.find(item => item.id === draft.id);
    if (draft.id && !previous) return;
    const alert: PriceAlert = {
      ...draft, id: draft.id ?? crypto.getRandomValues(new Uint32Array(4)).join("-"), price, note: draft.note.trim(),
      expires: previous && previous.days === draft.days ? previous.expires : Date.now() + draft.days * 86_400_000,
      last: relative(quotes[draft.symbol]?.[draft.side]?.price, price),
    };
    commit({ ...current.current, active: [alert, ...current.current.active.filter(item => item.id !== alert.id)] });
    setDraft(null);
  }

  function remove(id: string) {
    commit({ ...current.current, active: current.current.active.filter(item => item.id !== id) });
  }

  return {
    ...book, unsaved, notice, dismiss: () => setNotice([]),
    draft, setDraft, begin, edit, save, remove,
    historyOpen, setHistoryOpen,
    clearHistory: () => commit({ ...current.current, history: [] }),
  };
}

export type PriceAlerts = ReturnType<typeof usePriceAlerts>;
