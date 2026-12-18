import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";

export function useToolMenu(alignToPlot = false) {
  const menuId = useId();
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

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
      const top = (alignToPlot ? button.closest(".chart-body") ?? button : button).getBoundingClientRect().top;
      panel.style.top = Math.max(rect.top, Math.min(top, rect.bottom - panel.offsetHeight)) + "px";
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
  }, [open, alignToPlot]);

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const rows = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[aria-current], [role="switch"]'));
    const index = rows.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === "Home" ? 0 : event.key === "End" ? rows.length - 1
      : (index + (event.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length;
    rows[next]?.focus();
  }

  return { menuId, menu, trigger, open, setOpen, navigate };
}
