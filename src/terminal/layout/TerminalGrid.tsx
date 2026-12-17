import { useEffect, useState } from "react";
import "../terminal.css";

import { Group, Panel, Separator, usePanelRef } from "react-resizable-panels";

import { useBalancePrivacy } from "../topbar/AccountCard";
import { downloadTradingLog } from "../topbar/downloadTradingLog";
import TopBar from "../topbar/TopBar";
import type { AccountDetail } from "../topbar/accountDetails";
import { applyAccountUpdate } from "../topbar/accountDetails";
import MarketWatch from "../market-watch/MarketWatch";
import ChartArea from "@/src/components/trading-view/ChartArea";
import OrderPanel from "../order-panel/OrderPanel";
import type { TradeSide } from "@/src/services/api/trade/trade.types";
import PositionsPanel from "../positions/PositionsPanel";
import SettingsBar from "../settings-bar/SettingsBar";
import type { TerminalTab } from "../settings-bar/SettingsBar";
import BottomBar from "../bottom-bar/BottomBar";
import { useTradeActions } from "../hooks/useTradeActions";
import { useLivePositions } from "../hooks/useLivePositions";
import { useMarketSocket } from "../hooks/useMarketSocket";
import { useMarketSymbols } from "../hooks/useMarketSymbols";
import { useTheme } from "../hooks/useTheme";
import { useTopbarInstruments } from "../topbar/useTopbarInstruments";

const TAB_LABELS: Partial<Record<TerminalTab, string>> = {
  calendar: "Calendar",
  alarm: "Alarm",
  settings: "Settings",
};

