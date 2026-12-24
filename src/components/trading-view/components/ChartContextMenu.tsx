import { Table, TableRow, TableHead, TableCell } from "@/src/components/ui/table";
import { Input } from "@/src/components/ui/input";
import { Button } from "@/src/components/ui/button";
import { ContextMenu } from "@base-ui/react/context-menu";
import { RotateCcw } from "lucide-react";
import { useContext, useRef, useState, type ReactElement } from "react";
import { ChartAlertsContext } from "@/src/terminal/alerts/components/ChartAlerts";
import { usePreferences } from "@/src/terminal/settings/useTerminalSettings";
import { chartDate, zoneLabel } from "@/src/terminal/settings/preferences";
import { Dialog, DialogContent, DialogTitle } from "@/src/components/ui/dialog";
import type { Candle } from "@/src/types/market";
import type { DrawingPoint } from "../types/chartDrawings";

export type ChartTarget = { x: number; y: number; point: DrawingPoint; price: string };

type Props = {
  children: ReactElement;
  candles: Candle[];
  symbol: string;
  formatPrice: (price: number) => string;
  targetAt: (x: number, y: number) => ChartTarget | null;
  drawings: number;
  indicators: number;
  indicatorsLocked: boolean;
  cursorLocked: boolean;
  captureLongPress: boolean;
  marksHidden: boolean;
  onReset: () => void;
  onPaste: (text: string, target: ChartTarget) => void;
  onLockCursor: (point: DrawingPoint | null) => void;
  onObjects: () => void;
  onRemoveDrawings: () => void;
  onRemoveIndicators: () => void;
  onToggleMarks: () => void;
  onSettings: () => void;
};

export default function ChartContextMenu(props: Props) {
  const alerts = useContext(ChartAlertsContext);
  const trigger = useRef<HTMLDivElement>(null);
  const actions = useRef<ContextMenu.Root.Actions>(null);
  const [boundary, setBoundary] = useState<Element>();
  const [side, setSide] = useState<"left" | "right">("right");
  const [target, setTarget] = useState<ChartTarget | null>(null);
  const [dialog, setDialog] = useState<"table" | "copy" | "paste" | null>(null);
  const { drawings, indicators, cursorLocked, marksHidden } = props;

  async function copyPrice() {
    if (!target) return;
    try {
      await navigator.clipboard.writeText(target.price);
    } catch {
      setDialog("copy");
    }
  }

  async function paste() {
    if (!target) return;
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) props.onPaste(text, target);
      else setDialog("paste");
    } catch {
      setDialog("paste");
    }
  }

  return <>
    <ContextMenu.Root actionsRef={actions} onOpenChange={(open, { event, cancel }) => {
      const element = trigger.current;
      if (!open || !element) return;
      if (props.captureLongPress && ("touches" in event || ("pointerType" in event && event.pointerType === "touch"))) {
        cancel();
        return;
      }
      const rect = element.getBoundingClientRect();
      const pointer = event instanceof MouseEvent ? event : "touches" in event ? event.touches[0] : null;
      const x = pointer ? pointer.clientX - rect.left : rect.width / 2;
      const y = pointer ? pointer.clientY - rect.top : rect.height / 2;
      setTarget(props.targetAt(x, y));
      setSide(rect.width - x < 270 && x > rect.width / 2 ? "left" : "right");
      setBoundary(rect.width >= 280 && rect.height >= 240 ? element : undefined);
    }}>
      <ContextMenu.Trigger ref={trigger} render={props.children} />
      <ContextMenu.Portal>
        <ContextMenu.Positioner className="z-50" side={side} align="start" collisionBoundary={boundary}
          collisionPadding={3} collisionAvoidance={{ side: "shift", align: "shift" }}>
          <ContextMenu.Popup className="chart-context-menu scale-popup" aria-label="Chart actions"
            onKeyDown={event => {
              event.stopPropagation();
              if (event.altKey && !event.shiftKey && event.key.toLowerCase() === "r") {
                event.preventDefault();
                actions.current?.close();
                props.onReset();
              }
              if (target && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "v") {
                event.preventDefault();
                actions.current?.close();
                void paste();
              }
            }}>
            <ContextMenu.Item onClick={props.onReset}>
              <RotateCcw /> Reset chart view <kbd>Alt + R</kbd>
            </ContextMenu.Item>
            <ContextMenu.Separator />
            <ContextMenu.Item disabled={!target} onClick={copyPrice}>Copy price {target?.price}</ContextMenu.Item>
            {alerts && <ContextMenu.Item disabled={!target || target.point.price <= 0}
              onClick={() => target && alerts.createAt(target.point.price)}>
              Add price alert at {target?.price}
            </ContextMenu.Item>}
            <ContextMenu.Item disabled={!target} onClick={paste}>Paste <kbd>Ctrl + V</kbd></ContextMenu.Item>
            <ContextMenu.Separator />
            <ContextMenu.Item disabled={!target && !cursorLocked}
              onClick={() => props.onLockCursor(cursorLocked ? null : target?.point ?? null)}>
              {cursorLocked ? "Unlock" : "Lock"} vertical cursor line by time
            </ContextMenu.Item>
            <ContextMenu.Separator />
            <ContextMenu.Item onClick={() => setDialog("table")}>Table view</ContextMenu.Item>
            <ContextMenu.Item onClick={props.onObjects}>Object tree...</ContextMenu.Item>
            <ContextMenu.Separator />
            <ContextMenu.Item disabled={!drawings} onClick={props.onRemoveDrawings}>
              Remove {drawings} drawing{drawings === 1 ? "" : "s"}
            </ContextMenu.Item>
            <ContextMenu.Item disabled={!indicators || props.indicatorsLocked} onClick={props.onRemoveIndicators}>
              Remove {indicators} indicator{indicators === 1 ? "" : "s"}
            </ContextMenu.Item>
            <ContextMenu.Separator />
            <ContextMenu.Item onClick={props.onToggleMarks}>{marksHidden ? "Show" : "Hide"} marks on bars</ContextMenu.Item>
            <ContextMenu.Separator />
            <ContextMenu.Item onClick={props.onSettings}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
                <path d="M6.5 2.5h11L23 12l-5.5 9.5h-11L1 12Z" /><circle cx="12" cy="12" r="4" />
              </svg>
              Settings...
            </ContextMenu.Item>
          </ContextMenu.Popup>
        </ContextMenu.Positioner>
      </ContextMenu.Portal>
    </ContextMenu.Root>
    <Dialog open={!!dialog} onOpenChange={open => { if (!open) setDialog(null); }}>
      <DialogContent className={dialog === "table" ? "sm:max-w-3xl" : ""}>
        {dialog === "table" ? <>
          <DialogTitle>{props.symbol} · Table view</DialogTitle>
          <CandleTable candles={props.candles} formatPrice={props.formatPrice} />
        </> : dialog === "copy" ? <>
          <DialogTitle>Copy price</DialogTitle>
          <Input embedded readOnly aria-label="Price" onFocus={event => event.target.select()} value={target?.price ?? ""} />
        </> : <>
          <DialogTitle>Paste on chart</DialogTitle>
          <form className="flex gap-2" onSubmit={event => {
            event.preventDefault();
            const text = String(new FormData(event.currentTarget).get("text") ?? "");
            if (target && text.trim()) props.onPaste(text, target);
            setDialog(null);
          }}>
            <Input embedded className="min-w-0 flex-1 rounded border p-2" name="text" required placeholder="Paste text or drawing" />
            <Button size="sm" type="submit">Paste</Button>
          </form>
        </>}
      </DialogContent>
    </Dialog>
  </>;
}

