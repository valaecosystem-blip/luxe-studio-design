import { ArrowUp, Mic, PanelRightClose, Square, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { viewTitle } from "@/lib/boss/modules";
import { useGo } from "@/lib/boss/nav";
import { useBoss } from "@/lib/boss/store";
import { hush, listen, stopListening, tellAyra, useAyra } from "@/lib/boss/voice";
import { cn } from "@/lib/utils";

import { AyraFigure } from "./ayra-figure";
import { BrainPanel, KeyPanel } from "./key-brain";
import { Choice } from "./kit";

type Side = "talk" | "key" | "brain";
const MODE_WORDS = {
  idle: "Ready for you",
  listening: "Listening",
  thinking: "Working on it",
  speaking: "Speaking",
};

/** AYRA's zone. `immersive` is the phone version: she fills the screen behind the chat. */
export function AyraPanel({
  immersive = false,
  corner,
}: {
  immersive?: boolean;
  corner?: ReactNode;
}) {
  const [side, setSide] = useState<Side>("talk");
  const mode = useAyra((s) => s.mode);
  const quiet = useBoss((s) => s.quiet);
  const voice = useBoss((s) => s.prefs.voice);
  const talking = side === "talk";

  const controls = (
    <div className="flex items-center gap-2">
      <Button
        size="icon-sm"
        variant="secondary"
        aria-label={voice ? "Turn AYRA's voice off" : "Turn AYRA's voice on"}
        aria-pressed={voice}
        onClick={() => {
          if (voice) hush();
          quiet((s) => void (s.prefs.voice = !voice));
        }}
      >
        {voice ? <Volume2 /> : <VolumeX />}
      </Button>
      {!immersive && (
        <Button
          size="icon-sm"
          variant="secondary"
          aria-label="Hide AYRA"
          onClick={() => {
            hush();
            quiet((s) => void (s.prefs.ayraOpen = false));
          }}
        >
          <PanelRightClose />
        </Button>
      )}
    </div>
  );

  return (
    <aside
      aria-label="AYRA AI CEO"
      className="relative flex h-full min-h-0 flex-col overflow-hidden bg-navy-deep"
    >
      <AyraFigure
        className={cn(
          immersive && talking
            ? "absolute inset-0"
            : "relative w-full shrink-0 transition-[height] duration-500",
          !(immersive && talking) && (talking ? "h-[57%]" : "ayra-short h-52"),
        )}
      />
      <div className="absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-3 p-4">
        {corner ?? (
          <div>
            <h2 className="text-2xl leading-none font-semibold">AYRA</h2>
            <p className="mt-1.5 text-sm text-muted-foreground">AI CEO</p>
          </div>
        )}
        {controls}
      </div>

      <div
        className={cn(
          "relative z-10 flex min-h-0 flex-col",
          immersive && talking
            ? "mt-auto max-h-[52%] bg-linear-to-t from-navy-deep from-72% to-transparent pt-12"
            : "-mt-13 flex-1",
        )}
      >
        <div className="flex items-center justify-between gap-3 px-4 pb-3">
          <Choice<Side>
            small
            label="AYRA panel"
            value={side}
            onChange={setSide}
            options={[
              { id: "talk", name: "Talk" },
              { id: "key", name: "KEY" },
              { id: "brain", name: "BRAIN" },
            ]}
          />
          <span className="flex items-center gap-2 text-sm font-medium" role="status">
            {mode === "speaking" || mode === "listening" ? (
              <span aria-hidden className="level flex h-4 items-center gap-[3px]">
                {[0, 140, 280, 90].map((d) => (
                  <span
                    key={d}
                    className="h-full w-[3px] rounded-full bg-mint"
                    style={{ animationDelay: `${d}ms` }}
                  />
                ))}
              </span>
            ) : null}
            {MODE_WORDS[mode]}
          </span>
        </div>
        {talking ? <Talk immersive={immersive} /> : side === "key" ? <KeyPanel /> : <BrainPanel />}
      </div>
    </aside>
  );
}

const STARTERS = ["Brief me", "What is waiting for me?", "Add task Call the bank tomorrow"];

function Talk({ immersive }: { immersive: boolean }) {
  const chat = useBoss((s) => s.chat);
  const mode = useAyra((s) => s.mode);
  const heard = useAyra((s) => s.heard);
  const problem = useAyra((s) => s.problem);
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const go = useGo();
  // On a phone the chat stays in front; the reply offers the page as a link instead.
  const open = immersive ? undefined : go;

  useEffect(() => {
    end.current?.parentElement?.scrollTo({ top: end.current.parentElement.scrollHeight });
  }, [chat.length, heard, problem]);

  const send = (e: FormEvent) => {
    e.preventDefault();
    tellAyra(text, open);
    setText("");
  };

  return (
    <>
      <div
        className={cn("min-h-0 flex-1 overflow-y-auto px-4", immersive && "min-h-28")}
        aria-live="polite"
        tabIndex={0}
        role="log"
        aria-label="Conversation with AYRA"
      >
        {chat.length === 0 && (
          <div className="pb-2">
            <p className="text-[0.9375rem] leading-relaxed">
              Tell me what you need. I follow set commands for now; open conversation starts when my
              AI brain is connected.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {STARTERS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => tellAyra(s, open)}
                  className="cursor-pointer rounded-lg border border-mint/35 bg-ink/50 px-3 py-2 text-left text-sm font-medium transition-colors hover:border-mint hover:bg-mint/12"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        <ol className="space-y-3 pb-3">
          {chat.map((line) => (
            <li key={line.id} className={cn("flex flex-col", line.who === "boss" && "items-end")}>
              <p
                className={cn(
                  "max-w-[88%] text-[0.9375rem] leading-snug break-words",
                  line.who === "boss"
                    ? "rounded-xl rounded-br-sm bg-mint px-3.5 py-2 font-medium text-ink"
                    : "rounded-xl rounded-bl-sm bg-ink/60 px-3.5 py-2.5",
                )}
              >
                {line.text}
              </p>
              {line.view && (
                <button
                  type="button"
                  onClick={() => go(line.view ?? "home")}
                  className="mt-1 cursor-pointer self-start py-1 text-sm font-medium text-mint underline-offset-4 hover:underline"
                >
                  Open {viewTitle(line.view)}
                </button>
              )}
            </li>
          ))}
          {heard && <li className="text-right text-[0.9375rem] text-muted-foreground">{heard}</li>}
          {problem && (
            <li role="alert" className="text-sm text-destructive">
              {problem}
            </li>
          )}
        </ol>
        <div ref={end} />
      </div>
      <form
        onSubmit={send}
        className="flex items-center gap-2 p-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
      >
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Tell AYRA what to do"
          aria-label="Message to AYRA"
          autoComplete="off"
          className="h-11 min-w-0 flex-1 rounded-xl text-base md:text-[0.9375rem]"
        />
        {text.trim() ? (
          <Button type="submit" size="icon" className="size-11 rounded-xl" aria-label="Send">
            <ArrowUp className="size-5!" />
          </Button>
        ) : mode === "speaking" ? (
          <Button
            type="button"
            size="icon"
            variant="secondary"
            className="size-11 rounded-xl"
            aria-label="Stop speaking"
            onClick={hush}
          >
            <Square />
          </Button>
        ) : (
          <Button
            type="button"
            size="icon"
            variant={mode === "listening" ? "lime" : "default"}
            className="size-11 rounded-xl"
            aria-label={mode === "listening" ? "Stop listening" : "Speak to AYRA"}
            onClick={() => (mode === "listening" ? stopListening() : listen(open))}
          >
            <Mic className="size-5!" />
          </Button>
        )}
      </form>
    </>
  );
}
