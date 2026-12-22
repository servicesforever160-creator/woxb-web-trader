import { OptionSelect } from "@/src/components/ui/option-select";
import { Slider } from "@/src/components/ui/data-table/number-slider";
import { SelectionCheckbox } from "@/src/components/ui/data-table/selection-checkbox";
import { Label } from "@/src/components/ui/label";
import { Input } from "@/src/components/ui/input";
import { Button } from "@/src/components/ui/button";
import { useRef, useState } from "react";
import { Anchor, Ellipsis, PaintBucket, GripVertical, LayoutGrid, LockKeyhole, LockKeyholeOpen, Pencil, Plus, Trash2, Type } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/src/components/ui/popover";
import { priceRatios } from "../utils/fibGannDrawings";
import { annotationLink, chartTextStyle, isInlineAnnotation, resizeTable, tableStyle, textSizes } from "../utils/annotations";
import { shapeFill, shapeWidth } from "../utils/shapeDrawings";
import { usesPatternBadges } from "../utils/patternDrawings";
import { defaultDrawingColor, DRAWING_POINTS, isAnnotationTool, isShapeTool, isPatternTool, isCycleTool, isWaveTool, isFibGannTool, isEditorTool, isPositionTool } from "../constants/chartDrawings";
import type { ChartDrawing, LineStyle } from "../types/chartDrawings";
import { GHOST } from "../utils/ghostFeed";
import { markerSize, MAX_MARKER_SIZE, MIN_MARKER_SIZE } from "../utils/markerDrawing";
import PositionControls, { type DrawingPatch } from "./PositionControls";

type Props = {
  drawing: ChartDrawing;
  patternText: string;
  onChange: (patch: DrawingPatch & Pick<ChartDrawing, "cells" | "tableCellSize">) => void;
  dark: boolean;
  onToggleAnchor: () => void;
  onEditAnnotation: () => void;
  onDuplicate: () => void;
  onRemove: () => void;
  onClose: () => void;
};

function SettingsIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
      <path d="M6.5 2.5h11L23 12l-5.5 9.5h-11L1 12Z" />
      <circle cx="12" cy="12" r="4" />
    </svg>
  );
}

function readTemplate(templateKey: string): LineStyle | null {
  try {
    const saved = JSON.parse(localStorage.getItem(templateKey) ?? "null");
    return saved && typeof saved === "object" ? saved : null;
  } catch {
    return null;
  }
}

