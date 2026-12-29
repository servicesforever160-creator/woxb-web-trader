import { useRef, useState } from "react";
import { Activity, ArrowLeft, Braces, ChartCandlestick, ChartNoAxesCombined, ChartSpline, Check, ExternalLink, Layers, Pencil, Plus, Search, Star, ChartColumn, X } from "lucide-react";
import { useScripts } from "@/src/terminal/scripts/ScriptWorkspace";
import { starter } from "@/src/terminal/scripts/compileIndicator";
import { Button } from "@/src/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/src/components/ui/dialog";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/src/components/ui/input-group";
import { TabNav } from "@/src/components/ui/tabs";
import type { IndicatorId } from "../constants/indicators";
import { catalog, normalize, tabs, type Tab } from "../constants/indicatorCatalog";
import { tradingViewChart, type TradingViewChartProps } from "../utils/tradingViewChart";
import type { ChartSettings } from "../types/chart";
import "./IndicatorPicker.css";

type IndicatorPickerProps = {
  chart: TradingViewChartProps;
  onOpenScript: (id?: string) => void;
  settings: ChartSettings;
  onChange: (settings: ChartSettings) => void;
};

const personal = [
  ["Favorites", Star], ["My scripts", Braces], ["On chart", Layers],
] as const;
const builtIn = [
  ["Technicals", ChartNoAxesCombined], ["Price overlays", ChartCandlestick], ["Oscillators", Activity], ["Volume", ChartColumn],
  ["Woxb extras", Plus],
] as const;
type Page = (typeof personal | typeof builtIn)[number][0];
const studyTabs = tabs.map(value => ({ value, label: value }));

const hints: Partial<Record<Tab, string>> = {
  Strategies: "Green and red dots mark upward and downward signals. No orders are placed.",
  Profiles: "Estimated from candle ranges. The lines mark the point of control and the 70% value area.",
  Patterns: "Dots mark matching candles. Green is bullish, red is bearish and orange is neutral.",
};

