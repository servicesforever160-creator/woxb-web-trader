import { Spinner } from "@/src/components/ui/spinner";
import { SelectionCheckbox } from "@/src/components/ui/data-table/selection-checkbox";
import { Label } from "@/src/components/ui/label";
import Script from "next/script";
import { Button } from "@/src/components/ui/button";
import { createElement, useState } from "react";
import { ChevronDown, CircleHelp, Funnel, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/src/components/ui/popover";
import { useChartPreference } from "@/src/components/trading-view/useChartStorage";
import type { Theme } from "../hooks/useTheme";
import { usePreferences } from "../settings/useTerminalSettings";
import "./EconomicCalendar.css";

const widgetUrl = "https://widgets.tradingview-widget.com/w/en/tv-economic-calendar.js";
const calendarUrl = "https://www.tradingview.com/economic-calendar/";
const regions = {
  us: "United States", eu: "Euro Area", gb: "United Kingdom", jp: "Japan",
  au: "Australia", ca: "Canada", nz: "New Zealand", ch: "Switzerland",
  cn: "China", de: "Germany", fr: "France", it: "Italy", in: "India",
  ar: "Argentina", br: "Brazil", id: "Indonesia", kr: "South Korea",
  mx: "Mexico", ru: "Russia", sa: "Saudi Arabia", za: "South Africa", tr: "Türkiye",
};

function CalendarWidget({ theme, countries, important }: { theme: Theme; countries: string; important: boolean }) {
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    () => typeof customElements !== "undefined" && customElements.get("tv-economic-calendar") ? "ready" : "loading",
  );
  const [attempt, setAttempt] = useState(0);
  const checkWidget = () => setStatus(customElements.get("tv-economic-calendar") ? "ready" : "error");
  return <>
    {status === "loading" && (
      <Script key={attempt} type="module" src={attempt ? widgetUrl + "?retry=" + attempt : widgetUrl}
        onLoad={checkWidget} onReady={checkWidget} onError={() => setStatus("error")} />
    )}
    {status === "ready" ? createElement("tv-economic-calendar", {
      key: [theme, countries, important].join(":"),
      theme,
      ...(countries && { countries }),
      ...(important && { "high-importance-only": "" }),
    }) : (
      <div className="calendar-status" role="status">
        {status === "loading" ? <><Spinner aria-hidden className="mr-2 inline" />Loading economic calendar…</> : <>
          <p>TradingView calendar could not load.</p>
          <Button variant="unstyled" type="button" onClick={() => {
            setStatus("loading");
            setAttempt(Date.now());
          }}>Retry</Button>
          <a href={calendarUrl} target="_blank" rel="noopener noreferrer">Open on TradingView</a>
        </>}
      </div>
    )}
  </>;
}

export default function EconomicCalendar({ theme, onClose }: { theme: Theme; onClose: () => void }) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [countries, setCountries] = useChartPreference("woxb.calendar.countries", "");
  const { prefs } = usePreferences();
  const [importance, setImportance] = useChartPreference("woxb.calendar.importance", "auto");
  const highOnly = prefs.calendar && prefs.High && !prefs.Middle && !prefs.Low && !prefs.Lowest;
  const important = importance === "auto" ? highOnly : importance === "high";
  const selected = countries ? countries.split(",") : [];

  return (
    <section className="economic-calendar" aria-label="Economic calendar">
      <header>
        <h2 className="woxb-panel-title">Economic calendar</h2>
        <Popover>
          <PopoverTrigger className="calendar-help" aria-label="Economic calendar help">
            <CircleHelp size={14} />
          </PopoverTrigger>
          <PopoverContent align="start">
            <PopoverTitle>Economic calendar</PopoverTitle>
            <p className="mt-2">A is the released value, F is the forecast and P is the previous reading. Use Filters to narrow events by region or importance.</p>
          </PopoverContent>
        </Popover>
        <a className="calendar-source" href={calendarUrl} target="_blank" rel="noopener noreferrer">TradingView</a>
        <Button variant="ghost" size="icon-sm" className="icon-button" type="button" aria-label="Close economic calendar" onClick={onClose}>
          <X size={16} />
        </Button>
      </header>
      <Popover open={filtersOpen} onOpenChange={setFiltersOpen}>
        <PopoverTrigger className="calendar-filter-trigger">
          <Funnel size={14} /> Filters
          {(important || selected.length > 0) && <span>{selected.length + Number(important)}</span>}
          <ChevronDown size={15} />
        </PopoverTrigger>
        <PopoverContent align="start" sideOffset={6} animation="fade" className="calendar-filters">
          <form onSubmit={event => {
            event.preventDefault();
            const fields = new FormData(event.currentTarget);
            setCountries(fields.getAll("region").join(","));
            setImportance(fields.has("important") ? "high" : "all");
            setFiltersOpen(false);
          }}>
            <PopoverTitle>Calendar filters</PopoverTitle>
            <Label inline><SelectionCheckbox name="important" defaultChecked={important} /> High importance only</Label>
            <fieldset>
              <legend>Countries and regions</legend>
              <p>Leave empty for TradingView defaults.</p>
              <div>
                {Object.entries(regions).map(([code, name]) => (
                  <Label inline key={code}>
                    <SelectionCheckbox name="region" value={code} defaultChecked={selected.includes(code)} />
                    {name}
                  </Label>
                ))}
              </div>
            </fieldset>
            <footer>
              <Button variant="outline" type="button" onClick={() => {
                setCountries("");
                setImportance("auto");
                setFiltersOpen(false);
              }}>Reset</Button>
              <Button type="submit">Apply</Button>
            </footer>
          </form>
        </PopoverContent>
      </Popover>
      <div className="calendar-key">
        <span>Actual</span><span>Forecast</span><span>Previous</span>
      </div>
      <CalendarWidget theme={theme} countries={countries} important={important} />
    </section>
  );
}
