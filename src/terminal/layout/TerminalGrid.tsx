import { addToast } from "@/src/components/ui/toast";
import { Spinner } from "@/src/components/ui/spinner";
import { Card } from "@/src/components/ui/card";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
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

import { useWorkspace } from "./WorkspaceMenu";
import { defaultPositions, defaultSidebarWidth, readStartupLayout, type WorkspaceLayout } from "./workspaceLayouts";
import "./workspace.css";

export default function TerminalGrid({
  accountId,
  accountDetails,
}: {
  accountId?: string;
  accountDetails: AccountDetail[];
}) {
  const startupKey = "woxb.startup.v1:" + (accountId ?? "guest");
  const [initial] = useState(() => readStartupLayout(startupKey));
  const [restore, setRestore] = useState(!!initial);
  const [activeTab, setActiveTab] = useState<TerminalTab>(initial?.sidebar ?? "market-watch");
  const [category, setCategory] = useMarketCategory(accountId);
  const marketPanel = usePanelRef();
  const terminal = useRef<HTMLDivElement>(null);
  const [previews, setPreviews] = useState<Record<string, DayPreview>>({});
  const onChartHistory = useCallback((symbol: string, candles: Candle[]) => {
    const preview = dayPreview(candles);
    if (preview) setPreviews(current => ({ ...current, [symbol]: preview }));
  }, []);
  const workspace = useWorkspace(initial);
  const initialWidth = initial?.sidebarWidth ?? defaultSidebarWidth;
  const initialPositions = initial?.positions ?? defaultPositions;
  const [marketCollapsed, setMarketCollapsed] = useState(initialWidth === 0);
  const portfolioPanel = usePanelRef();
  // Focus hides panels with CSS, so their measured sizes temporarily become zero.
  const panelSizes = useRef({ sidebarWidth: initialWidth, positions: initialPositions });
  // Drawers should never cover the chart automatically on small screens.
  const [orderHidden, setOrderHidden] = useState(() => initial?.order === false || window.matchMedia("(max-width: 940px)").matches);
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
          resizeFrame = requestAnimationFrame(() => marketPanel.current?.resize(defaultSidebarWidth));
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
    workspace.setFocus(false);
    const panel = marketPanel.current;
    alerts.setDraft(null);
    if (tab === "alarm") alerts.setHistoryOpen(false);
    setActiveTab(tab);
    setMobileMarket(isMobile);
    if (window.matchMedia("(max-width: 940px)").matches) setOrderHidden(true);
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
      density: workspace.density === "compact" ? "compact" : "regular",
      dock: workspace.dock === "left" ? "left" : "right",
      focus: workspace.focus,
      tabs: workspace.tabs,
      status: workspace.status,
      locked: workspace.locked,
      filterOpen: workspace.filterOpen,
      order: !orderHidden,
      sidebar: activeTab,
      sidebarWidth: isMobile ? (mobileMarket ? defaultSidebarWidth : 0) : panelSizes.current.sidebarWidth,
      positions: panelSizes.current.positions,
    };
  }

  function toggleRestore() {
    try {
      if (restore) localStorage.removeItem(startupKey);
      else localStorage.setItem(startupKey, JSON.stringify(captureLayout()));
      setRestore(!restore);
    } catch {
      addToast({ type: "error", title: "Could not update startup settings in this browser." });
    }
  }

  const saveLastLayout = useEffectEvent(() => {
    try {
      // Another tab may have switched off automatic restore.
      if (restore && localStorage.getItem(startupKey)) localStorage.setItem(startupKey, JSON.stringify(captureLayout()));
    } catch {
      addToast({ type: "error", title: "Could not save the last workspace layout." });
    }
  });

  useEffect(() => {
    if (!restore) return;
    const save = () => saveLastLayout();
    // Include the final drag size without writing to storage on every pointer move.
    const onHidden = () => { if (document.hidden) save(); };
    window.addEventListener("pagehide", save);
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      window.removeEventListener("pagehide", save);
      document.removeEventListener("visibilitychange", onHidden);
      save();
    };
  }, [restore]);

  function applyLayout(layout: WorkspaceLayout) {
    workspace.setDensity(layout.density);
    workspace.setDock(layout.dock);
    workspace.setFocus(layout.focus);
    workspace.setTabs(layout.tabs);
    workspace.setStatus(layout.status);
    workspace.setLocked(layout.locked ?? false);
    workspace.setFilterOpen(layout.filterOpen ?? false);
    setActiveTab(layout.sidebar);
    panelSizes.current = { sidebarWidth: layout.sidebarWidth, positions: layout.positions };
    setMarketCollapsed(layout.sidebarWidth === 0);
    setOrderHidden(!layout.order);
    setMobileMarket(isMobile && !layout.order && layout.sidebarWidth > 0);

    if (!isMobile) {
      if (layout.sidebarWidth) marketPanel.current?.resize(layout.sidebarWidth);
      else marketPanel.current?.collapse();
    }
    if (layout.positions) portfolioPanel.current?.resize(layout.positions + "%");
    else portfolioPanel.current?.collapse();
  }

  function showOrderPanel(side?: TradeSide) {
    if (side && !trades.activeSubmission) order.selectSide(side);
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
  const order = useOrderDraft(activeSymbol, quotes, estimateAccount, trades.acceptedKey);

  return (
    <SettingsContext.Provider value={settings}>
    <div ref={terminal} className={`terminal ${theme}`} data-order-hidden={orderHidden} data-market-open={mobileMarket}
      data-tabs={workspace.tabs} data-status={workspace.status}
      data-palette={preference} data-focus={workspace.focus} data-density={workspace.density} data-dock={workspace.dock}
      data-editor-open={!workspace.focus && marketVisible && (activeTab === "scripts" || activeTab === "settings")}>
      <div className="topbar">
        <TopBar
          accountDetails={details}
          previews={previews}
          quotes={quotes}
          floating={accountUpdate?.floating_pnl}
          workspace={{ ...workspace, accountId, captureLayout, applyLayout, restore, toggleRestore }}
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
      <ScriptWorkspace accountId={accountId} symbol={activeSymbol} showPanel={() => showTab("scripts")}>
      <div className="market-chart-wrapper">
        <Group orientation="horizontal" className="market-chart-panels" disabled={isMobile}>
          <Panel
            panelRef={marketPanel}
            groupResizeBehavior="preserve-pixel-size"
            defaultSize={initialWidth}
            minSize={defaultSidebarWidth}
            maxSize="760px"
            onResize={({ inPixels }) => {
              if (workspace.focus || isMobile) return;
              panelSizes.current.sidebarWidth = Math.round(inPixels);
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
            </Card>
          </Panel>

          <Separator className="vertical-resize-line" disabled={workspace.locked} />

          <Panel minSize="12%">
            <div className="chart-wrapper">
              <Group orientation="vertical" className="chart-panels">
                <Panel defaultSize={100 - initialPositions + "%"} minSize="40%">
                  <Card size="panel" className="chart-panel-content">
                    {activeSymbol ? (
                      <ChartArea
                        onChartHistory={onChartHistory}
                        key={activeSymbol}
                        accountId={accountId}
                        symbol={activeSymbol}
                        displaySymbol={displaySymbol}
                        order={accountId && order.side && !trades.activeSubmission ? order : undefined}
                        orderShortcut={orderHidden ? { quote: quotes[activeSymbol], onShow: showOrderPanel } : undefined}
                        theme={theme}
                        positions={livePositions.positions}
                        quotes={quotes}
                        account={estimateAccount}
                        onChangeProtection={livePositions.changeProtection}
                        subscribeToTicks={subscribeToTicks}
                      />
                    ) : (
                      <div className="terminal-tab-placeholder">{market.loading ? <span><Spinner aria-hidden className="mr-2 inline" />Loading instruments…</span> : "Select an instrument to view its chart."}</div>
                    )}
                  </Card>
                </Panel>

                <Separator className="resize-line" disabled={workspace.locked} />

                <Panel panelRef={portfolioPanel} defaultSize={initialPositions + "%"} minSize="90px" collapsible
                  onResize={size => {
                    if (workspace.focus) return;
                    panelSizes.current.positions = size.asPercentage;
                  }}
                >
                  <Card size="panel" className="positions-panel-content">
                    <PositionsPanel
                      key={accountId}
                      accountId={accountId}
                      hideBalance={privacy.hideBalance !== false}
                      floating={accountUpdate?.floating_pnl}
                      live={livePositions}
                      filterSymbol={workspace.filterOpen ? activeSymbol : undefined}
                      onClearFilter={() => workspace.setFilterOpen(false)}
                      quotes={quotes}
                      submissions={trades.submissions}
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
      <Card size="panel" className="order-panel">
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
          activeSubmission={trades.activeSubmission}
          pendingCount={trades.pendingCount}
          openFeedback={trades.openFeedback}
          onRetryOpen={trades.retryOpen}
        />
      </Card>

      <div className="bottom-bar">
        <BottomBar details={details} hidden={privacy.hideBalance !== false} isConnected={isTradeSocketConnected} />
      </div>
    </div>
    </SettingsContext.Provider>
  );
}
