import { OptionSelect } from "@/src/components/ui/option-select";
import { Slider } from "@/src/components/ui/data-table/number-slider";
import { SelectionCheckbox } from "@/src/components/ui/data-table/selection-checkbox";
import { Label } from "@/src/components/ui/label";
import { Input } from "@/src/components/ui/input";
import { Button } from "@/src/components/ui/button";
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
          <Button variant="unstyled" type="button" onClick={() => {
            setTemplate(style);
            try {
              localStorage.setItem(templateKey, JSON.stringify(style));
              setSaved("Style saved");
            } catch {
              setSaved("Saved for this session");
            }
          }}>Save current style</Button>
          <Button variant="unstyled" type="button" disabled={locked || !template} onClick={() => template && onChange({ style: template })}>
            Apply saved style
          </Button>
          <Button variant="unstyled" type="button" disabled={locked} onClick={() => onChange({ style: {} })}>Reset style</Button>
          {saved && <small role="status">{saved}</small>}
        </PopoverContent>
      </Popover>
      {!compact && <>
      {!position && <Label inline title="Line color" className="editor-swatch">
        <Pencil /><i style={{ background: color }} />
        <Input embedded type="color" aria-label="Line color" disabled={locked} value={color}
          onChange={event => update({ color: event.target.value })} />
      </Label>}
      <Popover>
        <PopoverTrigger aria-label="Drawing text" title="Drawing text" className="editor-swatch" disabled={locked}>
          <Type /><i style={{ background: textColor }} />
        </PopoverTrigger>
        <PopoverContent className="line-editor-popover">
          <Input embedded aria-label="Drawing label" type="text" maxLength={120} value={drawing.caption ?? ""}
            placeholder="Add text" onChange={event => onChange({ caption: event.target.value })} />
          <Label inline>Text color<Input embedded type="color" value={textColor} onChange={event => update({ textColor: event.target.value })} /></Label>
          <Label inline>Text size<OptionSelect label="Text size" value={style.textSize ?? (position ? 12 : 14)}
            options={[10, 11, 12, 14, 16, 20, 24, 32]} format={n => n + "px"} onChange={textSize => update({ textSize })} /></Label>
        </PopoverContent>
      </Popover>
      {position ? <PositionControls drawing={drawing} onChange={onChange} /> : <>
      <Label inline className="editor-thickness" title="Line width">
        <i style={{ borderTopWidth: width }} />{width}px
        <OptionSelect label="Line width" disabled={locked} value={width} options={[1, 2, 3, 4]}
          format={n => n + "px"} onChange={width => update({ width })} />
      </Label>
      <Label inline title="Line style">
        <i style={{ borderTopStyle: style.dash ?? "solid", borderTopWidth: style.dash === "dotted" ? 2 : 1 }} />
        <OptionSelect label="Line style" disabled={locked} value={style.dash ?? "solid"}
          options={["solid", "dashed", "dotted"] as const} format={dash => dash[0].toUpperCase() + dash.slice(1)}
          onChange={dash => update({ dash })} />
      </Label>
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
            <Label inline>Avg HL (ticks)<Input embedded type="number" min={1} max={10000000}
              defaultValue={style.ghostRange ?? ghost.range}
              onChange={e => { if (e.target.validity.valid && e.target.value) update({ ghostRange: e.target.valueAsNumber }); }}
              onBlur={e => { e.target.value = String(style.ghostRange ?? ghost.range); }} /></Label>
            <Label inline>Variance (ticks)<Input embedded type="number" min={0} max={10000000}
              defaultValue={style.ghostVariance ?? ghost.variance}
              onChange={e => { if (e.target.validity.valid && e.target.value) update({ ghostVariance: e.target.valueAsNumber }); }}
              onBlur={e => { e.target.value = String(style.ghostVariance ?? ghost.variance); }} /></Label>
            {([["ghostUp", "Up candles"], ["ghostDown", "Down candles"],
              ["ghostBorder", "Borders"], ["ghostWick", "Wicks"]] as const).map(([key, name]) => (
              <Label inline key={key}>{name}<Input embedded type="color" value={style[key] ?? GHOST[key]}
                onChange={event => update({ [key]: event.target.value })} /></Label>
            ))}
            <Label inline>Opacity {style.ghostOpacity ?? GHOST.ghostOpacity}%
              <Slider label="Candle opacity" min={0} max={100} step={1} value={style.ghostOpacity ?? GHOST.ghostOpacity}
                onChange={ghostOpacity => update({ ghostOpacity })} /></Label>
          </>}
          {position && (
            <Label inline>Always show stats<SelectionCheckbox checked={!!style.alwaysShowStats}
              onCheckedChange={alwaysShowStats => update({ alwaysShowStats })} /></Label>
          )}
          <Label inline>{ghost ? "Highlight axes" : "Axis labels"}<SelectionCheckbox checked={style.showCoordinates !== false}
            onCheckedChange={showCoordinates => update({ showCoordinates })} /></Label>
          {tool === "Fixed Range Volume Profile" && (
            <Label inline>Rows<OptionSelect label="Rows" value={style.profileRows ?? 24}
              options={[12, 24, 36, 48, 64]} onChange={profileRows => update({ profileRows })} /></Label>
          )}
          {tool === "Bars Pattern" && (
            <>
              <Label inline>Mirror vertically<SelectionCheckbox checked={!!style.mirrored}
                onCheckedChange={mirrored => update({ mirrored })} /></Label>
              <Label inline>Flip horizontally<SelectionCheckbox checked={!!style.flipped}
                onCheckedChange={flipped => update({ flipped })} /></Label>
            </>
          )}
          {(regression || DRAWING_POINTS[tool] === 3 || isPositionTool(tool) || tool.endsWith("Range")) && (
            <Label inline>Background fill<SelectionCheckbox checked={style.fill !== false}
              onCheckedChange={fill => update({ fill })} /></Label>
          )}
          {regression && (
            <>
              <Label inline>Standard deviations<OptionSelect label="Standard deviations" value={style.deviation ?? 2}
                options={[0.5, 1, 1.5, 2, 2.5, 3]} format={n => n + "\u03c3"} onChange={deviation => update({ deviation })} /></Label>
              <Label inline>Pearson&apos;s R<SelectionCheckbox checked={style.showCorrelation !== false}
                onCheckedChange={showCorrelation => update({ showCorrelation })} /></Label>
            </>
          )}
        </PopoverContent>
      </Popover>
      <Button variant="unstyled" type="button" aria-label={locked ? "Unlock drawing" : "Lock drawing"} aria-pressed={!!locked}
        title={locked ? "Unlock drawing" : "Lock drawing"} onClick={() => onChange({ locked: !locked })}>
        {locked ? <LockKeyhole /> : <LockKeyholeOpen />}
      </Button>
      <Button variant="unstyled" type="button" aria-label="Delete drawing" title="Delete drawing" disabled={locked} onClick={onRemove}><Trash2 /></Button>
      <Popover key={drawing.id}>
        <PopoverTrigger aria-label="More drawing actions" title="More"><Ellipsis /></PopoverTrigger>
        <PopoverContent className="line-editor-popover">
          <Button variant="unstyled" type="button" onClick={onDuplicate}>Duplicate drawing</Button>
          <Button variant="unstyled" type="button" onClick={onClose}>Close drawing settings</Button>
        </PopoverContent>
      </Popover>
      </>}
    </div>
  );
}
