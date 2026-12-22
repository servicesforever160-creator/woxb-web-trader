import { GripVertical } from "lucide-react";
import { useRef } from "react";

export default function DrawingToolbarGrip() {
  const drag = useRef<{ x: number; y: number } | null>(null);
  return (
    <span className="line-editor-grip" title="Move toolbar"
      onPointerDown={event => {
        const rect = event.currentTarget.parentElement?.getBoundingClientRect();
        if (!rect || event.button !== 0 || !event.isPrimary) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      }}
      onPointerMove={event => {
        if (!drag.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
        const bar = event.currentTarget.parentElement;
        const bounds = bar?.parentElement?.getBoundingClientRect();
        if (!bar || !bounds) return;
        bar.style.setProperty("--editor-x", (event.clientX - bounds.left - drag.current.x) + "px");
        bar.style.setProperty("--editor-y", (event.clientY - bounds.top - drag.current.y) + "px");
      }}
      onLostPointerCapture={() => { drag.current = null; }}>
      <GripVertical />
    </span>
  );
}
