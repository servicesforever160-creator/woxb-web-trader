import { ChevronRight, Clock, X } from "lucide-react";
import { memo, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "@/src/components/ui/button";
import { markerGroups, markerTabs, type ChartMarker, type MarkerTab } from "../constants/chartMarkers";
import { useToolMenu } from "./useToolMenu";
import { loadMarkerArtwork, type MarkerArtwork } from "../utils/markerArtwork";
import "./ChartMarkerMenu.css";

const recentKey = (kind: MarkerTab) => "woxb.chart.recent." + kind;

function readRecent(kind: MarkerTab): string[] {
  try {
    const items = JSON.parse(localStorage.getItem(recentKey(kind)) ?? "[]");
    if (Array.isArray(items)) {
      return items.slice(0, 18).filter(value => markerGroups[kind].some(group => group.items.includes(value)));
    }
  } catch { /* Storage is optional. */ }
  return [];
}

function navigate(event: KeyboardEvent<HTMLDivElement>) {
  if (event.key === "Escape") {
    event.stopPropagation();
    return;
  }
  const target = event.target;
  if (!(target instanceof HTMLButtonElement)) return;
  const area = target.closest<HTMLElement>("[data-columns]");
  if (!area) return;
  const buttons = Array.from(area.querySelectorAll("button"));
  const index = buttons.indexOf(target);
  const columns = Number(area.dataset.columns);
  const next = event.key === "ArrowRight" ? index + 1 : event.key === "ArrowLeft" ? index - 1
    : event.key === "ArrowDown" ? index + columns : event.key === "ArrowUp" ? index - columns
    : event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : undefined;
  if (next === undefined) return;
  event.preventDefault();
  buttons[Math.max(0, Math.min(buttons.length - 1, next))]?.focus();
}

type MarkerMenuProps = { active: boolean; icon: ReactNode; onSelect: (marker: ChartMarker) => void };

function useMarkerArtwork(kind: MarkerTab) {
  const [artwork, setArtwork] = useState<MarkerArtwork>();
  useEffect(() => {
    if (kind === "Icons") return;
    let mounted = true;
    loadMarkerArtwork().then(images => { if (mounted) setArtwork(images); });
    return () => { mounted = false; };
  }, [kind]);
  return kind === "Icons" ? null : artwork;
}

function glyph(text: string, artwork: MarkerArtwork | null | undefined) {
  const url = artwork?.get(text);
  return <span className="marker-glyph" style={url ? { backgroundImage: `url("${url}")` } : undefined}>
    {url || artwork === undefined ? null : text}
  </span>;
}

export function MarkerPreview({ kind, text }: ChartMarker) {
  const artwork = useMarkerArtwork(kind);
  return <span role="img" aria-label={text}>{glyph(text, artwork)}</span>;
}

// Keep the symbol buttons stable across live price updates.
const MarkerGrid = memo(function MarkerGrid({ items, focusable, artwork }: {
  items: string[]; focusable: boolean; artwork: MarkerArtwork | null | undefined;
}) {
  return <div className="marker-grid">
    {items.map((text, i) => (
      <button type="button" key={text} value={text} aria-label={text} tabIndex={focusable && i === 0 ? 0 : -1}>
        {glyph(text, artwork)}
      </button>
    ))}
  </div>;
});

function PickerBody({ kind, onSelect }: { kind: MarkerTab; onSelect: MarkerMenuProps["onSelect"] }) {
  const list = useRef<HTMLDivElement>(null);
  const [recent] = useState(() => readRecent(kind));
  const [active, setActive] = useState(0);
  const artwork = useMarkerArtwork(kind);
  const groups = [{ label: "Recently used", icon: Clock, items: recent }, ...markerGroups[kind]];
  const columns = kind === "Stickers" ? 5 : 9;
  const focusGroup = !recent.length && !active ? 1 : active;

  function choose(text: string) {
    try {
      localStorage.setItem(recentKey(kind), JSON.stringify([text, ...recent.filter(item => item !== text)].slice(0, 18)));
    } catch { /* Drawing still works with browser storage disabled. */ }
    onSelect({ kind, text });
  }

  return <>
    <div className="marker-categories" role="group" aria-label={kind + " categories"} data-columns={groups.length}>
      {groups.map(({ label, icon: Icon }, index) => (
        <button key={label} type="button" aria-label={label} title={label} aria-current={active === index}
          onClick={() => {
            const container = list.current;
            if (container) container.scrollTop = (container.children[index] as HTMLElement).offsetTop;
          }}>
          <Icon size={21} strokeWidth={1.4} aria-hidden />
        </button>
      ))}
    </div>
    <div className="marker-list" ref={list} data-columns={columns} data-kind={kind}
      onClick={event => {
        const choice = event.target instanceof Element && event.target.closest("button");
        if (choice) choose(choice.value);
      }}
      onScroll={({ currentTarget }) => {
        const sections = Array.from(currentTarget.querySelectorAll("section"));
        setActive(sections.findLastIndex(section => section.offsetTop <= currentTarget.scrollTop + 1));
      }}>
      {groups.map(({ label, items }, index) => (
        <section key={label} aria-label={label}>
          <h3>{label}</h3>
          {!items.length && <p>No recent {kind.toLowerCase()}</p>}
          <MarkerGrid items={items} focusable={index === focusGroup} artwork={artwork} />
        </section>
      ))}
    </div>
  </>;
}

export default function ChartMarkerMenu({ active, icon, onSelect }: MarkerMenuProps) {
  const { menuId, menu, trigger, open, setOpen } = useToolMenu(false, true);
  const [kind, setKind] = useState<MarkerTab>("Emojis");

  return <>
    <Button type="button" variant="unstyled" ref={trigger} className="line-tools-trigger"
      title="Emojis, stickers and icons" aria-label="Emojis, stickers and icons" aria-pressed={active}
      aria-expanded={open} popoverTarget={menuId}>
      {icon}
      <ChevronRight className="line-disclosure" />
    </Button>
    <div id={menuId} ref={menu} className="line-tools-menu chart-marker-menu" popover="auto"
      role="group" aria-label="Chart markers" onKeyDown={navigate} onToggle={event => setOpen(event.newState === "open")}>
      {open && <PickerBody key={kind} kind={kind} onSelect={marker => {
        menu.current?.hidePopover();
        onSelect(marker);
      }} />}
      <div className="marker-tabs" role="group" aria-label="Marker type" data-columns={markerTabs.length}>
        {markerTabs.map(tab => <button type="button" key={tab} aria-pressed={kind === tab} onClick={() => setKind(tab)}>{tab}</button>)}
        <button type="button" className="marker-close" aria-label="Close marker picker" popoverTarget={menuId} popoverTargetAction="hide">
          <X size={17} aria-hidden />
        </button>
      </div>
    </div>
  </>;
}
