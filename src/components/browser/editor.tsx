import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
} from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { css } from "@codemirror/lang-css";
import { html } from "@codemirror/lang-html";
import { javascript } from "@codemirror/lang-javascript";
import { json, jsonParseLinter } from "@codemirror/lang-json";
import { markdown } from "@codemirror/lang-markdown";
import { rust } from "@codemirror/lang-rust";
import {
  bracketMatching,
  foldGutter,
  foldKeymap,
  HighlightStyle,
  indentOnInput,
  syntaxHighlighting,
  syntaxTree,
} from "@codemirror/language";
import { linter, lintGutter, lintKeymap, type Diagnostic } from "@codemirror/lint";
import { highlightSelectionMatches, search, searchKeymap } from "@codemirror/search";
import { Compartment, EditorState, type Extension } from "@codemirror/state";
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useBoss } from "@/lib/boss/store";
import type { ExtensionId, WorkTab } from "@/lib/boss/types";
import { isText, readBytes, saveFromEditor, textOf, useFiles } from "@/lib/browser/files";

const look = EditorView.theme(
  {
    "&": { height: "100%", backgroundColor: "transparent", fontSize: "0.875rem" },
    ".cm-scroller": {
      fontFamily: "ui-monospace, 'Cascadia Code', Menlo, Consolas, monospace",
      lineHeight: "1.65",
    },
    ".cm-content": { padding: "0.75rem 0", caretColor: "var(--lime)" },
    ".cm-cursor": { borderLeftColor: "var(--lime)", borderLeftWidth: "2px" },
    ".cm-gutters": {
      backgroundColor: "transparent",
      color: "oklch(0.775 0.036 264 / 55%)",
      border: "none",
      paddingLeft: "0.5rem",
    },
    ".cm-activeLine": { backgroundColor: "oklch(1 0 0 / 4%)" },
    ".cm-activeLineGutter": { backgroundColor: "transparent", color: "var(--foreground)" },
    "&.cm-focused": { outline: "none" },
    "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection": {
      backgroundColor: "color-mix(in oklab, var(--iris) 38%, transparent) !important",
    },
    ".cm-tooltip, .cm-panels": {
      backgroundColor: "var(--popover)",
      color: "var(--popover-foreground)",
      border: "1px solid var(--border)",
      borderRadius: "0.5rem",
    },
    ".cm-tooltip-autocomplete ul li[aria-selected]": {
      backgroundColor: "var(--mint)",
      color: "var(--ink)",
    },
    ".cm-textfield": { backgroundColor: "var(--ink)", border: "1px solid var(--input)" },
    ".cm-button": {
      backgroundImage: "none",
      backgroundColor: "var(--navy-lift)",
      border: "none",
      color: "var(--foreground)",
      borderRadius: "0.35rem",
    },
    ".cm-foldPlaceholder": { backgroundColor: "var(--navy-lift)", border: "none" },
  },
  { dark: true },
);
const colours = HighlightStyle.define([
  { tag: [t.keyword, t.operatorKeyword, t.modifier], color: "oklch(0.78 0.12 258)" },
  { tag: [t.string, t.special(t.string), t.attributeValue], color: "var(--mint)" },
  { tag: [t.number, t.bool, t.null, t.unit, t.color], color: "var(--lime)" },
  { tag: [t.comment, t.meta], color: "var(--muted-foreground)", fontStyle: "italic" },
  { tag: [t.tagName, t.heading], color: "oklch(0.8 0.11 18)" },
  { tag: [t.attributeName, t.propertyName], color: "oklch(0.86 0.06 240)" },
  { tag: [t.function(t.variableName), t.className, t.typeName], color: "oklch(0.88 0.1 95)" },
  { tag: t.invalid, color: "var(--destructive)" },
]);

const extOf = (path: string) => path.split(".").at(-1)?.toLowerCase() ?? "";
function language(path: string): Extension {
  switch (extOf(path)) {
    case "html":
    case "htm":
    case "svg":
      return html();
    case "css":
      return css();
    case "js":
    case "mjs":
    case "jsx":
      return javascript({ jsx: true });
    case "ts":
    case "tsx":
      return javascript({ typescript: true, jsx: true });
    case "json":
      return json();
    case "md":
      return markdown();
    case "rs":
      return rust();
    default:
      return [];
  }
}

/** Marks code the language itself can't read, such as a missing bracket. */
const mistakes = (path: string) => {
  if (extOf(path) === "json") {
    const check = jsonParseLinter();
    return linter((view) => (view.state.doc.length ? check(view) : []));
  }
  if (!/^(m?js|jsx|tsx?|css|rs)$/.test(extOf(path))) return [];
  return linter((view) => {
    const found: Diagnostic[] = [];
    syntaxTree(view.state).iterate({
      enter: (n) => {
        if (n.type.isError && found.length < 20)
          found.push({
            from: n.from,
            to: Math.min(Math.max(n.to, n.from + 1), view.state.doc.length),
            severity: "error",
            message: "Something is missing or misplaced here.",
          });
      },
    });
    return found;
  });
};

