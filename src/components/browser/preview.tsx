import { RotateCw, Smartphone } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import type { WorkTab } from "@/lib/boss/types";
import { printLine, useConsole } from "@/lib/browser/console";
import { readAll, useFiles } from "@/lib/browser/files";
import { buildPage, readFrameMessage, resolveLink } from "@/lib/browser/page";
import { arrange } from "@/lib/browser/workspace";
import { cn } from "@/lib/utils";

/** The project's page, running in a sealed frame and rebuilt after every saved change. */
export function Preview({ tab }: { tab: WorkTab }) {
  const { projectId, path, id } = tab;
  const version = useFiles((s) => s.version);
  const frame = useRef<HTMLIFrameElement>(null);
  const last = useRef("");
  const [round, setRound] = useState(0);
  const [page, setPage] = useState<string | null>("");
  const [phone, setPhone] = useState(false);

  useEffect(() => {
    let alive = true;
    const t = window.setTimeout(() => {
      void readAll(projectId).then(
        (files) => {
          if (!alive) return;
          const next = files.has(path) ? buildPage(files, path) : null;
          const key = `${round}${next}`;
          if (key === last.current) return;
          last.current = key;
          useConsole.setState({ lines: [], html: "" });
          setPage(next);
        },
        () => alive && setPage(null),
      );
    }, 150);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [projectId, path, version, round]);

  useEffect(() => {
    const send = (message: object) => frame.current?.contentWindow?.postMessage(message, "*");
    const hear = (e: MessageEvent) => {
      const m = readFrameMessage(e, frame.current);
      if (!m) return;
      if (m.type === "log") printLine(m.level, m.text);
      if (m.type === "loaded") send({ look: true });
      if (m.type === "page") useConsole.setState({ html: m.html });
      if (m.type === "go") {
        const to = resolveLink(path, m.href);
        if (to === null) return;
        arrange((b) => {
          const t = b.tabs.find((x) => x.id === id);
          if (t) t.path = to || "index.html";
        });
      }
    };
    useConsole.setState({ send });
    window.addEventListener("message", hear);
    return () => {
      window.removeEventListener("message", hear);
      if (useConsole.getState().send === send) useConsole.setState({ send: null });
    };
  }, [path, id]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-11 shrink-0 items-center gap-1 border-b px-2 text-sm">
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Load the preview again"
          title="Load the preview again"
          onClick={() => setRound((n) => n + 1)}
        >
          <RotateCw />
        </Button>
        <span className="min-w-0 flex-1 truncate px-2 text-muted-foreground">{path}</span>
        <Button
          size="icon-sm"
          variant={phone ? "default" : "ghost"}
          aria-label="Show it at phone size"
          title="Show it at phone size"
          aria-pressed={phone}
          onClick={() => setPhone(!phone)}
        >
          <Smartphone />
        </Button>
      </div>
      {page === null ? (
        <p className="p-6 text-sm text-muted-foreground">
          There is no {path} in this project yet. Create it to see your page here.
        </p>
      ) : (
        <div className={cn("min-h-0 flex-1", phone && "grid place-items-center overflow-auto p-4")}>
          <iframe
            key={round}
            ref={frame}
            title="Preview of your project"
            srcDoc={page}
            sandbox="allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox"
            className={cn(
              "bg-[white]",
              phone ? "h-[min(100%,46rem)] w-[24.4rem] max-w-full rounded-3xl" : "size-full",
            )}
          />
        </div>
      )}
    </div>
  );
}
