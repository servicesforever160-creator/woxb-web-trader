import { OptionSelect } from "@/src/components/ui/option-select";
import { SelectionCheckbox } from "@/src/components/ui/data-table/selection-checkbox";
import { Label } from "@/src/components/ui/label";
import { useState, type ReactNode } from "react";
import { Button } from "@/src/components/ui/button";
import { Switch as Toggle } from "@/src/components/ui/switch";
import { CircleHelp, X } from "lucide-react";
import { alignments, defaults, impacts, oneClickHint, orderForms, sources, timeZones, zoneLabel, type Preferences } from "./preferences";
import { usePreferences } from "./useTerminalSettings";
import "./SettingsPanel.css";

type SwitchKey = { [K in keyof Preferences]: Preferences[K] extends boolean ? K : never }[keyof Preferences];

function Switch({ name, children, title }: { name: SwitchKey; children: string; title?: string }) {
  const { prefs, update, play } = usePreferences();
  return <Label inline className="settings-switch" title={title}>
    {children}
    <Toggle aria-label={children} checked={prefs[name]} onCheckedChange={checked => {
      update({ [name]: checked });
      if (checked && (name === "alertSound" || name === "closeSound")) play(name === "closeSound");
    }} />
  </Label>;
}

function Choice<T extends string>({ label, value, options, onSelect }: {
  label: string; value: T; options: readonly T[]; onSelect: (value: T) => void;
}) {
  return <Label inline className="settings-choice">
    {label}
    <OptionSelect label={label} options={options} value={value} onChange={onSelect} />
  </Label>;
}

export default function SettingsPanel({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const { prefs, update, unsaved } = usePreferences();
  const [help, setHelp] = useState(false);
  return <section className="terminal-settings" aria-label="Terminal settings">
    <header><h2 className="woxb-panel-title">Settings</h2>
      <Button variant="ghost" size="icon-sm" className="icon-button" aria-label="Close settings" onClick={onClose}><X size={16} /></Button>
    </header>
    <div className="settings-scroll">
      {unsaved && <p role="alert">Storage unavailable. Changes only apply to this tab.</p>}
      <section aria-label="Show on chart">
        <h3>Show on chart</h3>
        <Switch name="signals" title="Show the latest bid movement beside the symbol">Signals</Switch>
        <Switch name="hmr" title="HMR chart periods require a margin schedule, which is currently unavailable.">HMR periods</Switch>
        <Switch name="alerts">Price alerts</Switch>
        <Switch name="positions">Open positions</Switch>
        <Switch name="levels">TP / SL / Stop / Limit</Switch>
        <Choice label="Order and position alignment" value={prefs.alignment} options={alignments}
          onSelect={alignment => update({ alignment })} />
        <Switch name="calendar" title="Calendar preferences for chart events">Economic calendar</Switch>
        <fieldset disabled={!prefs.calendar} aria-label="Event impact">
          {impacts.map(level => <Label inline key={level}>
            <SelectionCheckbox checked={prefs[level]} onCheckedChange={checked => update({ [level]: checked })} />
            {level} impact
          </Label>)}
        </fieldset>
      </section>
      <section aria-label="Sound effects">
        <h3>Sound effects
          <Button variant="unstyled" aria-label="About sound effects" aria-expanded={help} onClick={() => setHelp(!help)}><CircleHelp size={14} /></Button>
        </h3>
        {help && <p>Enabling a sound plays a sample. Keep Web Trader open. A closing sound requires a confirmed TP, SL or stop-out reason.</p>}
        <Switch name="alertSound">Price alerts</Switch>
        <Switch name="closeSound">Closing by TP / SL / SO</Switch>
      </section>
      <section aria-label="Trading settings">
        <h3>Trading settings</h3>
        <Switch name="autoLevels" title="Show TP and SL placement handles automatically on new order previews.">Set TP/SL automatically</Switch>
      </section>
      <Choice label="Open order mode" value={prefs.form} options={orderForms} onSelect={form => update({ form })} />
      {prefs.form === "One-click form" && <p>{oneClickHint}</p>}
      {prefs.form === "Risk calculator form" && <p>Risk and stop loss determine the volume. Review the calculated lots before confirming.</p>}
      <Choice label="Price source" value={prefs.source} options={sources} onSelect={source => update({ source })} />
      {prefs.source === "Ask" && <p>The Ask line uses live quotes. Historical candles use Bid prices.</p>}
      <Choice label="Time zone" value={zoneLabel(prefs.offset)} options={timeZones.map(zoneLabel)}
        onSelect={value => update({ offset: timeZones.find(minutes => zoneLabel(minutes) === value) ?? 0 })} />
      <details>
        <summary>Display & shortcuts</summary>
        {children}
      </details>
      <details>
        <summary>Chart data and previews</summary>
        <p>Signals show the latest bid movement. HMR schedules and individual calendar events are unavailable for chart markers. The calendar widget supports high impact or all events.</p>
        <p>Automatic TP/SL displays placement controls on the order preview. Set both prices yourself before confirming.</p>
      </details>
      <Button variant="outline" className="mt-5 h-10 w-full" onClick={() => update(defaults)}>Reset settings</Button>
    </div>
  </section>;
}
