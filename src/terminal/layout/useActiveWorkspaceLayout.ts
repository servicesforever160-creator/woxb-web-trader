import { useEffect, useEffectEvent, useRef, useState } from "react";
import { updateWebTraderSettings } from "@/src/services/api/settings/update-web-trader-settings.api";
import type { WebTraderSettings } from "@/src/services/api/settings/settings.types";
import { fromWorkspacePreference, isLayout, toWorkspacePreference, type WorkspaceLayout } from "./workspaceLayouts";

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

type Options = {
  accountId?: string;
  layout: WorkspaceLayout;
  settings?: WebTraderSettings;
  settingsError: string;
  apply: (layout: WorkspaceLayout) => void;
};

export function useActiveWorkspaceLayout({ accountId, layout, settings, settingsError, apply }: Options) {
  const key = "woxb.active-layout.v1:" + (accountId ?? "guest");
  const preferences = JSON.stringify(activePreferences(layout));
  const snapshot = JSON.stringify(layout);
  const [initialPreferences] = useState(preferences);
  const [initialSnapshot] = useState(snapshot);
  const [stored] = useState(() => readActiveLayout(key));
  const [ready, setReady] = useState(false);
  const [confirmed, setConfirmed] = useState<string>();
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

  const restore = useEffectEvent(() => {
    const server = settings?.id ? settings.settings : undefined;
    const serverLayout = server && {
      ...fromWorkspacePreference(server, window.innerWidth, stored?.layout),
      order: server.showOrderPanel,
    };
    const initial = stored?.pending ? stored.layout : serverLayout ?? stored?.layout;

    // A change made while settings were loading takes precedence over the initial snapshot.
    if (initial && snapshot === initialSnapshot) apply(initial);

    const baseline = serverLayout ?? (!stored?.pending ? stored?.layout : undefined);
    if (baseline) {
      setConfirmed(JSON.stringify(activePreferences(baseline)));
    } else if (!stored?.pending) {
      setConfirmed(initialPreferences);
    }
    setReady(true);
  });

  const pending = Boolean(accountId && (saving || preferences !== confirmed));
  const browserSnapshot = JSON.stringify({ layout, pending });

  useEffect(() => {
    if (ready || (accountId && !settings && !settingsError)) return;

    // Wait for the resizable panels to finish mounting before restoring their sizes.
    const frame = window.requestAnimationFrame(() => restore());
    return () => window.cancelAnimationFrame(frame);
  }, [ready, accountId, settings, settingsError]);

  useEffect(() => {
    if (!ready) return;

    try {
      localStorage.setItem(key, browserSnapshot);
    } catch {
      // API-backed settings can still be saved when browser storage is unavailable.
    }
  }, [browserSnapshot, key, ready]);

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
    if (!accountId || !ready || saving || preferences === confirmed || preferences === failed) return;

    const timer = window.setTimeout(() => void save(preferences), SAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [accountId, confirmed, failed, preferences, ready, saving]);

  return ready;
}
