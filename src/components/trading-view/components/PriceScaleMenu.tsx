import { Menu } from "@base-ui/react/menu";
import { Check, ChevronRight, RotateCcw } from "lucide-react";
import { useState, type Ref } from "react";
import { Button } from "@/src/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/src/components/ui/dialog";
import { Switch } from "@/src/components/ui/switch";
import { Label } from "@/src/components/ui/label";
import { TabNav } from "@/src/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/src/components/ui/select";
import { Input } from "@/src/components/ui/input";
import { modes, type Toggle } from "../utils/priceScale";
import type { PriceScaleControl } from "./usePriceScale";
import "./PriceScaleMenu.css";

type Choice = [Toggle | "countdown", string];
const labels: Choice[] = [
  ["symbolName", "Symbol name"], ["lastLabel", "Symbol last value"], ["indicatorLabels", "Indicator last value"],
  ["bidAskLabels", "Bid and ask"], ["extremesLabels", "High and low"], ["averageLabel", "Average close"],
  ["previousLabel", "Previous day close"], ["countdown", "Countdown to bar close"], ["align", "Avoid label overlap"],
];
const lines: Choice[] = [
  ["lastLine", "Price line"], ["indicatorLines", "Indicator last value"], ["bidLine", "Bid"], ["askLine", "Ask"],
  ["extremesLines", "High and low"], ["averageLine", "Average close"], ["previousLine", "Previous day close"],
];
const general: Choice[] = [["priceOnly", "Scale price chart only"], ["invert", "Invert scale"], ["plus", "Plus button"]];
const time: Choice[] = [["weekdays", "Show day of week"], ["twelveHour", "12-hour clock"], ["seconds", "Show seconds"]];
const shortcuts = ["", "Alt + L", "Alt + P", ""];

function Gear() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden>
    <path d="M6.5 2.5h11L23 12l-5.5 9.5h-11L1 12Z" /><circle cx="12" cy="12" r="4" />
  </svg>;
}

type Props = {
  control: PriceScaleControl;
  trigger: Ref<HTMLButtonElement>;
  countdown: boolean;
  onCountdown: (checked: boolean) => void;
};

