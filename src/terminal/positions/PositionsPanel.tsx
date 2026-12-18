import { Button } from "@/src/components/ui/button";
import { useEffect, useMemo, useState } from "react";
import { CircleX, EllipsisVertical, Layers } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/src/components/ui/popover";
import { InstrumentIcon } from "../topbar/InstrumentIcon";
import type { PendingOpenTrade } from "../utils/openTradeSubmission";
import { getTradeHistory } from "@/src/services/api/trade/get-trade-history.api";
import type { Trade, TradePage } from "@/src/services/api/trade/trade.types";
import type { MarketQuotes } from "@/src/types/market";
import { positionMark } from "./positionMark";
import { TRADE_PAGE_SIZE, type useLivePositions } from "../hooks/useLivePositions";
import "./Positions.css";
import { EXTRA_POSITION_TABS, TRADE_COLUMNS, getTradeCells } from "./positions.data";
import type { PositionTabId } from "./positions.data";

function protectionWarning(column: string, trade: Trade) {
  const fill = column === "TP" ? trade.last_take_profit_fill : column === "SL" ? trade.last_stop_loss_fill : undefined;
  if (!fill) return null;
  return (
    <span className="protection-fill-warning" role="alert">
      {fill === "partial" ? `Last ${column} partially filled` : `Last ${column} unfilled`}
    </span>
  );
}

function getCellClass(value: string, column: string) {
  if (column === "Type") {
    return value === "Sell" ? "cell-negative cell-strong" : "cell-positive cell-strong";
  }
  if (column === "P/L") return value.startsWith("-") ? "cell-negative" : "cell-positive";
  if (column === "Status") return "cell-status";

  return "";
}

type PositionsPanelProps = {
  accountId?: string;
  openPhase?: PendingOpenTrade["phase"];
  currency?: string;
  quotes: MarketQuotes;
  live: ReturnType<typeof useLivePositions>;
  busy: boolean;
  onClose: (tradeId: string) => Promise<{ success: boolean; message: string }>;
};

type TradeTabId = Exclude<PositionTabId, "accountHistory">;

type TradeTableProps = PositionsPanelProps & {
  tab: TradeTabId;
  showRisk: boolean;
};

type TradeLoad = {
  page: number;
  data?: TradePage;
  error?: string;
};

