import { useEffect, useEffectEvent, useRef, useState } from "react";
import { updateWebTraderSettings } from "@/src/services/api/settings/update-web-trader-settings.api";
import type { WebTraderSettings } from "@/src/services/api/settings/settings.types";
import { fromWorkspacePreference, isLayout, presetLayout, toWorkspacePreference, type WorkspaceLayout } from "./workspaceLayouts";

const SAVE_DELAY_MS = 400;

type StoredLayout = { layout: WorkspaceLayout; pending: boolean };

function readActiveLayout(key: string): StoredLayout | undefined {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null");
    if (saved && typeof saved.pending === "boolean" && isLayout(saved.layout)) return saved;
  } catch {
    // Storage can be unavailable or contain an older layout.
  }
}

function activePreferences(layout: WorkspaceLayout) {
  return { ...toWorkspacePreference(layout), showOrderPanel: layout.order };
}

export function initialWorkspace(accountId?: string, settings?: WebTraderSettings) {
  const stored = readActiveLayout("woxb.active-layout.v1:" + (accountId ?? "guest"));
  const server = settings?.id ? settings.settings : undefined;
  const remote = server && {
    ...fromWorkspacePreference(server, window.innerWidth, stored?.layout),
    order: server.showOrderPanel,
  };
  const layout = stored?.pending ? stored.layout : remote ?? stored?.layout ?? presetLayout("Default", window.innerWidth);
  const baseline = remote ?? (stored?.pending ? undefined : layout);
  return { layout, confirmed: baseline && JSON.stringify(activePreferences(baseline)) };
}

export function useActiveWorkspaceLayout(accountId: string | undefined, layout: WorkspaceLayout, baseline?: string) {
  const key = "woxb.active-layout.v1:" + (accountId ?? "guest");
  const preferences = JSON.stringify(activePreferences(layout));
  const [confirmed, setConfirmed] = useState(baseline);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string>();
  const session = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    session.current = controller;

    function retry() {
      setFailed(undefined);
    }

    window.addEventListener("online", retry);
    return () => {
      window.removeEventListener("online", retry);
      controller.abort();
    };
  }, [accountId]);

  const pending = Boolean(accountId && (saving || preferences !== confirmed));
  const browserSnapshot = JSON.stringify({ layout, pending });

  useEffect(() => {
    try {
      localStorage.setItem(key, browserSnapshot);
    } catch {
      // API-backed settings can still be saved when browser storage is unavailable.
    }
  }, [browserSnapshot, key]);

  const save = useEffectEvent(async (requested: string) => {
    const signal = session.current?.signal;
    if (!signal || signal.aborted) return;

    setSaving(true);
    try {
      const next = JSON.parse(requested) as ReturnType<typeof activePreferences>;
      const result = await updateWebTraderSettings(next, signal);
      if (signal.aborted) return;

      if (result.success) {
        setConfirmed(requested);
        setFailed(undefined);
      } else {
        setFailed(requested);
      }
    } finally {
      if (!signal.aborted) setSaving(false);
    }
  });

  useEffect(() => {
    if (!accountId || saving || preferences === confirmed || preferences === failed) return;

    const timer = window.setTimeout(() => void save(preferences), SAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [accountId, confirmed, failed, preferences, saving]);

}
