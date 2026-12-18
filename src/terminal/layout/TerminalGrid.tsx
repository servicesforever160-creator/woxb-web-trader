import { useCallback, useEffect, useRef, useState } from "react";
import type { Candle } from "@/src/types/market";
import { dayPreview, type DayPreview } from "../market-watch/quotePreview";
import "../terminal.css";

import { Group, Panel, Separator, usePanelRef } from "react-resizable-panels";

import { useBalancePrivacy } from "../topbar/AccountCard";
import { downloadTradingLog } from "../topbar/downloadTradingLog";
import TopBar from "../topbar/TopBar";
import type { AccountDetail } from "../topbar/accountDetails";
import { applyAccountUpdate } from "../topbar/accountDetails";
import MarketWatch from "../market-watch/MarketWatch";
import { useMarketCategory } from "../market-watch/marketCategories";
import EconomicCalendar from "../calendar/EconomicCalendar";
import { usePriceAlerts } from "../alerts/usePriceAlerts";
import PriceAlertsPanel, { AlertNotice } from "../alerts/PriceAlertsPanel";
import { ChartAlertsContext } from "../alerts/ChartAlerts";
import { priceUnits } from "../alerts/priceAlerts";
import ChartArea from "@/src/components/trading-view/ChartArea";
import { useOrderDraft } from "../order-panel/useOrderDraft";
import OrderPanel from "../order-panel/OrderPanel";
import type { TradeSide } from "@/src/services/api/trade/trade.types";
import PositionsPanel from "../positions/PositionsPanel";
import SettingsBar, { TerminalShortcuts } from "../settings-bar/SettingsBar";
import SettingsPanel from "../settings/SettingsPanel";
import { SettingsContext, useTerminalSettings } from "../settings/useTerminalSettings";
import { ScriptWorkspace } from "../scripts/ScriptWorkspace";
import ScriptPanel from "../scripts/ScriptPanel";
import type { TerminalTab } from "../settings-bar/SettingsBar";
import BottomBar from "../bottom-bar/BottomBar";
import { useTradeActions } from "../hooks/useTradeActions";
import { useLivePositions } from "../hooks/useLivePositions";
import { useMarketSocket } from "../hooks/useMarketSocket";
import { useMarketSymbols } from "../hooks/useMarketSymbols";
import { useTheme } from "../hooks/useTheme";
import { useTopbarInstruments } from "../topbar/useTopbarInstruments";

const instrumentsWidth = "260px";
const sideWidths = { calendar: 448, alarm: 364, scripts: 364, settings: 287 };

