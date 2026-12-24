import {
  ArrowUp,
  Brain,
  Copy,
  Eraser,
  Hand,
  History,
  KeyRound,
  ListChecks,
  Mic,
  Paperclip,
  Play,
  Square,
  X,
  Zap,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ATTACH_TYPES, prepare, type Attached } from "@/lib/boss/attach";
import { ago, dayTime, nowIso } from "@/lib/boss/fmt";
import { useLink } from "@/lib/boss/link";
import { viewTitle } from "@/lib/boss/modules";
import { useGo } from "@/lib/boss/nav";
import { runDue, settleAsk, talk, tellAyra } from "@/lib/boss/run";
import { useBoss } from "@/lib/boss/store";
import type { ChatLine } from "@/lib/boss/types";
import { hush, stopListening, useAyra } from "@/lib/boss/voice";
import { cn } from "@/lib/utils";

import { AyraFigure } from "./ayra-figure";
import { MicPanel, TaskPanel } from "./ayra-tools";
import { BrainPanel, KeyPanel } from "./key-brain";

type Tool = "key" | "brain" | "task" | "mic";
const TOOLS = [
  { id: "key", name: "Key", use: "Logins & Accounts", Icon: KeyRound, Panel: KeyPanel },
  { id: "brain", name: "Brain", use: "Rules & AI Choice", Icon: Brain, Panel: BrainPanel },
  { id: "task", name: "Task", use: "Schedule & Auto Work", Icon: ListChecks, Panel: TaskPanel },
  { id: "mic", name: "Mic", use: "Voice Control", Icon: Mic, Panel: MicPanel },
] as const;

/** An icon button that says its name and what it is for. */
function Tip({ text, children }: { text: string; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent>{text}</TooltipContent>
    </Tooltip>
  );
}

function StatusDot() {
  const mode = useAyra((s) => s.mode);
  const state = useBoss((s) => {
    if (!s.prefs.running || !s.power.system) return "stopped";
    const asking = s.chat.some((l) => l.ask?.state === "open");
    if (asking || s.approvals.some((a) => a.status === "pending")) return "waiting";
    return s.prefs.auto ? "auto" : "ready";
  });
  const [words, tone] = {
    stopped: ["Stopped", "bg-destructive"],
    waiting: ["Waiting for you", "bg-amber"],
    auto: ["Ready, working in Auto", "bg-mint"],
    ready: ["Ready", "bg-mint"],
  }[state] as [string, string];
  const say = mode === "thinking" ? "Working on it" : mode === "listening" ? "Listening" : words;
  return (
    <Tip text={say}>
      <span role="status" aria-label={say} className={cn("size-2 rounded-full", tone)} />
    </Tip>
  );
}

/**
 * AYRA's zone, top to bottom: name, her picture with nothing on it, four tools, her output,
 * mode and start, and the message box. `phone` keeps the chat in front when she opens a page.
 */
export function AyraPanel({ phone = false, corner }: { phone?: boolean; corner?: ReactNode }) {
  const [tool, setTool] = useState<Tool | null>(null);
  const [history, setHistory] = useState(false);
  const open = TOOLS.find((t) => t.id === tool);
  return (
    <aside
      aria-label="AYRA"
      data-tool={tool ?? undefined}
      className="ayra-panel h-full w-full overflow-hidden bg-navy-deep"
    >
      <div className="flex h-11 items-center gap-2 border-b px-4">
        <h2 className="text-lg leading-none font-semibold tracking-tight">AYRA</h2>
        <StatusDot />
        {corner && <span className="ml-auto">{corner}</span>}
      </div>
      <AyraFigure />
      <div
        role="group"
        aria-label="AYRA's tools"
        className="grid h-13 grid-cols-4 items-center gap-2 border-y px-2"
      >
        {TOOLS.map(({ id, name, use, Icon }) => (
          <Tip key={id} text={`${name}: ${use}`}>
            <button
              type="button"
              aria-label={`${name}: ${use}`}
              aria-pressed={tool === id}
              onClick={() => setTool(tool === id ? null : id)}
              className="grid h-10 cursor-pointer place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-foreground/8 hover:text-foreground aria-pressed:bg-mint aria-pressed:text-ink"
            >
              <Icon className="size-5" />
            </button>
          </Tip>
        ))}
      </div>
      {open ? (
        <section aria-label={open.name} className="flex min-h-0 flex-col">
          <div className="flex shrink-0 items-center gap-2 py-2 pr-2 pl-4">
            <h3 className="min-w-0 flex-1 truncate text-sm">
              <b className="font-semibold">{open.name}</b>{" "}
              <span className="text-muted-foreground">{open.use}</span>
            </h3>
            <Button
              size="icon-sm"
              variant="ghost"
              className="rounded-lg"
              aria-label="Back to updates"
              onClick={() => setTool(null)}
            >
              <X />
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-4 pb-4">
            <open.Panel />
          </div>
        </section>
      ) : (
        <Output history={history} phone={phone} connect={() => setTool("key")} />
      )}
      <Foot
        phone={phone}
        history={history}
        setHistory={(on) => {
          setHistory(on);
          setTool(null);
        }}
        show={() => setTool(null)}
      />
    </aside>
  );
}

