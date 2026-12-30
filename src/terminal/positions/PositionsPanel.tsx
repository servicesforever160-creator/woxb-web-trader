import { Spinner } from "@/src/components/ui/spinner";
import { Badge } from "@/src/components/ui/badge";
import { Table, TableRow, TableHead, TableCell } from "@/src/components/ui/table";
import { TabNav } from "@/src/components/ui/tabs";
import { Button } from "@/src/components/ui/button";
import { useEffect, useMemo, useState } from "react";
import { ChevronDown, CircleX, EllipsisVertical, Layers } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/src/components/ui/popover";
import { FloatingProfit } from "../topbar/components/AccountPulse";
import { InstrumentIcon } from "../topbar/components/InstrumentIcon";
import { readOpenTradeBody, type PendingOpenTrade } from "../utils/openTradeSubmission";
import { getTradeHistory } from "@/src/services/api/trade/get-trade-history.api";
import type { PendingTradeOrder, Trade, TradePage } from "@/src/services/api/trade/trade.types";
import { getQuoteSymbol } from "../market-watch/symbols.data";
import type { MarketQuotes } from "@/src/types/market";
import { positionMark } from "./positionMark";
import { TRADE_PAGE_SIZE, type useLivePositions } from "../hooks/useLivePositions";
import type { usePendingTrades } from "../hooks/usePendingTrades";
import "./Positions.css";
import { EXTRA_POSITION_TABS, TRADE_COLUMNS, formatTradeDecimal, formatTradeTime, getTradeCells } from "./positions.data";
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

function TradeSymbol({ trade, price, isHistory }: { trade: Trade; price?: number; isHistory: boolean }) {
  const stop = Number(trade.stop_loss);
  const target = Number(trade.take_profit);
  const showProgress = price !== undefined && price > 0 && stop > 0 && target > 0 && target !== stop;
  const progress = showProgress ? Math.max(0, Math.min(100, (price - stop) / (target - stop) * 100)) : 0;
  return <details className="trade-detail">
    <summary>
      <span className="trade-symbol">
        <InstrumentIcon symbol={trade.symbol} />
        {isHistory ? (
          <span className="leading-4">
            {trade.symbol}
            <span className="trade-order-number"><span className="sr-only">Order </span>#{trade.order_number}</span>
          </span>
        ) : trade.symbol}
        <ChevronDown size={12} />
      </span>
      {showProgress ? <span className="trade-track" role="img" aria-label="Price between SL and TP"
        title={"SL " + formatTradeDecimal(stop) + " / TP " + formatTradeDecimal(target)}>
        <i style={{ left: progress + "%" }} />
      </span> : null}
    </summary>
    {!isHistory && <div>#{trade.order_number}</div>}
    {trade.open_time && <div title={trade.open_time}>Opened {formatTradeTime(trade.open_time)}</div>}
    {trade.close_time && <div title={trade.close_time}>Closed {formatTradeTime(trade.close_time)}</div>}
  </details>;
}

function TradePages({ page, hasNextPage, loadedPage, setPage }: {
  page: number; hasNextPage: boolean; loadedPage: boolean; setPage: (page: number) => void;
}) {
  if (page === 1 && !hasNextPage) return null;
  return (
    <nav aria-label="Trade pages" className="flex items-center gap-3 px-3 py-2 text-xs">
      <Button variant="unstyled" type="button" className="table-action"
        disabled={page === 1 || !loadedPage} onClick={() => setPage(page - 1)}>Previous</Button>
      <span>Page {page}</span>
      <Button variant="unstyled" type="button" className="table-action"
        disabled={!hasNextPage} onClick={() => setPage(page + 1)}>Next</Button>
    </nav>
  );
}

function TradeTable({ tab, accountId, live, busy, onClose, currency, quotes, showRisk }: TradeTableProps) {
  const [requestedPage, setPage] = useState(1);
  const [loaded, setLoaded] = useState<TradeLoad>();
  const [feedback, setFeedback] = useState<{ success: boolean; message: string }>();
  const columns = TRADE_COLUMNS[tab];
  const headings: Record<string, string> = {
    Lots: "Volume, lots", "Open Price": "Open price", "Close Price": "Close price", "Market Price": "Current price",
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
    // Close events may omit protection levels or the risk score stored in history.
    for (const [id, trade] of closed) merged.set(id, { ...merged.get(id), ...trade });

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
      <Table className="positions-table" data-history={isHistory} data-risk={showRisk}>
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
                    title={columns[index] === "Closed" ? trade.close_time ?? undefined
                      : columns[index] === "P/L" && mark?.estimated ? "Estimated from the latest quote" : undefined}>
                    {columns[index] === "Symbol"
                      ? <TradeSymbol trade={trade} price={mark?.price} isHistory={isHistory} />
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

      <TradePages page={page} hasNextPage={!!hasNextPage} loadedPage={loadedPage} setPage={setPage} />
    </div>
  );
}

const placedTime = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit",
});

