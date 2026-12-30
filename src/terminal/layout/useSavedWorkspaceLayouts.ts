import { InitialDataContext } from "@/src/terminal/initialData";
import { useContext, useEffect, useRef, useState } from "react";
import { getWebTraderSettings } from "@/src/services/api/settings/get-web-trader-settings.api";
import { updateWebTraderSettings } from "@/src/services/api/settings/update-web-trader-settings.api";
import type { WebTraderSavedLayout, WebTraderSettings } from "@/src/services/api/settings/settings.types";
import {
  fromSavedLayoutPreference,
  readLayouts,
  toSavedLayoutPreference,
  type SavedLayout,
  type WorkspaceLayout,
} from "./workspaceLayouts";

type BrowserLayouts = {
  layouts: SavedLayout[];
  legacy: boolean;
};

function readBrowserLayouts(key: string, cacheKey: string): BrowserLayouts {
  try {
    if (localStorage.getItem(cacheKey) !== null) {
      return { layouts: readLayouts(cacheKey), legacy: false };
    }
  } catch {
    // Browser storage may be blocked independently of the API.
  }

  return { layouts: readLayouts(key), legacy: true };
}

function mergeLayouts(remote: WebTraderSavedLayout[] | undefined, browser: BrowserLayouts) {
  if (!remote) return browser.layouts;

  const localByName = new Map(browser.layouts.map(({ name, layout }) => [name.toLowerCase(), layout]));
  const merged = remote.map((item) => {
    const name = item.name.toLowerCase();
    const local = localByName.get(name);
    localByName.delete(name);
    return fromSavedLayoutPreference(item, window.innerWidth, local);
  });

  if (browser.legacy) {
    return [...merged, ...browser.layouts.filter(({ name }) => localByName.has(name.toLowerCase()))];
  }

  return merged;
}

async function fetchSettings(signal: AbortSignal) {
  const result = await getWebTraderSettings(signal);
  if (!result.success) throw new Error(result.message);

  return result.data;
}

function requireSavedLayouts(settings: WebTraderSettings) {
  const layouts = settings?.settings?.savedLayouts;
  if (!Array.isArray(layouts)) throw new Error("The saved layouts response is incomplete.");
  return layouts;
}

export function useSavedWorkspaceLayouts(accountId?: string) {
  const initialLayout = useContext(InitialDataContext)?.data?.settings;
  const key = "woxb.layouts.v1:" + (accountId ?? "guest");
  const cacheKey = "woxb.layouts.v2:" + accountId;
  const [browser, setBrowser] = useState<BrowserLayouts>(() => accountId
    ? readBrowserLayouts(key, cacheKey)
    : { layouts: readLayouts(key), legacy: true });
  const [remote, setRemote] = useState(initialLayout?.settings.savedLayouts);
  const [initialSettings, setInitialSettings] = useState(initialLayout);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [revision, setRevision] = useState(0);
  const session = useRef<AbortController | null>(null);
  const writing = useRef(false);

  useEffect(() => {
    if (!accountId) return;

    const controller = new AbortController();
    session.current = controller;
    const { signal } = controller;

    if (initialLayout && revision === 0) return () => controller.abort();

    void fetchSettings(signal)
      .then((settings) => {
        if (signal.aborted) return;

        setInitialSettings(settings);
        setRemote(requireSavedLayouts(settings));
      })
      .catch((error: Error) => {
        if (!signal.aborted) setLoadError(error.message);
      });

    return () => controller.abort();
  }, [accountId, revision, initialLayout]);

  const layouts = mergeLayouts(remote, browser);

  function retry() {
    setLoadError("");
    setRevision((value) => value + 1);
  }

  async function persist(name: string, layout?: WorkspaceLayout) {
    const normalizedName = name.toLowerCase();
    const added = layout ? { name, layout } : null;

    if (!accountId) {
      const next = browser.layouts.filter((item) => item.name.toLowerCase() !== normalizedName);
      if (added) next.unshift(added);

      try {
        localStorage.setItem(key, JSON.stringify(next));
        setBrowser({ layouts: next, legacy: true });
        return "";
      } catch {
        return "Could not update layouts in this browser.";
      }
    }

    const signal = session.current?.signal;
    if (!remote || !signal || signal.aborted || writing.current) return "Saved layouts are unavailable.";

    writing.current = true;
    setSaving(true);

    try {
      // The API replaces the list. Read it before changing one entry.
      const latest = requireSavedLayouts(await fetchSettings(signal));
      if (signal.aborted) return "";

      const current = mergeLayouts(latest, browser);
      if (added && current.some((item) => item.name.toLowerCase() === normalizedName)) {
        setRemote(latest);
        return "Choose a different name.";
      }

      const existingNames = new Set(latest.map((item) => item.name.toLowerCase()));
      const legacy = browser.legacy
        ? browser.layouts.filter((item) => !existingNames.has(item.name.toLowerCase()))
        : [];
      const next = [...latest, ...legacy.map(toSavedLayoutPreference)]
        .filter((item) => item.name.toLowerCase() !== normalizedName);
      const details = browser.layouts.filter((item) => item.name.toLowerCase() !== normalizedName);

      if (added) {
        next.unshift(toSavedLayoutPreference(added));
        details.unshift(added);
      }

      const result = await updateWebTraderSettings({ savedLayouts: next }, signal);
      if (signal.aborted) return "";
      if (!result.success) return result.message;

      const confirmed = result.data?.settings?.savedLayouts;
      const saved = Array.isArray(confirmed) ? confirmed : requireSavedLayouts(await fetchSettings(signal));
      if (signal.aborted) return "";

      setRemote(saved);
      const savedNames = new Set(saved.map((item) => item.name.toLowerCase()));
      if (savedNames.has(normalizedName) !== Boolean(added)
        || next.some((item) => !savedNames.has(item.name.toLowerCase()))) {
        return "The settings API did not confirm the layout change.";
      }

      const savedDetails = details.filter((item) => savedNames.has(item.name.toLowerCase()));
      setBrowser({ layouts: savedDetails, legacy: false });

      try {
        localStorage.setItem(cacheKey, JSON.stringify(savedDetails));
      } catch {
        return "Layouts saved to your account. This browser could not store the panel details.";
      }

      return "";
    } catch (error) {
      return error instanceof Error ? error.message : "Could not update saved layouts.";
    } finally {
      writing.current = false;
      if (!signal.aborted) setSaving(false);
    }
  }

  return {
    initialized: !accountId || !!initialSettings || !!loadError || revision > 0,
    layouts,
    initialSettings,
    loadError,
    loading: Boolean(accountId && !remote && !loadError),
    canWrite: (!accountId || remote !== undefined) && !saving,
    saving,
    retry,
    persist,
  };
}