function TradeTable({ tab, accountId, live, busy, onClose, currency, quotes, showRisk }: TradeTableProps) {
  const [requestedPage, setPage] = useState(1);
  const [loaded, setLoaded] = useState<TradeLoad>();
  const [feedback, setFeedback] = useState<{ success: boolean; message: string }>();
  const columns = TRADE_COLUMNS[tab];
  const headings: Record<string, string> = {
    Lots: "Volume, lots", "Open Price": "Open price", "Market Price": "Current price",
    TP: "T/P", SL: "S/L", "P/L": currency ? "P/L, " + currency : "P/L", Action: "",
  };
  const isHistory = tab === "history";
  const { positions, closed, ready, error: positionsError, reconnects } = live;
  const openTrades = useMemo(() => [...positions.values()].sort((first, second) =>
    (second.open_time ?? "").localeCompare(first.open_time ?? ""),
  ), [positions]);
  const totalOpenPages = Math.max(1, Math.ceil(openTrades.length / TRADE_PAGE_SIZE));
  const page = isHistory ? requestedPage : Math.min(requestedPage, totalOpenPages);

  useEffect(() => {
    if (!accountId || !isHistory) return;

    const controller = new AbortController();

    void getTradeHistory(accountId, page, TRADE_PAGE_SIZE, controller.signal).then((result) => {
      if (controller.signal.aborted) return;

      if (!result.success) {
        setLoaded({ page, error: result.message });
        return;
      }

      if (!Array.isArray(result.data?.data) || !result.data.pagination) {
        setLoaded({ page, error: "The trade list response is incomplete." });
        return;
      }

      const lastPage = Math.max(result.data.pagination.totalPages, 1);
      if (page > lastPage) {
        setPage(lastPage);
        return;
      }

      setLoaded({ page, data: result.data });
    });

    return () => controller.abort();
  }, [accountId, isHistory, page, reconnects]);

  const current = loaded?.page === page ? loaded : undefined;
  const historyTrades = useMemo(() => {
    const saved = current?.data?.data ?? [];
    if (page !== 1 || closed.size === 0) return saved;

    const merged = new Map(saved.map((trade) => [trade.id, trade]));
    for (const [id, trade] of closed) merged.set(id, trade);

    return [...merged.values()].sort((first, second) =>
      (second.close_time ?? "").localeCompare(first.close_time ?? ""),
    );
  }, [closed, current, page]);
  const start = (page - 1) * TRADE_PAGE_SIZE;
  const trades = isHistory ? historyTrades.slice(0, TRADE_PAGE_SIZE) : openTrades.slice(start, start + TRADE_PAGE_SIZE);
  const hasNextPage = isHistory
    ? current?.data?.pagination.hasNextPage || historyTrades.length > TRADE_PAGE_SIZE
    : page < totalOpenPages;
  const loadedPage = isHistory ? Boolean(current) : ready;
  const error = isHistory ? current?.error : positionsError;

  async function closePosition(trade: Trade) {
    setFeedback(undefined);
    setFeedback(await onClose(trade.id));
  }

  let message = tab === "history" ? "No closed trades." : "No open trades.";
  if (!accountId) message = "Start an account session to view trades.";
  else if (error) message = error;
  else if (!loadedPage) message = "Loading trades…";

  return (
    <div className="positions-table-wrap">
      <table className="positions-table" data-risk={showRisk}>
        <thead>
          <tr>{columns.map((column) => <th key={column} scope="col" data-column={column}>{headings[column] ?? column}</th>)}</tr>
        </thead>
        <tbody>
          {trades.map((trade) => {
            const mark = tab === "positions" ? positionMark(trade, quotes, currency) : undefined;
            return (
              <tr key={trade.id}>
                {getTradeCells(tab, trade, mark).map((value, index) => (
                  <td key={columns[index]} data-column={columns[index]} className={getCellClass(value, columns[index])}
                    title={columns[index] === "P/L" && mark?.estimated ? "Estimated from the latest quote" : undefined}>
                    {columns[index] === "Symbol"
                      ? <span className="trade-symbol"><InstrumentIcon symbol={trade.symbol} />{value}</span>
                      : value}
                    {protectionWarning(columns[index], trade)}
                  </td>
                ))}
                {tab === "positions" && (
                  <td>
                    <Button variant="unstyled"
                      type="button"
                      className="table-action"
                      disabled={busy}
                      aria-label={`Close trade ${trade.order_number}`}
                      onClick={() => void closePosition(trade)}
                    >
                      <CircleX size={16} />
                    </Button>
                  </td>
                )}
              </tr>
            );
          })}
          {trades.length === 0 && (
            <tr>
              <td className="positions-empty" colSpan={columns.length}>
                <span role={error ? "alert" : "status"}>{message}</span>
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {feedback && (
        <p className="px-3 py-2 text-xs" role={feedback.success ? "status" : "alert"}>
          {feedback.message}
        </p>
      )}

      {(page > 1 || hasNextPage) && (
        <nav aria-label="Trade pages" className="flex items-center gap-3 px-3 py-2 text-xs">
          <Button variant="unstyled"
            type="button"
            className="table-action"
            disabled={page === 1 || !loadedPage}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </Button>
          <span>Page {page}</span>
          <Button variant="unstyled"
            type="button"
            className="table-action"
            disabled={!hasNextPage}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </nav>
      )}
    </div>
  );
}

export default function PositionsPanel(props: PositionsPanelProps) {
  const [activeTab, setActiveTab] = useState<PositionTabId | "pending">("positions");
  const [showRisk, setShowRisk] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const count = props.live.ready && !props.live.error ? " (" + props.live.positions.size + ")" : "";
  const tabs = [
    { id: "positions", label: "Open" + count },
    { id: "pending", label: "Pending" },
    { id: "history", label: "Closed" },
  ] as const;

  return (
    <section className="positions-panel" aria-label="Trading activity">
      <nav className="positions-tabs" aria-label="Trading activity tabs">
        {tabs.map(({ id, label }) => (
          <button type="button" className="positions-tab" key={id} aria-pressed={activeTab === id}
            onClick={() => setActiveTab(id)}>{label}</button>
        ))}
        {EXTRA_POSITION_TABS.filter(({ id }) => id === activeTab).map(({ id, label }) => <span key={id}>{label}</span>)}
        <button className="icon-button" disabled={activeTab !== "positions"} title="Show risk score"
          aria-pressed={showRisk} aria-label="Show risk score" onClick={() => setShowRisk(!showRisk)}>
          <Layers size={16} />
        </button>
        <Popover open={menuOpen} onOpenChange={setMenuOpen}>
          <PopoverTrigger aria-label="More activity views" className="icon-button"><EllipsisVertical size={17} /></PopoverTrigger>
          <PopoverContent align="end" className="w-44 p-1">
            {EXTRA_POSITION_TABS.map(({ id, label }) => (
              <button type="button" key={id} className="rounded px-3 py-2 text-left text-sm hover:bg-muted"
                onClick={() => { setActiveTab(id); setMenuOpen(false); }}>{label}</button>
            ))}
          </PopoverContent>
        </Popover>
      </nav>
      {activeTab === "accountHistory" ? (
        <p className="positions-empty">Account transaction history is unavailable.</p>
      ) : activeTab === "pending" ? (
        <p className="positions-empty" role="status">
          {props.openPhase === "pending" ? "Pending execution" : props.openPhase === "sending"
            ? "Submitting trade…" : props.openPhase === "uncertain"
              ? "Trade outcome unknown. Check the order panel." : "No pending submissions in this session."}
        </p>
      ) : (
        <TradeTable key={activeTab} tab={activeTab} showRisk={showRisk} {...props} />
      )}
    </section>
  );
}