function CandleTable({ candles, formatPrice }: Pick<Props, "candles" | "formatPrice">) {
  const { prefs: { offset } } = usePreferences();
  const [page, setPage] = useState(0);
  const end = candles.length - page * 100;
  const rows = candles.slice(Math.max(0, end - 100), end).reverse();
  if (!candles.length) return <p>No market history available.</p>;
  return <>
    <div className="max-h-[60dvh] overflow-auto" key={page}>
      <Table className="whitespace-nowrap text-right text-xs tabular-nums">
        <thead className="sticky top-0 bg-popover"><TableRow>
          {["Time (" + zoneLabel(offset) + ")", "Open", "High", "Low", "Close", "Volume"].map(label =>
            <TableHead key={label} className="p-2 first:text-left">{label}</TableHead>)}
        </TableRow></thead>
        <tbody>{rows.map(bar => (
          <TableRow key={bar.date} className="border-t">
            <TableCell className="p-2 text-left">{chartDate(Date.parse(bar.date), offset).slice(0, 16).replace("T", " ")}</TableCell>
            {[bar.open, bar.high, bar.low, bar.close].map((value, i) => <TableCell className="p-2" key={i}>{formatPrice(value)}</TableCell>)}
            <TableCell className="p-2">{bar.volume ?? "—"}</TableCell>
          </TableRow>
        ))}</tbody>
      </Table>
    </div>
    <div className="flex justify-between">
      <Button variant="outline" size="xs" className="disabled:opacity-40" disabled={!page} onClick={() => setPage(page - 1)}>Newer</Button>
      <span>{page + 1} / {Math.ceil(candles.length / 100)}</span>
      <Button variant="outline" size="xs" className="disabled:opacity-40" disabled={end <= 100} onClick={() => setPage(page + 1)}>Older</Button>
    </div>
  </>;
}
