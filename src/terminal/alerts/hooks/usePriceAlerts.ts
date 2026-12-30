import { useInitialData } from "@/src/terminal/initialData";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPriceAlert } from "@/src/services/api/price-alerts/create-price-alert.api";
import { deletePriceAlert } from "@/src/services/api/price-alerts/delete-price-alert.api";
import { getPriceAlertHistory } from "@/src/services/api/price-alerts/get-price-alert-history.api";
import { getPriceAlerts } from "@/src/services/api/price-alerts/get-price-alerts.api";
import { updatePriceAlert } from "@/src/services/api/price-alerts/update-price-alert.api";
import type { PriceAlert, PriceAlertHistory } from "@/src/services/api/price-alerts/price-alerts.types";
import type { PriceAlertSocketPayload, SubscribeToTradeEvents } from "@/src/services/api/trade/trade.types";
import type { MarketQuotes } from "@/src/types/market";
import { getQuoteSymbol, type MarketSymbol } from "../../market-watch/symbols.data";
import { HISTORY_LIMIT, REFRESH_INTERVAL } from "../constants/priceAlerts";
import type { AlertDraft } from "../types/priceAlerts";
import { isAlertPrice, quoteAlertPrice } from "../utils/priceAlerts";

const EMPTY_ALERTS: PriceAlert[] = [];

type HistoryLoad = {
  page: number;
  data?: PriceAlertHistory;
  error?: string;
};

