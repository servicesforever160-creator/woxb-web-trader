import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, ChevronUp, Copy, Download, FileCode2, Pencil, Plus, Share2, SquareTerminal, Trash2, X, Zap } from "lucide-react";
import { examples, starter } from "./compileIndicator";
import { useScripts } from "./ScriptWorkspace";
import "./ScriptPanel.css";

const CodeEditor = dynamic(() => import("./CodeEditor"), {
  ssr: false, loading: () => <div className="script-loading">Loading editor…</div>,
});

type Menu = "files" | "share" | "name" | "delete" | null;

export default function ScriptPanel({ onClose }: { onClose: () => void }) {
  const { current } = useScripts();
  return <ScriptView key={current.id} onClose={onClose} />;
}

function ScriptView({ onClose }: { onClose: () => void }) {
  const scripts = useScripts();
  const { current, applied, files, symbol } = scripts;
  const [menu, setMenu] = useState<Menu>(null);
  const [name, setName] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [message, setMessage] = useState({ text: "", error: false });
  const header = useRef<HTMLElement>(null);
  const title = current.name || "Untitled indicator";
  const dirty = current.code !== (current.saved ?? starter);
  const attached = applied.some(item => item.id === current.id);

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
    setName(current.name || /@indicator\(\s*['"]([^'"]+)/.exec(current.code)?.[1] || title);
    setMenu("name");
  }
  function save(value: string) {
    if (!value.trim()) return rename();
    scripts.save(value.trim());
    report("Saved “" + value.trim() + "” in this browser.");
  }
  function apply() {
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
    link.download = title + ".indie";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMenu(null);
  }

  return (
    <section className="script-panel" aria-label="Custom indicator editor" onKeyDownCapture={event => {
      if (event.key === "Escape" && menu) setMenu(null);
      if (!(event.ctrlKey || event.metaKey)) return;
      if (event.key.toLowerCase() === "s") { event.preventDefault(); save(current.name); }
      if (event.key === "Enter") { event.preventDefault(); apply(); }
    }}>
      <header ref={header}>
        <button className="script-title" aria-label="Indicator scripts" aria-expanded={menu === "files"}
          onClick={() => setMenu(menu === "files" ? null : "files")}>
          <span>{title}{dirty && " *"}</span><ChevronDown size={16} />
        </button>
        <button className="icon-button" aria-label="Share script" aria-expanded={menu === "share"} title="Share script"
          onClick={() => setMenu(menu === "share" ? null : "share")}><Share2 size={16} /></button>
        <button className="icon-button" aria-label="Close indicator editor" onClick={onClose}><X size={16} /></button>
        {menu && <div className="script-menu">
          {menu === "files" && <>
            <button onClick={() => openFile(() => scripts.create())}><Plus />New indicator</button>
            <button onClick={rename}><Pencil />Rename and save</button>
            {dirty && current.saved !== undefined && (
              <button onClick={() => openFile(() => scripts.create(current.saved, title + " saved copy"))}>
                <FileCode2 />Open saved copy
              </button>
            )}
            <button onClick={() => openFile(() => scripts.create(current.code, title + " copy"))}><Copy />Duplicate</button>
            <button onClick={() => setMenu("delete")}><Trash2 />Delete indicator</button>
            <h3>My scripts</h3>
            {files.map(file => (
              <button key={file.id} onClick={() => openFile(() => scripts.select(file))}>
                <FileCode2 /><span>{file.name || "Untitled indicator"}{file.saved !== file.code && " · Draft"}</span>
                {file.id === current.id && <Check />}
              </button>
            ))}
            <h3>Examples</h3>
            {Object.entries(examples).map(([label, code]) => (
              <button key={label} onClick={() => openFile(() => scripts.create(code, label))}><Plus />{label}</button>
            ))}
          </>}
          {menu === "share" && <>
            <button onClick={copy}><Copy />Copy code</button>
            <button onClick={download}><Download />Download script</button>
          </>}
          {menu === "name" && <form onSubmit={event => { event.preventDefault(); save(name); }}>
            <label>Indicator name
              <input autoFocus onFocus={event => event.target.select()} value={name} required maxLength={80}
                onChange={event => setName(event.target.value)} />
            </label>
            <div className="script-actions">
              <button type="button" onClick={() => setMenu(null)}>Cancel</button>
              <button className="script-run" disabled={!name.trim()}>Save</button>
            </div>
          </form>}
          {menu === "delete" && <div className="script-confirm">
            <p>Delete “{title}” and remove its plots from all charts in this account?</p>
            <div className="script-actions">
              <button onClick={() => setMenu(null)}>Cancel</button>
              <button className="script-delete" onClick={() => openFile(scripts.deleteFile)}>Delete</button>
            </div>
          </div>}
        </div>}
      </header>
      <div className="script-source">
        <CodeEditor code={current.code} onEdit={scripts.edit} />
        <a href="https://charting.com/docs/indie/Plotting-and-drawing/Data-plotting-lines-columns-etc"
          target="_blank" rel="noopener noreferrer" title="Indie syntax reference. Woxb supports a subset.">
          <Zap size={11} fill="currentColor" /> <span>Indie</span> reference
        </a>
      </div>
      <div className="script-console">
        <button aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          <SquareTerminal size={16} />Console
          {expanded ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
        </button>
        {expanded && <div className="script-output">
          {message.text && <p role={message.error ? "alert" : "status"}>{message.text}</p>}
          <p>Woxb supports a subset of Indie v5. Use OHLCV, hl2, hlc3, arithmetic, Sma, Ema, Wma, Rma or Rsi. Return up to four lines.</p>
          <p>Ctrl+S to save · Ctrl+Enter to apply</p>
        </div>}
      </div>
      {scripts.storageError && <p role="alert">Browser storage unavailable. Download your code to keep it.</p>}
      <footer className="script-actions">
        <button title="Save (Ctrl+S)" onClick={() => save(current.name)}>Save</button>
        <button className="script-run" title="Apply (Ctrl+Enter)" disabled={!symbol} onClick={apply}>
          {attached ? "Update on chart" : "Add to chart"}
        </button>
      </footer>
    </section>
  );
}
