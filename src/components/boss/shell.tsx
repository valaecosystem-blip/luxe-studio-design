import { getRouteApi, Link } from "@tanstack/react-router";
import {
  ArrowLeftRight,
  Bell,
  Columns2,
  Globe,
  Home,
  LayoutGrid,
  Search,
  Settings2,
  UserRound,
  X,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Group, Panel, Separator, useDefaultLayout } from "react-resizable-panels";

import portrait from "@/assets/ayra-portrait.webp.asset.json";
import badge from "@/assets/software-vala-badge.png.asset.json";
import wordmark from "@/assets/software-vala-wordmark.png.asset.json";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { nowIso, uid } from "@/lib/boss/fmt";
import { MODULES, moduleById, readView, viewTitle, type BossModule } from "@/lib/boss/modules";
import { PaneContext, useGo } from "@/lib/boss/nav";
import { play } from "@/lib/boss/sound";
import { useBoss } from "@/lib/boss/store";
import type { ModuleId } from "@/lib/boss/types";
import { cn } from "@/lib/utils";

import { AyraPanel } from "./ayra-panel";
import { CommandCenter } from "./command-center";
import { View } from "./view";
import { EventList } from "./views/reports";

const route = getRouteApi("/");

export function useWide(px: number) {
  const [wide, setWide] = useState(() => window.innerWidth >= px);
  useEffect(() => {
    const m = window.matchMedia(`(min-width: ${px}px)`);
    const set = () => setWide(m.matches);
    set();
    m.addEventListener("change", set);
    return () => m.removeEventListener("change", set);
  }, [px]);
  return wide;
}

export function Boot() {
  return (
    <div className="grid h-dvh place-items-center bg-background">
      <h1 className="sr-only">Software Vala Boss Panel</h1>
      <img
        src={badge.url}
        alt="Software Vala, The Name of Trust"
        className="size-40 animate-pulse"
      />
    </div>
  );
}

/** What both workspaces share: saved data, error catching, sound, light and approved file jobs. */
export function Frame({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const motion = useBoss((s) => s.prefs.motion);
  const jobs = useBoss((s) => s.browser.jobs);

  useEffect(() => {
    if (ready && jobs.length) void import("@/lib/browser/files").then((m) => m.runJobs(jobs));
  }, [ready, jobs]);

  useEffect(() => {
    const boss = useBoss.getState;
    void Promise.resolve(useBoss.persist.rehydrate()).then(() => {
      if (!sessionStorage.getItem("boss-opened")) {
        sessionStorage.setItem("boss-opened", "1");
        boss().change("system", "Opened the Boss Panel", () => undefined);
      }
      boss().sweep();
      setReady(true);
    });
    const minute = window.setInterval(() => boss().sweep(), 60_000);
    const caught = (text: string) =>
      boss().quiet((s) => {
        s.errors.unshift({ id: uid(), at: nowIso(), text: text.slice(0, 300) });
        s.errors = s.errors.slice(0, 100);
      });
    const onError = (e: ErrorEvent) => caught(e.message);
    const onReject = (e: PromiseRejectionEvent) =>
      caught(e.reason instanceof Error ? e.reason.message : String(e.reason));
    const onMove = (e: PointerEvent) => {
      document.documentElement.style.setProperty("--lx", `${e.clientX}px`);
      document.documentElement.style.setProperty("--ly", `${e.clientY}px`);
    };
    const onClick = (e: MouseEvent) => {
      if (e.target instanceof Element && e.target.closest("button")) play("tap");
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onReject);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("click", onClick);
    return () => {
      window.clearInterval(minute);
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onReject);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("click", onClick);
    };
  }, []);

  if (!ready) return <Boot />;
  return (
    <TooltipProvider delayDuration={250}>
      <div
        className={cn(
          "relative isolate h-dvh overflow-hidden bg-linear-to-br from-navy to-background",
          !motion && "still",
        )}
      >
        <div aria-hidden className="absolute inset-0 -z-10 overflow-hidden">
          <div className="lamp" />
        </div>
        {children}
      </div>
    </TooltipProvider>
  );
}