export default function TerminalGrid({
  accountId,
  accountDetails,
}: {
  accountId?: string;
  accountDetails: AccountDetail[];
}) {
  const [activeTab, setActiveTab] = useState<TerminalTab>("market-watch");
  const [category, setCategory] = useState("favorite");
  const marketPanel = usePanelRef();
  const portfolioPanel = usePanelRef();
  const [orderHidden, setOrderHidden] = useState(() => window.matchMedia("(max-width: 940px)").matches);
  const [orderSelection, setOrderSelection] = useState<{ symbol: string; side: TradeSide }>();
  const [mobileMarket, setMobileMarket] = useState(false);
  useEffect(() => {
    const narrow = window.matchMedia("(max-width: 940px)");
    const adapt = () => {
      setOrderHidden(narrow.matches);
      setMobileMarket(false);
    };
    const mobile = window.matchMedia("(max-width: 700px)");
    let resizeFrame = 0;
    const restoreMarket = () => {
      setMobileMarket(false);
      cancelAnimationFrame(resizeFrame);
      // Wait for the horizontal group to measure its desktop width.
      if (!mobile.matches) {
        resizeFrame = requestAnimationFrame(() => {
          resizeFrame = requestAnimationFrame(() => marketPanel.current?.resize("26%"));
        });
      }
    };
    narrow.addEventListener("change", adapt);
    mobile.addEventListener("change", restoreMarket);
    return () => {
      cancelAnimationFrame(resizeFrame);
      narrow.removeEventListener("change", adapt);
      mobile.removeEventListener("change", restoreMarket);
    };
  }, [marketPanel]);

  const privacy = useBalancePrivacy();
  const { theme, preference, selectTheme, toggleTheme } = useTheme();
  const market = useMarketSymbols();
  const { quotes, accountUpdate, subscribeToTicks, subscribeToTrades, isTradeSocketConnected } = useMarketSocket(market.symbols, accountId);
  const livePositions = useLivePositions(accountId, subscribeToTrades);
  const topbarInstruments = useTopbarInstruments(market.symbols, quotes);
  const { activeSymbol } = topbarInstruments;
  const displaySymbol = market.symbols.find(({ symbol }) => symbol === activeSymbol)?.displaySymbol ?? activeSymbol;
  const details = accountUpdate ? applyAccountUpdate(accountDetails, accountUpdate) : accountDetails;

  function showTab(tab: TerminalTab) {
    setActiveTab(tab);
    setMobileMarket(window.matchMedia("(max-width: 700px)").matches);
    if (window.matchMedia("(max-width: 940px)").matches) setOrderHidden(true);
    marketPanel.current?.expand();
  }

  function hideMarket() {
    setMobileMarket(false);
    if (!window.matchMedia("(max-width: 700px)").matches) marketPanel.current?.collapse();
  }

  function selectOrderSide(side?: TradeSide) {
    setOrderSelection(side ? { symbol: activeSymbol, side } : undefined);
  }

  function showOrderPanel(side?: TradeSide) {
    if (side) selectOrderSide(side);
    setMobileMarket(false);
    setOrderHidden(false);
  }

  function togglePortfolio() {
    const panel = portfolioPanel.current;
    if (panel?.isCollapsed()) panel.expand();
    else panel?.collapse();
  }

  const accountMode = accountDetails.find(({ label }) => label === "Mode")?.value.trim().toUpperCase();
  const trades = useTradeActions({
    accountId,
    isRealAccount: accountMode === "REAL",
    subscribeToTrades,
    isTradeSocketConnected,
  });

  return (
    <div className={`terminal ${theme}`} data-order-hidden={orderHidden} data-market-open={mobileMarket}>
      <div className="topbar">
        <TopBar
          accountDetails={details}
          privacy={privacy}
          onDownloadLog={livePositions.ready && !livePositions.error
            ? () => downloadTradingLog(livePositions.positions, livePositions.closed)
            : undefined}
          onShowTab={showTab}
          {...topbarInstruments}
          theme={theme}
          themePreference={preference}
          onThemeChange={selectTheme}
        />
      </div>
      <div className="settings-bar">
        <SettingsBar
          activeTab={activeTab}
          onTabChange={showTab}
          onFavorites={() => { setCategory("favorite"); showTab("market-watch"); }}
          onToggleOrder={() => { setMobileMarket(false); setOrderHidden(!orderHidden); }}
          onTogglePortfolio={togglePortfolio}
          orderHidden={orderHidden}
          onToggleTheme={toggleTheme}
        />
      </div>
      <div className="market-chart-wrapper">
        <Group orientation="horizontal" className="market-chart-panels">
          <Panel
            panelRef={marketPanel}
            defaultSize="26%"
            minSize="260px"
            maxSize="400px"
            collapsible
            collapsedSize={0}
          >
            <div className="market-watch">
              {activeTab === "market-watch" ? (
                <MarketWatch
                  category={category}
                  setCategory={setCategory}
                  onCollapse={hideMarket}
                  market={market}
                  quotes={quotes}
                  activeSymbol={activeSymbol}
                  onSelect={(symbol) => { topbarInstruments.setActiveSymbol(symbol); setMobileMarket(false); }}
                />
              ) : (
                <div className="terminal-tab-placeholder">
                  <div className="grid justify-items-center gap-3">
                    {TAB_LABELS[activeTab]}
                    {activeTab === "settings" && (
                      <button className="underline" onClick={toggleTheme}>Switch to {theme === "dark" ? "light" : "dark"} mode</button>
                    )}
                    <button className="underline" onClick={() => showTab("market-watch")}>Back to instruments</button>
                    <button className="underline" onClick={hideMarket}>Close</button>
                  </div>
                </div>
              )}
            </div>
          </Panel>

          <Separator className="vertical-resize-line" />

          <Panel minSize="12%">
            <div className="chart-wrapper">
              <Group orientation="vertical" className="chart-panels">
                <Panel defaultSize="69%" minSize="40%">
                  <div className="chart-panel-content">
                    {activeSymbol ? (
                      <ChartArea
                        key={activeSymbol}
                        symbol={activeSymbol}
                        displaySymbol={displaySymbol}
                        orderShortcut={orderHidden ? { quote: quotes[activeSymbol], onShow: showOrderPanel } : undefined}
                        theme={theme}
                        positions={livePositions.positions}
                        onChangeProtection={livePositions.changeProtection}
                        subscribeToTicks={subscribeToTicks}
                      />
                    ) : (
                      <div className="terminal-tab-placeholder">{market.loading ? "Loading instruments…" : "Select an instrument to view its chart."}</div>
                    )}
                  </div>
                </Panel>

                <Separator className="resize-line" />

                <Panel panelRef={portfolioPanel} defaultSize="31%" minSize="90px" collapsible>
                  <div className="positions-panel-content">
                    <PositionsPanel
                      key={accountId}
                      accountId={accountId}
                      live={livePositions}
                      openPhase={trades.openPhase}
                      currency={details.find(({ label }) => label === "Currency")?.value}
                      busy={trades.busy}
                      onClose={trades.close}
                    />
                  </div>
                </Panel>
              </Group>
            </div>
          </Panel>
        </Group>
      </div>
      <div className="order-panel">
        <OrderPanel
          key={accountId}
          accountId={accountId}
          symbol={activeSymbol}
          displaySymbol={displaySymbol}
          quote={quotes[activeSymbol]}
          selectedSide={orderSelection?.symbol === activeSymbol ? orderSelection.side : undefined}
          onSideChange={selectOrderSide}
          leverage={details.find(({ label }) => label === "Leverage")?.value}
          hideBalance={privacy.hideBalance !== false}
          busy={trades.busy}
          onHide={() => setOrderHidden(true)}
          onOpen={trades.open}
          openPhase={trades.openPhase}
          openFeedback={trades.openFeedback}
          onRetryOpen={trades.retryOpen}
        />
      </div>

      <div className="bottom-bar">
        <BottomBar details={details} hidden={privacy.hideBalance !== false} isConnected={isTradeSocketConnected} />
      </div>
    </div>
  );
}
