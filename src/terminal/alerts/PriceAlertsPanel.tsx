import { Button } from "@/src/components/ui/button";
import { Card, CardContent, CardHeader } from "@/src/components/ui/card";
import { FilterTabs } from "@/src/components/ui/filter-tabs";
import Skeleton from "@/src/components/ui/skeleton";
import { AlarmClock, Plus, X } from "lucide-react";
import type { MarketQuotes } from "@/src/types/market";
import { AlertEditor } from "./components/AlertEditor";
import { AlertRow } from "./components/AlertRow";
import type { PriceAlerts } from "./hooks/usePriceAlerts";
import "./css/PriceAlerts.css";

type Props = {
  alerts: PriceAlerts;
  symbol: string;
  label: string;
  quotes: MarketQuotes;
  onClose: () => void;
  onSymbol: (symbol: string) => void;
};

function AlertsSkeleton() {
  return (
    <div role="status">
      <span className="sr-only">Loading price alerts</span>
      {[0, 1, 2].map((row) => (
        <div className="alert-row space-y-2" key={row}>
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-3 w-1/3" />
        </div>
      ))}
    </div>
  );
}

export default function PriceAlertsPanel({
  alerts,
  symbol,
  label,
  quotes,
  onClose,
  onSymbol,
}: Props) {
  const { active, history, historyOpen, draft, busy, historyPage } = alerts;
  const items = historyOpen ? history?.alerts ?? [] : active;
  const loading = historyOpen ? alerts.historyLoading : alerts.activeLoading;
  const error = historyOpen ? alerts.historyError : alerts.activeError;
  const hasNextPage = Boolean(history && history.page * history.limit < history.total);

  function switchTab(tab: string) {
    const showHistory = tab === "History";
    if (historyOpen === showHistory) return;

    alerts.setDraft(null);
    alerts.setHistoryOpen(showHistory);
  }

  const emptyMessage = historyOpen
    ? "Triggered alerts will appear here."
    : symbol
      ? `Get notified when ${label} reaches your price.`
      : "Select an instrument first.";

  return (
    <Card
      size="panel"
      className="price-alerts overflow-visible rounded-none border-0"
      role="region"
      aria-label="Price alerts"
    >
      <CardHeader className="mb-4 flex h-12 shrink-0 items-center justify-between gap-0 rounded-none px-0">
        <h2 className="woxb-panel-title">Price alerts</h2>
        <Button
          variant="outline"
          size="icon-sm"
          type="button"
          aria-label="Close price alerts"
          onClick={onClose}
        >
          <X size={16} />
        </Button>
      </CardHeader>

      <div role="group" aria-label="Price alert views">
        <FilterTabs
          variant="button"
          className="alert-tabs"
          items={["Active", "History"]}
          active={historyOpen ? "History" : "Active"}
          setActive={switchTab}
        />
      </div>

      <CardContent className="alert-content" aria-busy={loading}>
        {!historyOpen && alerts.writeError && (
          <p className="mt-3 text-sm" role="alert">
            {alerts.writeError}
          </p>
        )}

        {error && (
          <div className="my-3 flex items-center gap-2 text-sm">
            <p role="alert">{error}</p>
            <Button variant="outline" size="sm" type="button" onClick={alerts.refresh}>
              Retry
            </Button>
          </div>
        )}

        {loading && <AlertsSkeleton />}

        {!loading && !historyOpen && draft && (
          <AlertEditor alerts={alerts} draft={draft} quotes={quotes} />
        )}

        {!loading && (historyOpen || !draft) && (
          <>
            {!items.length && !error && (
              <div className="alert-empty">
                <AlarmClock size={32} strokeWidth={1.4} aria-hidden="true" />
                <strong>{historyOpen ? "No alert history" : "No active price alerts"}</strong>
                <p>{emptyMessage}</p>
              </div>
            )}

            {items.map((item) => (
              <AlertRow key={item.id} item={item} alerts={alerts} onSymbol={onSymbol} />
            ))}
            {!historyOpen && alerts.canCreate && (
              <div className="flex w-full items-center justify-center">
                <Button
                  variant="default"
                  className="flex min-h-10 w-full"
                  type="button"
                  disabled={busy}
                  onClick={() => alerts.begin()}
                >
                  <Plus size={16} /> Add price alert
                </Button>
              </div>
            )}
            {historyOpen && (historyPage > 1 || hasNextPage) && (
              <nav aria-label="Alert history pages" className="mt-3 flex items-center gap-2 text-xs">
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  disabled={historyPage <= 1}
                  onClick={() => alerts.setHistoryPage(historyPage - 1)}
                >
                  Previous
                </Button>
                <span>Page {historyPage}</span>
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  disabled={!hasNextPage}
                  onClick={() => alerts.setHistoryPage(historyPage + 1)}
                >
                  Next
                </Button>
              </nav>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
