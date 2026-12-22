import { useState, type ReactNode } from "react";
import { FolderMinus, FolderPlus, LockKeyhole, Pencil, Trash2, X } from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { useScripts } from "@/src/terminal/scripts/ScriptWorkspace";
import { isEditorTool } from "../constants/chartDrawings";
import { DEFAULT_MACD_INPUTS, INDICATORS, type IndicatorId } from "../constants/indicators";
import type { ChartSettings } from "../types/chart";
import type { ChartDrawing } from "../types/chartDrawings";
import { ChartIcon } from "./ChartControls";
import { MarkerPreview } from "./ChartMarkerMenu";
import LineToolIcon from "./LineToolIcon";
import "./ChartObjectTree.css";

type Props = {
  symbol: string;
  timeframe: string;
  drawings: ChartDrawing[];
  settings: ChartSettings;
  onSettingsChange: (settings: ChartSettings) => void;
  onSelect: (id: number) => void;
  onRemove: (id: number) => void;
  onClose: () => void;
};

function studyName(id: IndicatorId, settings: ChartSettings) {
  const study = INDICATORS[id];
  if ("crossPeriods" in study) return study.label + " (" + study.crossPeriods.join(", ") + ")";
  if (id === "macd") {
    const { fast, slow, signal } = settings.macdInputs ?? DEFAULT_MACD_INPUTS;
    return `MACD (${fast}, ${slow}, ${signal})`;
  }
  const period = settings.indicatorPeriods?.[id] ?? study.period;
  return period && id !== "fvg" ? study.label + " (" + period + ")" : study.label;
}

function ObjectRow({ icon, label, locked, onSelect, onRemove }: {
  icon: ReactNode;
  label: string;
  locked: boolean;
  onSelect?: () => void;
  onRemove: () => void;
}) {
  const content = <><span className="tree-icon">{icon}</span><span className="truncate">{label}</span></>;
  return (
    <div className="tree-row">
      {onSelect ? (
        <Button type="button" variant="unstyled" className="tree-label" title={label} onClick={onSelect}>
          {content}
        </Button>
      ) : <span className="tree-label" title={label}>{content}</span>}
      {locked ? <LockKeyhole className="tree-lock" size={15} aria-label="Locked" /> : (
        <Button type="button" variant="unstyled" className="tree-remove"
          title="Remove" aria-label={`Remove ${label} from chart`} onClick={onRemove}>
          <Trash2 size={16} />
        </Button>
      )}
    </div>
  );
}

export default function ChartObjectTree({ symbol, timeframe, settings, drawings, onSettingsChange, onSelect, onRemove, onClose }: Props) {
  const scripts = useScripts();
  const [grouped, setGrouped] = useState(false);
  const { indicators: indicatorsLocked, drawings: drawingsLocked } = scripts.chartLocks;
  const indicators = [
    ...settings.indicators.map(id => (
      <ObjectRow key={id} icon={<ChartIcon type="line" />} label={studyName(id, settings)}
        locked={indicatorsLocked} onRemove={() => onSettingsChange({
          ...settings,
          indicators: settings.indicators.filter(item => item !== id),
          hiddenIndicators: settings.hiddenIndicators?.filter(item => item !== id),
        })} />
    )),
    ...scripts.applied.map(({ id, definition }) => (
      <ObjectRow key={"script-" + id} icon={<ChartIcon type="line" />} label={definition.label}
        locked={indicatorsLocked} onRemove={() => scripts.remove(id)} />
    )),
    ...scripts.pineIndicators.map(({ custom_indicator_id: id }) => (
      <ObjectRow key={"pine-" + id} icon={<ChartIcon type="line" />}
        label={scripts.files.find(file => file.id === id || file.remoteId === id)?.name || "Pine indicator"}
        locked={indicatorsLocked} onRemove={() => scripts.remove(id)} />
    )),
  ];
  const layers = drawings.slice().reverse().map(({ id, tool, marker, text, locked }) => (
    <ObjectRow key={id} label={marker ? marker : text?.trim() || tool}
      icon={marker && text ? <MarkerPreview kind={marker} text={text} />
        : isEditorTool(tool) ? <LineToolIcon tool={tool} /> : <Pencil />}
      locked={drawingsLocked || !!locked}
      onSelect={!drawingsLocked && (marker || isEditorTool(tool)) ? () => onSelect(id) : undefined}
      onRemove={() => onRemove(id)} />
  ));

  function section(title: string, rows: ReactNode[]) {
    if (!rows.length) return null;
    return grouped ? (
      <details open>
        <summary>{title} ({rows.length})</summary>
        {rows}
      </details>
    ) : rows;
  }

  return (
    <aside className="chart-object-tree" role="dialog" aria-label="Object tree">
      <div className="tree-header">
        <h2 className="woxb-panel-title">Object tree</h2>
        <Button type="button" variant="unstyled" aria-pressed={grouped} aria-label="Group by type"
          title={grouped ? "Show flat list" : "Group by type"} onClick={() => setGrouped(!grouped)}
          disabled={!indicators.length && !layers.length}>
          {grouped ? <FolderMinus /> : <FolderPlus />}
        </Button>
        <Button type="button" variant="unstyled" aria-label="Close object tree" title="Close" autoFocus onClick={onClose}>
          <X />
        </Button>
      </div>
      <div className="tree-list">
        <div className="tree-row tree-symbol">
          <span className="tree-icon"><ChartIcon type={settings.type} /></span>
          <span className="truncate">{symbol} · {timeframe}</span>
        </div>
        {section("Indicators", indicators)}
        {section("Drawings", layers)}
        {!indicators.length && !layers.length && <p>No drawings or indicators</p>}
      </div>
    </aside>
  );
}