const extras = (path: string, ext: Record<ExtensionId, boolean>): Extension => [
  ext.lines ? [lineNumbers(), highlightActiveLineGutter(), foldGutter()] : [],
  ext.wrap ? EditorView.lineWrapping : [],
  ext.complete ? [autocompletion(), closeBrackets()] : [],
  ext.check ? [lintGutter(), mistakes(path)] : [],
];

async function tidy(path: string, text: string) {
  const [{ format }, htmlPart, cssPart, babel, estree, md] = await Promise.all([
    import("prettier/standalone"),
    import("prettier/plugins/html"),
    import("prettier/plugins/postcss"),
    import("prettier/plugins/babel"),
    import("prettier/plugins/estree"),
    import("prettier/plugins/markdown"),
  ]);
  const plugins = [htmlPart, cssPart, babel, estree as unknown as typeof babel, md];
  return format(text, { filepath: path, plugins });
}
const canTidy = (path: string) => /\.(html?|css|m?js|jsx|json|md)$/i.test(path);

export function Editor({ tab }: { tab: WorkTab }) {
  const { projectId, path } = tab;
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const extra = useRef(new Compartment());
  const ext = useBoss((s) => s.browser.ext);
  const outside = useFiles((s) => s.outside);
  const [state, setState] = useState<"loading" | "ready" | "gone" | "binary">("loading");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    let timer = 0;
    let pending = false;
    const save = () => {
      window.clearTimeout(timer);
      if (!pending || !view.current) return;
      pending = false;
      void saveFromEditor(projectId, path, view.current.state.doc.toString()).then(() => {
        if (alive && !pending) setSaving(false);
      });
    };
    void readBytes(projectId, path).then(
      (data) => {
        if (!alive || !host.current) return;
        if (!isText(data)) {
          setState("binary");
          return;
        }
        view.current = new EditorView({
          parent: host.current,
          state: EditorState.create({
            doc: textOf(data),
            extensions: [
              history(),
              drawSelection(),
              indentOnInput(),
              bracketMatching(),
              highlightActiveLine(),
              highlightSelectionMatches(),
              search({ top: true }),
              keymap.of([
                {
                  key: "Mod-s",
                  run: () => {
                    save();
                    return true;
                  },
                },
                ...closeBracketsKeymap,
                ...defaultKeymap,
                ...searchKeymap,
                ...historyKeymap,
                ...foldKeymap,
                ...completionKeymap,
                ...lintKeymap,
                indentWithTab,
              ]),
              language(path),
              syntaxHighlighting(colours),
              look,
              EditorView.contentAttributes.of({ "aria-label": `Code of ${path}` }),
              extra.current.of(extras(path, useBoss.getState().browser.ext)),
              EditorView.updateListener.of((u) => {
                if (!u.docChanged || u.transactions.some((x) => x.isUserEvent("outside"))) return;
                pending = true;
                setSaving(true);
                window.clearTimeout(timer);
                timer = window.setTimeout(save, 350);
              }),
            ],
          }),
        });
        setState("ready");
      },
      () => alive && setState("gone"),
    );
    return () => {
      save();
      alive = false;
      view.current?.destroy();
      view.current = null;
    };
  }, [projectId, path]);

  useEffect(() => {
    view.current?.dispatch({ effects: extra.current.reconfigure(extras(path, ext)) });
  }, [ext, path]);

  // The terminal, AYRA or an older version may have rewritten the file that is open here.
  useEffect(() => {
    if (!outside) return;
    void readBytes(projectId, path).then(
      (data) => {
        const v = view.current;
        const text = textOf(data);
        if (!v || v.state.doc.toString() === text) return;
        v.dispatch({
          changes: { from: 0, to: v.state.doc.length, insert: text },
          userEvent: "outside",
        });
      },
      () => setState("gone"),
    );
  }, [outside, projectId, path]);

  const clean = async () => {
    const v = view.current;
    if (!v) return;
    try {
      const text = await tidy(path, v.state.doc.toString());
      v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: text } });
    } catch {
      toast.error("This code has a mistake in it, so it can't be tidied yet.");
    }
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-11 shrink-0 items-center gap-3 border-b px-4 text-sm">
        <span className="min-w-0 truncate text-muted-foreground">{path}</span>
        <span className="ml-auto shrink-0 text-muted-foreground" role="status">
          {state === "ready" ? (saving ? "Saving" : "Saved") : ""}
        </span>
        {ext.tidy && canTidy(path) && (
          <Button size="xs" variant="secondary" className="h-7" onClick={() => void clean()}>
            Tidy code
          </Button>
        )}
      </div>
      {state === "gone" && (
        <p className="p-6 text-sm text-muted-foreground">
          This file isn't in this version of the project.
        </p>
      )}
      {state === "binary" && (
        <p className="p-6 text-sm text-muted-foreground">
          This file isn't text, so it can't be edited here. It still works in the preview.
        </p>
      )}
      <div ref={host} className="min-h-0 flex-1 overflow-hidden" />
    </div>
  );
}