export default function PriceScaleMenu({ control, trigger, countdown, onCountdown }: Props) {
  const { options, change, auto, ratio, currentRatio, fit, lock, reset, refresh } = control;
  const [more, setMore] = useState(false);
  const [tab, setTab] = useState("scale");
  const side = options.left ? "right" : "left";
  const value = options.mode === 0 ? ratio ?? currentRatio : null;
  const ratioText = value ? Number(value.toPrecision(6)).toString() : "";
  const checked = (key: Choice[0]) => key === "countdown" ? countdown : options[key];
  function toggle(key: Choice[0]) {
    if (key === "countdown") onCountdown(!countdown);
    else change({ [key]: !options[key] });
  }

  function item([key, name]: Choice, shortcut?: string) {
    return <Menu.CheckboxItem key={key} checked={checked(key)} onCheckedChange={() => toggle(key)}>
      <Menu.CheckboxItemIndicator><Check /></Menu.CheckboxItemIndicator>{name}{shortcut && <kbd>{shortcut}</kbd>}
    </Menu.CheckboxItem>;
  }
  function submenu(name: string, choices: Choice[]) {
    return <Menu.SubmenuRoot>
      <Menu.SubmenuTrigger>{name}<ChevronRight className="scale-chevron" /></Menu.SubmenuTrigger>
      <Menu.Portal>
        <Menu.Positioner side={side} align="start" sideOffset={3} collisionPadding={5} className="z-[80]">
          <Menu.Popup className="scale-popup" aria-label={name}>{choices.map(choice => item(choice))}</Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.SubmenuRoot>;
  }

  return <>
    <Menu.Root onOpenChange={open => { if (open) refresh(); }} modal={false}>
      <Menu.Trigger ref={trigger} render={<Button variant="unstyled" />} aria-label="Price scale settings"
        title="Price scale settings" className="price-scale-trigger"><Gear /></Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner side="top" align={options.left ? "start" : "end"} sideOffset={4} collisionPadding={6} className="z-[75]">
          <Menu.Popup className="scale-popup" aria-label="Price scale settings">
            <Menu.Item onClick={() => fit()}><RotateCcw />Reset price scale<kbd>Alt + R</kbd></Menu.Item>
            <Menu.Separator />
            <Menu.CheckboxItem checked={auto} onCheckedChange={fit}>
              <Menu.CheckboxItemIndicator><Check /></Menu.CheckboxItemIndicator>Auto (fits data to screen)
            </Menu.CheckboxItem>
            <Menu.CheckboxItem checked={ratio !== null} disabled={!value} title={value ? undefined : "Requires a regular scale with price data"}
              onCheckedChange={next => lock(next ? currentRatio : null)}>
              <Menu.CheckboxItemIndicator><Check /></Menu.CheckboxItemIndicator>Lock price to bar ratio<kbd>{ratioText}</kbd>
            </Menu.CheckboxItem>
            {item(general[0])}
            {item(general[1], "Alt + I")}
            <Menu.Separator />
            <Menu.RadioGroup value={options.mode} onValueChange={mode => change({ mode })}>
              {[0, 2, 3, 1].map(mode => <Menu.RadioItem key={mode} value={mode}>
                <Menu.RadioItemIndicator><Check /></Menu.RadioItemIndicator>{modes[mode]}<kbd>{shortcuts[mode]}</kbd>
              </Menu.RadioItem>)}
            </Menu.RadioGroup>
            <Menu.Separator />
            <Menu.Item onClick={() => change({ left: !options.left })}>Move scale to {side}</Menu.Item>
            <Menu.Separator />
            {submenu("Labels", labels)}
            {submenu("Lines", lines)}
            {item(general[2])}
            <Menu.Separator />
            <Menu.Item onClick={() => { refresh(); setMore(true); }}><Gear />More settings…</Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
    <Dialog open={more} onOpenChange={setMore}>
      <DialogContent className="scale-dialog sm:max-w-md">
        <DialogTitle>Scales and lines</DialogTitle>
        <TabNav label="Scale settings sections" value={tab} onChange={setTab}
          tabs={[{ value: "scale", label: "Price" }, { value: "labels", label: "Labels" },
            { value: "lines", label: "Lines" }, { value: "time", label: "Time" }]} />
        <div className="scale-fields">
          {tab === "scale" && <>
            <div className="scale-select">Scale mode
              <Select value={options.mode} onValueChange={mode => { if (mode !== null) change({ mode }); }}>
                <SelectTrigger aria-label="Scale mode">{modes[options.mode]}</SelectTrigger>
                <SelectContent>
                  {modes.map((mode, i) => <SelectItem key={mode} value={i}>{mode}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="scale-select">Position
              <Select value={options.left ? "Left" : "Right"} onValueChange={side => { if (side) change({ left: side === "Left" }); }}>
                <SelectTrigger aria-label="Scale position">{options.left ? "Left" : "Right"}</SelectTrigger>
                <SelectContent>
                  <SelectItem value="Left">Left</SelectItem>
                  <SelectItem value="Right">Right</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {(["top", "bottom"] as const).map(edge =>
              <label key={edge}>{edge === "top" ? "Top" : "Bottom"} margin
                <input type="range" min={0} max={45} value={options[edge]}
                  onChange={e => change({ [edge]: e.target.valueAsNumber })} />
                <output>{options[edge]}%</output>
              </label>)}
            <Label inline>Auto fit<Switch checked={auto} onCheckedChange={fit} /></Label>
            <Label inline>Lock price to bar ratio<Switch checked={!!ratio} disabled={!value}
              onCheckedChange={next => lock(next ? currentRatio : null)} /></Label>
            {!value && <p className="text-xs text-muted-foreground">Ratio lock needs a Regular scale with price data.</p>}
            {ratio !== null && <label>Price per bar<Input embedded key={ratio} type="number" step="any" min="0"
              defaultValue={ratioText} onBlur={event => {
                const number = event.target.valueAsNumber;
                if (Number.isFinite(number) && number > 0) lock(number);
                else event.target.value = ratioText;
              }} /></label>}
          </>}
          {(tab === "labels" ? labels : tab === "lines" ? lines : tab === "time" ? time : general).map(([key, name]) =>
            <Label inline key={key}>{name}<Switch size="sm" checked={checked(key)} onCheckedChange={() => toggle(key)} /></Label>)}
          {(tab === "labels" || tab === "lines") && <p className="mt-2 text-xs text-muted-foreground">
            High, low and average use visible bars. Previous close uses the last loaded bar before the latest UTC day.
          </p>}
        </div>
        <div className="flex items-center justify-between border-t pt-3">
          <Button variant="ghost" onClick={() => { reset(); onCountdown(false); }}>Restore defaults</Button>
          <Button onClick={() => setMore(false)}>Done</Button>
        </div>
      </DialogContent>
    </Dialog>
  </>;
}
