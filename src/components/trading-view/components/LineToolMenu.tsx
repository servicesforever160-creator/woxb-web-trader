import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from "react";
import { ChevronRight, Star } from "lucide-react";
import { isLineTool, isProjectionTool, LINE_GROUPS, PROJECTION_GROUPS, LINE_SHORTCUTS, type EditorTool } from "../constants/chartDrawings";
import LineToolIcon from "./LineToolIcon";
import "./LineToolMenu.css";

function readFavorites(favoritesKey: string, projection: boolean): EditorTool[] {
  try {
    const saved = JSON.parse(localStorage.getItem(favoritesKey) ?? "[]");
    return Array.isArray(saved) ? saved.filter(projection ? isProjectionTool : isLineTool) : [];
  } catch {
    return [];
  }
}

type Props = {
  active: boolean;
  projection: boolean;
  onOpenChange?: (open: boolean) => void;
  onSelect: (tool: EditorTool) => void;
};

export default function LineToolMenu({ active, projection, onOpenChange, onSelect }: Props) {
  const name = projection ? "Projection and measurement tools" : "Line tools";
  const groups = projection ? PROJECTION_GROUPS : LINE_GROUPS;
  const favoritesKey = projection ? "woxb.chart.favoriteProjections" : "woxb.chart.favoriteLines";
  const menuId = useId();
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<EditorTool>(projection ? "Long Position" : "Trend Line");
  const [favorites, setFavorites] = useState(() => readFavorites(favoritesKey, projection));

  function choose(tool: EditorTool) {
    menu.current?.hidePopover();
    setSelected(tool);
    onSelect(tool);
  }

  function toggleFavorite(tool: EditorTool) {
    const next = favorites.includes(tool) ? favorites.filter(item => item !== tool) : [...favorites, tool];
    setFavorites(next);
    try {
      localStorage.setItem(favoritesKey, JSON.stringify(next));
    } catch {
      // Keep favorites available in this chart when storage is disabled.
    }
  }

  // The top layer escapes both the scrolling tool rail and the resizable chart panels.
  useLayoutEffect(() => {
    const panel = menu.current;
    const button = trigger.current;
    const chart = button?.closest(".chart-container");
    if (!open || !panel || !button || !chart) return;

    const position = () => {
      const rect = chart.getBoundingClientRect();
      const left = button.getBoundingClientRect().right;
      panel.style.left = Math.min(left, Math.max(0, window.innerWidth - panel.offsetWidth)) + "px";
      panel.style.maxHeight = rect.height + "px";
      panel.style.top = Math.max(rect.top, Math.min(button.getBoundingClientRect().top, rect.bottom - panel.offsetHeight)) + "px";
    };

    position();
    const current = panel.querySelector<HTMLButtonElement>('[aria-current="true"]');
    current?.focus({ preventScroll: true });
    current?.scrollIntoView({ block: "nearest" });
    const observer = new ResizeObserver(position);
    observer.observe(chart);
    observer.observe(panel);
    window.addEventListener("resize", position);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", position);
    };
  }, [open]);

  const shortcut = useEffectEvent((event: KeyboardEvent) => {
    if (!event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || event.defaultPrevented
      || event.repeat || event.isComposing
      || document.querySelector('[aria-modal="true"], dialog[open]')
      || (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable], [role="textbox"]'))) return;
    const tool = Object.keys(LINE_SHORTCUTS).filter(isLineTool)
      .find(item => LINE_SHORTCUTS[item] === event.key.toUpperCase());
    if (tool) {
      event.preventDefault();
      choose(tool);
    }
  });

  useEffect(() => {
    if (projection) return;
    const onKeyDown = (event: KeyboardEvent) => shortcut(event);
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [projection]);

  return (
    <>
      <button
        ref={trigger}
        className="line-tools-trigger"
        type="button"
        title={selected + " · " + name}
        aria-label={selected + " · " + name}
        aria-pressed={active}
        aria-expanded={open}
        popoverTarget={menuId}
      >
        <LineToolIcon tool={selected} />
        <ChevronRight className="line-disclosure" />
      </button>
      <div
        ref={menu}
        id={menuId}
        className="line-tools-menu"
        popover="auto"
        role="group"
        aria-label={name}
        data-projection={projection}
        onToggle={event => {
          const next = event.newState === "open";
          setOpen(next);
          onOpenChange?.(next);
        }}
        onKeyDown={event => {
          if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
          event.preventDefault();
          const rows = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>(".line-tool-option"));
          const index = rows.indexOf(document.activeElement as HTMLButtonElement);
          const next = event.key === "Home" ? 0 : event.key === "End" ? rows.length - 1
            : (index + (event.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length;
          rows[next]?.focus();
        }}
      >
        {favorites.length > 0 && (
          <div className="line-tool-favorites" role="group" aria-label={"Favorite " + name.toLowerCase()}>
            {favorites.map(tool => (
              <button key={tool} type="button" aria-label={"Use favorite " + tool} title={tool} onClick={() => choose(tool)}>
                <LineToolIcon tool={tool} />
              </button>
            ))}
          </div>
        )}
        {groups.map(({ title, tools }) => (
          <div key={title} className="line-tool-group" role="group" aria-label={title}>
            <div className="line-tool-heading">{title}</div>
            {tools.map(tool => {
              const favorite = favorites.includes(tool);
              const key = LINE_SHORTCUTS[tool];
              return (
                <div key={tool} className="line-tool-row">
                  <button
                    type="button"
                    className="line-tool-option"
                    aria-label={tool}
                    aria-keyshortcuts={key && "Alt+" + key}
                    aria-current={selected === tool}
                    onClick={() => choose(tool)}
                  >
                    <LineToolIcon tool={tool} />
                    {tool}
                    {key && <kbd>Alt + {key}</kbd>}
                  </button>
                  <button
                    type="button"
                    className="line-tool-star"
                    aria-label={"Favorite " + tool}
                    title={favorite ? "Remove from favorites" : "Add to favorites"}
                    aria-pressed={favorite}
                    onClick={() => toggleFavorite(tool)}
                  >
                    <Star size={16} strokeWidth={1.5} fill={favorite ? "currentColor" : "none"} />
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </>
  );
}