function Line({ line, phone }: { line: ChatLine; phone: boolean }) {
  const go = useGo();
  const boss = line.who === "boss";
  return (
    <li className={cn("flex flex-col gap-2", boss && "items-end")}>
      {line.files && (
        <ul className="flex flex-wrap justify-end gap-2">
          {line.files.map((f) =>
            f.thumb ? (
              <li key={f.name}>
                <img src={f.thumb} alt={f.name} className="h-16 rounded-lg border" />
              </li>
            ) : (
              <li key={f.name} className="max-w-48 truncate rounded-lg border px-3 py-2 text-xs">
                {f.name}
              </li>
            ),
          )}
        </ul>
      )}
      <p
        className={cn(
          "max-w-full text-sm leading-relaxed break-words whitespace-pre-wrap",
          boss && "max-w-[88%] rounded-lg bg-foreground/10 px-3 py-2",
        )}
      >
        {line.text}
      </p>
      {line.ask?.state === "open" && (
        <div className="flex gap-2">
          <Button
            size="sm"
            className="rounded-lg"
            onClick={() => void settleAsk(line.id, true, phone ? undefined : go)}
          >
            Do it
          </Button>
          <Button
            size="sm"
            variant="secondary"
            className="rounded-lg"
            onClick={() => void settleAsk(line.id, false)}
          >
            No
          </Button>
        </div>
      )}
      {line.ask?.state === "no" && (
        <span className="text-xs text-muted-foreground">You said no</span>
      )}
      {line.view && (
        <button
          type="button"
          onClick={() => go(line.view ?? "home")}
          className="cursor-pointer self-start text-sm font-medium text-mint underline-offset-4 hover:underline"
        >
          Open {line.view === "browser" ? "Agent Browser" : viewTitle(line.view)}
        </button>
      )}
    </li>
  );
}