export function BossShell() {
  return (
    <Frame>
      <Layout />
    </Frame>
  );
}

const SPACES = [
  { to: "/" as const, name: "Boss Panel", Icon: LayoutGrid },
  { to: "/browser" as const, name: "Agent Browser", Icon: Globe },
];

/** Moves between the two workspaces. They share AYRA, KEY, BRAIN, people and approvals. */
export function Spaces({ here }: { here: "/" | "/browser" }) {
  return (
    <nav aria-label="Workspaces" className="well flex shrink-0 gap-1 rounded-xl p-1">
      {SPACES.map(({ to, name, Icon }) => (
        <Link
          key={to}
          to={to}
          search={{}}
          aria-current={here === to ? "page" : undefined}
          aria-label={name}
          title={name}
          className={cn(
            "flex h-8 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors",
            here === to
              ? "bg-linear-to-b from-foreground/25 to-foreground/12 shadow-[inset_0_1px_0_oklch(1_0_0/30%),0_2px_4px_oklch(0_0_0/40%)]"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Icon aria-hidden className="size-4" />
          <span className="hidden xl:inline">{name}</span>
        </Link>
      ))}
    </nav>
  );
}

function Layout() {
  const desktop = useWide(900);
  const [searching, setSearching] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearching((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <>
      {desktop ? (
        <Desktop search={() => setSearching(true)} />
      ) : (
        <Phone search={() => setSearching(true)} />
      )}
      <CommandCenter open={searching} onOpenChange={setSearching} />
    </>
  );
}

export function Notifications() {
  const { events, seenAt, quiet } = useBoss();
  const go = useGo();
  const [open, setOpen] = useState(false);
  const notes = events.filter((e) => e.level !== "info");
  const fresh = notes.filter((e) => e.at > seenAt).length;
  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) quiet((s) => void (s.seenAt = nowIso()));
      }}
    >
      <PopoverTrigger asChild>
        <Button
          size="icon"
          variant="secondary"
          className="relative"
          aria-label={fresh ? `Notifications, ${fresh} new` : "Notifications"}
        >
          <Bell />
          {fresh > 0 && (
            <span className="absolute -top-1.5 -right-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-lime px-1 text-xs font-bold text-ink">
              {fresh > 99 ? "99+" : fresh}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(24rem,calc(100vw-2rem))] rounded-xl p-0">
        <h2 className="border-b px-4 py-3 text-lg font-semibold">Notifications</h2>
        <div className="max-h-96 overflow-y-auto p-4">
          {notes.length ? (
            <EventList events={notes.slice(0, 20)} />
          ) : (
            <p className="text-sm text-muted-foreground">Nothing needs your attention.</p>
          )}
        </div>
        <div className="border-t p-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setOpen(false);
              go("reports/audit");
            }}
          >
            See the full history
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function ExampleBar() {
  const { examples, setExamples } = useBoss();
  if (!examples) return null;
  return (
    <div className="flex shrink-0 items-center justify-center gap-3 bg-iris px-4 py-1.5 text-sm font-medium text-ink">
      <span>You are looking at example records.</span>
      <button
        type="button"
        className="cursor-pointer font-bold underline underline-offset-4"
        onClick={() => setExamples(false)}
      >
        Remove them
      </button>
    </div>
  );
}

