import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { InitialTerminalData } from "@/src/services/api/initial.server";
import type { SuccessResponse } from "@/src/services/api/core/response";

export const InitialDataContext = createContext<{
  data?: InitialTerminalData;
  used: Set<keyof InitialTerminalData>;
} | null>(null);

// Consume each snapshot once, so retries and remounts fetch current data.
export function useInitialData<K extends keyof InitialTerminalData>(key: K) {
  const session = useContext(InitialDataContext);
  return useMemo(() => (): Promise<SuccessResponse<NonNullable<InitialTerminalData[K]>>> | undefined => {
    const data = session?.data?.[key];
    if (!session || data == null || session.used.has(key)) return;
    session.used.add(key);
    return Promise.resolve({ success: true, message: "", data });
  }, [session, key]);
}

export function useInitialChart(accountId?: string, symbolId?: string) {
  const session = useContext(InitialDataContext);
  const [chart] = useState(() => {
    const initial = session?.data?.chart;
    if (initial && !session?.used.has("chart") && initial.accountId === accountId && initial.symbolId === symbolId) {
      return initial;
    }
  });

  useEffect(() => {
    if (chart) session?.used.add("chart");
  }, [chart, session]);
  return chart;
}