function Output({
  history,
  phone,
  connect,
}: {
  history: boolean;
  phone: boolean;
  connect: () => void;
}) {
  const [tab, setTab] = useState<"updates" | "log">("updates");
  const { chat, events, clearedAt, logClearedAt, talkTo, quiet } = useBoss();
  const { heard, problem, mode } = useAyra();
  const connected = useLink((s) => s.state === "boss");
  const box = useRef<HTMLDivElement>(null);
  const updates = tab === "updates";
  const lines = chat.filter((l) => (l.with ?? "ayra") === talkTo && (history || l.at > clearedAt));
  const log = events.filter((e) => history || e.at > logClearedAt).slice(0, history ? 300 : 60);
  useEffect(() => {
    if (updates) box.current?.scrollTo({ top: box.current.scrollHeight });
    else box.current?.scrollTo({ top: 0 });
  }, [lines.length, log.length, heard, problem, updates, mode]);
  const copy = async () => {
    const text = updates
      ? lines.map((l) => `${l.who === "boss" ? "You" : "AYRA"}: ${l.text}`).join("\n")
      : log.map((e) => `${dayTime(e.at)}  ${e.actor}: ${e.text}`).join("\n");
    await navigator.clipboard.writeText(text).then(
      () => toast.success("Copied"),
      () => toast.error("Your browser blocked copying. Select the text and copy it instead."),
    );
  };
  const empty = updates ? !lines.length : !log.length;
  return (
    <section aria-label="Output" className="flex min-h-0 flex-col">
      <div className="flex shrink-0 items-center gap-2 border-b pr-2 pl-4">
        <div role="tablist" aria-label="Output" className="flex min-w-0 flex-1 gap-4">
          {(
            [
              ["updates", "AYRA Updates"],
              ["log", "Activity Log"],
            ] as const
          ).map(([id, name]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className="-mb-px h-10 cursor-pointer truncate border-b-2 border-transparent text-sm font-medium text-muted-foreground aria-selected:border-mint aria-selected:text-foreground"
            >
              {name}
            </button>
          ))}
        </div>
        <Tip text="Copy: take this text with you">
          <Button
            size="icon-sm"
            variant="ghost"
            className="rounded-lg"
            aria-label="Copy"
            disabled={empty}
            onClick={() => void copy()}
          >
            <Copy />
          </Button>
        </Tip>
        <Tip text="Clear: empty this list. History keeps it">
          <Button
            size="icon-sm"
            variant="ghost"
            className="rounded-lg"
            aria-label="Clear"
            disabled={empty || history}
            onClick={() =>
              quiet((s) => void (s[updates ? "clearedAt" : "logClearedAt"] = nowIso()))
            }
          >
            <Eraser />
          </Button>
        </Tip>
      </div>
      <div
        ref={box}
        role={updates ? "log" : "region"}
        aria-label={updates ? "AYRA Updates" : "Activity Log"}
        tabIndex={0}
        className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-4 py-3"
      >
        {updates && !connected && (
          <Button className="mb-3 h-10 w-full rounded-lg" onClick={connect}>
            Connect AI Brain
          </Button>
        )}
        {updates ? (
          <ol className="space-y-4">
            {lines.map((l) => (
              <Line key={l.id} line={l} phone={phone} />
            ))}
            {heard && <li className="text-right text-sm text-muted-foreground">{heard}</li>}
            {mode === "thinking" && (
              <li aria-label="AYRA is working" className="level flex h-4 items-center gap-1">
                {[0, 140, 280].map((d) => (
                  <span
                    key={d}
                    className="h-full w-1 rounded-full bg-mint"
                    style={{ animationDelay: `${d}ms` }}
                  />
                ))}
              </li>
            )}
            {problem && (
              <li role="alert" className="text-sm text-destructive">
                {problem}
              </li>
            )}
          </ol>
        ) : (
          <ol className="space-y-3">
            {log.map((e) => (
              <li key={e.id} className="text-sm leading-snug">
                <p className="break-words">{e.text}</p>
                <p className="text-xs text-muted-foreground">
                  {e.actor}, {ago(e.at)}
                </p>
              </li>
            ))}
          </ol>
        )}
        {empty && (connected || !updates) && (
          <p className="text-sm text-muted-foreground">
            {updates ? "Send a message below to start." : "Nothing new yet."}
          </p>
        )}
      </div>
    </section>
  );
}

