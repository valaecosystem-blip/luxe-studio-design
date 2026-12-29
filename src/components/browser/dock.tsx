import { X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { create } from "zustand";

import { Button } from "@/components/ui/button";
import { uid } from "@/lib/boss/fmt";
import { useBoss } from "@/lib/boss/store";
import type { DockId } from "@/lib/boss/types";
import { printLine, useConsole } from "@/lib/browser/console";
import { execute } from "@/lib/browser/terminal";
import { arrange } from "@/lib/browser/workspace";
import { cn } from "@/lib/utils";

import { Choice, Empty } from "../boss/kit";
import { EventList } from "../boss/views/reports";

type TermLine = { id: string; text: string; tone?: "bad" | "good" | "typed" };
/** Kept outside the component, so looking at the console doesn't empty the terminal. */
const useTerm = create<{ lines: TermLine[]; cwd: string; past: string[] }>()(() => ({
  lines: [],
  cwd: "",
  past: [],
}));
const show = (text: string, tone?: TermLine["tone"]) =>
  useTerm.setState((s) => ({
    lines: [...s.lines, { id: uid(), text, ...(tone ? { tone } : {}) }].slice(-500),
  }));

/** The lower part of the workspace: terminal, console, the page's code and what happened. */
export function Dock({ full = false }: { full?: boolean }) {
  const dock = useBoss((s) => s.browser.dock) ?? "terminal";
  const events = useBoss((s) => s.events);
  const html = useConsole((s) => s.html);
  const mine = events.filter((e) => e.module === "browser");
  return (
    <section
      aria-label="Terminal and console"
      className={cn(
        "flex min-h-0 shrink-0 flex-col border-t bg-navy-deep",
        full ? "h-full" : "h-64",
      )}
    >
      <div className="flex shrink-0 items-center justify-between gap-2 px-2 py-1.5">
        <Choice<DockId>
          small
          label="Lower panel"
          value={dock}
          onChange={(id) => arrange((b) => void (b.dock = id))}
          options={[
            { id: "terminal", name: "Terminal" },
            { id: "console", name: "Console" },
            { id: "page", name: "Page code" },
            { id: "activity", name: "Activity" },
          ]}
        />
        {!full && (
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Close the lower panel"
            onClick={() => arrange((b) => void (b.dock = null))}
          >
            <X />
          </Button>
        )}
      </div>
      {dock === "terminal" && <Terminal />}
      {dock === "console" && <Console />}
      {dock === "page" &&
        (html ? (
          <pre className="min-h-0 flex-1 overflow-auto p-3 font-mono text-xs">{html}</pre>
        ) : (
          <Hint>Open the preview, and the finished page's code shows here.</Hint>
        ))}
      {dock === "activity" &&
        (mine.length ? (
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            <EventList events={mine.slice(0, 100)} />
          </div>
        ) : (
          <Hint>Nothing has happened in the Agent Browser yet.</Hint>
        ))}
    </section>
  );
}

const Hint = ({ children }: { children: ReactNode }) => (
  <div className="p-3">
    <Empty>{children}</Empty>
  </div>
);

/** Printed lines that stay scrolled to the newest, with a box to type under them. */
function Lines({
  lines,
  label,
  lead,
  onSend,
  past = [],
}: {
  lines: { id: string; text: string; className: string }[];
  label: string;
  lead: string;
  onSend: (text: string) => void;
  past?: string[];
}) {
  const [text, setText] = useState("");
  const [back, setBack] = useState(0);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => end.current?.scrollIntoView({ block: "nearest" }), [lines.length]);
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onSend(text.trim());
    setText("");
    setBack(0);
  };
  return (
    <>
      <div role="log" aria-label={label} className="min-h-0 flex-1 overflow-auto px-3 font-mono text-xs">
        {lines.map((l) => (
          <pre key={l.id} className={cn("py-0.5 break-words whitespace-pre-wrap", l.className)}>
            {l.text}
          </pre>
        ))}
        <div ref={end} />
      </div>
      <form onSubmit={send} className="flex shrink-0 items-center gap-2 px-3 py-2 font-mono">
        <span className="shrink-0 text-xs text-mint">{lead}</span>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
            e.preventDefault();
            const n = Math.min(past.length, Math.max(0, back + (e.key === "ArrowUp" ? 1 : -1)));
            setBack(n);
            setText(n ? (past[past.length - n] ?? "") : "");
          }}
          aria-label={`${label} input`}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          className="well h-9 w-full min-w-0 rounded-lg px-3 text-base text-foreground md:text-sm"
        />
      </form>
    </>
  );
}

function Terminal() {
  const projectId = useBoss((s) => s.browser.projectId);
  const { lines, cwd, past } = useTerm();
  useEffect(() => useTerm.setState({ cwd: "" }), [projectId]);
  if (!projectId) return <Hint>Create or open a project first. The terminal works on its files.</Hint>;
  const run = (line: string) => {
    useTerm.setState((s) => ({ past: [...s.past, line].slice(-100) }));
    if (line === "clear") {
      useTerm.setState({ lines: [] });
      return;
    }
    show(`/${cwd} $ ${line}`, "typed");
    void execute(line, {
      projectId,
      cwd,
      setCwd: (c) => useTerm.setState({ cwd: c }),
      print: show,
    }).catch((e: unknown) => show(e instanceof Error ? e.message : String(e), "bad"));
  };
  return (
    <Lines
      label="Terminal"
      lead={`/${cwd} $`}
      past={past}
      onSend={run}
      lines={
        lines.length
          ? lines.map((l) => ({
              id: l.id,
              text: l.text,
              className:
                l.tone === "bad"
                  ? "text-destructive"
                  : l.tone === "good"
                    ? "text-mint"
                    : l.tone === "typed"
                      ? "text-muted-foreground"
                      : "",
            }))
          : [
              {
                id: "hint",
                text: 'Type "help" to see what works here.',
                className: "text-muted-foreground",
              },
            ]
      }
    />
  );
}

function Console() {
  const { lines, send } = useConsole();
  if (!send) return <Hint>Open the preview, and what the page prints shows here.</Hint>;
  return (
    <Lines
      label="Console"
      lead=">"
      onSend={(run) => {
        printLine("input", run);
        send({ run });
      }}
      lines={lines.map((l) => ({
        id: l.id,
        text: l.text,
        className:
          l.level === "error"
            ? "text-destructive"
            : l.level === "warn"
              ? "text-lime"
              : l.level === "input"
                ? "text-muted-foreground"
                : "",
      }))}
    />
  );
}
