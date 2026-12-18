import { useEffect, useEffectEvent, useRef } from "react";
import { basicSetup, EditorView } from "codemirror";
import { python } from "@codemirror/lang-python";
import { indentWithTab } from "@codemirror/commands";
import { HighlightStyle, indentUnit, syntaxHighlighting } from "@codemirror/language";
import { keymap } from "@codemirror/view";
import { tags } from "@lezer/highlight";

const colors = HighlightStyle.define([
  { tag: tags.comment, color: "var(--script-comment)" },
  { tag: tags.keyword, color: "var(--script-keyword)" },
  { tag: [tags.variableName, tags.meta, tags.special(tags.variableName)], color: "var(--script-name)" },
  { tag: tags.string, color: "var(--script-string)" },
  { tag: [tags.number, tags.bool], color: "var(--script-value)" },
  { tag: tags.definition(tags.variableName), color: "var(--terminal-text)" },
]);

export default function CodeEditor({ code, onEdit }: { code: string; onEdit: (value: string) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const initial = useRef(code);
  const edit = useEffectEvent(onEdit);
  useEffect(() => {
    const editor = new EditorView({
      parent: root.current!,
      doc: initial.current,
      extensions: [
        basicSetup, python(), indentUnit.of("    "), syntaxHighlighting(colors),
        keymap.of([indentWithTab]),
        EditorView.contentAttributes.of({ "aria-label": "Indicator code", spellcheck: "false" }),
        EditorView.updateListener.of(update => {
          if (update.docChanged) edit(update.state.doc.toString());
        }),
      ],
    });
    return () => editor.destroy();
  }, []);
  return <div className="script-code" ref={root} />;
}
