import { Label } from "@/src/components/ui/label";
import { Button } from "@/src/components/ui/button";
import { ChevronRight } from "lucide-react";
import { Switch } from "@/src/components/ui/switch";
import { CrossIcon } from "./ToolBarIcons";
import { useToolMenu } from "./useToolMenu";
import "./CursorMenu.css";

const modes = ["Cross", "Dot", "Arrow", "Demonstration", "Eraser"] as const;
export type CursorMode = typeof modes[number];

export type CursorSettings = {
  mode: CursorMode;
  showValues: boolean;
  select: (mode: CursorMode) => void;
  toggleValues: () => void;
};

function CursorIcon({ mode }: { mode: CursorMode }) {
  if (mode === "Cross") return <CrossIcon />;
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinejoin="round" aria-hidden>
      {mode === "Dot" && <circle cx="12" cy="12" r="2.5" fill="currentColor" />}
      {mode === "Arrow" && <path d="M5.5 4.5v13l3.8-3.5 3.7 6.5 2.5-1.5-3.8-6.5 5.1-1z" />}
      {mode === "Demonstration" && <>
        <circle cx="12" cy="12" r="10.5" />
        <path d="M8.5 6.5 18 13l-5.5.5-3 4.5z" />
      </>}
      {mode === "Eraser" && <path d="m4 16 11-11q1-1 2 0l4 4q1 1 0 2L12 20H6l-2-2q-1-1 0-2ZM10 10l6 6m-4 4h8" />}
    </svg>
  );
}

export default function CursorMenu({ active, settings }: { active: boolean; settings: CursorSettings }) {
  const { menuId, menu, trigger, open, setOpen, navigate } = useToolMenu(true);
  const { mode, showValues, select, toggleValues } = settings;

  return <>
    <Button variant="unstyled" type="button" ref={trigger} className="line-tools-trigger cursor-trigger"
      aria-label={mode + " · Cursor tools"} aria-expanded={open} aria-pressed={active}
      title={mode === "Demonstration" ? "Demonstration · Alt / Option + drag to highlight" : mode}
      popoverTarget={menuId}>
      <CursorIcon mode={mode} />
      <ChevronRight className="line-disclosure" />
    </Button>
    <div id={menuId} ref={menu} className="line-tools-menu cursor-menu" role="group"
      aria-label="Cursor tools" popover="auto" onKeyDown={navigate}
      onToggle={event => setOpen(event.newState === "open")}>
      {modes.map(item => (
        <Button variant="unstyled" key={item} type="button" aria-current={item === mode} data-mode={item}
          title={item === "Demonstration" ? "Alt / Option + drag to highlight" : undefined}
          onClick={() => {
            menu.current?.hidePopover();
            select(item);
          }}>
          <CursorIcon mode={item} />
          {item}
        </Button>
      ))}
      <Label inline>
        Values tooltip on long press
        <Switch checked={showValues} onCheckedChange={toggleValues} />
      </Label>
    </div>
  </>;
}