export default function LineToolEditor({ drawing, patternText, dark, onToggleAnchor, onEditAnnotation, onChange, onRemove, onClose, onDuplicate }: Props) {
  const bar = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const templateKey = drawing.marker ? "woxb.chart.markerStyle" : "woxb.chart.drawingStyle";
  const [template, setTemplate] = useState(() => readTemplate(templateKey));
  const [saved, setSaved] = useState("");
  const { tool, style = {}, locked } = drawing;
  const compact = drawing.id < 0;
  const annotation = isAnnotationTool(tool);
  const text = isInlineAnnotation(tool);
  const table = tool === "Table" ? drawing.cells : undefined;
  const ink = chartTextStyle(drawing, dark);
  const tableColors = tableStyle(drawing, dark);
  const url = drawing.url && annotationLink(tool, drawing.url);
  if (!isEditorTool(tool) && !drawing.marker) return null;
  const fib = isFibGannTool(tool);
  const pattern = isPatternTool(tool);
  const wave = isWaveTool(tool);
  const cycle = isCycleTool(tool);
  const shape = pattern && !wave && !cycle;
  const square = tool === "Gann Square" || tool === "Gann Square Fixed";
  const ratios = priceRatios(tool);
  const hiddenLevels = Array.isArray(style.hiddenLevels) ? style.hiddenLevels : [];
  const regression = tool === "Regression Trend";
  const position = isPositionTool(tool);
  const update = (patch: LineStyle) => onChange({ style: { ...style, ...patch } });
  const ghost = drawing.ghost;
  const color = style.color ?? (ghost ? GHOST.guide : defaultDrawingColor(tool));
  const geometric = isShapeTool(tool);
  const width = style.width ?? (geometric ? shapeWidth(tool) : ghost || fib ? 1 : 2);
  const fixedMark = tool === "Arrow mark up" || tool === "Arrow mark down";
  const textColor = style.textColor ?? (position || (pattern && usesPatternBadges(tool)) ? "#ffffff" : pattern && !style.color ? patternText : color);

  return (
    <div ref={bar} className="line-editor" data-marker={!!drawing.marker} data-compact={compact} data-position={position} data-annotation={annotation} data-text={text} data-table={!!table} role="group"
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
      {annotation && !text ? <>
        <Button variant="unstyled" type="button" title="Edit annotation" aria-label="Edit annotation"
          disabled={locked} onClick={onEditAnnotation}><Pencil /></Button>
        {url && <a className="annotation-link" href={url} target="_blank" rel="noopener noreferrer">Open {tool}</a>}
      </> : <>
      <Popover>
        <PopoverTrigger aria-label="Drawing templates" title="Drawing templates" onClick={() => setSaved("")}>
          <LayoutGrid /><Plus className="editor-plus" />
        </PopoverTrigger>
        <PopoverContent className="line-editor-popover">
          <Button variant="unstyled" type="button" onClick={() => {
            const current = drawing.marker ? { markerSize: markerSize(drawing) }
              : text ? { ...style, ...ink, ...(table ? tableColors : {}) } : style;
            setTemplate(current);
            try {
              localStorage.setItem(templateKey, JSON.stringify(current));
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
      {drawing.marker ? (
        <Popover key={drawing.id}>
          <PopoverTrigger aria-label="Marker settings" title="Marker settings" disabled={locked}>
            <SettingsIcon />
          </PopoverTrigger>
          <PopoverContent className="line-editor-popover">
            <Label inline>Size {markerSize(drawing)}px
              <Slider label="Marker size" value={markerSize(drawing)} min={MIN_MARKER_SIZE} max={MAX_MARKER_SIZE}
                step={1} onChange={markerSize => update({ markerSize })} />
            </Label>
            <Button variant="unstyled" type="button" onClick={() => update({ markerSize: undefined })}>Reset size</Button>
          </PopoverContent>
        </Popover>
      ) : text ? <>
        {table && <>
          <Button variant="unstyled" type="button" aria-label="Add column" title="Add column"
            disabled={locked || table[0].length >= 6}
            onClick={() => onChange({ cells: resizeTable(table, table.length, table[0].length + 1) })}>
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" aria-hidden="true">
              <path d="M3.5 2v16M8 10.5h11M13.5 5v11" />
            </svg>
          </Button>
          <Button variant="unstyled" type="button" aria-label="Add row" title="Add row"
            disabled={locked || table.length >= 10}
            onClick={() => onChange({ cells: resizeTable(table, table.length + 1, table[0].length) })}>
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" aria-hidden="true">
              <path d="M2 2.5h16M5 12.5h11M10.5 7v11" />
            </svg>
          </Button>
          <Label inline title="Border color" className="editor-swatch">
            <Pencil /><i style={{ background: tableColors.color }} />
            <Input embedded type="color" aria-label="Border color" disabled={locked} value={tableColors.color}
              onChange={event => update({ color: event.target.value })} />
          </Label>
          <Label inline title="Background color" className="editor-swatch">
            <PaintBucket /><i style={{ background: tableColors.tableBackground }} />
            <Input embedded type="color" aria-label="Background color" disabled={locked} value={tableColors.tableBackground}
              onChange={event => update({ tableBackground: event.target.value })} />
          </Label>
        </>}
        <Label inline title="Text color" className="editor-swatch">
          <Type /><i style={{ background: ink.textColor }} />
          <Input embedded type="color" aria-label="Text color" disabled={locked} value={ink.textColor}
            onChange={event => update({ textColor: event.target.value })} />
        </Label>
        {table ? (
          <Popover>
            <PopoverTrigger title="Table settings" aria-label="Table settings" disabled={locked}>
              <SettingsIcon />
            </PopoverTrigger>
            <PopoverContent className="line-editor-popover">
              <strong>Table settings</strong>
              <Label inline>Rows<OptionSelect label="Rows" value={table.length} options={[1,2,3,4,5,6,7,8,9,10]}
                onChange={rows => onChange({ cells: resizeTable(table, rows, table[0].length) })} /></Label>
              <Label inline>Columns<OptionSelect label="Columns" value={table[0].length} options={[1,2,3,4,5,6]}
                onChange={cols => onChange({ cells: resizeTable(table, table.length, cols) })} /></Label>
              <Label inline>Text size<OptionSelect label="Text size" value={ink.textSize} options={textSizes}
                format={size => size + "px"} onChange={textSize => update({ textSize })} /></Label>
              <Button variant="unstyled" type="button" onClick={() => onChange({ tableCellSize: undefined })}>Reset cell size</Button>
            </PopoverContent>
          </Popover>
        ) : <>
          <OptionSelect label="Text size" disabled={locked} value={ink.textSize} options={textSizes}
            className="border-0 bg-transparent p-0 text-[13px] dark:bg-transparent [&>svg]:hidden"
            onChange={textSize => update({ textSize })} />
          <Button variant="unstyled" type="button" aria-label={tool + " settings"} title={tool + " settings"}
            disabled={locked} onClick={onEditAnnotation}><SettingsIcon /></Button>
        </>}
      </> : !compact && <>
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
          <Label inline>Text size<OptionSelect label="Text size" value={style.textSize ?? (position || pattern ? 12 : 14)}
            options={[10, 11, 12, 14, 16, 20, 24, 32]} format={n => n + "px"} onChange={textSize => update({ textSize })} /></Label>
        </PopoverContent>
      </Popover>
      {position ? <PositionControls drawing={drawing} onChange={onChange} /> : !fixedMark && <>
      <Label inline className="editor-thickness" title="Line width">
        <i style={{ borderTopWidth: Math.min(width, 6) }} />{width}px
        <OptionSelect label="Line width" disabled={locked} value={width} options={tool === "Highlighter" ? [8, 12, 16, 24, 32] : [1, 2, 3, 4]}
          format={n => n + "px"} onChange={width => update({ width })} />
      </Label>
      {tool !== "Arrow marker" && <Label inline title="Line style">
        <i style={{ borderTopStyle: style.dash ?? "solid", borderTopWidth: style.dash === "dotted" ? 2 : 1 }} />
        <OptionSelect label="Line style" disabled={locked} value={style.dash ?? "solid"}
          options={["solid", "dashed", "dotted"] as const} format={dash => dash[0].toUpperCase() + dash.slice(1)}
          onChange={dash => update({ dash })} />
      </Label>}
      </>}
      <Popover>
        <PopoverTrigger aria-label="Drawing settings" title="Drawing settings" disabled={locked}>
          <SettingsIcon />
        </PopoverTrigger>
        <PopoverContent className={ghost ? "line-editor-popover ghost-inputs" : fib ? "line-editor-popover fib-inputs" : "line-editor-popover"}>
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
          {pattern && !cycle && (
            <Label inline>Point labels<SelectionCheckbox checked={style.showPointLabels !== false}
              onCheckedChange={showPointLabels => update({ showPointLabels })} /></Label>
          )}
          {wave && <>
            <Label inline>Show origin<SelectionCheckbox checked={style.showWaveOrigin !== false}
              onCheckedChange={showWaveOrigin => update({ showWaveOrigin })} /></Label>
            <Label inline>Notation<OptionSelect label="Wave notation" value={style.waveNotation ?? "Parentheses"}
              options={["Plain", "Parentheses", "Brackets"] as const} onChange={waveNotation => update({ waveNotation })} /></Label>
          </>}
          {(shape || tool === "Elliott Triangle Wave (ABCDE)") && (
            <Label inline>{tool === "Head and Shoulders" ? "Neckline" : "Guide lines"}
              <SelectionCheckbox checked={style.showGuides !== false} onCheckedChange={showGuides => update({ showGuides })} /></Label>
          )}
          {shape && tool !== "Head and Shoulders" && tool !== "Triangle Pattern" && (
            <Label inline>Price ratios<SelectionCheckbox checked={style.showRatios !== false}
              onCheckedChange={showRatios => update({ showRatios })} /></Label>
          )}
          {cycle && (
            <Label inline>Extend left<SelectionCheckbox checked={style.extendLeft ?? (tool !== "Cyclic Lines")}
              onCheckedChange={extendLeft => update({ extendLeft })} /></Label>
          )}
          {tool === "Time Cycles" && <>
            <Label inline>Reverse arcs<SelectionCheckbox checked={!!style.reversed}
              onCheckedChange={reversed => update({ reversed })} /></Label>
            <Label inline>Vertical lines<SelectionCheckbox checked={!!style.cycleLines}
              onCheckedChange={cycleLines => update({ cycleLines })} /></Label>
          </>}
          {fib && tool !== "Fib Spiral" && (
            <Label inline>Level labels<SelectionCheckbox checked={style.showLevels !== false}
              onCheckedChange={showLevels => update({ showLevels })} /></Label>
          )}
          {(ratios.length > 0 || tool === "Fib Spiral" || square || tool === "Gann Box") && (
            <Label inline>{tool === "Fib Spiral" ? "Counterclockwise" : "Reverse"}<SelectionCheckbox checked={!!style.reversed}
              onCheckedChange={reversed => update({ reversed })} /></Label>
          )}
          {ratios.length > 0 && <>
            <Label inline>Extend right<SelectionCheckbox checked={!!style.extendRight}
              onCheckedChange={extendRight => update({ extendRight })} /></Label>
            <details>
              <summary>Fibonacci levels</summary>
              <div className="fib-levels">
                {ratios.map(level => <Label inline key={level}>{level}
                  <SelectionCheckbox checked={!hiddenLevels.includes(level)}
                    onCheckedChange={visible => update({ hiddenLevels: visible
                      ? hiddenLevels.filter(item => item !== level) : [...hiddenLevels, level] })} />
                </Label>)}
              </div>
            </details>
          </>}
          {tool === "Fib Speed Resistance Arcs" && (
            <Label inline>Full circles<SelectionCheckbox checked={!!style.fullCircles}
              onCheckedChange={fullCircles => update({ fullCircles })} /></Label>
          )}
          {square && <>
            <Label inline>Fans<SelectionCheckbox checked={style.showFans !== false}
              onCheckedChange={showFans => update({ showFans })} /></Label>
            <Label inline>Arcs<SelectionCheckbox checked={style.showArcs !== false}
              onCheckedChange={showArcs => update({ showArcs })} /></Label>
          </>}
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
          {(geometric ? shapeFill(tool) && (tool !== "Polyline" || drawing.closed) : (fib && tool !== "Fib Spiral") || shape || (cycle && tool !== "Sine Line") || regression || DRAWING_POINTS[tool] === 3 || isPositionTool(tool) || tool.endsWith("Range")) && (
            <Label inline>Background fill<SelectionCheckbox checked={style.fill ?? (!cycle && tool !== "ABCD Pattern")}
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
      </>}
      </>}
      {!compact && <>
      <Button variant="unstyled" type="button" aria-label={locked ? "Unlock drawing" : "Lock drawing"} aria-pressed={!!locked}
        title={locked ? "Unlock drawing" : "Lock drawing"} onClick={() => onChange({ locked: !locked })}>
        {locked ? <LockKeyhole /> : <LockKeyholeOpen />}
      </Button>
      {text && <Button variant="unstyled" type="button" aria-label={"Anchor " + tool.toLowerCase() + " to screen"} aria-pressed={!!drawing.screenAnchor}
        title={drawing.screenAnchor ? "Attach label to chart" : "Anchor label to screen"}
        disabled={locked} onClick={onToggleAnchor}><Anchor /></Button>}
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