export default function TerminalGrid({
  accountId,
  accountDetails,
}: {
  accountId?: string;
  accountDetails: AccountDetail[];
}) {
  const [activeTab, setActiveTab] = useState<TerminalTab>("market-watch");
  const [category, setCategory] = useMarketCategory(accountId);
  const marketPanel = usePanelRef();
  const terminal = useRef<HTMLDivElement>(null);
  const marketWidth = useRef(instrumentsWidth);
  const [previews, setPreviews] = useState<Record<string, DayPreview>>({});
  const onChartHistory = useCallback((symbol: string, candles: Candle[]) => {
    const preview = dayPreview(candles);
    if (preview) setPreviews(current => ({ ...current, [symbol]: preview }));
  }, []);
  const [marketCollapsed, setMarketCollapsed] = useState(false);
  const portfolioPanel = usePanelRef();
  const [orderHidden, setOrderHidden] = useState(() => window.matchMedia("(max-width: 940px)").matches);
  const [mobileMarket, setMobileMarket] = useState(false);
  const [isMobile, setIsMobile] = useState(() => window.matchMedia("(max-width: 700px)").matches);
  const marketVisible = isMobile ? mobileMarket : !marketCollapsed;
  useEffect(() => {
    const narrow = window.matchMedia("(max-width: 940px)");
    const adapt = () => {
      setOrderHidden(narrow.matches);
      setMobileMarket(false);
    };
    const mobile = window.matchMedia("(max-width: 700px)");
    let resizeFrame = 0;
    const restoreMarket = () => {
      setIsMobile(mobile.matches);
      setMobileMarket(false);
      cancelAnimationFrame(resizeFrame);
      // Wait for the horizontal group to measure its desktop width.
      if (!mobile.matches) {
        resizeFrame = requestAnimationFrame(() => {
          resizeFrame = requestAnimationFrame(() => marketPanel.current?.resize(marketWidth.current));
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
  const topbarInstruments = useTopbarInstruments(market.symbols, quotes, accountId);
  const { activeSymbol } = topbarInstruments;
  const displaySymbol = market.symbols.find(({ symbol }) => symbol === activeSymbol)?.displaySymbol ?? activeSymbol;
  const alerts = usePriceAlerts(accountId, quotes, activeSymbol, displaySymbol);
  const settings = useTerminalSettings(accountId, alerts.notice, subscribeToTrades);
  const details = accountUpdate ? applyAccountUpdate(accountDetails, accountUpdate) : accountDetails;

  function showTab(tab: TerminalTab) {
    const panel = marketPanel.current;
    alerts.setDraft(null);
    if (tab === "alarm") alerts.setHistoryOpen(false);
    setActiveTab(tab);
    setMobileMarket(isMobile);
    if (window.matchMedia("(max-width: 940px)").matches) setOrderHidden(true);
    const wasSidePanel = activeTab !== "market-watch";
    if (!isMobile && panel && tab !== "market-watch") {
      if (!wasSidePanel && !panel.isCollapsed()) marketWidth.current = panel.getSize().asPercentage + "%";
      panel.resize(Math.max(260, Math.min(sideWidths[tab], Math.round(window.innerWidth * 0.34))) + "px");
    } else if (!isMobile && wasSidePanel) {
      panel?.resize(marketWidth.current);
    } else panel?.expand();
  }

  function hideMarket() {
    alerts.setDraft(null);
    setMobileMarket(false);
    if (!window.matchMedia("(max-width: 700px)").matches) marketPanel.current?.collapse();
  }

  function showOrderPanel(side?: TradeSide) {
    if (side && !trades.openPhase) order.selectSide(side);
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
    onConfirmedOpen: livePositions.confirmedOpen,
    isRealAccount: accountMode === "REAL",
    subscribeToTrades,
    isTradeSocketConnected,
  });

  const currency = details.find(detail => detail.label === "Currency")?.value;
  const displayedBalance = details.find(detail => detail.label === "Balance")?.value;
  const estimateAccount = {
    currency,
    balance: privacy.hideBalance === false && displayedBalance
      ? Number(displayedBalance.split(" ")[0].replaceAll(",", "")) : undefined,
  };
  const order = useOrderDraft(activeSymbol, quotes, estimateAccount, trades.openFeedback);

  return (
    <SettingsContext.Provider value={settings}>
    <div ref={terminal} className={`terminal ${theme}`} data-order-hidden={orderHidden} data-market-open={mobileMarket}
      data-editor-open={marketVisible && (activeTab === "scripts" || activeTab === "settings")}>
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
          activeTab={marketVisible ? activeTab : null}
          onTabChange={tab => tab === activeTab && marketVisible ? hideMarket() : showTab(tab)}
        />
      </div>
      <AlertNotice alerts={alerts} onHistory={() => {
        showTab("alarm");
        alerts.setHistoryOpen(true);
        alerts.dismiss();
      }} />
      <ChartAlertsContext.Provider value={{
        alerts,
        showDraft: activeTab === "alarm" && marketVisible && !alerts.historyOpen,
        openPanel: () => showTab("alarm"),
        createAt: price => {
          showTab("alarm");
          alerts.begin(Number(price.toFixed(priceUnits(activeSymbol).precision)));
        },
      }}>
      <ScriptWorkspace accountId={accountId} symbol={activeSymbol} showPanel={() => showTab("scripts")}>
      <div className="market-chart-wrapper">
        <Group orientation="horizontal" className="market-chart-panels" disabled={isMobile}>
          <Panel
            panelRef={marketPanel}
            defaultSize={instrumentsWidth}
            minSize={instrumentsWidth}
            maxSize="760px"
            onResize={({ inPixels }) => {
              setMarketCollapsed(inPixels === 0);
              terminal.current?.style.setProperty("--market-width", inPixels + "px");
            }}
            collapsible
            collapsedSize={0}
          >
            <div className="market-watch">
              {activeTab === "market-watch" ? (
                <MarketWatch
                  closed={livePositions.closed}
                  currency={currency}
                  positions={livePositions.positions}
                  previews={previews}
                  category={category}
                  setCategory={setCategory}
                  onCollapse={hideMarket}
                  market={market}
                  quotes={quotes}
                  activeSymbol={activeSymbol}
                  onSelect={(symbol) => { topbarInstruments.setActiveSymbol(symbol); setMobileMarket(false); }}
                />
              ) : activeTab === "calendar" ? (
                marketVisible && <EconomicCalendar theme={theme} onClose={hideMarket} />
              ) : activeTab === "alarm" ? (
                marketVisible && <PriceAlertsPanel alerts={alerts} symbol={activeSymbol} label={displaySymbol}
                  quotes={quotes} onClose={hideMarket} onSymbol={topbarInstruments.setActiveSymbol} />
              ) : activeTab === "scripts" ? (
                marketVisible && <ScriptPanel onClose={hideMarket} />
              ) : (
                marketVisible && <SettingsPanel onClose={hideMarket}>
                    <TerminalShortcuts
                      onFavorites={() => { setCategory("Favorites"); showTab("market-watch"); }}
                      onToggleOrder={() => { setMobileMarket(false); setOrderHidden(!orderHidden); }}
                      onTogglePortfolio={togglePortfolio}
                      orderHidden={orderHidden}
                      onToggleTheme={toggleTheme}
                    />
                </SettingsPanel>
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
                        onChartHistory={onChartHistory}
                        key={activeSymbol}
                        accountId={accountId}
                        symbol={activeSymbol}
                        displaySymbol={displaySymbol}
                        order={accountId && order.side && !trades.openPhase ? order : undefined}
                        orderShortcut={orderHidden ? { quote: quotes[activeSymbol], onShow: showOrderPanel } : undefined}
                        theme={theme}
                        positions={livePositions.positions}
                        quotes={quotes}
                        account={estimateAccount}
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
                      quotes={quotes}
                      openPhase={trades.openPhase}
                      currency={currency}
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
      </ScriptWorkspace>
      </ChartAlertsContext.Provider>
      <div className="order-panel">
        <OrderPanel
          key={accountId}
          accountId={accountId}
          symbol={activeSymbol}
          displaySymbol={displaySymbol}
          quote={quotes[activeSymbol]}
          order={order}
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
    </SettingsContext.Provider>
  );
}
