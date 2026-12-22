import { Button } from "@/src/components/ui/button";
import { Label } from "@/src/components/ui/label";
import { Switch } from "@/src/components/ui/switch";
import { useEffect, useRef, useState } from "react";
import type { CSSProperties, MouseEventHandler } from "react";
import { ChevronRight, EyeOff, LockKeyhole, Pencil, ChartNoAxesCombined, Layers, Star } from "lucide-react";
import { ChevronIcon, MagnetIcon, ObjectTreeIcon } from "./ToolBarIcons";
import DrawingToolbarGrip from "./DrawingToolbarGrip";
import LineToolIcon from "./LineToolIcon";
import { isEditorTool } from "../constants/chartDrawings";
import { useChartPreference } from "../useChartStorage";
import { useToolMenu } from "./useToolMenu";
import { TOOL_GROUPS } from "../constants/chartToolbar";
import LineToolMenu, { isToolMenu, useFavoriteDrawingTools } from "./LineToolMenu";
import CursorMenu, { type CursorSettings } from "./CursorMenu";
import ChartMarkerMenu from "./ChartMarkerMenu";
import type { ChartMarker } from "../constants/chartMarkers";
import type { DrawingTool, MagnetStrength, ToolbarAction } from "../types/chartDrawings";

type ChartToolbarProps = {
  canZoomOut: boolean;
  cursor: CursorSettings;
  selectedDrawing?: DrawingTool;
  active: Partial<Record<ToolbarAction, boolean>>;
  objects: {
    removableCount: number;
    indicatorCount: number;
    indicatorsHidden: boolean;
    setIndicatorsHidden: (hidden: boolean) => void;
    removeIndicators: () => void;
  };
  signedIn: boolean;
  magnet: {
    strength: MagnetStrength;
    select: (strength: MagnetStrength) => void;
    snapIndicators: boolean;
    setSnapIndicators: (enabled: boolean) => void;
  };
  onAction: (action: ToolbarAction) => void;
  onMarker: (marker: ChartMarker) => void;
  onProjectionOpen: (open: boolean) => void;
};

function MagnetControl({ active, magnet, toggle }: {
  active: boolean; magnet: ChartToolbarProps["magnet"]; toggle: () => void;
}) {
  const { menuId, menu, trigger, open, setOpen, navigate } = useToolMenu();
  return <div className="drawing-control">
    <Button variant="unstyled" type="button" aria-label="Magnet Mode" aria-pressed={active}
      title={`${magnet.strength} Magnet · Hold Ctrl / ⌘ to temporarily toggle snapping`}
      onClick={toggle}>
      <MagnetIcon strong={magnet.strength === "Strong"} />
    </Button>
    <Button variant="unstyled" type="button" ref={trigger} aria-expanded={open}
      title="Magnet strength" aria-label="Magnet strength" popoverTarget={menuId}>
      <ChevronRight size={12} />
    </Button>
    <div id={menuId} ref={menu} className="line-tools-menu cursor-menu magnet-menu" role="group"
      aria-label="Magnet strength" popover="auto" onKeyDown={navigate}
      onToggle={event => setOpen(event.newState === "open")}>
      {(["Weak", "Strong"] as const).map(item => (
        <Button variant="unstyled" type="button" key={item} aria-current={magnet.strength === item}
          title={item === "Strong" ? "Snap to the nearest candle price at any distance" : "Snap only near a candle price"}
          onClick={() => {
            menu.current?.hidePopover();
            magnet.select(item);
          }}>
          <MagnetIcon strong={item === "Strong"} />
          {item} magnet
        </Button>
      ))}
      <Label inline>
        Snap to indicators
        <Switch aria-label="Snap to indicators" checked={magnet.snapIndicators} onCheckedChange={magnet.setSnapIndicators} />
      </Label>
    </div>
  </div>;
}

