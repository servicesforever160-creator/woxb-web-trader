import type { IndicatorId } from "@/src/components/trading-view/constants/indicators";

export type BuiltinChartIndicator = {
  kind: "builtin";
  indicator_id: IndicatorId;
  hidden: boolean;
  inputs?: Record<string, string | number | boolean | null>;
};

export type CustomChartIndicator = {
  kind: "custom";
  custom_indicator_id: string;
  hidden: boolean;
  source_language: "indie" | "pine";
  source: string;
  source_revision_id?: string;
};

export type ChartIndicator = BuiltinChartIndicator | CustomChartIndicator;

export interface SaveAppliedIndicatorsPayload {
  revision: number;
  schema_version: 1;
  indicators: ChartIndicator[];
}

export interface AppliedIndicatorsRecord extends SaveAppliedIndicatorsPayload {
  account_id: string;
  symbol_id: string;
  updated_at: string | null;
}
