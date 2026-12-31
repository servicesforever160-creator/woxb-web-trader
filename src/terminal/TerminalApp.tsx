"use client";

import { useEffect, useMemo, useState } from "react";
import { getBrowserAccessToken } from "../services/api/core/client";
import { InitialDataContext } from "./initialData";
import type { InitialTerminalData } from "../services/api/initial.server";
import TerminalLayout from "./layout/TerminalLayout";
import TerminalLoading from "./TerminalLoading";
import type { AccountDetail } from "./topbar/types/account";

export default function TerminalApp({
  initial,
  accessToken,
  canRefresh = false,
  accountId,
  accountDetails,
}: {
  initial?: InitialTerminalData;
  accessToken?: string;
  canRefresh?: boolean;
  accountId?: string;
  accountDetails: AccountDetail[];
}) {
  const snapshots = useMemo(() => ({ data: initial, used: new Set<keyof InitialTerminalData>() }), [initial]);
  const [session, setSession] = useState<{ initialToken?: string; canRefresh: boolean; ready: boolean }>();

  useEffect(() => {
    let active = true;

    // Initialize storage before mounting the terminal's network effects.
    queueMicrotask(async () => {
      if (!active) return;

      try {
        if (accessToken) {
          sessionStorage.setItem("accessToken", accessToken);
        } else {
          sessionStorage.removeItem("accessToken");
        }

        if (canRefresh) await getBrowserAccessToken();
        if (active) setSession({ initialToken: accessToken, canRefresh, ready: true });
      } catch {
        if (active) setSession({ initialToken: accessToken, canRefresh, ready: false });
      }
    });

    return () => {
      active = false;
    };
  }, [accessToken, canRefresh]);

  if (!session || session.initialToken !== accessToken || session.canRefresh !== canRefresh) {
    return <TerminalLoading />;
  }
  if (!session.ready) {
    return <p role="alert">WebTrader could not initialize the session.</p>;
  }

  return (
    <InitialDataContext.Provider value={snapshots}>
      <TerminalLayout accountId={accountId} accountDetails={accountDetails} />
    </InitialDataContext.Provider>
  );
}
