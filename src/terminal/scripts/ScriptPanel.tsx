import { Spinner } from "@/src/components/ui/spinner";
import { Label } from "@/src/components/ui/label";
import { Input } from "@/src/components/ui/input";
import dynamic from "next/dynamic";
import { Button } from "@/src/components/ui/button";
import { TabNav } from "@/src/components/ui/tabs";
import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, ChevronUp, Copy, Download, FileCode2, Pencil, Plus, Share2, SquareTerminal, Trash2, X, Zap } from "lucide-react";
import { indieExamples, indieStarter, pineExamples, starter } from "./compileIndicator";
import { fileLanguage } from "./scriptLibrary";
import { useScripts } from "./ScriptWorkspace";
import "./ScriptPanel.css";

const CodeEditor = dynamic(() => import("./CodeEditor"), {
  ssr: false, loading: () => <div className="script-loading"><Spinner aria-hidden className="mr-2 inline" />Loading editor…</div>,
});

type Menu = "files" | "share" | "name" | "delete" | null;

export default function ScriptPanel({ onClose }: { onClose: () => void }) {
  const { current } = useScripts();
  return <ScriptView key={current.id} onClose={onClose} />;
}

function ScriptView({ onClose }: { onClose: () => void }) {
  const scripts = useScripts();
  const { current, applied, files, symbol, busy, loading, loadError } = scripts;
  const disabled = Boolean(busy || loading || loadError);
  const [menu, setMenu] = useState<Menu>(null);
  const [name, setName] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [message, setMessage] = useState({ text: "", error: false });
  const header = useRef<HTMLElement>(null);
  const title = current.name || "Untitled indicator";
  const pine = scripts.language === "pine";
  const examples = pine ? pineExamples : indieExamples;
  const dirty = current.code !== (current.saved ?? (pine ? starter : indieStarter));
  const attached = applied.some(item => item.id === current.id);
  const loadingFile = loading && !!current.remoteId;

  useEffect(() => {
    if (!menu) return;
    function dismiss(event: PointerEvent) {
      if (!header.current?.contains(event.target as Node)) setMenu(null);
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [menu]);

  function report(text: string, error = false) {
    setMenu(null);
    setMessage({ text, error });
    setExpanded(true);
  }
  function openFile(open: () => void) {
    setMenu(null);
    setExpanded(false);
    setMessage({ text: "", error: false });
    open();
  }
  function rename() {
    setName(current.name || /^\s*@?indicator\s*\(\s*(?:title\s*=\s*)?['"]([^'"]+)/m.exec(current.code)?.[1] || title);
    setMenu("name");
  }
  async function save(value: string) {
    if (disabled) return;
    if (!value.trim()) return rename();
    if (value.trim().length > 150) return rename();
    setMenu(null);
    try {
      await scripts.save(value.trim());
      report("Saved “" + value.trim() + "” " + (scripts.signedIn ? "to My scripts." : "in this browser."));
    } catch (error) {
      report(error instanceof Error ? error.message : "Could not save this script.", true);
    }
  }
  async function deleteFile() {
    setMenu(null);
    try {
      await scripts.deleteFile();
    } catch (error) {
      report(error instanceof Error ? error.message : "Could not delete this script.", true);
    }
  }
  function apply() {
    if (loadingFile || busy === "delete") return;
    try {
      const label = scripts.apply();
      report((attached ? "Updated " : "Added ") + label + " on " + symbol + ".");
    } catch (error) {
      report(error instanceof Error ? error.message : "Could not add this script.", true);
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(current.code);
      report("Script copied to clipboard.");
    } catch {
      report("Clipboard unavailable. Select the code and copy it, or download the script.", true);
    }
  }
  function download() {
    const url = URL.createObjectURL(new Blob([current.code], { type: "text/plain" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = title + (pine ? ".pine" : ".indie");
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMenu(null);
  }

  return (
    <section className="script-panel" aria-label="Custom indicator editor" onKeyDownCapture={event => {
      if (event.key === "Escape" && menu) setMenu(null);
      if (!(event.ctrlKey || event.metaKey)) return;
      if (event.key.toLowerCase() === "s") { event.preventDefault(); void save(menu === "name" ? name : current.name); }
      if (event.key === "Enter") { event.preventDefault(); apply(); }
    }}>
      <header ref={header}>
        <Button variant="unstyled" className="script-title" aria-label="Indicator scripts" aria-expanded={menu === "files"}
          onClick={() => setMenu(menu === "files" ? null : "files")}>
          <span>{title}{dirty && " *"}</span><ChevronDown size={16} />
        </Button>
        <Button variant="ghost" size="icon-sm" className="icon-button" aria-label="Share script" aria-expanded={menu === "share"} title="Share script"
          onClick={() => setMenu(menu === "share" ? null : "share")}><Share2 size={16} /></Button>
        <Button variant="ghost" size="icon-sm" className="icon-button" aria-label="Close indicator editor" onClick={onClose}><X size={16} /></Button>
        {menu && <div className="script-menu">
          {menu === "files" && <>
            <Button variant="ghost" className="h-auto justify-start" onClick={() => openFile(() => scripts.create())}><Plus />New indicator</Button>
            <Button variant="ghost" className="h-auto justify-start" disabled={disabled} onClick={rename}><Pencil />Rename and save</Button>
            {dirty && current.saved !== undefined && (
              <Button variant="ghost" className="h-auto justify-start" onClick={() => openFile(() => scripts.create(current.saved, title + " saved copy"))}>
                <FileCode2 />Open saved copy
              </Button>
            )}
            <Button variant="ghost" className="h-auto justify-start" onClick={() => openFile(() => scripts.create(current.code, title + " copy"))}><Copy />Duplicate</Button>
            <Button variant="ghost" className="h-auto justify-start" disabled={disabled} onClick={() => setMenu("delete")}><Trash2 />Delete indicator</Button>
            <h3>My scripts</h3>
            {files.map(file => (
              <Button variant="ghost" className="h-auto justify-start" key={file.id} onClick={() => openFile(() => scripts.select(file))}>
                <FileCode2 /><span>{file.name || "Untitled indicator"} · {fileLanguage(file) === "pine" ? "Pine" : "Indie"}{file.saved !== file.code ? " · Draft" : !file.remoteId && " · Local"}</span>
                {file.id === current.id && <Check />}
              </Button>
            ))}
            <h3>Examples</h3>
            {Object.entries(examples).map(([label, code]) => (
              <Button variant="ghost" className="h-auto justify-start" key={label} onClick={() => openFile(() => scripts.create(code, label))}><Plus />{label}</Button>
            ))}
          </>}
          {menu === "share" && <>
            <Button variant="ghost" className="h-auto justify-start" onClick={copy}><Copy />Copy code</Button>
            <Button variant="ghost" className="h-auto justify-start" onClick={download}><Download />Download script</Button>
          </>}
          {menu === "name" && <form onSubmit={event => { event.preventDefault(); save(name); }}>
            <Label inline>Indicator name
              <Input embedded autoFocus onFocus={event => event.target.select()} value={name} required maxLength={150}
                onChange={event => setName(event.target.value)} />
            </Label>
            <div className="script-actions">
              <Button type="button" variant="outline" onClick={() => setMenu(null)}>Cancel</Button>
              <Button type="submit" disabled={disabled || !name.trim() || name.trim().length > 150}>Save</Button>
            </div>
          </form>}
          {menu === "delete" && <div className="script-confirm">
            <p>{current.remoteId
              ? `Delete “${title}” from My scripts across all your accounts and remove its plots?`
              : `Delete “${title}” from this browser and remove its plots in this account?`}</p>
            <div className="script-actions">
              <Button variant="outline" onClick={() => setMenu(null)}>Cancel</Button>
              <Button variant="destructive_fill" disabled={disabled} onClick={deleteFile}>Delete</Button>
            </div>
          </div>}
        </div>}
      </header>
      <TabNav label="Script language" className="script-language" value={scripts.language}
        tabs={[
          { value: "pine", label: "Pine Script", disabled: !!busy },
          { value: "indie", label: "Indie v5", disabled: !!busy },
        ]}
        onChange={language => scripts.switchLanguage(language)} />
      <div className="script-source" inert={busy === "delete"}>
        {loadingFile
          ? <div className="script-loading" role="status">Loading script…</div>
          : <CodeEditor code={current.code} language={scripts.language} onEdit={scripts.edit} />}
        <a href={pine ? "https://www.tradingview.com/pine-script-reference/v6/"
          : "https://charting.com/docs/indie/Plotting-and-drawing/Data-plotting-lines-columns-etc"}
          target="_blank" rel="noopener noreferrer" title="Syntax reference. WoxB supports a subset.">
          <Zap size={11} fill="currentColor" /> <span>{pine ? "Pine Script" : "Indie"}</span> reference
        </a>
      </div>
      <div className="script-console">
        <Button variant="unstyled" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          <SquareTerminal size={16} />Console
          {expanded ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
        </Button>
        {expanded && <div className="script-output">
          {message.text && <p role={message.error ? "alert" : "status"}>{message.text}</p>}
          <p>{pine
            ? "WoxB supports a Pine Script subset. Use indicator(), OHLCV, hl2, hlc3, arithmetic, ta.sma, ta.ema, ta.wma, ta.rma or ta.rsi and up to four plot() lines."
            : "WoxB supports a subset of Indie v5. Use OHLCV, hl2, hlc3, arithmetic, Sma, Ema, Wma, Rma or Rsi. Return up to four lines."}</p>
          <p>Ctrl+S to save · Ctrl+Enter to apply</p>
        </div>}
      </div>
      {loadError && <div role="alert">{loadError} <Button variant="outline" size="sm" onClick={scripts.retry}>Retry</Button></div>}
      {scripts.storageError && <p role="alert">Browser storage unavailable. Download your code to keep unsaved edits.</p>}
      <footer className="script-actions">
        <Button variant="outline" title="Save (Ctrl+S)" disabled={disabled} onClick={() => save(current.name)}>
          {(loading || busy) && <Spinner aria-hidden />}
          {loading ? "Loading…" : busy === "save" ? "Saving…" : busy === "delete" ? "Deleting…" : "Save"}
        </Button>
        <Button title="Apply (Ctrl+Enter)" disabled={!symbol || busy === "delete" || loadingFile} onClick={apply}>
          {attached ? "Update on chart" : "Add to chart"}
        </Button>
      </footer>
    </section>
  );
}
