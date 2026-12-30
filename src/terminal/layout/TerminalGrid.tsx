import ChartLoader from "@/src/components/trading-view/components/ChartLoader";
import { Card } from "@/src/components/ui/card";
import { addToast } from "@/src/components/ui/toast";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import type { Candle } from "@/src/types/market";
import { dayPreview, type DayPreview } from "../market-watch/quotePreview";
import "../terminal.css";

import { Group, Panel, Separator, usePanelRef } from "react-resizable-panels";

import { useBalancePrivacy } from "../topbar/hooks/useBalancePrivacy";
import { downloadTradingLog } from "../topbar/utils/downloadTradingLog";
import TopBar from "../topbar/TopBar";
import type { AccountDetail } from "../topbar/types/account";
import { applyAccountUpdate } from "../topbar/utils/accountDetails";
import MarketWatch from "../market-watch/MarketWatch";
import { useMarketCategory } from "../market-watch/marketCategories";
import EconomicCalendar from "../calendar/EconomicCalendar";
import { usePriceAlerts } from "../alerts/hooks/usePriceAlerts";
import PriceAlertsPanel from "../alerts/PriceAlertsPanel";
import { AlertNotice } from "../alerts/components/AlertNotice";
import { ChartAlertsContext } from "../alerts/components/ChartAlerts";
import { priceUnits } from "../alerts/utils/priceAlerts";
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
import { useTopbarInstruments } from "../topbar/hooks/useTopbarInstruments";

import type { useSavedWorkspaceLayouts } from "./useSavedWorkspaceLayouts";
import { useWorkspace } from "./WorkspaceMenu";
import { initialWorkspace, useActiveWorkspaceLayout } from "./useActiveWorkspaceLayout";
import { defaultChartDisplay, defaultSidebarWidth, type WorkspaceLayout } from "./workspaceLayouts";
import "./workspace.css";

