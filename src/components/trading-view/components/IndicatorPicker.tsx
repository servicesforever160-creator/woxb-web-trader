import { useRef, useState } from "react";
import { Activity, Braces, ChartCandlestick, ChartNoAxesCombined, Check, Layers, Plus, Search, Star, ChartColumn, X } from "lucide-react";
import { useScripts } from "@/src/terminal/scripts/ScriptWorkspace";
import { starter } from "@/src/terminal/scripts/compileIndicator";
import { Button } from "@/src/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/src/components/ui/dialog";
import { Input } from "@/src/components/ui/input";
import { INDICATORS, type IndicatorId } from "../constants/indicators";
import { patternStudies, signalStudies } from "../constants/signalStudies";
import { profileStudies } from "../constants/profileStudies";
import type { ChartSettings } from "../types/chart";
import "./IndicatorPicker.css";

type IndicatorPickerProps = {
  onOpenScript: (id?: string) => void;
  settings: ChartSettings;
  onChange: (settings: ChartSettings) => void;
};

const personal = [
  ["Favorites", Star], ["My scripts", Braces], ["On chart", Layers],
] as const;
const builtIn = [
  ["Technicals", ChartNoAxesCombined], ["Price overlays", ChartCandlestick], ["Oscillators", Activity], ["Volume", ChartColumn],
] as const;
const tabs = ["Indicators", "Strategies", "Profiles", "Patterns"] as const;
type Page = (typeof personal | typeof builtIn)[number][0];
type Tab = typeof tabs[number];

function category(id: IndicatorId): Tab {
  if (Object.hasOwn(patternStudies, id)) return "Patterns";
  if (Object.hasOwn(signalStudies, id)) return "Strategies";
  if (Object.hasOwn(profileStudies, id)) return "Profiles";
  return "Indicators";
}

const normalize = (text: string) => text.toLowerCase().replace(/[^a-z0-9%]+/g, " ").trim();
const catalog = (Object.keys(INDICATORS) as IndicatorId[]).map(id => {
  const { label, placement } = INDICATORS[id];
  const tab = category(id);
  const keywords = normalize([label, id, tab, placement, id === "fvg" ? "LuxAlgo fair value gaps" : ""].join(" "));
  const volume = /volume|money flow|chaikin|accumulation|vwap|klinger|force index|ease of movement/i.test(label);
  return { id, label, tab, placement, keywords, volume };
}).sort((a, b) => a.label.localeCompare(b.label, "en"));

const hints: Partial<Record<Tab, string>> = {
  Strategies: "Green and red dots mark upward and downward signals. No orders are placed.",
  Profiles: "Estimated from candle ranges. The lines mark the point of control and the 70% value area.",
  Patterns: "Dots mark matching candles. Green is bullish, red is bearish and orange is neutral.",
};

