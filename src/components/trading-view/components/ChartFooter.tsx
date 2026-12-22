import { Spinner } from "@/src/components/ui/spinner";
import { CalendarArrowDown } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/src/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/src/components/ui/dialog";
import { CHART_RANGES, getChartRange } from "../utils/chartNavigation";
import type { ChartNavigation, ChartRange } from "../utils/chartNavigation";
import type { SelectedChartRange } from "@/src/services/api/chart-settings/chart-settings.types";
import GoToRange from "./GoToRange";
import { usePreferences } from "@/src/terminal/settings/useTerminalSettings";
import { chartDate, zoneLabel } from "@/src/terminal/settings/preferences";

export default function ChartFooter({ latest, loading, message, onNavigate, onCancel, selectedRange }: {
  latest?: number;
  loading: boolean;
  message: string;
  onNavigate: (navigation: ChartNavigation, preset?: ChartRange) => void;
  onCancel: () => void;
  selectedRange: SelectedChartRange;
}) {
  const [open, setOpen] = useState(false);

  return (
    <footer className="chart-footer">
      <nav className="chart-range-buttons" aria-label="Chart time ranges">
        {CHART_RANGES.map((range) => {
          const selected = selectedRange?.type === "preset" && selectedRange.preset === range;
          return (
            <Button
              key={range}
              type="button"
              variant={selected ? "secondary" : "ghost"}
              size="xs"
              aria-pressed={selected}
              disabled={latest === undefined || loading}
              onClick={() => {
                if (latest !== undefined) onNavigate(getChartRange(range, latest), range);
              }}
            >
              {range}
            </Button>
          );
        })}
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger
            aria-label="Go to date or range"
            title="Go to date or range"
            render={<Button type="button" variant="ghost" size="icon-xs" disabled={latest === undefined || loading} />}
          >
            <CalendarArrowDown className="size-4" />
          </DialogTrigger>
          <DialogContent className="max-h-[90dvh] max-w-[min(22rem,calc(100%-2rem))] overflow-y-auto">
            <DialogTitle>Go to</DialogTitle>
            {open && latest !== undefined && (
              <GoToRange
                latest={latest}
                selectedRange={selectedRange}
                onSubmit={(navigation) => {
                  setOpen(false);
                  onNavigate(navigation);
                }}
              />
            )}
          </DialogContent>
        </Dialog>
      </nav>

      <div className="chart-footer-status">
        <span role="status" title={message}>{loading && <Spinner aria-hidden className="mr-1 inline size-3.5" />}{loading ? "Loading history..." : message}</span>
        {loading && <Button type="button" variant="ghost" size="xs" onClick={onCancel}>Cancel</Button>}
      </div>
      <ChartClock />
    </footer>
  );
}

function ChartClock() {
  const { prefs: { offset } } = usePreferences();
  const [time, setTime] = useState("");

  useEffect(() => {
    const update = () => setTime(chartDate(Date.now(), offset).slice(11, 19));
    update();
    const timer = window.setInterval(update, 1000);

    return () => window.clearInterval(timer);
  }, [offset]);

  return <span className="chart-clock">{time && `${time} ${zoneLabel(offset)}`}</span>;
}
