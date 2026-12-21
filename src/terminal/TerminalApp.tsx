"use client";

import { useEffect, useState } from "react";
import { getBrowserAccessToken } from "../services/api/core/client";
import TerminalLayout from "./layout/TerminalLayout";
import type { AccountDetail } from "./topbar/accountDetails";

export default function TerminalApp({
  accessToken,
  canRefresh = false,
  accountId,
  accountDetails,
}: {
  accessToken?: string;
  canRefresh?: boolean;
  accountId?: string;
  accountDetails: AccountDetail[];
}) {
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

  if (!session || session.initialToken !== accessToken || session.canRefresh !== canRefresh) return null;
  if (!session.ready) {
    return <p role="alert">WebTrader could not initialize the session.</p>;
  }

  return <TerminalLayout accountId={accountId} accountDetails={accountDetails} />;
}
