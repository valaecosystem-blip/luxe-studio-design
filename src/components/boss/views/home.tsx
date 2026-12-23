import { format } from "date-fns";
import { ArrowUpRight } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { briefing } from "@/lib/boss/ayra";
import { day, dayTime, money, nowIso } from "@/lib/boss/fmt";
import { MODULES } from "@/lib/boss/modules";
import { useGo, useTell } from "@/lib/boss/nav";
import { ownerName, useBoss } from "@/lib/boss/store";
import { cn } from "@/lib/utils";

import { Empty, Glass } from "../kit";
import { PowerDial } from "./power";
import { EventList } from "./reports";

/** One colour block of the overview: name top left, facts under it, big count bottom right. */
function Slab({
  name,
  value,
  facts,
  view,
  slab,
  ink,
  className,
}: {
  name: string;
  value: ReactNode;
  facts: [string, string | number][];
  view: string;
  slab: string;
  ink: string;
  className?: string;
}) {
  const go = useGo();
  return (
    <button
      type="button"
      onClick={() => go(view)}
      style={{ "--slab": slab, "--slab-ink": ink } as CSSProperties}
      className={cn(
        "slab group flex min-h-44 min-w-0 cursor-pointer flex-col justify-between gap-6 rounded-2xl p-4 text-left transition-transform duration-200 hover:-translate-y-1 active:translate-y-0 @xl:p-5",
        className,
      )}
    >
      <span className="block w-full">
        <span className="flex items-start justify-between gap-2 text-xl leading-tight font-medium tracking-tight">
          {name}
          <ArrowUpRight
            aria-hidden
            className="mt-0.5 size-5 shrink-0 opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
          />
        </span>
        <span className="mt-2.5 block text-sm leading-snug">
          {facts.map(([k, v]) => (
            <span key={k} className="block">
              {k} <b className="font-semibold">{v}</b>
            </span>
          ))}
        </span>
      </span>
      <span className="numeral block w-full self-end text-right text-6xl @3xl:text-7xl">
        {value}
      </span>
    </button>
  );
}

