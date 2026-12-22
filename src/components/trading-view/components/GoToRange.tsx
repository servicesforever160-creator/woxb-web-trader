import { TabNav } from "@/src/components/ui/tabs";
import { Label } from "@/src/components/ui/label";
import { useState } from "react";
import { Button } from "@/src/components/ui/button";
import { Calendar } from "@/src/components/ui/calendar";
import { DialogClose } from "@/src/components/ui/dialog";
import { Input } from "@/src/components/ui/input";
import type { ChartNavigation } from "../utils/chartNavigation";
import type { SelectedChartRange } from "@/src/services/api/chart-settings/chart-settings.types";
import { usePreferences } from "@/src/terminal/settings/useTerminalSettings";
import { chartDate, zoneLabel } from "@/src/terminal/settings/preferences";

const MODES = { date: "Date", range: "Custom range" } as const;

function localCalendarDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function dateFieldValue(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${date.getFullYear()}-${month}-${day}`;
}

export default function GoToRange({ latest, selectedRange, onSubmit }: {
  latest: number;
  selectedRange?: SelectedChartRange;
  onSubmit: (navigation: ChartNavigation) => void;
}) {
  const { prefs: { offset } } = usePreferences();
  const latestDay = chartDate(latest, offset).slice(0, 10);
  const savedStart = selectedRange?.type === "custom" ? selectedRange.from
    : selectedRange?.type === "date" ? selectedRange.at : undefined;
  const initialStart = savedStart && savedStart.length > 10 ? chartDate(Date.parse(savedStart), offset) : savedStart ?? latestDay;
  const initialEnd = selectedRange?.type === "custom" ? chartDate(Date.parse(selectedRange.to), offset) : latestDay;
  const [mode, setMode] = useState<keyof typeof MODES>(selectedRange?.type === "custom" ? "range" : "date");
  const [start, setStart] = useState(initialStart.slice(0, 10));
  const [end, setEnd] = useState(initialEnd.slice(0, 10));
  const [startTime, setStartTime] = useState(initialStart.slice(11, 16));
  const [endTime, setEndTime] = useState(initialEnd.slice(11, 19) === "23:59:59" ? "" : initialEnd.slice(11, 16));
  const [endpoint, setEndpoint] = useState<"start" | "end">("start");
  const [month, setMonth] = useState(() => localCalendarDate(start));
  const [error, setError] = useState("");
  const activeDay = endpoint === "start" ? start : end;
  const selected = activeDay ? localCalendarDate(activeDay) : undefined;

  return (
    <form className="grid gap-4" onSubmit={(event) => {
      event.preventDefault();
      const from = Date.parse(`${start}T${startTime || "00:00"}:00Z`) - offset * 60000;
      const to = Date.parse(`${end}T${endTime || "23:59"}:${endTime ? "00" : "59"}Z`) - offset * 60000;

      if (from > latest) {
        setError("Choose a date or time within the available history.");
      } else if (mode === "date") {
        onSubmit({ type: "date", time: from });
      } else if (from >= to) {
        setError("The end must be after the start.");
      } else {
        onSubmit({ type: "range", from, to });
      }
    }}>
      <TabNav label="Go to mode" value={mode} buttonClassName="h-6 text-xs"
        tabs={[{ value: "date", label: MODES.date }, { value: "range", label: MODES.range }]}
        onChange={value => {
          setMode(value);
          setEndpoint("start");
          if (start) setMonth(localCalendarDate(start));
          setError("");
        }} />

      <DateFields
        label={mode === "date" ? "Date" : "Start date"}
        date={start}
        time={startTime}
        max={latestDay}
        onFocus={() => {
          setEndpoint("start");
          if (start) setMonth(localCalendarDate(start));
        }}
        onDateChange={(value) => {
          setStart(value);
          if (value) setMonth(localCalendarDate(value));
        }}
        onTimeChange={setStartTime}
      />
      {mode === "range" && (
        <DateFields
          label="End date"
          date={end}
          time={endTime}
          max={latestDay}
          onFocus={() => {
            setEndpoint("end");
            if (end) setMonth(localCalendarDate(end));
          }}
          onDateChange={(value) => {
            setEnd(value);
            if (value) setMonth(localCalendarDate(value));
          }}
          onTimeChange={setEndTime}
        />
      )}

      <Calendar
        mode="single"
        className="mx-auto rounded-lg border bg-transparent"
        month={month}
        onMonthChange={setMonth}
        selected={selected}
        disabled={{ after: localCalendarDate(latestDay) }}
        endMonth={localCalendarDate(latestDay)}
        onSelect={(date) => {
          if (!date) return;

          const value = dateFieldValue(date);
          if (endpoint === "start") setStart(value);
          else setEnd(value);
        }}
      />
      {error && <p className="text-destructive" role="alert">{error}</p>}
      <div className="flex justify-end gap-2">
        <DialogClose render={<Button type="button" variant="outline" size="sm" />}>Cancel</DialogClose>
        <Button type="submit" size="sm">Go to</Button>
      </div>
    </form>
  );
}

function DateFields({ label, date, time, max, onFocus, onDateChange, onTimeChange }: {
  label: string;
  date: string;
  time: string;
  max: string;
  onFocus: () => void;
  onDateChange: (value: string) => void;
  onTimeChange: (value: string) => void;
}) {
  const zone = zoneLabel(usePreferences().prefs.offset);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] gap-2">
      <Label inline className="grid gap-1.5">
        {label}
        <Input
          type="date"
          required
          value={date}
          max={max}
          onFocus={onFocus}
          onChange={(event) => onDateChange(event.currentTarget.value)}
        />
      </Label>
      <Label inline className="grid gap-1.5">
        Time ({zone})
        <Input
          aria-label={`${label} time (${zone})`}
          type="time"
          value={time}
          onFocus={onFocus}
          onChange={(event) => onTimeChange(event.currentTarget.value)}
        />
      </Label>
    </div>
  );
}