/** The nine 3D icons. The side panel stays shut until one is pressed. */
function ModuleKey({
  m,
  active,
  onPress,
  side,
}: {
  m: BossModule;
  active: boolean;
  onPress: () => void;
  side: "left" | "right";
}) {
  const waiting = useBoss((s) =>
    m.id === "approvals" ? s.approvals.filter((a) => a.status === "pending").length : 0,
  );
  const on = useBoss((s) => s.power.modules[m.id]);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={onPress}
          aria-label={waiting ? `${m.name}, ${waiting} waiting` : m.name}
          aria-pressed={active}
          className={cn(
            "group relative grid aspect-square w-full max-w-13 shrink cursor-pointer place-items-center rounded-xl transition-colors",
            active
              ? "bg-linear-to-b from-foreground/22 to-foreground/8 shadow-[inset_0_1px_0_oklch(1_0_0/35%),0_6px_12px_-6px_oklch(0_0_0/70%)]"
              : "hover:bg-foreground/8",
          )}
        >
          {active && (
            <span
              aria-hidden
              className={cn(
                "absolute inset-y-3 w-1 rounded-full bg-lime",
                side === "left" ? "-left-1.5" : "-right-1.5",
              )}
            />
          )}
          <img
            src={m.icon}
            alt=""
            className={cn(
              "size-[74%] object-contain transition-[transform,filter] duration-200 group-hover:scale-110 group-hover:saturate-100",
              !active && "saturate-[0.6]",
              !on && "opacity-35",
            )}
          />
          {waiting > 0 && (
            <span className="absolute top-0 right-0 grid h-5 min-w-5 place-items-center rounded-full bg-lime px-1 text-xs font-bold text-ink">
              {waiting}
            </span>
          )}
        </button>
      </TooltipTrigger>
      <TooltipContent side={side === "left" ? "right" : "left"}>
        {m.n} {m.name}
      </TooltipContent>
    </Tooltip>
  );
}

function SidePanel({
  m,
  close,
  go,
  current,
}: {
  m: BossModule;
  close: () => void;
  go: (v: string) => void;
  current: string;
}) {
  return (
    <div className="glass flex h-full flex-col rounded-2xl p-4">
      <div className="flex items-start justify-between">
        <span className="numeral text-6xl text-foreground/90">{m.n}</span>
        <Button size="icon-sm" variant="ghost" aria-label="Close side panel" onClick={close}>
          <X />
        </Button>
      </div>
      <h2 className="mt-5 text-xl leading-tight font-semibold">{m.name}</h2>
      <ul className="mt-5 space-y-1">
        {m.subs.map((s) => {
          const v = `${m.id}/${s.id}`;
          return (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => go(v)}
                aria-current={current === v ? "page" : undefined}
                className={cn(
                  "w-full cursor-pointer rounded-lg px-3 py-2.5 text-left font-medium transition-colors",
                  current === v
                    ? "bg-mint text-ink"
                    : "text-muted-foreground hover:bg-foreground/8 hover:text-foreground",
                )}
              >
                {s.name}
              </button>
            </li>
          );
        })}
      </ul>
      <img
        src={m.icon}
        alt=""
        className="mt-auto size-28 self-end object-contain opacity-90 drop-shadow-[0_18px_14px_oklch(0.08_0.03_264/70%)]"
      />
    </div>
  );
}

export function Grip({ flat = false }: { flat?: boolean }) {
  return (
    <Separator
      className={cn(
        "group relative flex shrink-0 items-center justify-center outline-none",
        flat ? "h-3 w-full" : "w-3",
      )}
    >
      <span
        className={cn(
          "rounded-full bg-foreground/15 transition-colors group-hover:bg-mint group-focus-visible:bg-lime group-data-[separator=active]:bg-mint",
          flat ? "h-1 w-12" : "h-12 w-1",
        )}
      />
    </Separator>
  );
}

