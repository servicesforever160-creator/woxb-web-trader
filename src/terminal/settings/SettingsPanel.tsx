import { useState, type ReactNode } from "react";
import { Check, ChevronDown, CircleHelp, X } from "lucide-react";
import { alignments, defaults, impacts, orderForms, sources, timeZones, zoneLabel, type Preferences } from "./preferences";
import { usePreferences } from "./useTerminalSettings";
import "./SettingsPanel.css";

type SwitchKey = { [K in keyof Preferences]: Preferences[K] extends boolean ? K : never }[keyof Preferences];

function Switch({ name, children, title }: { name: SwitchKey; children: string; title?: string }) {
  const { prefs, update, play } = usePreferences();
  return <button className="settings-switch" type="button" role="switch" aria-checked={prefs[name]} title={title}
    onClick={() => {
      update({ [name]: !prefs[name] });
      if (!prefs[name] && (name === "alertSound" || name === "closeSound")) play(name === "closeSound");
    }}>
    {children}<span aria-hidden="true" />
  </button>;
}

function Choice<T extends string>({ label, value, options, onSelect }: {
  label: string; value: T; options: readonly T[]; onSelect: (value: T) => void;
}) {
  return <label className="settings-choice">
    {label}
    <span>
      <select value={value} onChange={e => onSelect(e.currentTarget.value as T)}>
        {options.map(option => <option key={option}>{option}</option>)}
      </select>
      <ChevronDown size={14} aria-hidden />
    </span>
  </label>;
}

export default function SettingsPanel({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const { prefs, update, unsaved } = usePreferences();
  const [help, setHelp] = useState(false);
  return <section className="terminal-settings" aria-label="Terminal settings">
    <header><h2>Settings</h2>
      <button className="icon-button" aria-label="Close settings" onClick={onClose}><X size={16} /></button>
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
          {impacts.map(level => <label key={level}>
            <input type="checkbox" checked={prefs[level]} onChange={e => update({ [level]: e.currentTarget.checked })} />
            <Check size={12} strokeWidth={3} aria-hidden />{level} impact
          </label>)}
        </fieldset>
      </section>
      <section aria-label="Sound effects">
        <h3>Sound effects
          <button aria-label="About sound effects" aria-expanded={help} onClick={() => setHelp(!help)}><CircleHelp size={14} /></button>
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
      {prefs.form !== "Regular form" && <p>Preview only. Regular order confirmation stays active.</p>}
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
      <button className="settings-reset" onClick={() => update(defaults)}>Reset settings</button>
    </div>
  </section>;
}