function LockControl({ icon, active, onAction }: Pick<ChartToolbarProps, "active" | "onAction"> & {
  icon: React.ReactNode;
}) {
  const { menuId, menu, trigger, open, setOpen, navigate } = useToolMenu();
  const drawings = !!active["Lock all drawings"];
  const indicators = !!active["Lock indicators"];
  const choices = [
    { action: "Lock all drawings", name: "drawings", locked: drawings },
    { action: "Lock indicators", name: "indicators", locked: indicators },
    { action: "Lock all", name: "all", locked: drawings && indicators },
  ] as const;

  return <div className="drawing-control">
    <Button variant="unstyled" type="button" aria-pressed={drawings} aria-label="Lock all drawings"
      title={drawings ? "Unlock drawings" : "Lock drawings"}
      onClick={() => onAction("Lock all drawings")}>
      {drawings ? <LockKeyhole size={21} strokeWidth={1.3} /> : icon}
    </Button>
    <Button variant="unstyled" type="button" ref={trigger} aria-expanded={open}
      data-locked={indicators} title={indicators ? "Lock options · Indicators locked" : "Lock options"}
      aria-label="Lock options" popoverTarget={menuId}>
      <ChevronRight size={12} />
    </Button>
    <div id={menuId} ref={menu} className="line-tools-menu cursor-menu object-menu lock-menu"
      role="group" aria-label="Drawing and indicator locks" popover="auto" onKeyDown={navigate}
      onToggle={event => setOpen(event.newState === "open")}>
      {choices.map(({ action, name, locked }) => (
        <Button key={action} variant="unstyled" type="button" className="line-tool-option"
          onClick={() => {
            menu.current?.hidePopover();
            onAction(action);
          }}>
          {locked ? "Unlock" : "Lock"} {name}
        </Button>
      ))}
    </div>
  </div>;
}

function ObjectControl({ remove, icon, active, objects, onAction }: Pick<ChartToolbarProps, "active" | "objects" | "onAction"> & {
  remove: boolean; icon: React.ReactNode;
}) {
  const { menuId, menu, trigger, open, setOpen, navigate } = useToolMenu();
  const { removableCount, indicatorCount, indicatorsHidden, setIndicatorsHidden, removeIndicators } = objects;
  const drawingsHidden = !!active["Hide all drawings"];
  const bothHidden = drawingsHidden && indicatorsHidden;
  const canRemoveIndicators = indicatorCount > 0 && !active["Lock indicators"];
  const toggleDrawings = () => onAction("Hide all drawings");
  const removeDrawings = () => onAction("Remove drawings");
  const choices = remove ? [
    { icon: Pencil, label: `Remove ${removableCount} drawing${removableCount === 1 ? "" : "s"}`, disabled: !removableCount, run: removeDrawings },
    { icon: ChartNoAxesCombined, label: `Remove ${indicatorCount} indicator${indicatorCount === 1 ? "" : "s"}`, disabled: !canRemoveIndicators, run: removeIndicators },
    { icon: Layers, label: "Remove drawings and indicators", disabled: !removableCount || !canRemoveIndicators,
      run: () => { removeDrawings(); removeIndicators(); } },
  ] : [
    { icon: Pencil, label: drawingsHidden ? "Show drawings" : "Hide drawings", disabled: false, run: toggleDrawings },
    { icon: ChartNoAxesCombined, label: indicatorsHidden ? "Show indicators" : "Hide indicators",
      disabled: !indicatorCount && !indicatorsHidden, run: () => setIndicatorsHidden(!indicatorsHidden) },
    { icon: Layers, label: bothHidden ? "Show drawings and indicators" : "Hide drawings and indicators",
      disabled: !indicatorCount && !indicatorsHidden, run: () => {
        if (drawingsHidden === bothHidden) toggleDrawings();
        setIndicatorsHidden(!bothHidden);
      } },
  ];
  const title = remove ? "Remove drawings or indicators" : "Visibility options";
  const restore = drawingsHidden || indicatorsHidden;
  return <div className="drawing-control">
    {!remove && <Button variant="unstyled" type="button" className="drawing-visibility"
      aria-label={restore ? "Show hidden items" : "Hide all drawings"} aria-pressed={restore}
      title={restore ? "Show hidden items" : "Hide all drawings"}
      onClick={() => {
        if (drawingsHidden || !indicatorsHidden) toggleDrawings();
        if (indicatorsHidden) setIndicatorsHidden(false);
      }}>
      {restore ? <EyeOff size={21} strokeWidth={1.3} /> : icon}
    </Button>}
    <Button variant="unstyled" type="button" ref={trigger} aria-expanded={open}
      title={title} aria-label={remove ? "Remove drawings" : title} popoverTarget={menuId}>
      {remove ? icon : <ChevronRight size={12} />}
    </Button>
    <div id={menuId} ref={menu} className="line-tools-menu cursor-menu object-menu" role="group"
      aria-label={title} popover="auto" onKeyDown={navigate}
      onToggle={event => setOpen(event.newState === "open")}>
      {choices.map(({ icon: Icon, label, disabled, run }) => (
        <Button key={label} type="button" variant="unstyled" disabled={disabled} className="line-tool-option"
          onClick={() => { menu.current?.hidePopover(); run(); }}>
          <Icon strokeWidth={1.35} />{label}
        </Button>
      ))}
    </div>
  </div>;
}