export function usePriceAlerts(
  accountId: string | undefined,
  quotes: MarketQuotes,
  symbol: string,
  marketSymbols: MarketSymbol[],
  subscribeToTrades: SubscribeToTradeEvents,
) {
  const initialAlerts = useInitialData("alerts");
  const [active, setActive] = useState<PriceAlert[]>();
  const [activeError, setActiveError] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyLoad, setHistoryLoad] = useState<HistoryLoad>();
  const [revision, setRevision] = useState(0);
  const [draft, setDraft] = useState<AlertDraft | null>(null);
  const [notice, setNotice] = useState<PriceAlertSocketPayload[]>([]);
  const [busy, setBusy] = useState(false);
  const [writeError, setWriteError] = useState("");
  const sessionRef = useRef<AbortController | null>(null);
  const writing = useRef(false);

  const refresh = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    if (!accountId) return;

    const session = new AbortController();
    sessionRef.current = session;
    const unsubscribe = subscribeToTrades((event) => {
      if (event.type === "reconnect") refresh();

      if (event.type === "price-alert") {
        refresh();
        setNotice((current) => {
          const alreadyShown = current.some(({ trigger_id }) => trigger_id === event.alert.trigger_id);
          return alreadyShown ? current : [event.alert, ...current];
        });
      }
    });

    return () => {
      session.abort();
      unsubscribe();
    };
  }, [accountId, refresh, subscribeToTrades]);

  const hasActiveData = active !== undefined;
  useEffect(() => {
    if (!accountId || !hasActiveData) return;

    // Triggers are recorded even when the user has disabled socket notifications.
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, REFRESH_INTERVAL);
    window.addEventListener("focus", refresh);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [accountId, hasActiveData, refresh]);

  useEffect(() => {
    if (!accountId) return;

    const controller = new AbortController();
    void (initialAlerts() ?? getPriceAlerts(controller.signal)).then((result) => {
      if (controller.signal.aborted) return;

      if (result.success) {
        setActive(result.data);
        setActiveError("");
      } else {
        setActiveError(result.message);
      }
    });

    return () => controller.abort();
  }, [accountId, revision, initialAlerts]);

  useEffect(() => {
    if (!accountId || !historyOpen) return;

    const controller = new AbortController();
    void getPriceAlertHistory(historyPage, HISTORY_LIMIT, controller.signal).then((result) => {
      if (controller.signal.aborted) return;

      if (result.success) {
        setHistoryLoad({ page: historyPage, data: result.data });
      } else {
        setHistoryLoad((current) => ({
          page: historyPage,
          data: current?.page === historyPage ? current.data : undefined,
          error: result.message,
        }));
      }
    });

    return () => controller.abort();
  }, [accountId, historyOpen, historyPage, revision]);

  useEffect(() => {
    if (!notice.length) return;

    const timer = window.setTimeout(() => setNotice([]), 9000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const currentInstrument = marketSymbols.find((instrument) => instrument.symbol === symbol);

  function identifySymbol(value: string, symbolId?: string) {
    const quoteSymbol = getQuoteSymbol(value);
    const instrument =
      marketSymbols.find((item) => item.symbolId === symbolId)
      ?? marketSymbols.find((item) => item.accountSymbol === value)
      ?? marketSymbols.find((item) => item.symbol === quoteSymbol);

    return {
      symbol: quoteSymbol,
      label: instrument?.displaySymbol ?? quoteSymbol,
      contractSize: instrument?.contractSize,
    };
  }

  function begin(price = quotes[symbol]?.bid?.price) {
    if (!currentInstrument) return;

    setWriteError("");
    setHistoryOpen(false);
    setDraft({
      symbolId: currentInstrument.symbolId,
      symbol,
      label: currentInstrument.displaySymbol,
      side: "bid",
      price: quoteAlertPrice(symbol, price, currentInstrument.contractSize),
      expiry: "7",
      note: "",
      recurring: false,
    });
  }

  const live = draft && quotes[draft.symbol]?.[draft.side]?.price;
  if (draft && !draft.id && draft.symbol !== symbol) {
    if (currentInstrument) begin();
    else setDraft(null);
  } else if (draft && draft.price === undefined && live) {
    const { contractSize } = identifySymbol(draft.symbol, draft.symbolId);
    setDraft({ ...draft, price: quoteAlertPrice(draft.symbol, live, contractSize) });
  }

  function edit(alert: PriceAlert) {
    const { symbol, label } = identifySymbol(alert.symbol, alert.symbol_id);
    setWriteError("");
    setHistoryOpen(false);
    setDraft({
      id: alert.id,
      symbolId: alert.symbol_id,
      symbol,
      label,
      side: alert.price_side,
      price: alert.target_price,
      expiry: "unchanged",
      note: alert.note ?? "",
      recurring: alert.recurring,
    });
  }

  async function write(action: (signal: AbortSignal) => Promise<{ success: boolean; message: string }>) {
    const signal = sessionRef.current?.signal;
    if (!signal || signal.aborted || writing.current) return false;

    writing.current = true;
    setBusy(true);
    setWriteError("");

    try {
      const result = await action(signal);
      if (signal.aborted) return false;

      if (!result.success) setWriteError(result.message);
      refresh();
      return result.success;
    } finally {
      writing.current = false;
      if (!signal.aborted) setBusy(false);
    }
  }

  async function save() {
    if (!draft || !draft.price || !isAlertPrice(draft.price)) return;

    const { expiry, id } = draft;
    let expiresAt: string | null | undefined;

    if (expiry === "never") {
      expiresAt = null;
    } else if (expiry !== "unchanged" && (id || expiry !== "7")) {
      expiresAt = new Date(Date.now() + Number(expiry) * 86_400_000).toISOString();
    }

    const fields = {
      target_price: draft.price,
      price_side: draft.side,
      recurring: draft.recurring,
      note: draft.note.trim() || null,
      expires_at: expiresAt,
    };

    const success = await write((signal) => {
      if (id) return updatePriceAlert(id, fields, signal);

      return createPriceAlert({ ...fields, symbol_id: draft.symbolId }, signal);
    });

    if (success) setDraft((current) => current === draft ? null : current);
  }

  const currentHistory = historyLoad?.page === historyPage ? historyLoad : undefined;

  return {
    active: active ?? EMPTY_ALERTS,
    activeError,
    activeLoading: Boolean(accountId && !hasActiveData && !activeError),
    history: currentHistory?.data,
    historyError: currentHistory?.error,
    historyLoading: Boolean(accountId && !currentHistory),
    historyPage,
    setHistoryPage,
    historyOpen,
    setHistoryOpen,
    draft,
    setDraft,
    begin,
    edit,
    save,
    remove: (id: string) => write((signal) => deletePriceAlert(id, signal)),
    identifySymbol,
    canCreate: Boolean(accountId && currentInstrument),
    busy,
    writeError,
    refresh,
    notice,
    dismiss: () => setNotice([]),
  };
}

export type PriceAlerts = ReturnType<typeof usePriceAlerts>;