function Desktop({ search }: { search: () => void }) {
  const { v = "home" } = route.useSearch();
  const { prefs, quiet } = useBoss();
  const go = useGo();
  const roomy = useWide(1240);
  const [panel, setPanel] = useState<ModuleId | null>(null);
  const current = readView(v);
  const opened = panel ? moduleById(panel) : undefined;
  const docked = !!opened && roomy;
  const left = prefs.side === "left";
  const ids = [...(docked ? ["side"] : []), "work", ...(prefs.ayraOpen ? ["ayra"] : [])];
  const layout = useDefaultLayout({
    id: `boss-zones-${prefs.side}`,
    panelIds: left ? ids : [...ids].reverse(),
    onlySaveAfterUserInteractions: true,
  });

  const rail = (
    <nav
      aria-label="Boss modules"
      className="glass flex w-16 shrink-0 flex-col items-center gap-1 rounded-2xl px-1.5 py-2"
    >
      {MODULES.map((m) => (
        <ModuleKey
          key={m.id}
          m={m}
          side={prefs.side}
          active={current.module?.id === m.id}
          onPress={() => {
            setPanel(panel === m.id ? null : m.id);
            if (current.module?.id !== m.id) go(m.id);
          }}
        />
      ))}
    </nav>
  );
  const sideNode = opened && (
    <SidePanel
      m={opened}
      current={current.view}
      close={() => setPanel(null)}
      go={(x) => {
        go(x);
        if (!roomy) setPanel(null);
      }}
    />
  );
  const side = docked && (
    <Panel
      key="side"
      id="side"
      defaultSize={248}
      minSize={200}
      maxSize={360}
      groupResizeBehavior="preserve-pixel-size"
    >
      {sideNode}
    </Panel>
  );
  const work = (
    <Panel key="work" id="work" minSize={320}>
      <div className="relative h-full">
        <Workspace view={current.view} />
        {!docked && sideNode && (
          <div
            className={cn(
              "absolute inset-y-0 z-30 w-64 rounded-2xl bg-navy-deep shadow-2xl",
              left ? "left-0" : "right-0",
            )}
          >
            {sideNode}
          </div>
        )}
      </div>
    </Panel>
  );
  const ayra = prefs.ayraOpen && (
    <Panel
      key="ayra"
      id="ayra"
      defaultSize={roomy ? 400 : 330}
      minSize={290}
      maxSize={640}
      groupResizeBehavior="preserve-pixel-size"
    >
      <div className="h-full overflow-hidden rounded-2xl shadow-[0_0_0_1px_oklch(1_0_0/10%),0_24px_40px_-24px_oklch(0.08_0.03_264)]">
        <AyraPanel />
      </div>
    </Panel>
  );
  const grip = (k: string) => <Grip key={k} />;
  const zones = [side, side && grip("g1"), work, ayra && grip("g2"), ayra];

  return (
    <div className="flex h-full flex-col">
      <ExampleBar />
      <header className="flex h-16 shrink-0 items-center gap-3 px-3">
        <button
          type="button"
          onClick={() => go("home")}
          aria-label="Software Vala, go to the overview"
          className="key shrink-0 cursor-pointer rounded-lg px-2 py-1 [--face:white]"
        >
          <img src={wordmark.url} alt="" className="h-9 w-auto" />
        </button>
        <Spaces here="/" />
        <button
          type="button"
          onClick={search}
          className="well mx-auto flex h-10 max-w-xl min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-xl px-3.5 text-left text-muted-foreground transition-colors hover:text-foreground"
        >
          <Search aria-hidden className="size-4 shrink-0" />
          <span className="truncate">Search or give an instruction</span>
          <kbd className="ml-auto hidden font-sans text-xs lg:block">Ctrl K</kbd>
        </button>
        <Button
          size="icon"
          variant="secondary"
          aria-label="Move the sidebar to the other side"
          title="Move the sidebar to the other side"
          onClick={() => quiet((s) => void (s.prefs.side = left ? "right" : "left"))}
        >
          <ArrowLeftRight />
        </Button>
        <Notifications />
        <Button
          size="icon"
          variant="secondary"
          aria-label="Your preferences"
          title="Your preferences"
          onClick={() => go("preferences")}
        >
          <Settings2 />
        </Button>
        {!prefs.ayraOpen && (
          <button
            type="button"
            onClick={() => quiet((s) => void (s.prefs.ayraOpen = true))}
            className="flex h-10 shrink-0 cursor-pointer items-center gap-2.5 rounded-full bg-mint pr-4 pl-1 font-semibold text-ink"
          >
            <AyraFace className="size-8" />
            Show AYRA
          </button>
        )}
      </header>
      <div className="flex min-h-0 flex-1 gap-3 px-3 pb-3">
        {left && rail}
        <Group key={prefs.side} className="min-w-0 flex-1" {...layout}>
          {left ? zones : [...zones].reverse()}
        </Group>
        {!left && rail}
      </div>
    </div>
  );
}