export default function ChartToolbar({ cursor, active, magnet, selectedDrawing, objects, signedIn, canZoomOut, onAction, onMarker, onProjectionOpen }: ChartToolbarProps) {
  const favoriteTools = useFavoriteDrawingTools(signedIn);
  const favorites = favoriteTools.items.filter(isEditorTool);
  const [favoriteBar, setFavoriteBar] = useChartPreference("woxb.chart.favoriteToolbar", "auto");
  const showFavorites = favoriteBar === "on" || (favoriteBar === "auto" && favorites.length > 0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollUp, setCanScrollUp] = useState(false);
  const [canScrollDown, setCanScrollDown] = useState(false);

  const updateScrollButtons = () => {
    const toolbar = scrollRef.current;
    if (!toolbar) return;

    // Measure against the full palette so the arrows don't create their own overflow.
    const overflow = toolbar.scrollHeight > (toolbar.parentElement?.clientHeight ?? toolbar.clientHeight) + 1;
    setCanScrollUp(overflow && toolbar.scrollTop > 1);
    setCanScrollDown(
      overflow && toolbar.scrollTop + toolbar.clientHeight < toolbar.scrollHeight - 1,
    );
  };

  useEffect(() => {
    const toolbar = scrollRef.current;
    if (!toolbar) return;

    updateScrollButtons();
    toolbar.addEventListener("scroll", updateScrollButtons, { passive: true });

    const resizeObserver = new ResizeObserver(updateScrollButtons);
    resizeObserver.observe(toolbar);

    return () => {
      toolbar.removeEventListener("scroll", updateScrollButtons);
      resizeObserver.disconnect();
    };
  }, [canZoomOut]);

  const scrollBy = (amount: number) => {
    scrollRef.current?.scrollBy({ top: amount, behavior: "smooth" });
  };

  const showArrows = canScrollUp || canScrollDown;
  const scrollableTools = (
    <div className="chart-palette relative flex min-h-0 shrink-0 flex-col overflow-hidden">
      {showArrows && <ScrollButton direction="up" disabled={!canScrollUp} onClick={() => scrollBy(-150)} />}
      <div
        ref={scrollRef}
        className="chart-tool-scroll flex flex-col flex-1 min-h-0 overflow-y-auto scroll-smooth"
      >
        {TOOL_GROUPS.map((group, gi) => (
          <div key={gi} className="chart-tool-group flex flex-col items-center">
            {group.items.filter(({ label }) => label !== "Zoom Out" || canZoomOut).map(({ icon, label }) => label === "Cross" ? (
              <CursorMenu key={label} active={!!active.Cross} settings={cursor} />
            ) : label === "Icon" ? (
              <ChartMarkerMenu key={label} icon={icon} active={!!active.Icon} onSelect={onMarker} />
            ) : label === "Magnet Mode" ? (
              <MagnetControl key={label} active={!!active[label]} magnet={magnet} toggle={() => onAction(label)} />
            ) : label === "Lock all drawings" ? (
              <LockControl key={label} icon={icon} active={active} onAction={onAction} />
            ) : label === "Hide all drawings" || label === "Remove drawings" ? (
              <ObjectControl key={label} remove={label === "Remove drawings"} icon={icon}
                active={active} objects={objects} onAction={onAction} />
            ) : isToolMenu(label) ? (
              <LineToolMenu key={label} initial={label} selectedDrawing={selectedDrawing}
                onOpenChange={label === "Long Position" ? onProjectionOpen : undefined}
                active={active} onSelect={onAction} favoriteTools={favoriteTools} />
            ) : (
              <Button variant="unstyled"
                key={label}
                type="button"
                title={label === "Measure" ? "Measure · Shift + click or drag"
                  : label === "Zoom Out" ? "Zoom Out · Click on the chart"
                  : label === "Zoom In" ? "Zoom In · Drag to select an area" : label}
                aria-label={label}
                aria-pressed={active[label]}
                data-drawing-toggle={label === "Keep drawing" || undefined}
                onClick={() => onAction(label)}
                className={`
                  tool-bar-icons flex w-9 items-center justify-center
                  [&>svg]:!h-[26px] [&>svg]:!w-[26px] transition disabled:opacity-40
                  ${active[label] ? "text-[var(--terminal-primary)]" : "text-[var(--terminal-muted-text)] hover:text-[var(--terminal-text)] hover:bg-[var(--terminal-muted)]"}
                `}
              >
                {icon}
              </Button>
            ))}
          </div>
        ))}
        <div className="drawing-dock">
          <Button variant="unstyled" type="button" className="favorites-toggle"
            aria-label="Favorite drawing tools" aria-pressed={showFavorites}
            title={showFavorites ? "Hide favorite drawing tools" : "Show favorite drawing tools"}
            onClick={() => setFavoriteBar(showFavorites ? "off" : "on")}>
            <Star size={23} strokeWidth={1.35} />
          </Button>
          <Button variant="unstyled" type="button" aria-label="Show Object Tree"
            aria-pressed={!!active["Show Object Tree"]}
            title={active["Show Object Tree"] ? "Hide Object Tree" : "Show Object Tree"}
            onClick={() => onAction("Show Object Tree")}>
            <ObjectTreeIcon />
          </Button>
        </div>
      </div>

      {showArrows && <ScrollButton direction="down" disabled={!canScrollDown} onClick={() => scrollBy(150)} />}
    </div>
  );

  return (
    <>
      {scrollableTools}
      <div className="favorite-tools-area" hidden={!showFavorites}>
        <div className="line-editor favorite-drawing-tools" role="group" aria-label="Favorites toolbar"
          style={{ "--favorite-width": (favorites.length ? 24 + favorites.length * 36 : 310) + "px" } as CSSProperties}>
          <DrawingToolbarGrip />
          <div className="favorite-tools-list">
            {favorites.length ? favorites.map(tool => (
              <Button key={tool} variant="unstyled" type="button" title={tool}
                aria-label={tool} aria-pressed={!!active[tool]} onClick={() => onAction(tool)}>
                <LineToolIcon tool={tool} />
              </Button>
            )) : favoriteTools.error ? (
              <Button variant="unstyled" type="button" title={favoriteTools.error} onClick={favoriteTools.retry}>
                Retry loading favorites
              </Button>
            ) : (
              <span>{favoriteTools.ready ? "Star a tool in a drawing menu to add it here." : "Loading favorites…"}</span>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
type ScrollButtonProps = {
  direction: "up" | "down";
  disabled: boolean;
  onClick: MouseEventHandler<HTMLButtonElement>;
};

function ScrollButton({ direction, disabled, onClick }: ScrollButtonProps) {
  return (
    <Button variant="unstyled" type="button" disabled={disabled}
      title={`Scroll tools ${direction}`}
      aria-label={`Scroll tools ${direction}`}
      onClick={onClick}
      className="flex h-5 w-full shrink-0 items-center justify-center bg-[var(--terminal-muted)] text-[var(--terminal-muted-text)] hover:text-[var(--terminal-text)] disabled:opacity-40"
    >
      <ChevronIcon direction={direction} />
    </Button>
  );
}