function PendingSymbol({ order }: { order: PendingTradeOrder }) {
  return (
    <details className="trade-detail">
      <summary>
        <span className="trade-symbol"><InstrumentIcon symbol={order.symbol} />{order.symbol}<ChevronDown size={12} /></span>
      </summary>
      <div className="pending-details">
        <div>Order #{order.id}</div>
        <div>Placed {order.created_at}</div>
        {order.updated_at !== order.created_at && <div>Updated {order.updated_at}</div>}
        {order.comment && <div>{order.comment}</div>}
      </div>
    </details>
  );
}

function pendingNumber(value?: string | number | null) {
  if (value == null || value === "") return "—";
  // Preserve the server's significant digits, dropping only redundant decimal zeros.
  return String(value).replace(/(\.\d{2,}?)0+$/, "$1");
}

const pendingColumns = ["Symbol", "Type", "Volume, lots", "Entry price", "Current price", "T/P", "S/L", "Placed", "Status", "Action"];

function PendingTrades({
  accountId, submissions, pendingTrades, busy, onClose, quotes,
}: Pick<PositionsPanelProps, "accountId" | "submissions" | "pendingTrades" | "busy" | "onClose" | "quotes">) {
  const [feedback, setFeedback] = useState<{ success: boolean; message: string }>();
  const [cancelling, setCancelling] = useState<string>();
  const [requestedPage, setPage] = useState(1);
  const { orders, error, loading, refresh } = pendingTrades;
  const page = Math.min(requestedPage, Math.max(1, Math.ceil(orders.length / TRADE_PAGE_SIZE)));
  const start = (page - 1) * TRADE_PAGE_SIZE;

  async function cancelOrder(id: string) {
    setFeedback(undefined);
    setCancelling(id);
    try {
      setFeedback(await onClose(id, "pending"));
    } finally {
      setCancelling(undefined);
    }
  }

  const emptyMessage = accountId ? "No pending orders." : "Start an account session to view pending orders.";

  return (
    <div className="positions-table-wrap pending-wrap">
      <Table className="positions-table pending-table" aria-label="Pending orders">
        <thead><TableRow>
          {pendingColumns.map(column => <TableHead key={column} data-column={column}>
            {column === "Action" ? <span className="sr-only">Cancel order</span> : column}
          </TableHead>)}
        </TableRow></thead>
        <tbody>
          {submissions.map(({ key, body, phase }) => {
            const order = readOpenTradeBody(body);
            if (!order) return null;
            const status = phase === "pending" ? "Pending execution" : phase === "sending"
              ? "Submitting trade…" : "Outcome unconfirmed. Verify the order before submitting again.";
            if (order.order_type === "pending") {
              return <TableRow key={key}>
                <TableCell colSpan={pendingColumns.length} className="pending-message">
                  <span role="status">
                    {phase === "sending" && <Spinner aria-hidden className="mr-2 inline size-3.5" />}
                    {order.symbol} · {order.type} {order.pending_type} · {order.lots} lots @ {order.entry_price} · {status}
                  </span>
                </TableCell>
              </TableRow>;
            }
            return <TableRow key={key}>
              <TableCell data-column="Symbol">
                <span className="trade-symbol"><InstrumentIcon symbol={order.symbol} />{order.symbol}</span>
              </TableCell>
              <TableCell data-column="Type" className={getCellClass(order.type, "Type")}>
                {order.type}
              </TableCell>
              <TableCell>{pendingNumber(order.lots)}</TableCell>
              <TableCell>—</TableCell>
              <TableCell colSpan={pendingColumns.length - 4} className="pending-message">
                <span role="status">{phase === "sending" && <Spinner aria-hidden className="mr-2 inline size-3.5" />}{status}</span>
              </TableCell>
            </TableRow>;
          })}
          {orders.slice(start, start + TRADE_PAGE_SIZE).map(order => {
            const side = order.type === "Buy" ? "ask" : "bid";
            const price = quotes[getQuoteSymbol(order.symbol)]?.[side]?.price;
            const created = Date.parse(order.created_at);
            return (
              <TableRow key={order.id}>
                <TableCell data-column="Symbol"><PendingSymbol order={order} /></TableCell>
                <TableCell data-column="Type" className={getCellClass(order.type, "Type")}>
                  {order.type} {order.pending_type === "limit" ? "Limit" : "Stop"}
                </TableCell>
                <TableCell>{pendingNumber(order.lots)}</TableCell>
                <TableCell>{pendingNumber(order.entry_price)}</TableCell>
                <TableCell title={side === "ask" ? "Current ask" : "Current bid"}>
                  {price && price > 0 ? pendingNumber(price) : "—"}
                </TableCell>
                <TableCell>{pendingNumber(order.take_profit)}</TableCell>
                <TableCell>{pendingNumber(order.stop_loss)}</TableCell>
                <TableCell data-column="Placed" title={order.created_at}>{Number.isFinite(created)
                  ? <time dateTime={order.created_at}>{placedTime.format(created)}</time> : "—"}</TableCell>
                <TableCell><Badge variant="outline" className="pending-status">
                  {cancelling === order.id ? "Cancelling…" : "Pending"}
                </Badge></TableCell>
                <TableCell>
                  <Button variant="unstyled" type="button" className="table-action" disabled={busy || !!cancelling}
                    title="Cancel pending order"
                    aria-label={`Cancel ${order.symbol} ${order.type.toLowerCase()} ${order.pending_type} at ${order.entry_price}`}
                    onClick={() => void cancelOrder(order.id)}>
                    {cancelling === order.id ? <Spinner aria-hidden /> : <CircleX size={16} />}
                  </Button>
                </TableCell>
              </TableRow>
            );
          })}
          {!orders.length && !submissions.length && !error && (
            <TableRow>
              <TableCell colSpan={pendingColumns.length} className="positions-empty">
                <span role="status">{loading && <Spinner aria-hidden className="mr-2 inline size-3.5" />}
                  {loading ? "Loading pending orders…" : emptyMessage}</span>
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
      <TradePages page={page} hasNextPage={start + TRADE_PAGE_SIZE < orders.length} loadedPage={!loading} setPage={setPage} />
    </div>
  );
}

export default function PositionsPanel(props: PositionsPanelProps) {
  const [activeTab, setActiveTab] = useState<PositionTabId | "pending">("positions");
  const [riskVisible, setRiskVisible] = useState({ positions: false, history: true });
  const riskTab = activeTab === "positions" || activeTab === "history" ? activeTab : null;
  const showRisk = riskTab ? riskVisible[riskTab] : false;
  const [menuOpen, setMenuOpen] = useState(false);
  const openCount = props.live.ready && !props.live.error ? props.live.positions.size : null;
  // A pending-order broadcast can precede its acknowledgement. Count the server
  // order once and keep the in-flight request separate from cancellable rows.
  const executionCount = useMemo(() => props.submissions.filter(submission =>
    readOpenTradeBody(submission.body)?.order_type !== "pending",
  ).length, [props.submissions]);
  const pendingCount = props.pendingTrades.orders.length + executionCount;
  const tabs = [
    { value: "positions", label: <>Open {openCount !== null && <Badge className="positions-count">{openCount}</Badge>}</> },
    { value: "pending", label: <>Pending {pendingCount > 0 && <Badge className="positions-count">{pendingCount}</Badge>}</> },
    { value: "history", label: "Closed" },
  ] as const;

  return (
    <section className="positions-panel" aria-label="Trading activity">
      <nav className="positions-tabs" aria-label="Trading activity tabs">
        <TabNav label="Trade views" tabs={tabs} value={activeTab} onChange={setActiveTab}
          className="h-full shrink-0 gap-1 border-0 bg-transparent p-0 shadow-none" buttonClassName="positions-tab flex-none" />
        {EXTRA_POSITION_TABS.filter(({ id }) => id === activeTab).map(({ id, label }) => <span key={id}>{label}</span>)}
        {activeTab === "positions" && !props.hideBalance && props.floating && (
          <span className="positions-total">Floating P/L <FloatingProfit value={props.floating} currency={props.currency} /></span>
        )}
        <Button variant="ghost" size="icon-sm" className="icon-button" disabled={!riskTab} title={showRisk ? "Hide risk score" : "Show risk score"}
          aria-pressed={showRisk} aria-label="Show risk score"
          onClick={() => riskTab && setRiskVisible(current => ({ ...current, [riskTab]: !current[riskTab] }))}>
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
