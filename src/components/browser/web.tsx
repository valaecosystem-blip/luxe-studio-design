import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ArrowRight, BookOpen, ExternalLink, RotateCw, Star } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import type { WorkTab } from "@/lib/boss/types";
import { useBoss } from "@/lib/boss/store";
import { hostOf, toUrl } from "@/lib/browser/address";
import { checkSite } from "@/lib/browser/site.functions";
import { arrange, step, visit } from "@/lib/browser/workspace";
import { cn } from "@/lib/utils";

import { SiteIcon } from "../boss/key-brain";

export function AddressBar({ tab, big = false }: { tab: WorkTab; big?: boolean }) {
  const url = tab.history[tab.at] ?? "";
  const [text, setText] = useState(url);
  useEffect(() => setText(url), [url]);
  const send = (e: FormEvent) => {
    e.preventDefault();
    const to = toUrl(text);
    if (to) visit(tab.id, to);
  };
  return (
    <form onSubmit={send} className="flex min-w-0 flex-1 gap-2">
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        onFocus={(e) => e.target.select()}
        aria-label="Website address or search"
        placeholder="Type a website or what to search for"
        autoComplete="off"
        spellCheck={false}
        className={cn(
          "well w-full min-w-0 rounded-lg px-3.5 text-foreground placeholder:text-muted-foreground",
          big ? "h-13 text-base" : "h-9 text-base md:text-sm pointer-coarse:h-11",
        )}
      />
      {big && (
        <Button type="submit" className="h-13 px-6 text-base">
          Go
        </Button>
      )}
    </form>
  );
}

/** One website. It stays loaded while other tabs are in front. */
export function WebTab({ tab }: { tab: WorkTab }) {
  const url = tab.history[tab.at] ?? "";
  const saved = useBoss((s) => s.browser.saved);
  const [round, setRound] = useState(0);
  const [reading, setReading] = useState(false);
  useEffect(() => setReading(false), [url]);
  const look = useServerFn(checkSite);
  const ownPage = url.startsWith(window.location.origin);
  const site = useQuery({
    queryKey: ["site", url],
    queryFn: () => look({ data: { url } }),
    staleTime: 10 * 60_000,
    retry: 1,
    enabled: !!url && !ownPage,
  });
  const reader = useQuery({
    queryKey: ["site-text", url],
    queryFn: () => look({ data: { url, text: true } }),
    staleTime: 10 * 60_000,
    retry: 1,
    enabled: reading,
  });
  const found = site.data;
  const title = found?.ok ? found.title : "";
  useEffect(() => {
    if (title)
      arrange((b) => {
        const x = b.tabs.find((y) => y.id === tab.id);
        if (x) x.title = title;
      });
  }, [title, tab.id]);
  const starred = saved.some((s) => s.url === url);
  const outside = (
    <Button asChild>
      <a href={url} target="_blank" rel="noopener noreferrer">
        <ExternalLink /> Open in a new window
      </a>
    </Button>
  );
  const icon = (label: string, Icon: typeof Star, onClick: () => void, off = false, on = false) => (
    <Button
      size="icon-sm"
      variant="ghost"
      aria-label={label}
      title={label}
      disabled={off}
      onClick={onClick}
      {...(on ? { "aria-pressed": true } : {})}
    >
      <Icon className={cn(on && "fill-lime text-lime")} />
    </Button>
  );

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center gap-1 border-b px-2 py-1.5">
        {icon("Back", ArrowLeft, () => step(tab.id, -1), tab.at === 0)}
        {icon("Forward", ArrowRight, () => step(tab.id, 1), tab.at >= tab.history.length - 1)}
        {icon("Load again", RotateCw, () => {
          setRound((n) => n + 1);
          void site.refetch();
        })}
        <AddressBar tab={tab} />
        {icon(
          starred ? "Remove from saved websites" : "Save this website",
          Star,
          () =>
            arrange((b) => {
              b.saved = starred
                ? b.saved.filter((s) => s.url !== url)
                : [...b.saved, { url, title: title || hostOf(url) }];
            }),
          false,
          starred,
        )}
        {icon(reading ? "Show the website" : "Read the words only", BookOpen, () =>
          setReading(!reading),
        )}
      </div>
      <div className="relative min-h-0 flex-1">
        {ownPage ? (
          <Notice title="That's this app">
            It is already open around you, so it isn't opened inside itself.
          </Notice>
        ) : reading ? (
          <Reader
            busy={reader.isPending}
            blocks={reader.data?.ok ? reader.data.blocks : []}
            title={title || hostOf(url)}
            outside={outside}
          />
        ) : site.isPending ? (
          <p role="status" className="p-6 text-sm text-muted-foreground">
            Opening {hostOf(url)}
          </p>
        ) : found?.ok && found.frame ? (
          <iframe
            key={`${found.url}-${round}`}
            src={found.url}
            title={title || hostOf(url)}
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads"
            allow="clipboard-write; fullscreen"
            referrerPolicy="no-referrer"
            className="size-full bg-offwhite"
          />
        ) : found?.ok ? (
          <Notice
            title={title || hostOf(url)}
            lead={<SiteIcon url={url} label={hostOf(url)} icon={found.icon} />}
            actions={
              <>
                {outside}
                <Button variant="secondary" onClick={() => setReading(true)}>
                  <BookOpen /> Read it here
                </Button>
              </>
            }
          >
            {hostOf(url)} doesn't let other apps show it inside them. You can open it in its own
            window, or read its words here.
          </Notice>
        ) : (
          <Notice title="This website didn't open" actions={outside}>
            {found && !found.ok ? found.reason : "The check didn't finish. Load it again."}
          </Notice>
        )}
      </div>
    </div>
  );
}

function Notice({
  title,
  lead,
  children,
  actions,
}: {
  title: string;
  lead?: React.ReactNode;
  children: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex h-full flex-col items-start justify-center gap-4 overflow-y-auto p-8 @2xl:px-16">
      {lead}
      <h2 className="line-clamp-2 max-w-[24ch] text-3xl leading-tight font-medium">{title}</h2>
      <p className="max-w-[48ch] text-muted-foreground">{children}</p>
      {actions && <div className="mt-2 flex flex-wrap gap-3">{actions}</div>}
    </div>
  );
}

function Reader({
  busy,
  blocks,
  title,
  outside,
}: {
  busy: boolean;
  blocks: { kind: "h" | "p" | "li"; text: string }[];
  title: string;
  outside: React.ReactNode;
}) {
  if (busy)
    return (
      <p role="status" className="p-6 text-sm text-muted-foreground">
        Reading the page
      </p>
    );
  if (!blocks.length)
    return (
      <Notice title="No words to show" actions={outside}>
        This website builds its page only inside a full browser window.
      </Notice>
    );
  return (
    <article className="h-full overflow-y-auto px-6 py-8 @2xl:px-12">
      <h2 className="max-w-[26ch] text-3xl leading-tight font-medium">{title}</h2>
      <div className="mt-6 max-w-[68ch] space-y-4 leading-relaxed">
        {blocks.map((b, i) =>
          b.kind === "h" ? (
            <h3 key={i} className="pt-3 text-xl font-semibold">
              {b.text}
            </h3>
          ) : (
            <p key={i} className={cn(b.kind === "li" && "border-l-2 border-mint/40 pl-4")}>
              {b.text}
            </p>
          ),
        )}
      </div>
    </article>
  );
}