export default function TerminalGrid({
  accountId,
  accountDetails,
  savedLayouts,
}: {
  accountId?: string;
  accountDetails: AccountDetail[];
  savedLayouts: ReturnType<typeof useSavedWorkspaceLayouts>;
}) {
  const [initial] = useState(() => initialWorkspace(accountId, savedLayouts.initialSettings));
  const [activeTab, setActiveTab] = useState<TerminalTab>(initial.layout.sidebar);
  const [category, setCategory] = useMarketCategory(accountId);
  const marketPanel = usePanelRef();
  const terminal = useRef<HTMLDivElement>(null);
  const [previews, setPreviews] = useState<Record<string, DayPreview>>({});
  const onChartHistory = useCallback((symbol: string, candles: Candle[]) => {
    const preview = dayPreview(candles);
    if (preview) setPreviews(current => ({ ...current, [symbol]: preview }));
  }, []);
  const workspace = useWorkspace(initial.layout, savedLayouts);
  const [marketCollapsed, setMarketCollapsed] = useState(initial.layout.sidebarWidth === 0);
  const portfolioPanel = usePanelRef();
  const [panelSizes, setPanelSizes] = useState({ sidebarWidth: initial.layout.sidebarWidth, positions: initial.layout.positions });
  const [preset, setPreset] = useState<WorkspaceLayout["preset"]>(initial.layout.preset);
  // Drawers should never cover the chart automatically on small screens.
  const [preferredOrder, setPreferredOrder] = useState(initial.layout.order);
  const [orderHidden, setOrderHidden] = useState(!preferredOrder || window.matchMedia("(max-width: 940px)").matches);
  const [chartView, setChartView] = useState<"normal" | "expanded" | "expanded-order">("normal");
  const expanded = chartView !== "normal";
  const floatingOrder = chartView === "expanded-order";
  useEffect(() => {
    if (!expanded) return;
    const close = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || event.repeat) return;
      setChartView(floatingOrder ? "expanded" : "normal");
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [expanded, floatingOrder]);

  const [mobileMarket, setMobileMarket] = useState(false);
  const [isMobile, setIsMobile] = useState(() => window.matchMedia("(max-width: 700px)").matches);
  const marketVisible = isMobile ? mobileMarket : !marketCollapsed;
  const restoreDesktopWidth = useEffectEvent(() => marketPanel.current?.resize(panelSizes.sidebarWidth));

  useEffect(() => {
    const narrow = window.matchMedia("(max-width: 940px)");
    const adapt = () => {
      setOrderHidden(narrow.matches || !preferredOrder);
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
          resizeFrame = requestAnimationFrame(() => restoreDesktopWidth());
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
  }, [preferredOrder]);

  const privacy = useBalancePrivacy();
  const { theme, preference, selectTheme, toggleTheme } = useTheme();
  const market = useMarketSymbols();
  const { quotes, accountUpdate, subscribeToTicks, subscribeToTrades, isTradeSocketConnected } = useMarketSocket(market.symbols, accountId);
  const livePositions = useLivePositions(accountId, subscribeToTrades);
  const topbarInstruments = useTopbarInstruments(market.symbols, quotes, accountId);
  const { activeSymbol } = topbarInstruments;
  const activeInstrument = market.symbols.find(({ symbol }) => symbol === activeSymbol);
  const displaySymbol = activeInstrument?.displaySymbol ?? activeSymbol;
  const alerts = usePriceAlerts(accountId, quotes, activeSymbol, market.symbols, subscribeToTrades);
  const settings = useTerminalSettings(accountId, alerts.notice, subscribeToTrades);
  const details = accountUpdate ? applyAccountUpdate(accountDetails, accountUpdate) : accountDetails;

  function showTab(tab: TerminalTab) {
    workspace.setFocus(false);
    const panel = marketPanel.current;
    alerts.setDraft(null);
    if (tab === "alarm") alerts.setHistoryOpen(false);
    setActiveTab(tab);
    setMobileMarket(isMobile);
    if (window.matchMedia("(max-width: 940px)").matches) setOrderVisible(false);
    if (!isMobile && panel && (tab !== activeTab || panel.isCollapsed())) {
      panel.resize(defaultSidebarWidth);
    } else {
      panel?.expand();
    }
  }

  function hideMarket() {
    alerts.setDraft(null);
    setMobileMarket(false);
    if (!window.matchMedia("(max-width: 700px)").matches) marketPanel.current?.collapse();
  }

  function captureLayout(): WorkspaceLayout {
    return {
      preset,
      density: workspace.density === "compact" ? "compact" : "regular",
      dock: workspace.dock === "left" ? "left" : "right",
      focus: workspace.focus,
      tabs: workspace.tabs,
      status: workspace.status,
      chartDisplay: workspace.chartDisplay,
      order: !orderHidden,
      sidebar: activeTab,
      sidebarWidth: isMobile ? (mobileMarket ? defaultSidebarWidth : 0) : panelSizes.sidebarWidth,
      positions: panelSizes.positions,
    };
  }

  function setOrderVisible(visible: boolean) {
    setPreferredOrder(visible);
    setOrderHidden(!visible);
  }

  function applyLayout(layout: WorkspaceLayout) {
    setPreset(layout.preset);
    workspace.setDensity(layout.density);
    workspace.setDock(layout.dock);
    workspace.setFocus(layout.focus);
    workspace.setTabs(layout.tabs);
    workspace.setStatus(layout.status);
    workspace.setChartDisplay(layout.chartDisplay ?? defaultChartDisplay);
    setActiveTab(layout.sidebar);
    setPanelSizes({ sidebarWidth: layout.sidebarWidth, positions: layout.positions });
    setMarketCollapsed(layout.sidebarWidth === 0);
    setOrderVisible(layout.order);
    setMobileMarket(isMobile && !layout.order && layout.sidebarWidth > 0);

    if (!isMobile) {
      if (layout.sidebarWidth) marketPanel.current?.resize(layout.sidebarWidth);
      else marketPanel.current?.collapse();
    }
    if (layout.positions) portfolioPanel.current?.resize(layout.positions + "%");
    else portfolioPanel.current?.collapse();
  }

  useActiveWorkspaceLayout(accountId, {
    ...captureLayout(), order: preferredOrder, sidebarWidth: panelSizes.sidebarWidth,
  }, initial.confirmed);

  function showOrderPanel(side?: TradeSide) {
    if (side && !trades.activeSubmission) order.selectSide(side);
    if (expanded) {
      setChartView("expanded-order");
      return;
    }
    setMobileMarket(false);
    setOrderVisible(true);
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

  async function closeChartTrade(tradeId: string, orderType: "market" | "pending" = "market") {
    if (orderType === "pending") {
      const pending = trades.pendingTrades.orders.find(item => item.id === tradeId);
      if (!accountId || pending?.account_id !== accountId || pending.status !== "pending" || trades.busy) return;
      const result = await trades.close(tradeId, "pending");
      if (!result.success && (!("outcomeUnknown" in result) || result.outcomeUnknown)) {
        addToast({ type: "error", title: result.message });
      }
      return;
    }
    const trade = livePositions.positions.get(tradeId);
    if (!accountId || !trade || trade.close_time || (trade.account_id && trade.account_id !== accountId) || trades.busy) return;

    const result = await trades.close(tradeId);
    addToast({ type: result.success ? "success" : "error", title: result.message });
  }

  const workspaceControls = { ...workspace, accountId, captureLayout, applyLayout, preference, selectTheme };
  const currency = details.find(detail => detail.label === "Currency")?.value;
  const estimateAccount = {
    currency,
    balance: privacy.hideBalance === false ? details.find(detail => detail.label === "Balance")?.amount : undefined,
  };
  const order = useOrderDraft(activeSymbol, quotes,
    { ...estimateAccount, contractSize: Number(activeInstrument?.contractSize),
      equity: privacy.hideBalance === false ? details.find(detail => detail.label === "Equity")?.amount : undefined },
    trades.acceptedKey, settings.prefs.form);
  // Absolute risk levels can be plotted before the trader chooses a direction.
  const showOrderPreview = order.riskMode && !order.side
    ? [order.stop_loss, order.take_profit].some(field => field.unit === "price" && Number(field.value) > 0)
    : order.orderType === "pending" ? order.entry !== undefined : !!order.side;

  return (
    <SettingsContext.Provider value={settings}>
      <div ref={terminal} className={`terminal ${theme}`} data-order-hidden={orderHidden} data-market-open={marketVisible && !workspace.focus && !expanded}
        data-tabs={workspace.tabs} data-status={workspace.status}
        data-focus={workspace.focus} data-density={workspace.density} data-dock={workspace.dock}
        data-editor-open={!workspace.focus && marketVisible && (activeTab === "scripts" || activeTab === "settings")}>
        <div className="topbar">
          <TopBar
            accountId={accountId}
            accountDetails={details}
            previews={previews}
            quotes={quotes}
            marketLoading={market.loading}
            floating={accountUpdate?.floating_pnl}
            privacy={privacy}
            onDownloadLog={livePositions.ready && !livePositions.error
              ? () => downloadTradingLog(livePositions.positions, livePositions.closed)
              : undefined}
            {...topbarInstruments}
            theme={theme}
            themePreference={preference}
            onThemeChange={selectTheme}
          />
        </div>
        <div className="settings-bar">
          <SettingsBar
            activeTab={!workspace.focus && marketVisible ? activeTab : null}
            onTabChange={tab => !workspace.focus && tab === activeTab && marketVisible ? hideMarket() : showTab(tab)}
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
          <ScriptWorkspace accountId={accountId} symbolId={activeInstrument?.symbolId} symbol={activeSymbol} showPanel={() => showTab("scripts")}>
            <div className="market-chart-wrapper">
              <Group orientation="horizontal" className="market-chart-panels" disabled={isMobile}>
                <Panel
                  panelRef={marketPanel}
                  groupResizeBehavior="preserve-pixel-size"
                  defaultSize={initial.layout.sidebarWidth}
                  minSize={defaultSidebarWidth}
                  maxSize="760px"
                  onResize={({ inPixels }) => {
                    // Focus and mobile CSS can hide the panel without changing its desktop size.
                    if (workspace.focus || isMobile) return;
                    const sidebarWidth = Math.round(inPixels);
                    setPanelSizes((current) => current.sidebarWidth === sidebarWidth
                      ? current : { ...current, sidebarWidth });
                    setMarketCollapsed(inPixels === 0);
                    terminal.current?.style.setProperty("--market-width", inPixels + "px");
                  }}
                  collapsible
                  collapsedSize={0}
                >
                  <Card size="panel" className="market-watch">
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
                        onSelect={(symbol) => {
                          void topbarInstruments.setActiveSymbol(symbol).then((selected) => {
                            if (selected) setMobileMarket(false);
                          });
                        }}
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
                          onToggleOrder={() => { setMobileMarket(false); setOrderVisible(orderHidden); }}
                          onTogglePortfolio={togglePortfolio}
                          orderHidden={orderHidden}
                          onToggleTheme={toggleTheme}
                        />
                      </SettingsPanel>
                    )}
                  </Card>
                </Panel>

                <Separator className="vertical-resize-line" />

                <Panel minSize="12%">
                  <div className="chart-wrapper">
                    <Group orientation="vertical" className="chart-panels">
                      <Panel defaultSize={100 - initial.layout.positions + "%"} minSize="40%">
                        <Card size="panel" className="chart-panel-content">
                          {activeSymbol ? (
                            <ChartArea
                              symbolId={activeInstrument?.symbolId}
                              workspace={workspaceControls}
                              onAddInstrument={() => topbarInstruments.setIsInstrumentModalOpen(true)}
                              onChartHistory={onChartHistory}
                              key={activeSymbol}
                              accountId={accountId}
                              symbol={activeSymbol}
                              displaySymbol={displaySymbol}
                              order={accountId && showOrderPreview && !trades.activeSubmission ? order : undefined}
                              orderHidden={orderHidden}
                              expanded={expanded}
                              setExpanded={value => setChartView(value ? "expanded" : "normal")}
                              onShowOrder={showOrderPanel}
                              theme={theme}
                              positions={livePositions.positions}
                              pendingOrders={trades.pendingTrades.orders}
                              onChangePending={trades.changePending}
                              quotes={quotes}
                              account={estimateAccount}
                              onChangeProtection={livePositions.changeProtection}
                              onCloseTrade={accountId && !trades.busy ? closeChartTrade : undefined}
                              subscribeToTicks={subscribeToTicks}
                            />
                          ) : market.loading ? (
                            <ChartLoader message="Loading instruments…" />
                          ) : (
                            <div className="terminal-tab-placeholder">Select an instrument to view its chart.</div>
                          )}
                        </Card>
                      </Panel>

                      <Separator className="resize-line" />

                      <Panel panelRef={portfolioPanel} defaultSize={initial.layout.positions + "%"} minSize="90px" collapsible
                        onResize={size => {
                          if (workspace.focus) return;
                          const positions = Number(size.asPercentage.toFixed(2));
                          setPanelSizes((current) => current.positions === positions
                            ? current : { ...current, positions });
                        }}
                      >
                        <Card size="panel" className="positions-panel-content">
                          <PositionsPanel
                            key={accountId}
                            accountId={accountId}
                            hideBalance={privacy.hideBalance !== false}
                            floating={accountUpdate?.floating_pnl}
                            live={livePositions}
                            quotes={quotes}
                            submissions={trades.submissions}
                            pendingTrades={trades.pendingTrades}
                            currency={currency}
                            busy={trades.busy}
                            onClose={trades.close}
                          />
                        </Card>
                      </Panel>
                    </Group>
                  </div>
                </Panel>
              </Group>
            </div>
          </ScriptWorkspace>
        </ChartAlertsContext.Provider>
        <Card size="panel" className="order-panel" data-floating={floatingOrder} hidden={expanded && !floatingOrder}>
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
            supportsPendingOrders={accountMode === "DEMO" || accountMode === "REAL"}
            onHide={() => floatingOrder ? setChartView("expanded") : setOrderVisible(false)}
            onOpen={trades.open}
            activeSubmission={trades.activeSubmission}
            pendingCount={trades.pendingCount}
            openFeedback={trades.openFeedback}
          />
        </Card>

        <div className="bottom-bar">
          <BottomBar details={details} hidden={privacy.hideBalance !== false} />
        </div>
      </div>
    </SettingsContext.Provider>
  );
}
