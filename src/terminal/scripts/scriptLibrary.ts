import type { CustomIndicator } from "@/src/services/api/custom-indicators/custom-indicator.types";
import { scriptLanguage, type ScriptLanguage } from "./compileIndicator";

// Local IDs also identify chart snapshots. Keep them stable when a draft is uploaded.
export type Script = { id: string; remoteId?: string; name: string; code: string; saved?: string; language?: ScriptLanguage };
export type Snapshot = { id: string; symbol: string; code: string; hidden: boolean };
export type Library = { files: Script[]; charts: Snapshot[] };

export function fileLanguage(file: Script) {
  return scriptLanguage(file.code, file.language === "indie" ? "indie" : "pine");
}

export function isIndicator(value: CustomIndicator) {
  return typeof value?.id === "string" && value.id.length > 0
    && typeof value.name === "string" && typeof value.pine_script === "string";
}

export function savedScript(file: Script, remote: CustomIndicator, submittedCode: string): Script {
  return {
    language: fileLanguage(file),
    id: file.id,
    remoteId: remote.id,
    name: remote.name,
    saved: remote.pine_script,
    code: file.code === submittedCode ? remote.pine_script : file.code,
  };
}

export function mergeScripts(library: Library, indicators: CustomIndicator[], blank: () => Script): Library {
  const remaining = new Map(indicators.map(item => [item.id, item]));
  const files: Script[] = [];
  for (const file of library.files) {
    if (!file.remoteId) {
      files.push(file);
      continue;
    }
    const remote = remaining.get(file.remoteId);
    if (remote) {
      remaining.delete(remote.id);
      files.push(savedScript(file, remote, file.saved ?? file.code));
    } else if (file.code !== file.saved) {
      // A deletion on another device must not discard unsubmitted edits.
      files.push({ id: file.id, name: file.name, code: file.code, language: fileLanguage(file) });
    }
  }
  for (const item of remaining.values()) {
    files.push({ id: item.id, remoteId: item.id, name: item.name, saved: item.pine_script, code: item.pine_script });
  }
  const ids = new Set(files.map(file => file.id));
  return {
    files: files.length ? files : [blank()],
    charts: library.charts.filter(chart => ids.has(chart.id)),
  };
}
