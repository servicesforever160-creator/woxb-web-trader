import { useRef, useState } from "react";
import { Ellipsis, GripVertical, LayoutGrid, LockKeyhole, LockKeyholeOpen, Pencil, Plus, Trash2, Type } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/src/components/ui/popover";
import { DRAWING_BLUE, DRAWING_POINTS, isEditorTool, isPositionTool } from "../constants/chartDrawings";
import type { ChartDrawing, LineStyle } from "../types/chartDrawings";
import { GHOST } from "../utils/ghostFeed";
import PositionControls, { type DrawingPatch } from "./PositionControls";

type Props = {
  drawing: ChartDrawing;
  onChange: (patch: DrawingPatch) => void;
  onDuplicate: () => void;
  onRemove: () => void;
  onClose: () => void;
};

const templateKey = "woxb.chart.drawingStyle";

function readTemplate(): LineStyle | null {
  try {
    const saved = JSON.parse(localStorage.getItem(templateKey) ?? "null");
    return saved && typeof saved === "object" ? saved : null;
  } catch {
    return null;
  }
}

export default function LineToolEditor({ drawing, onChange, onRemove, onClose, onDuplicate }: Props) {
  const bar = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [template, setTemplate] = useState(readTemplate);
  const [saved, setSaved] = useState("");
  const { tool, style = {}, locked } = drawing;
  const compact = drawing.id < 0;
  if (!isEditorTool(tool)) return null;
  const regression = tool === "Regression Trend";
  const position = isPositionTool(tool);
  const update = (patch: LineStyle) => onChange({ style: { ...style, ...patch } });
  const ghost = drawing.ghost;
  const color = style.color ?? (ghost ? GHOST.guide : DRAWING_BLUE);
  const width = style.width ?? (ghost ? 1 : 2);
  const textColor = style.textColor ?? (position ? "#ffffff" : color);

  return (
    <div ref={bar} className="line-editor" data-compact={compact} data-position={position} role="group"
      aria-label={compact ? "Drawing template controls" : tool + " settings"}
      onKeyDown={event => {
        if (event.key === "Escape" && !event.currentTarget.contains(event.target as Node)) event.stopPropagation();
      }}>
      <span className="line-editor-grip" title="Move toolbar"
        onPointerDown={event => {
          const rect = bar.current?.getBoundingClientRect();
          if (!rect || event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { x: event.clientX - rect.left, y: event.clientY - rect.top };
        }}
        onPointerMove={event => {
          const element = bar.current;
          const bounds = element?.parentElement?.getBoundingClientRect();
          if (!drag.current || !element || !bounds) return;
          element.style.setProperty("--editor-x", (event.clientX - bounds.left - drag.current.x) + "px");
          element.style.setProperty("--editor-y", (event.clientY - bounds.top - drag.current.y) + "px");
        }}
        onLostPointerCapture={() => { drag.current = null; }}>
        <GripVertical />
      </span>
      <Popover>
        <PopoverTrigger aria-label="Drawing templates" title="Drawing templates" onClick={() => setSaved("")}>
          <LayoutGrid /><Plus className="editor-plus" />
        </PopoverTrigger>
        <PopoverContent className="line-editor-popover">
          <button type="button" onClick={() => {
            setTemplate(style);
            try {
              localStorage.setItem(templateKey, JSON.stringify(style));
              setSaved("Style saved");
            } catch {
              setSaved("Saved for this session");
            }
          }}>Save current style</button>
          <button type="button" disabled={locked || !template} onClick={() => template && onChange({ style: template })}>
            Apply saved style
          </button>
          <button type="button" disabled={locked} onClick={() => onChange({ style: {} })}>Reset style</button>
          {saved && <small role="status">{saved}</small>}
        </PopoverContent>
      </Popover>
      {!compact && <>
      {!position && <label title="Line color" className="editor-swatch">
        <Pencil /><i style={{ background: color }} />
        <input type="color" aria-label="Line color" disabled={locked} value={color}
          onChange={event => update({ color: event.target.value })} />
      </label>}
      <Popover>
        <PopoverTrigger aria-label="Drawing text" title="Drawing text" className="editor-swatch" disabled={locked}>
          <Type /><i style={{ background: textColor }} />
        </PopoverTrigger>
        <PopoverContent className="line-editor-popover">
          <input aria-label="Drawing label" type="text" maxLength={120} value={drawing.caption ?? ""}
            placeholder="Add text" onChange={event => onChange({ caption: event.target.value })} />
          <label>Text color<input type="color" value={textColor} onChange={event => update({ textColor: event.target.value })} /></label>
          <label>Text size<select value={style.textSize ?? (position ? 12 : 14)} onChange={event => update({ textSize: Number(event.target.value) })}>
            {[10, 11, 12, 14, 16, 20, 24, 32].map(n => <option key={n} value={n}>{n}px</option>)}
          </select></label>
        </PopoverContent>
      </Popover>
      {position ? <PositionControls drawing={drawing} onChange={onChange} /> : <>
      <label className="editor-thickness" title="Line width">
        <i style={{ borderTopWidth: width }} />{width}px
        <select aria-label="Line width" disabled={locked} value={width}
          onChange={event => update({ width: Number(event.target.value) })}>
          {[1, 2, 3, 4].map(value => <option key={value} value={value}>{value}px</option>)}
        </select>
      </label>
      <label title="Line style">
        <i style={{ borderTopStyle: style.dash ?? "solid", borderTopWidth: style.dash === "dotted" ? 2 : 1 }} />
        <select aria-label="Line style" disabled={locked} value={style.dash ?? "solid"}
          onChange={event => update({ dash: event.target.value as LineStyle["dash"] })}>
          <option value="solid">Solid</option>
          <option value="dashed">Dashed</option>
          <option value="dotted">Dotted</option>
        </select>
      </label>
      </>}
      <Popover>
        <PopoverTrigger aria-label="Drawing settings" title="Drawing settings" disabled={locked}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
            <path d="M6.5 2.5h11L23 12l-5.5 9.5h-11L1 12Z" />
            <circle cx="12" cy="12" r="4" />
          </svg>
        </PopoverTrigger>
        <PopoverContent className={ghost ? "line-editor-popover ghost-inputs" : "line-editor-popover"}>
          <strong>{tool}</strong>
          {ghost && <>
            <label>Avg HL (ticks)<input type="number" min={1} max={10000000}
              defaultValue={style.ghostRange ?? ghost.range}
              onChange={e => { if (e.target.validity.valid && e.target.value) update({ ghostRange: e.target.valueAsNumber }); }}
              onBlur={e => { e.target.value = String(style.ghostRange ?? ghost.range); }} /></label>
            <label>Variance (ticks)<input type="number" min={0} max={10000000}
              defaultValue={style.ghostVariance ?? ghost.variance}
              onChange={e => { if (e.target.validity.valid && e.target.value) update({ ghostVariance: e.target.valueAsNumber }); }}
              onBlur={e => { e.target.value = String(style.ghostVariance ?? ghost.variance); }} /></label>
            {([["ghostUp", "Up candles"], ["ghostDown", "Down candles"],
              ["ghostBorder", "Borders"], ["ghostWick", "Wicks"]] as const).map(([key, name]) => (
              <label key={key}>{name}<input type="color" value={style[key] ?? GHOST[key]}
                onChange={event => update({ [key]: event.target.value })} /></label>
            ))}
            <label>Opacity {style.ghostOpacity ?? GHOST.ghostOpacity}%
              <input type="range" aria-label="Candle opacity" min={0} max={100} value={style.ghostOpacity ?? GHOST.ghostOpacity}
                onChange={event => update({ ghostOpacity: event.target.valueAsNumber })} /></label>
          </>}
          {position && (
            <label>Always show stats<input type="checkbox" checked={!!style.alwaysShowStats}
              onChange={event => update({ alwaysShowStats: event.target.checked })} /></label>
          )}
          <label>{ghost ? "Highlight axes" : "Axis labels"}<input type="checkbox" checked={style.showCoordinates !== false}
            onChange={event => update({ showCoordinates: event.target.checked })} /></label>
          {tool === "Fixed Range Volume Profile" && (
            <label>Rows<select aria-label="Rows" value={style.profileRows ?? 24}
              onChange={event => update({ profileRows: Number(event.target.value) })}>
              {[12, 24, 36, 48, 64].map(n => <option key={n} value={n}>{n}</option>)}
            </select></label>
          )}
          {tool === "Bars Pattern" && (
            <>
              <label>Mirror vertically<input type="checkbox" checked={!!style.mirrored}
                onChange={event => update({ mirrored: event.target.checked })} /></label>
              <label>Flip horizontally<input type="checkbox" checked={!!style.flipped}
                onChange={event => update({ flipped: event.target.checked })} /></label>
            </>
          )}
          {(regression || DRAWING_POINTS[tool] === 3 || isPositionTool(tool) || tool.endsWith("Range")) && (
            <label>Background fill<input type="checkbox" checked={style.fill !== false}
              onChange={event => update({ fill: event.target.checked })} /></label>
          )}
          {regression && (
            <>
              <label>Standard deviations<select value={style.deviation ?? 2}
                onChange={event => update({ deviation: Number(event.target.value) })}>
                {[0.5, 1, 1.5, 2, 2.5, 3].map(value => <option key={value} value={value}>{value}σ</option>)}
              </select></label>
              <label>Pearson&apos;s R<input type="checkbox" checked={style.showCorrelation !== false}
                onChange={event => update({ showCorrelation: event.target.checked })} /></label>
            </>
          )}
        </PopoverContent>
      </Popover>
      <button type="button" aria-label={locked ? "Unlock drawing" : "Lock drawing"} aria-pressed={!!locked}
        title={locked ? "Unlock drawing" : "Lock drawing"} onClick={() => onChange({ locked: !locked })}>
        {locked ? <LockKeyhole /> : <LockKeyholeOpen />}
      </button>
      <button type="button" aria-label="Delete drawing" title="Delete drawing" disabled={locked} onClick={onRemove}><Trash2 /></button>
      <Popover key={drawing.id}>
        <PopoverTrigger aria-label="More drawing actions" title="More"><Ellipsis /></PopoverTrigger>
        <PopoverContent className="line-editor-popover">
          <button type="button" onClick={onDuplicate}>Duplicate drawing</button>
          <button type="button" onClick={onClose}>Close drawing settings</button>
        </PopoverContent>
      </Popover>
      </>}
    </div>
  );
}