export function AyraFace({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("relative block overflow-hidden rounded-full bg-navy", className)}
    >
      <img
        src={portrait.url}
        alt=""
        className="absolute top-[-58%] left-[-40%] w-[180%] max-w-none"
      />
    </span>
  );
}

function Workspace({ view }: { view: string }) {
  const { split } = route.useSearch();
  const navigate = route.useNavigate();
  const { tabs, quiet } = useBoss();
  const go = useGo();
  const [drag, setDrag] = useState<string | null>(null);
  const active = view.split("/")[0];
  // A link can open a page that has no tab yet; show it as a tab anyway.
  const shown = tabs.some((t) => t.split("/")[0] === active) ? tabs : [...tabs, view];
  const setSplit = (to?: string) =>
    void navigate({
      search: (prev) => {
        const { split: _, ...rest } = prev;
        return to ? { ...rest, split: to } : rest;
      },
    });
  const close = (t: string) => {
    const left = shown.filter((x) => x !== t);
    quiet((s) => void (s.tabs = left.length ? left : ["home"]));
    if (t.split("/")[0] === active) go(left.at(-1) ?? "home");
  };
  const drop = (on: string) => {
    if (!drag || drag === on) return;
    quiet((s) => {
      const rest = shown.filter((t) => t !== drag);
      rest.splice(shown.indexOf(on), 0, drag);
      s.tabs = rest;
    });
  };
  return (
    <div className="flex h-full min-w-0 flex-col">
      <div className="flex shrink-0 items-center gap-2 pb-2">
        <div
          role="tablist"
          aria-label="Open pages"
          className="flex min-w-0 flex-1 gap-1 overflow-x-auto"
        >
          {shown.map((t) => {
            const on = t.split("/")[0] === active;
            const m = readView(t).module;
            return (
              <div
                key={t.split("/")[0]}
                draggable
                onDragStart={() => setDrag(t)}
                onDragEnd={() => setDrag(null)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => drop(t)}
                className={cn(
                  "flex h-9 shrink-0 items-center rounded-lg transition-colors",
                  on
                    ? "bg-foreground/14 shadow-[inset_0_1px_0_oklch(1_0_0/22%)]"
                    : "text-muted-foreground hover:bg-foreground/7 hover:text-foreground",
                )}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => go(t)}
                  className="flex h-full cursor-pointer items-center gap-2 pr-2 pl-3 text-sm font-medium"
                >
                  {m ? (
                    <img src={m.icon} alt="" className="size-5 object-contain" />
                  ) : t === "home" ? (
                    <Home className="size-4" />
                  ) : (
                    <UserRound className="size-4" />
                  )}
                  {m?.short ?? viewTitle(t)}
                </button>
                {shown.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Close ${m?.short ?? viewTitle(t)}`}
                    onClick={() => close(t)}
                    className="mr-1 grid size-6 cursor-pointer place-items-center rounded-md hover:bg-foreground/15"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <Button
          size="icon-sm"
          variant={split ? "default" : "ghost"}
          aria-label={split ? "Close the split view" : "Split the workspace"}
          title={split ? "Close the split view" : "Split the workspace"}
          aria-pressed={!!split}
          onClick={() =>
            setSplit(
              split
                ? undefined
                : (shown.filter((t) => t.split("/")[0] !== active).at(-1) ??
                    (active === "tasks" ? "home" : "tasks/board")),
            )
          }
        >
          <Columns2 />
        </Button>
      </div>
      <Group className="min-h-0 flex-1">
        <Panel id="main" minSize={240}>
          <Pane>
            <View view={view} />
          </Pane>
        </Panel>
        {split && <Grip />}
        {split && (
          <Panel id="split" minSize={240}>
            <PaneContext.Provider value="split">
              <Pane
                bar={
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        go(split);
                        setSplit(view);
                      }}
                    >
                      <ArrowLeftRight /> Swap sides
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label="Close this side"
                      onClick={() => setSplit()}
                    >
                      <X />
                    </Button>
                  </div>
                }
              >
                <View view={split} />
              </Pane>
            </PaneContext.Provider>
          </Panel>
        )}
      </Group>
    </div>
  );
}

function Pane({ children, bar }: { children: ReactNode; bar?: ReactNode }) {
  return (
    <div className="h-full overflow-y-auto rounded-2xl px-1 pb-6">
      {bar}
      {bar ? (
        <div className="@container">{children}</div>
      ) : (
        <main className="@container">{children}</main>
      )}
    </div>
  );
}

/** Phones open on AYRA. The workspace covers her only when the Boss asks for it. */
function Phone({ search }: { search: () => void }) {
  const { v } = route.useSearch();
  const navigate = route.useNavigate();
  const go = useGo();
  const current = readView(v ?? "home");
  if (!v) {
    return (
      <main className="flex h-full flex-col">
        <h1 className="sr-only">Software Vala Boss Panel</h1>
        <ExampleBar />
        <div className="min-h-0 flex-1">
          <AyraPanel
            immersive
            corner={
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => go("home")}
                  className="key flex h-11 cursor-pointer items-center gap-2 rounded-xl px-4 font-semibold text-foreground [--face:var(--navy-lift)]"
                >
                  <LayoutGrid className="size-4.5" /> Workspace
                </button>
                <Button
                  size="icon"
                  variant="secondary"
                  className="size-11 rounded-xl"
                  aria-label="Open the Agent Browser"
                  onClick={() => go("browser")}
                >
                  <Globe />
                </Button>
              </div>
            }
          />
        </div>
      </main>
    );
  }
  return (
    <div className="flex h-full flex-col">
      <ExampleBar />
      <header className="flex shrink-0 items-center gap-2 px-3 py-2.5">
        <button
          type="button"
          onClick={() => void navigate({ search: {} })}
          className="mr-auto flex h-11 cursor-pointer items-center gap-2.5 rounded-full bg-mint pr-4 pl-1 font-semibold text-ink"
        >
          <AyraFace className="size-9" />
          AYRA
        </button>
        <Button
          size="icon"
          variant="secondary"
          className="size-11"
          aria-label="Search"
          onClick={search}
        >
          <Search />
        </Button>
        <Notifications />
        <Button
          size="icon"
          variant="secondary"
          className="size-11"
          aria-label="Your preferences"
          onClick={() => go("preferences")}
        >
          <Settings2 />
        </Button>
      </header>
      <main className="@container min-h-0 flex-1 overflow-y-auto px-3 pt-1 pb-6">
        <View view={current.view} />
      </main>
      <nav
        aria-label="Boss modules"
        className="glass flex shrink-0 gap-1 overflow-x-auto px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      >
        <button
          type="button"
          onClick={() => go("home")}
          aria-label="Overview"
          aria-pressed={!current.module && current.view === "home"}
          className="flex w-17 shrink-0 cursor-pointer flex-col items-center gap-1 rounded-xl py-1.5 text-xs font-medium aria-pressed:bg-foreground/14"
        >
          <Home className="size-8 p-1" /> Overview
        </button>
        {MODULES.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => go(m.id)}
            aria-pressed={current.module?.id === m.id}
            className="flex w-17 shrink-0 cursor-pointer flex-col items-center gap-1 rounded-xl py-1.5 text-xs font-medium aria-pressed:bg-foreground/14"
          >
            <img src={m.icon} alt="" className="size-8 object-contain" /> {m.short}
          </button>
        ))}
      </nav>
    </div>
  );
}