export function HomeView() {
  const s = useBoss();
  const go = useGo();
  const tell = useTell();
  const hour = new Date().getHours();
  const hello = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const pending = s.approvals.filter((a) => a.status === "pending");
  const kinds = (k: string) => pending.filter((a) => a.kind === k).length;
  const open = s.tasks.filter((t) => t.status !== "done");
  const month = format(new Date(), "yyyy-MM");
  const flow = (type: "in" | "out") =>
    s.transactions
      .filter((t) => t.type === type && t.date.startsWith(month))
      .reduce((n, t) => n + t.amount, 0);
  const on = s.agents.filter((a) => a.on).length;
  const lit = MODULES.filter((m) => s.power.modules[m.id]).length;
  const coming = s.meetings
    .filter((m) => !m.held && m.at >= nowIso())
    .sort((x, y) => x.at.localeCompare(y.at));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 @xl:gap-4 @4xl:grid-cols-4 @4xl:grid-rows-2">
        <section className="glass relative col-span-2 flex min-h-72 min-w-0 flex-col justify-between gap-8 overflow-hidden rounded-2xl p-5 @xl:p-6 @4xl:row-span-2">
          <div>
            <h1 className="text-4xl leading-[1.02] font-medium tracking-[-0.045em] text-pretty @6xl:text-5xl">
              {hello}, {s.bossName}
            </h1>
            <p className="mt-4 max-w-[42ch] text-[1.0625rem] leading-relaxed text-muted-foreground">
              {briefing(s)}
            </p>
            <Button variant="lime" className="mt-5 h-11 px-5" onClick={() => tell("Brief me")}>
              Hear it from AYRA
            </Button>
          </div>
          <div className="flex items-end justify-between gap-5">
            <div className="flex min-w-0 items-center gap-4">
              <PowerDial size="size-20" />
              <div>
                <p className="font-semibold">
                  {s.power.emergency
                    ? "Emergency stop"
                    : s.power.system
                      ? "System on"
                      : "System off"}
                </p>
                <p className="text-sm text-muted-foreground">{lit} of 9 modules on</p>
              </div>
            </div>
            <p className="shrink-0 text-right">
              <span className="mb-3 block text-sm leading-tight text-muted-foreground">
                {format(new Date(), "EEEE")}
                <br />
                {format(new Date(), "MMMM yyyy")}
              </span>
              <span className="numeral block text-8xl @xl:text-9xl">{format(new Date(), "d")}</span>
            </p>
          </div>
        </section>
        <Slab
          name="Waiting for you"
          value={pending.length}
          view="approvals/pending"
          slab="var(--lime)"
          ink="var(--navy)"
          facts={[
            ["Financial", kinds("financial")],
            ["Critical", kinds("critical")],
            ["Agents", kinds("agent")],
          ]}
        />
        <Slab
          name="Agents on"
          value={on}
          view="agents/registry"
          slab="var(--mint)"
          ink="var(--navy)"
          facts={[
            ["In your team", s.agents.length],
            ["Off", s.agents.length - on],
          ]}
        />
        <Slab
          name="In this month"
          value={<span className="text-[0.72em]">{money(flow("in"), s.currency, true)}</span>}
          view="finance/overview"
          slab="var(--offwhite)"
          ink="var(--navy)"
          facts={[
            ["Out", money(flow("out"), s.currency, true)],
            ["Unpaid invoices", s.invoices.filter((i) => i.status === "sent").length],
          ]}
        />
        <Slab
          name="Meetings ahead"
          value={coming.length}
          view="meetings/calendar"
          slab="var(--charcoal)"
          ink="var(--offwhite)"
          facts={[
            ["Next", coming[0] ? dayTime(coming[0].at) : "none planned"],
            ["Decisions made", s.meetings.reduce((n, m) => n + m.decisions.length, 0)],
          ]}
        />
      </div>

      <nav aria-label="Modules" className="glass rounded-2xl px-3 py-5 @3xl:px-5">
        <ul className="grid grid-cols-3 gap-y-5 @3xl:grid-cols-9">
          {MODULES.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                onClick={() => go(m.id)}
                className={cn(
                  "group flex w-full cursor-pointer flex-col items-center gap-2.5 rounded-xl py-1",
                  !s.power.modules[m.id] && "opacity-40 grayscale",
                )}
              >
                <img
                  src={m.icon}
                  alt=""
                  className="size-16 object-contain drop-shadow-[0_12px_10px_oklch(0.08_0.03_264/70%)] transition-transform duration-300 group-hover:-translate-y-1.5 group-hover:scale-105"
                />
                <span className="text-sm font-medium">{m.short}</span>
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <div className="grid gap-4 @3xl:grid-cols-2">
        <Glass
          title="Latest activity"
          action={
            <Button size="sm" variant="ghost" onClick={() => go("reports/audit")}>
              See all
            </Button>
          }
        >
          {s.events.length ? (
            <EventList events={s.events.slice(0, 5)} />
          ) : (
            <Empty>What you and AYRA do appears here as it happens.</Empty>
          )}
        </Glass>
        <Glass
          title="Open tasks"
          action={
            <Button size="sm" variant="ghost" onClick={() => go("tasks/board")}>
              Board
            </Button>
          }
        >
          {open.length ? (
            <ul>
              {open.slice(0, 5).map((t) => (
                <li key={t.id} className="border-b py-3 first:pt-0 last:border-0 last:pb-0">
                  <p className="font-medium break-words">{t.title}</p>
                  <p className="text-sm text-muted-foreground">
                    {ownerName(s, t.owner)}
                    {t.due && `, ${day(t.due)}`}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No open tasks. Tell AYRA "ask Orbit to plan the week by Friday".</Empty>
          )}
        </Glass>
      </div>
    </div>
  );
}