function TradingViewPanel({ chart, back }: { chart: TradingViewChartProps; back: () => void }) {
  const { market, widget, href } = tradingViewChart(chart);
  return <>
    <div className="tv-panel-header">
      <Button variant="ghost" size="sm" onClick={back}><ArrowLeft />Woxb</Button>
      <DialogTitle>TradingView chart</DialogTitle>
      <a href={href} target="_blank" rel="noopener noreferrer">Open on TradingView <ExternalLink size={14} /></a>
    </div>
    <p>{market
      ? "Use Indicators here or open the full library on TradingView. Chart prices may differ from Woxb."
      : "Open TradingView to choose a symbol and add indicators."}</p>
    {market && <iframe title={`TradingView chart for ${market}`} src={widget} referrerPolicy="no-referrer"
      sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox" allowFullScreen />}
    <a className="tv-attribution" href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">
      Track all markets on TradingView
    </a>
  </>;
}

export default function IndicatorPicker({ settings, onChange, onOpenScript, chart }: IndicatorPickerProps) {
  const [open, setOpen] = useState(false);
  const [official, setOfficial] = useState(false);
  const [page, setPage] = useState<Page>("Technicals");
  const [tab, setTab] = useState<Tab>("Indicators");
  const [search, setSearchText] = useState("");
  const [scriptError, setScriptError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const scripts = useScripts();
  const total = settings.indicators.length + scripts.applied.length;
  const label = total ? `Indicators (${total})` : "Indicators";
  const terms = normalize(search).split(" ").filter(Boolean);
  const searching = terms.length > 0;
  const matches = (keywords: string) => terms.every(term => keywords.includes(term));
  const filtered = catalog.filter(({ id, tab: group, placement, keywords, volume, extra }) => {
    if (searching) return matches(keywords);
    switch (page) {
      case "Favorites": return scripts.favorites.includes(id);
      case "My scripts": return false;
      case "On chart": return settings.indicators.includes(id);
      case "Technicals": return group === tab && !extra;
      case "Woxb extras": return extra;
      case "Price overlays": return group === "Indicators" && placement === "price";
      case "Oscillators": return group === "Indicators" && placement === "pane" && !volume;
      case "Volume": return volume;
    }
  });
  const showScripts = page === "My scripts" || searching;
  const applied = new Map(scripts.applied.map(item => [item.id, item.definition.label]));
  const files = scripts.files.map(file => ({
    id: file.id,
    active: applied.has(file.id),
    name: file.name || applied.get(file.id) || (file.code !== starter ? "Untitled indicator" : ""),
    status: file.saved !== file.code ? "Draft" : file.remoteId ? "My scripts" : "Local",
  })).filter(file => {
    if (!file.name) return false;
    if (searching) return matches(normalize(file.name));
    return page === "My scripts" || (page === "On chart" && file.active);
  });

  function setSearch(value: string) {
    setSearchText(value);
    setScriptError("");
  }

  function changeOpen(next: boolean) {
    setOpen(next);
    if (!next) {
      setSearch("");
      setOfficial(false);
    }
  }

  function edit(id?: string) {
    changeOpen(false);
    onOpenScript(id);
  }

  function applyScript(id: string) {
    try {
      scripts.apply(id);
      changeOpen(false);
    } catch (error) {
      setScriptError(error instanceof Error ? error.message : "Could not add this script.");
    }
  }

  function toggle(id: IndicatorId) {
    const active = settings.indicators.includes(id);
    onChange({
      ...settings,
      indicators: active ? settings.indicators.filter(item => item !== id) : [...settings.indicators, id],
      hiddenIndicators: settings.hiddenIndicators?.filter(item => item !== id),
    });
  }

  function navigation(items: typeof personal | typeof builtIn) {
    return items.map(([name, Icon]) => (
      <Button key={name} variant="unstyled" type="button" aria-pressed={!searching && page === name}
        onClick={() => { setSearch(""); setPage(name); if (name === "Technicals") setTab("Indicators"); }}>
        <Icon />{name}
        {name === "On chart" && total > 0 && <span>{total}</span>}
      </Button>
    ));
  }

  function library() {
    return (
      <>
        <DialogHeader className="gap-1 pr-14 pl-4 sm:pl-5">
          <p className="woxb-metric-label font-medium tracking-widest uppercase">Chart tools</p>
          <DialogTitle className="woxb-panel-title text-base leading-6 font-semibold">Indicators, metrics, and strategies</DialogTitle>
        </DialogHeader>
        <InputGroup className="indicator-search mx-4 h-10 w-auto bg-background sm:mx-5">
          <InputGroupAddon className="pl-3"><Search aria-hidden /></InputGroupAddon>
          <InputGroupInput ref={input} type="search" aria-label="Search indicators" placeholder="Search indicators and scripts"
            className="h-full min-w-0 pr-3 text-[13px] outline-none placeholder:text-muted-foreground"
            value={search} onChange={e => setSearch(e.currentTarget.value)} />
          {search && <InputGroupAddon align="inline-end">
            <InputGroupButton size="icon-sm" aria-label="Clear search" onClick={() => { setSearch(""); input.current?.focus(); }}><X /></InputGroupButton>
          </InputGroupAddon>}
        </InputGroup>
        <div className="indicator-catalog">
          <nav aria-label="Indicator library">
            <h3 className="woxb-metric-label">Personal</h3>
            {navigation(personal)}
            <h3 className="woxb-metric-label">Built-in</h3>
            {navigation(builtIn)}
            <h3 className="woxb-metric-label">Official chart</h3>
            <Button variant="unstyled" type="button" onClick={() => setOfficial(true)}>
              <ChartSpline />TradingView chart
            </Button>
          </nav>
          <div className="indicator-results">
            {page === "Technicals" && !searching ? (
              <TabNav label="Technical studies" tabs={studyTabs} value={tab} onChange={setTab}
                className="indicator-tabs gap-1 rounded-none border-0 bg-transparent p-0 shadow-none"
                buttonClassName="indicator-tab flex-none" />
            ) : <div className="indicator-section" role="status">{searching ? `${filtered.length + files.length} results` : page}
              {page === "My scripts" && !searching && <Button variant="ghost" size="sm" onClick={() => edit()}><Plus />Create new script</Button>}
            </div>}
            {page === "Technicals" && !searching && hints[tab] && <p>{hints[tab]}</p>}
            {scriptError && <div className="px-4 py-2 text-destructive" role="alert">{scriptError}</div>}
            <ul key={page + tab + search} aria-label="Matching studies">
              {showScripts && scripts.loading &&
                <li className="indicator-empty" role="status">Loading My scripts…</li>}
              {showScripts && scripts.loadError &&
                <li className="indicator-empty" role="alert">{scripts.loadError}
                  <Button variant="outline" size="sm" className="ml-2" onClick={scripts.retry}>Retry</Button>
                </li>}
              {files.map(file => <li key={file.id} className="indicator-study" data-active={file.active}>
                <Button variant="unstyled" type="button" className="indicator-name" aria-label={file.name}
                  disabled={scripts.busy === "delete" || (showScripts && file.active && scripts.chartLocks.indicators)}
                  title={!showScripts ? "Edit script" : file.active ? "Update on chart" : "Add to chart"}
                  onClick={() => showScripts ? applyScript(file.id) : edit(file.id)}>
                  <Braces /><span className="truncate" title={file.name}>{file.name}</span><small>{file.status}</small>
                  {file.active && <Check aria-hidden className="indicator-check" />}
                </Button>
                {showScripts ? <Button variant="ghost" size="icon-sm" title="Edit script" aria-label={`Edit ${file.name}`}
                  onClick={() => edit(file.id)}><Pencil /></Button>
                  : <Button variant="ghost" size="icon-sm" disabled={scripts.chartLocks.indicators} aria-label={`Remove ${file.name}`}
                  onClick={() => scripts.remove(file.id)}><X /></Button>}
              </li>)}
              {filtered.map(({ id, label, original, tab: group }) => {
                const active = settings.indicators.includes(id);
                const favorite = scripts.favorites.includes(id);
                return <li key={id} className="indicator-study" data-active={active}>
                  <Button variant="unstyled" className="indicator-star" aria-pressed={favorite}
                    aria-label={`Favorite ${label}`} onClick={() => scripts.toggleFavorite(id)}>
                    <Star fill={favorite ? "currentColor" : "none"} />
                  </Button>
                  <Button variant="unstyled" className="indicator-name" aria-pressed={active} aria-label={label}
                    disabled={active && scripts.chartLocks.indicators}
                    title={active && scripts.chartLocks.indicators ? "Unlock indicators to remove" : (active ? "Remove " : "Add ") + original}
                    onClick={() => toggle(id)}>
                    {label}
                    {(searching || page !== "Technicals") && <small>{group}</small>}
                    {active && <Check aria-hidden className="indicator-check" />}
                  </Button>
                </li>;
              })}
              {!filtered.length && !files.length && !(showScripts && (scripts.loading || scripts.loadError)) && <li className="indicator-empty">
                {searching ? "No matches. Try a name or abbreviation." : page === "Favorites"
                  ? "Use the star beside a study to save it here." : page === "My scripts"
                  ? "Create a script or open one from the editor." : "No studies on this chart yet."}
              </li>}
            </ul>
          </div>
        </div>
      </>
    );
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger title={label} aria-label={label} render={<Button variant="ghost" size="sm" className="chart-control-trigger" />}>
        <Activity aria-hidden />
        <span className="chart-indicator-label">Indicators</span>
        {total > 0 && <span className="chart-indicator-count">{total}</span>}
      </DialogTrigger>
      <DialogContent className={official ? "tv-panel" : "indicator-picker shadow-xl"} initialFocus={input}>
        {official ? <TradingViewPanel chart={chart} back={() => setOfficial(false)} /> : library()}
      </DialogContent>
    </Dialog>
  );
}
