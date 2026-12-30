import { OptionSelect } from "@/src/components/ui/option-select";
import { SelectionCheckbox } from "@/src/components/ui/data-table/selection-checkbox";
import { Label } from "@/src/components/ui/label";
import { useState, type ReactNode } from "react";
import { Button } from "@/src/components/ui/button";
import { Switch as Toggle } from "@/src/components/ui/switch";
import { TabNav } from "@/src/components/ui/tabs";
import { CalendarDays, ChartCandlestick, ChevronDown, CircleHelp, Info, Keyboard, RotateCcw, SlidersHorizontal, Volume2, X, type LucideIcon } from "lucide-react";
import { alignments, defaults, impacts, oneClickHint, orderForms, sources, timeZones, zoneLabel, type Preferences } from "./preferences";
import { usePreferences } from "./useTerminalSettings";
import "./SettingsPanel.css";

type SwitchKey = { [K in keyof Preferences]: Preferences[K] extends boolean ? K : never }[keyof Preferences];

function Switch({ name, children, title, icon: Icon }: { name: SwitchKey; children: string; title?: string; icon?: LucideIcon }) {
  const { prefs, update, play } = usePreferences();
  return <Label inline className="settings-switch" title={title}>
    {Icon && <Icon size={16} aria-hidden />}
    {children}
    <Toggle size="sm" aria-label={children} checked={prefs[name]} onCheckedChange={checked => {
      update({ [name]: checked });
      if (checked && (name === "alertSound" || name === "closeSound")) play(name === "closeSound");
    }} />
  </Label>;
}

function SettingsGroup({ label, icon: Icon, expanded, children }: {
  label: string; icon: LucideIcon; expanded?: boolean; children: ReactNode;
}) {
  return <details open={expanded}>
    <summary><Icon size={16} aria-hidden />{label}<ChevronDown size={14} aria-hidden /></summary>
    {children}
  </details>;
}

const sourceTabs = sources.map(value => ({ value, label: value }));
const alignmentTabs = alignments.map(value => ({ value, label: value }));
const zones = timeZones.map(zoneLabel);

export default function SettingsPanel({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const { prefs, update, unsaved } = usePreferences();
  const [help, setHelp] = useState(false);
  return <section className="terminal-settings" aria-label="Terminal settings">
    <header><h2 className="woxb-panel-title">Settings</h2>
      <Button variant="ghost" size="icon-sm" className="icon-button" aria-label="Close settings" onClick={onClose}><X size={16} /></Button>
    </header>
    <div className="settings-scroll">
      {unsaved && <p role="alert">Storage unavailable. Changes only apply to this tab.</p>}
      <SettingsGroup label="Chart display" icon={ChartCandlestick} expanded>
        <div className="settings-choice">
          Price source
          <TabNav className="settings-tabs" label="Price source" value={prefs.source} tabs={sourceTabs}
            onChange={source => update({ source })} />
        </div>
        {prefs.source === "Ask" && <p>The Ask line uses live quotes. Historical candles use Bid prices.</p>}
        <Label inline className="settings-choice">
          Time zone
          <OptionSelect label="Time zone" value={zoneLabel(prefs.offset)} options={zones}
            onChange={value => update({ offset: timeZones.find(minutes => zoneLabel(minutes) === value) ?? 0 })} />
        </Label>
        <Switch name="signals" title="Show the latest bid movement beside the symbol">Signals</Switch>
        <Switch name="hmr" title="HMR chart periods require a margin schedule, which is currently unavailable.">HMR periods</Switch>
        <Switch name="alerts">Price alerts</Switch>
        <Switch name="positions">Open positions</Switch>
        <Switch name="levels">TP / SL / Stop / Limit</Switch>
        <div className="settings-choice settings-stacked">
          Order and position alignment
          <TabNav className="settings-tabs" label="Order and position alignment" value={prefs.alignment}
            tabs={alignmentTabs} onChange={alignment => update({ alignment })} />
        </div>
      </SettingsGroup>
      <section aria-label="Economic calendar">
        <Switch name="calendar" icon={CalendarDays} title="Calendar preferences for chart events">Economic calendar</Switch>
        <fieldset disabled={!prefs.calendar} aria-label="Event impact">
          {impacts.map(level => <Label inline key={level}>
            <SelectionCheckbox aria-label={level + " impact"} checked={prefs[level]} onCheckedChange={checked => update({ [level]: checked })} />
            {level} impact
          </Label>)}
        </fieldset>
      </section>
      <SettingsGroup label="Trading settings" icon={SlidersHorizontal} expanded>
        <Label inline className="settings-choice settings-stacked">
          Open order mode
          <OptionSelect label="Open order mode" value={prefs.form} options={orderForms} onChange={form => update({ form })} />
        </Label>
        {prefs.form === "One-click form" && <p className="settings-warning">{oneClickHint}</p>}
        {prefs.form === "Risk calculator form" && <p>Risk and stop loss determine the volume. Review the calculated lots before confirming.</p>}
        <Switch name="autoLevels" title="Show TP and SL placement handles automatically on new order previews.">Set TP/SL automatically</Switch>
      </SettingsGroup>
      <section aria-label="Sound effects">
        <h3><Volume2 size={16} aria-hidden />Sound effects
          <Button variant="ghost" size="icon-sm" aria-label="About sound effects" aria-expanded={help} onClick={() => setHelp(!help)}><CircleHelp /></Button>
        </h3>
        {help && <p>Enabling a sound plays a sample. Keep Web Trader open. A closing sound requires a confirmed TP, SL or stop-out reason.</p>}
        <Switch name="alertSound">Price alerts</Switch>
        <Switch name="closeSound">Closing by TP / SL / SO</Switch>
      </section>
      <SettingsGroup label="Display & shortcuts" icon={Keyboard}>
        {children}
      </SettingsGroup>
      <SettingsGroup label="Chart data and previews" icon={Info}>
        <p>Signals show the latest bid movement. HMR schedules and individual calendar events are unavailable for chart markers. The calendar widget supports high impact or all events.</p>
        <p>Automatic TP/SL displays placement controls on the order preview. Set both prices yourself before confirming.</p>
      </SettingsGroup>
      <Button variant="secondary" className="mt-2 w-full text-xs" onClick={() => update(defaults)}><RotateCcw />Reset settings</Button>
    </div>
  </section>;
}
