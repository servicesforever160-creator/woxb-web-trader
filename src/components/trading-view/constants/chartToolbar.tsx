import type { ReactNode } from "react";
import {
  BrushIcon,
  CrossIcon,
  FibIcon,
  HideAllIcon,
  KeepDrawingIcon,
  LockIcon,
  LongPositionIcon,
  MagnetIcon,
  MeasureIcon,
  ObjectTreeIcon,
  PatternIcon,
  SmileyIcon,
  TextIcon,
  TrashIcon,
  TrendLineIcon,
  ZoomInIcon,
} from "../components/ToolBarIcons";
import type { ToolbarAction } from "../types/chartDrawings";

type ToolbarItem = {
  icon: ReactNode;
  label: ToolbarAction;
};

export const TOOL_GROUPS: { items: ToolbarItem[] }[] = [
  {
    items: [
      { icon: <CrossIcon />, label: "Cross" },
      { icon: <TrendLineIcon />, label: "Trend Line" },
      { icon: <FibIcon />, label: "Fib Retracement" },
      { icon: <PatternIcon />, label: "XABCD Pattern" },
      { icon: <LongPositionIcon />, label: "Long Position" },
      { icon: <BrushIcon />, label: "Brush" },
      { icon: <TextIcon />, label: "Text" },
      { icon: <SmileyIcon />, label: "Icon" },
    ],
  },
  {
    items: [
      { icon: <MeasureIcon />, label: "Measure" },
      { icon: <ZoomInIcon />, label: "Zoom In" },
    ],
  },
  {
    items: [
      { icon: <MagnetIcon />, label: "Magnet Mode" },
      { icon: <KeepDrawingIcon />, label: "Keep drawing" },
      { icon: <LockIcon />, label: "Lock all drawings" },
      { icon: <HideAllIcon />, label: "Hide all drawings" },
    ],
  },
  {
    items: [{ icon: <TrashIcon />, label: "Remove drawings" }],
  },
  {
    items: [{ icon: <ObjectTreeIcon />, label: "Show Object Tree" }],
  },
];