/** Mode, start and stop, and the message box. */
function Foot({
  phone,
  history,
  setHistory,
  show,
}: {
  phone: boolean;
  history: boolean;
  setHistory: (on: boolean) => void;
  show: () => void;
}) {
  const { prefs, power, change } = useBoss();
  const mode = useAyra((s) => s.mode);
  const [text, setText] = useState("");
  const [files, setFiles] = useState<Attached[]>([]);
  const picker = useRef<HTMLInputElement>(null);
  const go = useGo();
  const open = phone ? undefined : go;
  const running = prefs.running && power.system;
  const full = !!text.trim() || files.length > 0;

  const send = (e: FormEvent) => {
    e.preventDefault();
    if (!full) return;
    show();
    tellAyra(text, open, files);
    setText("");
    setFiles([]);
  };
  const attach = async (list: FileList | null) => {
    for (const f of Array.from(list ?? []).slice(0, 4 - files.length)) {
      try {
        const ready = await prepare(f);
        setFiles((now) => [...now, ready].slice(0, 4));
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "That file couldn't be added.");
      }
    }
    if (picker.current) picker.current.value = "";
  };
  const toggle = () => {
    if (!power.system) {
      toast.error("The whole system is off. Turn it on in Power Control first.");
      go("power/switches");
      return;
    }
    if (running) {
      hush();
      stopListening();
    }
    change("power", running ? "Stopped AYRA" : "Started AYRA", (s) => {
      s.prefs.running = !running;
    });
    if (!running) void runDue();
  };
  const icon = "size-9 shrink-0 rounded-lg pointer-coarse:size-9";

  return (
    <div className="ayra-foot border-t px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="flex items-center gap-2">
        <div role="group" aria-label="How AYRA works" className="flex rounded-lg border p-0.5">
          {(
            [
              [true, "Auto", Zap, "Auto: works without asking. Money still needs your approval"],
              [false, "Manual", Hand, "Manual: asks you before each action"],
            ] as const
          ).map(([auto, name, Icon, use]) => (
            <Tip key={name} text={use}>
              <button
                type="button"
                aria-pressed={prefs.auto === auto}
                onClick={() =>
                  prefs.auto !== auto &&
                  change("power", `Switched AYRA to ${name}`, (s) => void (s.prefs.auto = auto))
                }
                className="flex h-8 cursor-pointer items-center gap-1 rounded-[10px] px-2 text-[0.8125rem] font-medium text-muted-foreground transition-colors hover:text-foreground aria-pressed:bg-foreground/14 aria-pressed:text-foreground"
              >
                <Icon className="size-3.5" /> {name}
              </button>
            </Tip>
          ))}
        </div>
        <Button
          variant={running ? "secondary" : "default"}
          className="h-9 min-w-0 flex-1 rounded-lg px-2 pointer-coarse:h-9"
          onClick={toggle}
        >
          {running ? <Square className="size-3.5!" /> : <Play />}
          {running ? "Stop AYRA" : "Start AYRA"}
        </Button>
      </div>
      {files.length > 0 && (
        <ul aria-label="Attached" className="mt-2 flex flex-wrap gap-2">
          {files.map((f, i) => (
            <li
              key={`${f.name}-${i}`}
              className="flex h-8 max-w-full items-center gap-2 rounded-lg border pl-2 text-xs"
            >
              {f.thumb && <img src={f.thumb} alt="" className="size-5 rounded object-cover" />}
              <span className="max-w-32 truncate">{f.name}</span>
              <button
                type="button"
                aria-label={`Remove ${f.name}`}
                onClick={() => setFiles((now) => now.filter((_, n) => n !== i))}
                className="grid size-7 cursor-pointer place-items-center"
              >
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={send} className="well mt-3 flex items-center rounded-lg p-1">
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          accept={ATTACH_TYPES}
          aria-label="Choose photos or files"
          onChange={(e) => void attach(e.target.files)}
        />
        <Tip text="Attach: add a photo or file">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className={icon}
            aria-label="Attach"
            onClick={() => picker.current?.click()}
          >
            <Paperclip />
          </Button>
        </Tip>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Message AYRA..."
          aria-label="Message to AYRA"
          autoComplete="off"
          className="h-9 min-w-0 flex-1 bg-transparent px-1 text-base outline-hidden placeholder:text-muted-foreground md:text-sm"
        />
        <Tip text={history ? "History: back to now" : "History: see everything from before"}>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className={cn(icon, history && "bg-foreground/14 text-mint")}
            aria-label="History"
            aria-pressed={history}
            onClick={() => setHistory(!history)}
          >
            <History />
          </Button>
        </Tip>
        <Tip text={mode === "speaking" ? "Stop speaking" : "Voice: say it instead of typing"}>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className={cn(icon, mode === "listening" && "bg-lime text-ink hover:bg-lime")}
            aria-label={
              mode === "listening"
                ? "Stop listening"
                : mode === "speaking"
                  ? "Stop speaking"
                  : "Voice"
            }
            onClick={() => {
              if (mode === "speaking") return hush();
              if (mode === "listening") return stopListening();
              show();
              talk(open);
            }}
          >
            {mode === "speaking" ? <Square /> : <Mic />}
          </Button>
        </Tip>
        <Button
          type="submit"
          size="icon"
          className={cn(icon, "ml-1")}
          aria-label="Send"
          disabled={!full}
        >
          <ArrowUp />
        </Button>
      </form>
    </div>
  );
}
