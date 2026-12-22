import type { EditorTool } from "@/src/components/trading-view/constants/chartDrawings";
import type { ChartDrawing } from "@/src/components/trading-view/types/chartDrawings";
import type { Timeframe } from "@/src/components/trading-view/types/chart";

export type SavedChartDrawing = Omit<ChartDrawing, "selected" | "activeAnchor" | "editingText">;

export interface SaveChartDrawingsPayload {
  revision: number;
  schema_version: 1;
  drawings: SavedChartDrawing[];
}

export interface ChartDrawingsRecord extends SaveChartDrawingsPayload {
  account_id: string;
  symbol_id: string;
  timeframe: Timeframe;
  updated_at: string | null;
}

export interface SaveFavoriteDrawingToolsPayload {
  revision: number;
  favorite_drawing_tools: EditorTool[];
}

export interface FavoriteDrawingToolsRecord extends SaveFavoriteDrawingToolsPayload {
  updated_at: string | null;
}
