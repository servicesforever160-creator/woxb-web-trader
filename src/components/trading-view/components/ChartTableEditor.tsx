import { useRef, type CSSProperties, type PointerEvent, type RefObject } from "react";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Table, TableCell, TableRow } from "@/src/components/ui/table";
import type { ChartDrawing } from "../types/chartDrawings";
import { chartTextStyle, tableStyle, type TableCorner, type TableBox } from "../utils/annotations";

type TableDrag = {
  id: number;
  startX: number;
  startY: number;
  box: TableBox;
  corner: TableCorner | "move";
};

type Props = {
  drawing: ChartDrawing;
  dark: boolean;
  editing: boolean;
  container: RefObject<HTMLDivElement | null>;
  focused: RefObject<HTMLInputElement | null>;
  initialCell: number;
  onChange: (cells: string[][]) => void;
  onDrag: (drag: Pick<TableDrag, "corner" | "box">, dx: number, dy: number) => void;
  onFinish: (cancel: boolean) => void;
};

const corners = [
  ["nw", "top left"], ["ne", "top right"], ["sw", "bottom left"], ["se", "bottom right"],
] as const;

export default function ChartTableEditor({ drawing, dark, editing, container, focused, initialCell, onChange, onDrag, onFinish }: Props) {
  const drag = useRef<TableDrag | null>(null);
  const { cells } = drawing;
  if (!cells) return null;
  const { textColor, textSize } = chartTextStyle(drawing, dark);
  const { color, tableBackground } = tableStyle(drawing, dark);
  const colors = {
    "--table-border": color, "--table-fill": tableBackground,
    color: textColor, fontSize: textSize,
  } as CSSProperties;

  function currentBox() {
    const element = container.current;
    if (!element) return;
    return { x: Number(element.dataset.x), y: Number(element.dataset.y), w: element.offsetWidth, h: element.offsetHeight };
  }

  function start(event: PointerEvent<HTMLElement>, corner: TableDrag["corner"]) {
    const box = currentBox();
    if (!box || event.button !== 0 || !event.isPrimary) return;
    if (corner !== "move") event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      id: event.pointerId, corner, startX: event.clientX, startY: event.clientY,
      box,
    };
  }

  return (
    <div ref={container} className="chart-table-editor" style={colors}
      onPointerMove={event => {
        const active = drag.current;
        if (!active || active.id !== event.pointerId) return;
        const dx = event.clientX - active.startX, dy = event.clientY - active.startY;
        if (active.corner !== "move" || Math.hypot(dx, dy) > 3) onDrag(active, dx, dy);
      }}
      onLostPointerCapture={() => { drag.current = null; }}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.nativeEvent.isComposing) return;
        const corner = (event.target as HTMLElement).dataset.corner as TableCorner | undefined;
        if (corner && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
          event.preventDefault();
          const step = event.shiftKey ? 10 : 1;
          const dx = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
          const dy = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
          const box = currentBox();
          if (box) onDrag({ corner, box }, dx, dy);
        } else if (event.key === "Escape" || event.key === "Enter") {
          event.preventDefault();
          onFinish(event.key === "Escape");
        }
      }}>
      {editing && <Table aria-label="Chart table">
        <tbody>
          {cells.map((row, i) => (
            <TableRow key={i} style={{ height: 100 / cells.length + "%" }}>
              {row.map((value, j) => (
                <TableCell key={j}>
                  <Input embedded type="text" value={value} maxLength={48} spellCheck={false}
                    autoFocus={i * row.length + j === initialCell} autoComplete="off"
                    aria-label={"Row " + (i + 1) + " column " + (j + 1)}
                    onPointerDown={event => { if (!value) start(event, "move"); }}
                    onFocus={event => { focused.current = event.currentTarget; }}
                    onChange={event => {
                      const next = cells.slice();
                      next[i] = row.slice();
                      next[i][j] = event.target.value;
                      onChange(next);
                    }} />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </tbody>
      </Table>}
      {corners.map(([corner, name]) => (
        <Button key={corner} variant="unstyled" type="button" className="table-corner" data-corner={corner}
          title="Drag or use arrow keys to resize" aria-label={"Resize table " + name} onPointerDown={event => start(event, corner)} />
      ))}
    </div>
  );
}
