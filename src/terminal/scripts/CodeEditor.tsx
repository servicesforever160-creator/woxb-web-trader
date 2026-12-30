import { useEffect, useEffectEvent, useRef } from "react";
import { basicSetup, EditorView } from "codemirror";
import { python } from "@codemirror/lang-python";
import { indentWithTab } from "@codemirror/commands";
import { HighlightStyle, indentUnit, StreamLanguage, syntaxHighlighting } from "@codemirror/language";
import { Compartment } from "@codemirror/state";
import { keymap } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import type { ScriptLanguage } from "./compileIndicator";

const pine = StreamLanguage.define({
  languageData: { commentTokens: { line: "//" } },
  token(stream) {
    if (stream.eatSpace()) return null;
    if (stream.match("//")) { stream.skipToEnd(); return "comment"; }
    if (stream.match(/^(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')/)) return "string";
    if (stream.match(/^\d+(?:\.\d+)?/)) return "number";
    if (stream.match(/^(?:true|false)\b/)) return "bool";
    if (stream.match(/^(?:indicator|plot|overlay|var|if|else|for|while)\b/)) return "keyword";
    if (stream.match(/^[a-zA-Z_][\w.]*/)) return "variableName";
    stream.next();
    return null;
  },
});

const colors = HighlightStyle.define([
  { tag: tags.comment, color: "var(--script-comment)" },
  { tag: tags.keyword, color: "var(--script-keyword)" },
  { tag: [tags.variableName, tags.meta, tags.special(tags.variableName)], color: "var(--script-name)" },
  { tag: tags.string, color: "var(--script-string)" },
  { tag: [tags.number, tags.bool], color: "var(--script-value)" },
  { tag: tags.definition(tags.variableName), color: "var(--terminal-text)" },
]);

export default function CodeEditor({ code, language, onEdit }: {
  code: string; language: ScriptLanguage; onEdit: (value: string) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const syntax = useRef(new Compartment());
  const initial = useRef(code);
  const edit = useEffectEvent(onEdit);
  useEffect(() => {
    const editor = new EditorView({
      parent: root.current!,
      doc: initial.current,
      extensions: [
        basicSetup, syntax.current.of([]), indentUnit.of("    "), syntaxHighlighting(colors),
        keymap.of([indentWithTab]),
        EditorView.contentAttributes.of({ "aria-label": "Indicator code", spellcheck: "false" }),
        EditorView.updateListener.of(update => {
          if (update.docChanged) edit(update.state.doc.toString());
        }),
      ],
    });
    view.current = editor;
    return () => { view.current = null; editor.destroy(); };
  }, []);
  useEffect(() => {
    view.current?.dispatch({ effects: syntax.current.reconfigure(language === "pine" ? [pine, EditorView.lineWrapping] : python()) });
  }, [language]);
  return <div className="script-code" ref={root} />;
}
