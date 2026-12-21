import { Spinner } from "@/src/components/ui/spinner";
import { Badge } from "@/src/components/ui/badge";
import { Table, TableRow, TableHead, TableCell } from "@/src/components/ui/table";
import { TabNav } from "@/src/components/ui/tabs";
import { Button } from "@/src/components/ui/button";
import { useEffect, useMemo, useState } from "react";
import { ChevronDown, CircleX, EllipsisVertical, Layers } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/src/components/ui/popover";
import { FloatingProfit } from "../topbar/AccountPulse";
import { InstrumentIcon } from "../topbar/InstrumentIcon";
import { readOpenTradeBody, type PendingOpenTrade } from "../utils/openTradeSubmission";
import { getTradeHistory } from "@/src/services/api/trade/get-trade-history.api";
import type { Trade, TradePage } from "@/src/services/api/trade/trade.types";
import type { MarketQuotes } from "@/src/types/market";
import { positionMark } from "./positionMark";
import { TRADE_PAGE_SIZE, type useLivePositions } from "../hooks/useLivePositions";
import type { usePendingTrades } from "../hooks/usePendingTrades";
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
  floating?: string;
  hideBalance: boolean;
  submissions: PendingOpenTrade[];
  pendingTrades: ReturnType<typeof usePendingTrades>;
  currency?: string;
  quotes: MarketQuotes;
  live: ReturnType<typeof useLivePositions>;
  busy: boolean;
  onClose: (tradeId: string, orderType?: "market" | "pending") => Promise<{ success: boolean; message: string }>;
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

