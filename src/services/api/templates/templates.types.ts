import type { ChartSettingsRecord } from "../chart-settings/chart-settings.types";
import type { SavedChartDrawing } from "../drawings/drawings.types";
import type { ChartIndicator } from "../indicators/indicators.types";

export interface CreateTemplatePayload {
  name: string;
  settings: ChartSettingsRecord;
  drawings: SavedChartDrawing[];
  indicators: ChartIndicator[];
}

export type UpdateTemplatePayload = {
  [Field in keyof CreateTemplatePayload]: Pick<CreateTemplatePayload, Field> &
    Partial<CreateTemplatePayload>;
}[keyof CreateTemplatePayload];

export interface ChartTemplate extends CreateTemplatePayload {
  id: string;
  created_at: string;
  updated_at: string;
}
