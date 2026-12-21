import type { CandlestickData, UTCTimestamp } from "lightweight-charts";
import type { Candle } from "@/src/types/market";
import type { CHART_TYPES, TIMEFRAMES } from "../constants/chart";
import type { IndicatorId } from "../constants/indicators";
import type { MacdInputs } from "./indicators";

export type ChartSettings = {
  type: keyof typeof CHART_TYPES;
  indicators: IndicatorId[];
  indicatorPeriods?: Partial<Record<IndicatorId, number>>;
  macdInputs?: MacdInputs;
  hiddenIndicators?: IndicatorId[];
};

export type Timeframe = keyof typeof TIMEFRAMES;

export type ChartHistory = { candles: Candle[] } | { error: string };

export type ChartCandle = CandlestickData<UTCTimestamp> & { volume: number };

export type LiveCandle = Candle & { lastTick: number; tickCount: number };