function TradeSymbol({ trade, price }: { trade: Trade; price?: number }) {
  const stop = Number(trade.stop_loss);
  const target = Number(trade.take_profit);
  const showProgress = price !== undefined && price > 0 && stop > 0 && target > 0 && target !== stop;
  const progress = showProgress ? Math.max(0, Math.min(100, (price - stop) / (target - stop) * 100)) : 0;
  return <details className="trade-detail">
    <summary>
      <span className="trade-symbol"><InstrumentIcon symbol={trade.symbol} />{trade.symbol}<ChevronDown size={12} /></span>
      {showProgress ? <span className="trade-track" role="img" aria-label="Price between SL and TP"
        title={"SL " + trade.stop_loss + " / TP " + trade.take_profit}>
        <i style={{ left: progress + "%" }} />
      </span> : null}
    </summary>
    <div>#{trade.order_number}</div>
    {trade.open_time && <div>{trade.open_time}</div>}
    {trade.close_time && <div>{trade.close_time}</div>}
  </details>;
}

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

  let message = isHistory ? "No closed trades." : "No open trades.";
  if (!accountId) message = "Start an account session to view trades.";
  else if (error) message = error;
  else if (!loadedPage) message = "Loading trades…";

  return (
    <div className="positions-table-wrap">
      <Table className="positions-table" data-risk={showRisk}>
        <thead>
          <TableRow>{columns.map((column) => <TableHead key={column} data-column={column}>{headings[column] ?? column}</TableHead>)}</TableRow>
        </thead>
        <tbody>
          {trades.map((trade) => {
            const mark = tab === "positions" ? positionMark(trade, quotes, currency) : undefined;
            return (
              <TableRow key={trade.id}>
                {getTradeCells(tab, trade, mark).map((value, index) => (
                  <TableCell key={columns[index]} data-column={columns[index]} className={getCellClass(value, columns[index])}
                    title={columns[index] === "P/L" && mark?.estimated ? "Estimated from the latest quote" : undefined}>
                    {columns[index] === "Symbol"
                      ? <TradeSymbol trade={trade} price={mark?.price} />
                      : columns[index] === "P/L" ? <Badge variant="outline" className="pnl-badge h-auto border-0 text-inherit">{value}</Badge> : value}
                    {protectionWarning(columns[index], trade)}
                  </TableCell>
                ))}
                {tab === "positions" && (
                  <TableCell>
                    <Button variant="unstyled"
                      type="button"
                      className="table-action"
                      disabled={busy}
                      aria-label={`Close trade ${trade.order_number}`}
                      onClick={() => void closePosition(trade)}
                    >
                      <CircleX size={16} />
                    </Button>
                  </TableCell>
                )}
              </TableRow>
            );
          })}
          {trades.length === 0 && (
            <TableRow>
              <TableCell className="positions-empty" colSpan={columns.length}>
                <span role={error ? "alert" : "status"}>
                  {accountId && !loadedPage && !error && <Spinner aria-hidden className="mr-2 inline size-3.5" />}
                  {message}
                </span>
              </TableCell>
            </TableRow>
          )}
        </tbody>
      </Table>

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

function PendingTrades({
  accountId, submissions, pendingTrades, busy, onClose,
}: Pick<PositionsPanelProps, "accountId" | "submissions" | "pendingTrades" | "busy" | "onClose">) {
  const [feedback, setFeedback] = useState<{ success: boolean; message: string }>();
  const { orders, error, loading, refresh } = pendingTrades;

  async function cancelOrder(id: string) {
    setFeedback(undefined);
    setFeedback(await onClose(id, "pending"));
  }

  const emptyMessage = accountId ? "No pending orders." : "Start an account session to view pending orders.";

  return (
    <div className="positions-table-wrap">
      <Table className="positions-table" aria-label="Pending orders">
        <thead><TableRow>
          <TableHead data-column="Symbol">Symbol</TableHead>
          <TableHead data-column="Type">Type</TableHead>
          <TableHead>Volume, lots</TableHead>
          <TableHead>Entry price</TableHead>
          <TableHead>Status</TableHead>
          <TableHead><span className="sr-only">Action</span></TableHead>
        </TableRow></thead>
        <tbody>
          {orders.map((order) => (
            <TableRow key={order.id}>
              <TableCell data-column="Symbol">{order.symbol}</TableCell>
              <TableCell data-column="Type" className={getCellClass(order.type, "Type")}>
                {order.type} {order.pending_type}
              </TableCell>
              <TableCell>{order.lots}</TableCell>
              <TableCell>{order.entry_price}</TableCell>
              <TableCell>Pending</TableCell>
              <TableCell>
                <Button variant="unstyled" type="button" className="table-action" disabled={busy}
                  aria-label={`Cancel ${order.symbol} ${order.type.toLowerCase()} ${order.pending_type} at ${order.entry_price}`}
                  onClick={() => void cancelOrder(order.id)}>
                  <CircleX size={16} />
                </Button>
              </TableCell>
            </TableRow>
          ))}
          {submissions.map(({ key, body, phase }) => {
            const order = readOpenTradeBody(body);
            if (!order) return null;
            return <TableRow key={key}>
              <TableCell data-column="Symbol">{order.symbol}</TableCell>
              <TableCell data-column="Type" className={getCellClass(order.type, "Type")}>{order.type}</TableCell>
              <TableCell>{order.lots}</TableCell>
              <TableCell>{order.order_type === "pending" ? order.entry_price : "—"}</TableCell>
              <TableCell>{phase === "pending" ? "Pending execution" : phase === "sending"
                ? "Submitting trade…" : "Trade outcome unknown. Check the order panel."}</TableCell>
              <TableCell />
            </TableRow>;
          })}
          {!orders.length && !submissions.length && !error && (
            <TableRow>
              <TableCell colSpan={6} className="positions-empty">
                <span role="status">{loading ? "Loading pending orders…" : emptyMessage}</span>
              </TableCell>
            </TableRow>
          )}
        </tbody>
      </Table>
      {error && (
        <div className="flex items-center gap-3 px-3 py-2 text-xs">
          <p role="alert">{error}</p>
          <Button variant="outline" size="sm" type="button" onClick={refresh}>Retry</Button>
        </div>
      )}
      {feedback && (
        <p className="px-3 py-2 text-xs" role={feedback.success ? "status" : "alert"}>
          {feedback.message}
        </p>
      )}
    </div>
  );
}

export default function PositionsPanel(props: PositionsPanelProps) {
  const [activeTab, setActiveTab] = useState<PositionTabId | "pending">("positions");
  const [showRisk, setShowRisk] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const count = props.live.ready && !props.live.error ? " (" + props.live.positions.size + ")" : "";
  const pendingCount = props.pendingTrades.orders.length + props.submissions.length;
  const tabs = [
    { value: "positions", label: "Open" + count },
    { value: "pending", label: pendingCount ? `Pending (${pendingCount})` : "Pending" },
    { value: "history", label: "Closed" },
  ] as const;

  return (
    <section className="positions-panel" aria-label="Trading activity">
      <nav className="positions-tabs" aria-label="Trading activity tabs">
        <TabNav label="Trade views" tabs={tabs} value={activeTab} onChange={setActiveTab}
          className="shrink-0 bg-transparent p-0" buttonClassName="positions-tab flex-none" />
        {EXTRA_POSITION_TABS.filter(({ id }) => id === activeTab).map(({ id, label }) => <span key={id}>{label}</span>)}
        {activeTab === "positions" && !props.hideBalance && props.floating && (
          <span className="positions-total">Floating P/L <FloatingProfit value={props.floating} currency={props.currency} /></span>
        )}
        <Button variant="ghost" size="icon-sm" className="icon-button" disabled={activeTab !== "positions"} title="Show risk score"
          aria-pressed={showRisk} aria-label="Show risk score" onClick={() => setShowRisk(!showRisk)}>
          <Layers size={16} />
        </Button>
        <Popover open={menuOpen} onOpenChange={setMenuOpen}>
          <PopoverTrigger aria-label="More activity views" className="icon-button"><EllipsisVertical size={17} /></PopoverTrigger>
          <PopoverContent align="end" className="w-44 p-1">
            {EXTRA_POSITION_TABS.map(({ id, label }) => (
              <Button variant="ghost" size="sm" type="button" key={id} className="justify-start rounded px-3 py-2 text-left text-sm hover:bg-muted"
                onClick={() => { setActiveTab(id); setMenuOpen(false); }}>{label}</Button>
            ))}
          </PopoverContent>
        </Popover>
      </nav>
      {activeTab === "accountHistory" ? (
        <p className="positions-empty">Account transaction history is unavailable.</p>
      ) : activeTab === "pending" ? (
        <PendingTrades {...props} />
      ) : (
        <TradeTable key={activeTab} tab={activeTab} showRisk={showRisk} {...props} />
      )}
    </section>
  );
}