export default function IndicatorPicker({ settings, onChange, onOpenScript }: IndicatorPickerProps) {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState<Page>("Technicals");
  const [tab, setTab] = useState<Tab>("Indicators");
  const [search, setSearch] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const scripts = useScripts();
  const total = settings.indicators.length + scripts.applied.length;
  const label = total ? `Indicators (${total})` : "Indicators";
  const terms = normalize(search).split(" ").filter(Boolean);
  const searching = terms.length > 0;
  const matches = (keywords: string) => terms.every(term => keywords.includes(term));
  const filtered = catalog.filter(({ id, tab: group, placement, keywords, volume }) => {
    if (searching) return matches(keywords);
    switch (page) {
      case "Favorites": return scripts.favorites.includes(id);
      case "My scripts": return false;
      case "On chart": return settings.indicators.includes(id);
      case "Technicals": return group === tab;
      case "Price overlays": return group === "Indicators" && placement === "price";
      case "Oscillators": return group === "Indicators" && placement === "pane" && !volume;
      case "Volume": return volume;
    }
  });
  const showScripts = page === "My scripts" || searching;
  const files = scripts.files.map(file => ({
    id: file.id,
    name: file.name || scripts.applied.find(s => s.id === file.id)?.definition.label
      || (file.code !== starter ? "Untitled indicator" : ""),
    status: file.saved !== file.code ? "Draft" : file.remoteId ? "My scripts" : "Local",
  })).filter(file => {
    if (!file.name) return false;
    if (searching) return matches(normalize(file.name));
    return page === "My scripts" || (page === "On chart" && scripts.applied.some(s => s.id === file.id));
  });

  function edit(id?: string) {
    setOpen(false);
    setSearch("");
    onOpenScript(id);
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

  return (
    <Dialog open={open} onOpenChange={next => { setOpen(next); if (!next) setSearch(""); }}>
      <DialogTrigger title={label} aria-label={label} render={<Button variant="ghost" size="sm" className="chart-control-trigger" />}>
        <span className="chart-fx" aria-hidden="true">ƒ<sub>x</sub></span>
        <span className="chart-indicator-label">{label}</span>
      </DialogTrigger>
      <DialogContent className="indicator-picker" initialFocus={input} overlayClassName="indicator-backdrop">
        <DialogTitle>Indicators, metrics, and strategies</DialogTitle>
        <div className="indicator-search">
          <Search aria-hidden />
          <Input embedded ref={input} type="search" aria-label="Search indicators" placeholder="Search"
            value={search} onChange={e => setSearch(e.currentTarget.value)} />
          {search && <Button variant="unstyled" aria-label="Clear search" onClick={() => { setSearch(""); input.current?.focus(); }}><X /></Button>}
        </div>
        <div className="indicator-catalog">
          <nav aria-label="Indicator library">
            <h3>Personal</h3>
            {navigation(personal)}
            <h3>Built-in</h3>
            {navigation(builtIn)}
          </nav>
          <div className="indicator-results">
            {page === "Technicals" && !searching ? (
              <div className="indicator-tabs" role="group" aria-label="Technical studies">
                {tabs.map(name => <Button key={name} variant="unstyled" aria-pressed={tab === name}
                  onClick={() => setTab(name)}>{name}</Button>)}
              </div>
            ) : <div className="indicator-section" role="status">{searching ? `${filtered.length + files.length} results` : page}
              {page === "My scripts" && !searching && <Button variant="ghost" size="sm" onClick={() => edit()}><Plus />Create new script</Button>}
            </div>}
            {page === "Technicals" && !searching && hints[tab] && <p>{hints[tab]}</p>}
            <ul key={page + tab + search} aria-label="Matching studies">
              {showScripts && scripts.loading &&
                <li className="indicator-empty" role="status">Loading My scripts…</li>}
              {showScripts && scripts.loadError &&
                <li className="indicator-empty" role="alert">{scripts.loadError}
                  <Button variant="outline" size="sm" className="ml-2" onClick={scripts.retry}>Retry</Button>
                </li>}
              {files.map(file => <li key={file.id}>
                <Button variant="unstyled" className="indicator-name" onClick={() => edit(file.id)}>
                  <Braces /><span className="truncate" title={file.name}>{file.name}</span><small>{file.status}</small>
                </Button>
                {page === "On chart" && !searching && <Button variant="ghost" size="icon-sm" aria-label={`Remove ${file.name}`}
                  onClick={() => scripts.remove(file.id)}><X /></Button>}
              </li>)}
              {filtered.map(({ id, label, tab: group }) => {
                const active = settings.indicators.includes(id);
                const favorite = scripts.favorites.includes(id);
                return <li key={id}>
                  <Button variant="unstyled" className="indicator-name" aria-pressed={active} aria-label={label}
                    title={(active ? "Remove " : "Add ") + label} onClick={() => toggle(id)}>
                    {label}
                    {active ? <Check aria-label="Applied" /> : (searching || page !== "Technicals") && <small>{group}</small>}
                  </Button>
                  <Button variant="unstyled" className="indicator-star" aria-pressed={favorite}
                    aria-label={`Favorite ${label}`} onClick={() => scripts.toggleFavorite(id)}>
                    <Star fill={favorite ? "currentColor" : "none"} />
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
      </DialogContent>
    </Dialog>
  );
}
