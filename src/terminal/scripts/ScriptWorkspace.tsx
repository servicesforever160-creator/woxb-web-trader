import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { compileIndicator, starter } from "./compileIndicator";

type Script = { id: string; name: string; code: string; saved?: string };
type Snapshot = { id: string; symbol: string; code: string; hidden: boolean };
type Library = { files: Script[]; charts: Snapshot[] };
export type AppliedIndicator = Snapshot & { definition: ReturnType<typeof compileIndicator> };

function newFile(code = starter, name = ""): Script {
  return { id: crypto.getRandomValues(new Uint32Array(4)).join("-"), name, code };
}

function load(key: string): Library {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? "null");
    const valid = (s: Script) => s && typeof s.id === "string" && typeof s.code === "string";
    if (Array.isArray(data?.files) && Array.isArray(data.charts)) {
      const files = data.files.filter((f: Script) => valid(f) && typeof f.name === "string"
        && (f.saved === undefined || typeof f.saved === "string"));
      const charts = data.charts.filter((s: Snapshot) => files.some((f: Script) => f.id === s?.id)
        && typeof s.code === "string" && typeof s.symbol === "string");
      if (files.length) return { files, charts };
    }
  } catch {
    // The editor also works when local storage is unavailable.
  }
  return { files: [newFile()], charts: [] };
}

function useLibrary(key: string, symbol: string, showPanel: () => void) {
  const [{ files, charts }, setLibrary] = useState(() => load(key));
  const favoriteKey = key + ":favorites";
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(favoriteKey) ?? "[]");
      return Array.isArray(saved) ? saved.filter(id => typeof id === "string") : [];
    } catch { return []; }
  });
  function toggleFavorite(id: string) {
    const next = favorites.includes(id) ? favorites.filter(item => item !== id) : [...favorites, id];
    setFavorites(next);
    try {
      localStorage.setItem(favoriteKey, JSON.stringify(next));
    } catch {
      // The current session can still use favorites when storage is disabled.
    }
  }
  const [storageError, setStorageError] = useState(false);
  const current = files[0];
  const applied = useMemo(() => charts.flatMap(item => {
    if (item.symbol !== symbol) return [];
    try {
      return [{ ...item, definition: compileIndicator(item.code) }];
    } catch {
      // An invalid stored plot should never block the rest of the terminal.
      return [];
    }
  }), [charts, symbol]);

  function commit(nextFiles: Script[], nextCharts = charts) {
    const next = { files: nextFiles, charts: nextCharts };
    setLibrary(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }

  function select(file: Script) {
    commit([file, ...files.filter(f => f.id !== file.id)]);
  }
  function open(id?: string) {
    const file = files.find(f => f.id === id);
    if (file) select(file);
    else if (!id && (current.name || current.code !== starter)) select(newFile());
    showPanel();
  }
  function apply() {
    if (!symbol) throw new Error("Select an instrument first.");
    const definition = compileIndicator(current.code);
    commit(files, [...charts.filter(s => s.id !== current.id || s.symbol !== symbol),
      { id: current.id, code: current.code, symbol, hidden: false }]);
    return definition.label;
  }
  function remove(id?: string) {
    commit(files, charts.filter(item => item.symbol !== symbol || (id && item.id !== id)));
  }

  return {
    current, files, applied, open, symbol, apply, remove, storageError, select, favorites, toggleFavorite,
    create: (code?: string, name?: string) => select(newFile(code, name)),
    save: (name: string) => select({ ...current, name, saved: current.code }),
    edit: (code: string) => select({ ...current, code }),
    deleteFile: () => commit(files.length > 1 ? files.slice(1) : [newFile()], charts.filter(s => s.id !== current.id)),
    toggle: (id: string) => commit(files, charts.map(s => s.symbol === symbol && s.id === id ? { ...s, hidden: !s.hidden } : s)),
  };
}

const Scripts = createContext<ReturnType<typeof useLibrary> | null>(null);

export function useScripts() {
  const value = useContext(Scripts);
  if (!value) throw new Error("ScriptWorkspace is missing.");
  return value;
}

export function ScriptWorkspace({ children, accountId, symbol, showPanel }: {
  children: ReactNode; accountId?: string; symbol: string; showPanel: () => void;
}) {
  const library = useLibrary("woxb.indicators.v1:" + (accountId ?? "guest"), symbol, showPanel);
  return <Scripts.Provider value={library}>{children}</Scripts.Provider>;
}
